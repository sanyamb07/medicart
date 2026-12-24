#!/usr/bin/env bash
# OneTrueDose production health check. Read-only: it never restarts, reboots
# or changes anything (the watchdog does restarts; this only reports).
#
#   server-health-check.sh            # print a concise health report
#   server-health-check.sh --alert    # (systemd timer, every 5 min) check, and send
#                                     # a Telegram message only when something
#                                     # starts failing or recovers
#   server-health-check.sh --test-alert   # send one test message
#
# Telegram settings: /etc/onetruedose/telegram.env (mode 640, root:deploy) with
#   TELEGRAM_BOT_TOKEN=...   TELEGRAM_CHAT_ID=...
# The token is never printed, logged or passed on a command line.
# Without that file, alerts are written to the journal only.
# See docs/PRODUCTION_INFRASTRUCTURE_HEALTH.md for thresholds and procedures.
set -uo pipefail
export LC_ALL=C

STACK="${STACK_NAME:-otdprod}"
SERVICES="${HEALTH_SERVICES:-db api cloudflared clamav}"
SITE_URL="${SITE_URL:-https://onetruedose.com/}"
API_URL="${API_HEALTH_URL:-https://api.onetruedose.com/healthz}"
BACKUP_DIR="${BACKUP_DIR:-/opt/medicart/backups}"
STATE="${HEALTH_STATE_DIR:-/var/lib/onetruedose-health}"
TG_ENV="${TELEGRAM_ENV:-/etc/onetruedose/telegram.env}"
HOST_LABEL="${HEALTH_HOST_LABEL:-OneTrueDose server}"

# Thresholds (each check runs every 5 minutes).
CPU_PCT=80;  CPU_RUNS=3     # above 80% for 15 minutes
MEM_PCT=85;  MEM_RUNS=3     # above 85% for 15 minutes
DISK_WARN=80; DISK_CRIT=90
SWAPIN_PPS=300; SWAP_RUNS=2 # sustained swap-in (pages/s) = real memory pressure
DOWN_RUNS=2                 # site/API down on 2 checks in a row (≈5–10 min)
SLOW_MS=3000; SLOW_RUNS=3   # API slower than 3 s for 15 minutes
BACKUP_MAX_H=30             # newest database backup older than 30 hours
REMIND_H=24                 # an unresolved problem is repeated once a day

MODE="${1:-report}"
mkdir -p "$STATE" 2>/dev/null || STATE="$(mktemp -d)"
# A manual report reads the saved state but must not change it, or it could
# swallow an event (a restart, a failure streak) before the alert run sees it.
if [ "$MODE" != --alert ]; then
  tmp="$(mktemp -d)"; cp -a "$STATE"/. "$tmp"/ 2>/dev/null; STATE="$tmp"
  trap 'rm -rf "$tmp"' EXIT
fi
NOW=$(date +%s)

# ---------- helpers ----------
declare -a ROWS=()      # report lines
declare -A STATUS=()    # check → OK | WARN | CRIT
declare -A DETAIL=()
row() { ROWS+=("$(printf '%-4s %-12s %s' "$1" "$2" "$3")"); STATUS[$2]=$1; DETAIL[$2]=$3; }
# consecutive-failure counter kept between runs
streak() { # name failing(0/1) → echoes current streak
  local f="$STATE/streak.$1" n=0
  [ -f "$f" ] && n=$(cat "$f")
  if [ "$2" = 1 ]; then n=$((n + 1)); else n=0; fi
  echo "$n" >"$f"; echo "$n"
}
prev_val() { [ -f "$STATE/$1" ] && cat "$STATE/$1" || echo ""; }
save_val() { echo "$2" >"$STATE/$1"; }
http() { curl -s -o /dev/null -m 15 -A "OneTrueDose-health" -w '%{http_code} %{time_total}' "$1" 2>/dev/null || echo "000 0"; }

# ---------- CPU (average since the last run) ----------
read -r _ u n s i w q sq st _ < /proc/stat
busy=$((u + n + s + q + sq + st)); total=$((busy + i + w))
prev="$(prev_val cpu)"; save_val cpu "$busy $total"
cpu=0
if [ -n "$prev" ]; then
  set -- $prev
  dt=$((total - $2)); [ "$dt" -gt 0 ] && cpu=$(( (busy - $1) * 100 / dt ))
