#!/usr/bin/env bash
# One-time host preparation for the OneTrueDose API host (Ubuntu 24.04 LTS,
# amd64 or arm64). Idempotent: safe to re-run.
#
#   sudo infra/scripts/server-setup.sh tunnel   # Oracle Always Free (no inbound web ports)
#   sudo infra/scripts/server-setup.sh caddy    # paid VPS (80/443 from Cloudflare only)
#
# Does: OS updates + unattended security upgrades, Docker Engine + Compose
# plugin (Docker's own apt repo), SSH hardening (keys only, no root login),
# firewall, fail2ban, a swap file, /opt/medicart, and the daily encrypted
# backup timer. It never opens PostgreSQL or the API to the network.
set -euo pipefail

EDGE="${1:?usage: server-setup.sh tunnel|caddy}"
[ "$EDGE" = tunnel ] || [ "$EDGE" = caddy ] || { echo "edge must be tunnel or caddy"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 1; }
# The non-root account that owns /opt/medicart and runs deployments:
#  - run via sudo (Oracle "ubuntu", etc.): that user;
#  - run as root (Hostinger VPS logs in as root): an existing "ubuntu" user,
#    else a new "deploy" user is created with root's SSH keys and
#    passwordless sudo, so root login can be disabled without lock-out.
if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != root ]; then DEPLOY_USER="$SUDO_USER"
elif id ubuntu >/dev/null 2>&1; then DEPLOY_USER=ubuntu
else DEPLOY_USER=deploy; fi
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  echo "→ creating user $DEPLOY_USER (SSH keys copied from root, passwordless sudo)"
  useradd -m -s /bin/bash "$DEPLOY_USER"
fi
home="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
if [ ! -s "$home/.ssh/authorized_keys" ]; then
  [ -s /root/.ssh/authorized_keys ] || { echo "✗ no SSH key for $DEPLOY_USER or root: refusing to continue (would lock you out)"; exit 1; }
  install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$home/.ssh"
  install -m 600 -o "$DEPLOY_USER" -g "$DEPLOY_USER" /root/.ssh/authorized_keys "$home/.ssh/authorized_keys"
fi
if ! sudo -l -U "$DEPLOY_USER" 2>/dev/null | grep -q NOPASSWD; then
  echo "$DEPLOY_USER ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$DEPLOY_USER"
  chmod 440 "/etc/sudoers.d/90-$DEPLOY_USER"; visudo -cf "/etc/sudoers.d/90-$DEPLOY_USER" >/dev/null
fi
echo "→ deploy user: $DEPLOY_USER"
export DEBIAN_FRONTEND=noninteractive

echo "→ OS packages and automatic security updates"
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl gnupg fail2ban unattended-upgrades rsync jq
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "→ Docker Engine + Compose plugin"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
usermod -aG docker "$DEPLOY_USER"

echo "→ SSH: keys only, no root login, no passwords"
# Never disable root/password login unless the deploy user can log in with a key.
[ -s "$home/.ssh/authorized_keys" ] || { echo "✗ $DEPLOY_USER has no SSH key: not hardening SSH"; exit 1; }
cat > /etc/ssh/sshd_config.d/10-medicart-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
X11Forwarding no
EOF
sshd -t && (systemctl reload ssh 2>/dev/null || systemctl reload sshd)

echo "→ fail2ban (sshd jail)"
cat > /etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled = true
maxretry = 5
bantime = 1h
EOF
systemctl enable --now fail2ban && systemctl restart fail2ban

echo "→ firewall"
if [ -f /etc/iptables/rules.v4 ] && grep -q 'REJECT' /etc/iptables/rules.v4; then
  # Oracle Cloud images: host iptables already admits only SSH, and the VCN
  # security list is the outer firewall. Enabling ufw on top of these rules
  # is a known way to lock yourself out, so they are left as they are.
  echo "   Oracle-style iptables rules found: inbound is SSH-only already; leaving them unchanged."
  if [ "$EDGE" = caddy ]; then
    echo "   ! The caddy edge needs 443 open: prefer the tunnel edge on this host."
  fi
else
  apt-get install -yq ufw
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow OpenSSH
  if [ "$EDGE" = caddy ]; then
    # Web ports from Cloudflare's published ranges only: nobody can bypass
    # the CDN/WAF or forge CF-Connecting-IP by connecting to the origin.
    for cidr in $(curl -fsS https://www.cloudflare.com/ips-v4) $(curl -fsS https://www.cloudflare.com/ips-v6); do
      ufw allow proto tcp from "$cidr" to any port 80,443 comment cloudflare >/dev/null
    done
  fi
  ufw --force enable
  ufw status verbose | head -20
fi

echo "→ swap (2 GB) so a ClamAV signature reload can never OOM-kill PostgreSQL"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -w vm.swappiness=10 >/dev/null && echo 'vm.swappiness=10' > /etc/sysctl.d/90-swappiness.conf
fi

echo "→ /opt/medicart"
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 0750 /opt/medicart /opt/medicart/backups

echo "→ encrypted backup timer (1st and 16th, 03:15 UTC)"
cat > /etc/systemd/system/medicart-backup.service <<EOF
[Unit]
Description=OneTrueDose encrypted database + files backup to R2
Wants=docker.service
After=docker.service

[Service]
Type=oneshot
User=$DEPLOY_USER
Environment=BACKUP_DIR=/opt/medicart/backups
ExecStart=/opt/medicart/infra/scripts/backup-db.sh
EOF
cat > /etc/systemd/system/medicart-backup.timer <<'EOF'
[Unit]
Description=OneTrueDose backup (1st and 16th of each month)

[Timer]
OnCalendar=*-*-01,16 03:15:00 UTC
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable medicart-backup.timer
echo "   (the timer starts working once /opt/medicart/.env has the backup settings: systemctl start medicart-backup.timer)"

echo "✓ host ready. Log out and back in (docker group), then run deploy-api.sh from your machine."
