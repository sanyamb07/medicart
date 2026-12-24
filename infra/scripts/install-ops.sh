#!/usr/bin/env bash
# Installs (or updates) the OneTrueDose operations helpers on the production
# server: the health check (every 5 min, Telegram alerts on change), the weekly
# Docker cleanup, daily backups, and automatic security updates (no reboots).
# Idempotent; run as root on the server from the synced repo:
#
#   sudo /opt/medicart/infra/scripts/install-ops.sh
#
# The scripts are copied to /usr/local/lib/onetruedose-ops/ so that a code sync
# (deploy-api.sh uses rsync --delete) can never remove them while they run.
# Telegram settings are NOT created here: see docs/PRODUCTION_INFRASTRUCTURE_HEALTH.md.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "run as root (sudo)"; exit 1; }
SRC="$(cd "$(dirname "$0")" && pwd)"
LIB=/usr/local/lib/onetruedose-ops
USER_="${DEPLOY_USER:-deploy}"

install -d -m 755 "$LIB"
install -m 755 "$SRC/server-health-check.sh" "$LIB/server-health-check.sh"
install -m 755 "$SRC/docker-cleanup.sh" "$LIB/docker-cleanup.sh"
ln -sf "$LIB/server-health-check.sh" /usr/local/bin/server-health-check
install -d -m 750 -o "$USER_" -g "$USER_" /var/lib/onetruedose-health
install -d -m 750 -o root -g "$USER_" /etc/onetruedose

cat > /etc/systemd/system/onetruedose-health.service <<EOF
[Unit]
Description=OneTrueDose health check (alerts on change only; never restarts anything)
Wants=docker.service network-online.target
After=docker.service network-online.target
[Service]
Type=oneshot
User=$USER_
SupplementaryGroups=systemd-journal
Nice=5
TimeoutStartSec=120
ExecStart=$LIB/server-health-check.sh --alert
EOF
cat > /etc/systemd/system/onetruedose-health.timer <<'EOF'
[Unit]
Description=Run the OneTrueDose health check every 5 minutes
[Timer]
OnBootSec=4min
OnUnitActiveSec=5min
AccuracySec=30s
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/onetruedose-docker-cleanup.service <<EOF
[Unit]
Description=OneTrueDose weekly Docker cleanup (old API images, 7-day-old build cache)
Wants=docker.service
After=docker.service
[Service]
Type=oneshot
Nice=10
IOSchedulingClass=idle
ExecStart=$LIB/docker-cleanup.sh
EOF
cat > /etc/systemd/system/onetruedose-docker-cleanup.timer <<'EOF'
[Unit]
Description=OneTrueDose weekly Docker cleanup
[Timer]
OnCalendar=Sun *-*-* 03:30:00 UTC
RandomizedDelaySec=15m
Persistent=true
[Install]
WantedBy=timers.target
EOF

# Backups: daily (the units themselves come from server-setup.sh).
if [ -f /etc/systemd/system/medicart-backup.timer ]; then
  sed -i 's/^Description=.*/Description=OneTrueDose backup (daily)/; s/^OnCalendar=.*/OnCalendar=*-*-* 03:15:00 UTC/' \
    /etc/systemd/system/medicart-backup.timer
fi

# Security updates: on, never reboot, never restart docker/containerd.
cat > /etc/apt/apt.conf.d/52onetruedose-unattended <<'EOF'
// OneTrueDose: security updates install automatically; the server never reboots by itself.
// A kernel update that needs a reboot is reported by the health check (/var/run/reboot-required).
Unattended-Upgrade::Automatic-Reboot "false";
Unattended-Upgrade::Remove-Unused-Kernel-Packages "true";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
EOF
if [ -d /etc/needrestart/conf.d ]; then
  cat > /etc/needrestart/conf.d/onetruedose.conf <<'EOF'
# OneTrueDose: after updates, restart affected services automatically, but never
# docker or containerd (that would stop the site); the health check reports them.
$nrconf{restart} = "a";
$nrconf{override_rc}{qr(^containerd)} = 0;
EOF
fi

systemctl daemon-reload
systemctl enable --now apt-daily.timer apt-daily-upgrade.timer \
  onetruedose-health.timer onetruedose-docker-cleanup.timer >/dev/null
systemctl list-timers --no-pager | grep -E "onetruedose|medicart-backup|apt-daily"
echo "✓ ops helpers installed. Telegram: put TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in /etc/onetruedose/telegram.env (root:$USER_, mode 640), then: server-health-check --test-alert"