fi
load="$(cut -d' ' -f1-3 /proc/loadavg)"; cores=$(nproc)
n=$(streak cpu "$([ "$cpu" -gt "$CPU_PCT" ] && echo 1 || echo 0)")
if [ "$n" -ge "$CPU_RUNS" ]; then row CRIT cpu "${cpu}% busy for $((n * 5)) min (load $load, $cores cores)"
else row OK cpu "${cpu}% busy (load $load, $cores cores)"; fi

# ---------- memory, swap ----------
mt=$(awk '/^MemTotal:/{print $2}' /proc/meminfo); ma=$(awk '/^MemAvailable:/{print $2}' /proc/meminfo)
st_=$(awk '/^SwapTotal:/{print $2}' /proc/meminfo); sf=$(awk '/^SwapFree:/{print $2}' /proc/meminfo)
mem=$(( (mt - ma) * 100 / mt )); swap_used=$(( (st_ - sf) / 1024 ))
n=$(streak mem "$([ "$mem" -gt "$MEM_PCT" ] && echo 1 || echo 0)")
memtxt="${mem}% used, $((ma / 1024)) MB available of $((mt / 1024)) MB"
if [ "$n" -ge "$MEM_RUNS" ]; then row CRIT memory "$memtxt (for $((n * 5)) min)"; else row OK memory "$memtxt"; fi

pin=$(awk '/^pswpin /{print $2}' /proc/vmstat); pout=$(awk '/^pswpout /{print $2}' /proc/vmstat)
prev="$(prev_val swapio)"; save_val swapio "$pin $pout $NOW"
rin=0; rout=0
if [ -n "$prev" ]; then set -- $prev; el=$((NOW - $3)); [ "$el" -gt 0 ] && { rin=$(( (pin - $1) / el )); rout=$(( (pout - $2) / el )); }; fi
psi=$(awk '/^some/{split($3,a,"="); print int(a[2])}' /proc/pressure/memory 2>/dev/null || echo 0)
bad=0; { [ "$rin" -gt "$SWAPIN_PPS" ] || [ "$psi" -ge 10 ]; } && bad=1
n=$(streak swap $bad)
swaptxt="${swap_used} MB in swap, ${rin} pages/s in, ${rout} out, memory pressure ${psi}%"
if [ "$n" -ge "$SWAP_RUNS" ]; then row WARN swap "heavy swapping: $swaptxt"; else row OK swap "$swaptxt"; fi

# ---------- disk ----------
read -r dpct davail <<<"$(df -P / | awk 'NR==2{gsub("%","",$5); print $5, int($4/1048576)}')"
ipct=$(df -Pi / | awk 'NR==2{gsub("%","",$5); print $5}')
dtxt="${dpct}% used, ${davail} GB free (inodes ${ipct}%)"
if [ "$dpct" -ge "$DISK_CRIT" ] || [ "${ipct:-0}" -ge "$DISK_CRIT" ]; then row CRIT disk "$dtxt"
elif [ "$dpct" -ge "$DISK_WARN" ]; then row WARN disk "$dtxt"; else row OK disk "$dtxt"; fi

# ---------- containers ----------
for s in $SERVICES; do
  c="$STACK-$s"
  info="$(docker inspect "$c" 2>/dev/null | jq -r '.[0] | [.State.Status, (.State.Health.Status // "-"), .RestartCount, .State.StartedAt, .State.OOMKilled, .Id] | join("|")' 2>/dev/null)"
  if [ -z "$info" ]; then row CRIT "$s" "container $c does not exist"; continue; fi
  IFS='|' read -r state health restarts started _ id <<<"$info"
  cg="/sys/fs/cgroup/system.slice/docker-$id.scope"
  cur=$(( $(cat "$cg/memory.current" 2>/dev/null || echo 0) / 1048576 ))
  lim="$(cat "$cg/memory.max" 2>/dev/null || echo max)"; [ "$lim" != max ] && lim="$((lim / 1048576)) MB" || lim="no limit"
  ooms=$(awk '/^oom_kill /{print $2}' "$cg/memory.events" 2>/dev/null || echo 0)
  # restarts: a new start time (Docker restart, watchdog, deploy) or an OOM kill since the last run
  pstart="$(prev_val "start.$s")"; save_val "start.$s" "$started"
  poom="$(prev_val "oom.$s")"; save_val "oom.$s" "$ooms"
  txt="$state/$health, ${cur} MB (limit $lim), up since ${started%%.*}"
  if [ "$state" != running ]; then row CRIT "$s" "$txt"
  elif [ "$health" = unhealthy ]; then row CRIT "$s" "$txt"
  else row OK "$s" "$txt"; fi
  if [ -n "$poom" ] && [ "$ooms" -gt "$poom" ]; then row WARN "$s-oom" "$s hit its memory limit and was killed $((ooms - poom))× (limit $lim)"; fi
  if [ -n "$pstart" ] && [ "$pstart" != "$started" ]; then row WARN "$s-restart" "$s restarted at ${started%%.*} (Docker restarts: $restarts; also happens on deploys)"; fi
done

# ---------- tunnel connector ----------
# cloudflared reports how many connections it holds to Cloudflare's edge.
conns="$(docker logs --since 10m "$STACK-cloudflared" 2>&1 | grep -c 'Registered tunnel connection')"
errs="$(docker logs --since 10m "$STACK-cloudflared" 2>&1 | grep -c ' ERR ')"
if [ "${STATUS[cloudflared]:-}" = OK ]; then
  if [ "$errs" -ge 20 ]; then row WARN tunnel "$errs tunnel errors in 10 min (newly registered connections: $conns)"
  else row OK tunnel "$errs errors in 10 min"; fi
fi

# ---------- database ----------
if out="$(docker exec "$STACK-db" sh -c 'psql -X -q -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()"' 2>&1)"; then
  maxc="$(docker exec "$STACK-db" sh -c 'psql -X -q -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SHOW max_connections"' 2>/dev/null)"
  pct=$(( out * 100 / ${maxc:-50} ))
  if [ "$pct" -ge 80 ]; then row WARN postgres "answers; $out of $maxc connections in use"; else row OK postgres "answers; $out of $maxc connections in use"; fi
  streak pg 0 >/dev/null
else
  n=$(streak pg 1); [ "$n" -ge 2 ] && row CRIT postgres "not answering: ${out:0:120}" || row OK postgres "did not answer once (rechecking)"
fi

# ---------- API (through the tunnel), website ----------
read -r code t <<<"$(http "$API_URL")"; ms=$(awk -v t="$t" 'BEGIN{printf "%d", t*1000}')
n=$(streak api "$([ "$code" = 200 ] && echo 0 || echo 1)")
if [ "$n" -ge "$DOWN_RUNS" ]; then row CRIT api-public "API down: HTTP $code on $n checks in a row (tunnel or API)"
elif [ "$code" != 200 ]; then row OK api-public "HTTP $code once (rechecking)"
else
  n2=$(streak apislow "$([ "$ms" -gt "$SLOW_MS" ] && echo 1 || echo 0)")
  if [ "$n2" -ge "$SLOW_RUNS" ]; then row WARN api-public "slow: ${ms} ms for $((n2 * 5)) min"; else row OK api-public "HTTP 200 in ${ms} ms"; fi
fi
read -r code t <<<"$(http "$SITE_URL")"; ms=$(awk -v t="$t" 'BEGIN{printf "%d", t*1000}')
n=$(streak site "$([ "$code" = 200 ] && echo 0 || echo 1)")
if [ "$n" -ge "$DOWN_RUNS" ]; then row CRIT website "website down: HTTP $code on $n checks in a row"
else row OK website "HTTP $code in ${ms} ms"; fi

# ---------- backups ----------
newest="$(ls -t "$BACKUP_DIR"/medicart-*.dump.gpg 2>/dev/null | head -1)"
if [ -z "$newest" ]; then row WARN backup "no database backup found in $BACKUP_DIR"
else
  age_h=$(( (NOW - $(stat -c %Y "$newest")) / 3600 ))
  if [ "$age_h" -gt "$BACKUP_MAX_H" ]; then row WARN backup "newest database backup is ${age_h} h old ($(basename "$newest"))"
  else row OK backup "newest ${age_h} h old ($(basename "$newest"))"; fi
fi

# ---------- system ----------
failed="$(systemctl --failed --no-legend --plain 2>/dev/null | awk '{print $1}' | tr '\n' ' ')"
if [ -n "$failed" ]; then row WARN systemd "failed: $failed"; else row OK systemd "no failed services"; fi
since="$(prev_val lastrun)"; save_val lastrun "$NOW"
koom=$(journalctl -k --since "@${since:-$((NOW - 300))}" --no-pager -q 2>/dev/null | grep -ciE "out of memory|oom-kill|killed process")
if [ "${koom:-0}" -gt 0 ]; then row WARN kernel-oom "kernel killed a process for lack of memory (${koom} log lines since last check)"; fi
if [ -f /var/run/reboot-required ]; then
  row WARN reboot "a security update needs a reboot: $(tr '\n' ' ' </var/run/reboot-required.pkgs 2>/dev/null | cut -c1-120) — plan one at a quiet time"
fi
wd="$(journalctl -u onetruedose-watchdog --since "@${since:-$((NOW - 300))}" --no-pager -q -o cat 2>/dev/null | grep -E "FIX|WARN" | tail -2 | tr '\n' ' ')"
if [ -n "$wd" ]; then row WARN watchdog "${wd:0:300}"; fi

# ---------- output ----------
if [ "$MODE" = report ]; then
  echo "OneTrueDose health — $(date -u '+%Y-%m-%d %H:%M UTC') — up $(uptime -p | sed 's/^up //')"
  printf '%s\n' "${ROWS[@]}"
  worst=OK; for k in "${!STATUS[@]}"; do case "${STATUS[$k]}" in CRIT) worst=CRIT;; WARN) [ $worst = OK ] && worst=WARN;; esac; done
  echo "overall: $worst"
  exit 0
fi

send() { # message → Telegram (or journal only)
  local msg="$1"
  echo "ALERT: $msg"
  [ -r "$TG_ENV" ] || { echo "(no $TG_ENV: not sent to Telegram)"; return 0; }
  local tok chat
  tok="$(sed -n 's/^TELEGRAM_BOT_TOKEN=//p' "$TG_ENV" | tr -d '"'"'"' \r')"
  chat="$(sed -n 's/^TELEGRAM_CHAT_ID=//p' "$TG_ENV" | tr -d '"'"'"' \r')"
  [ -n "$tok" ] && [ -n "$chat" ] || { echo "(telegram.env incomplete: not sent)"; return 0; }
  # The URL (with the token) goes through curl's stdin config, not argv.
  local rc
  rc="$(printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$tok" \
     | curl -s -o /dev/null -m 15 -w '%{http_code}' -K - --data-urlencode "chat_id=$chat" \
       --data-urlencode "text=$msg" --data "disable_web_page_preview=true")"
  if [ "$rc" = 200 ]; then echo "(sent to Telegram)"; else echo "(Telegram send failed: HTTP $rc)"; fi
}

if [ "$MODE" = --test-alert ]; then send "✅ $HOST_LABEL: test alert from server-health-check.sh. Alerts are working."; exit 0; fi

# --alert: notify on change only (problem starts, problem changes level, recovery),
# plus a once-a-day reminder while a problem stays unresolved.
problems=(); recovered=()
for k in "${!STATUS[@]}"; do
  cur="${STATUS[$k]}"; f="$STATE/alert.$k"; was="OK"; last=0
  [ -f "$f" ] && read -r was last <"$f"
  if [ "$cur" != OK ]; then
    if [ "$was" != "$cur" ] || [ $((NOW - last)) -ge $((REMIND_H * 3600)) ]; then
      problems+=("$([ "$cur" = CRIT ] && echo 🔴 || echo 🟠) $k: ${DETAIL[$k]}"); echo "$cur $NOW" >"$f"
    fi
  elif [ "$was" != OK ]; then
    recovered+=("🟢 $k: ${DETAIL[$k]}"); rm -f "$f"
  fi
done
# one-off events (restart, OOM, kernel OOM, watchdog) clear themselves next run
for f in "$STATE"/alert.*; do
  [ -e "$f" ] || continue; k="${f##*/alert.}"
  [ -z "${STATUS[$k]+x}" ] && rm -f "$f"
done
if [ ${#problems[@]} -gt 0 ]; then send "$HOST_LABEL — problem:
$(printf '%s\n' "${problems[@]}")"; fi
if [ ${#recovered[@]} -gt 0 ]; then send "$HOST_LABEL — recovered:
$(printf '%s\n' "${recovered[@]}")"; fi
exit 0
