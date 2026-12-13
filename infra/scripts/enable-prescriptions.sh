#!/usr/bin/env bash
# Opens online ordering of prescription medicines on the live site: upload at
# checkout, pharmacist approval, then payment on WhatsApp.
#
#   infra/scripts/enable-prescriptions.sh          # switch on
#   infra/scripts/enable-prescriptions.sh --off    # stop new prescription orders
#
# Needs ~/.config/onetruedose/pharmacy.env, filled in by the owner from the real
# documents. Never invent or guess these values:
#   PHARMACY_LICENCE_NUMBERS=   retail drug licence numbers, as printed
#   PHARMACY_LICENCE_VALID_UNTIL=YYYY-MM-DD
#   PHARMACIST_NAME=            registered pharmacist who approves prescriptions
#   PHARMACIST_REG_NO=
#   LEGAL_SIGNOFF_BY=           who confirmed online sale is allowed, and their role
#   LEGAL_SIGNOFF_DATE=YYYY-MM-DD
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
ENV="${PROD_ROOT:-$HOME/onetruedose-prod}/.env"
FILE="$HOME/.config/onetruedose/pharmacy.env"
psql() { docker exec -i otdprod-db psql -v ON_ERROR_STOP=1 -U medicart -d medicart "$@"; }
set_env() { python3 - "$ENV" "$1" "$2" <<'P'
import os,sys
path,k,v=sys.argv[1:]
out=[l for l in open(path).read().splitlines() if not l.startswith(k+"=")]+[f"{k}={v}"]
tmp=path+".tmp"
with os.fdopen(os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600),"w") as f: f.write("\n".join(out)+"\n")
os.replace(tmp,path)
P
}
if [ "${1:-}" = --off ]; then
  psql -qc "UPDATE markets SET rx_sales_enabled=FALSE WHERE code='IN'"
  RX_MODE=false "$SRC/infra/scripts/enable-ordering.sh"
  exit
fi
[ -f "$FILE" ] || { echo "✗ $FILE is missing: see the top of this script"; exit 1; }
get() { sed -nE "s/^$1=(.*)$/\1/p" "$FILE" | tail -1 | sed -E 's/^["'\'' ]+|["'\'' ]+$//g'; }
for k in PHARMACY_LICENCE_NUMBERS PHARMACY_LICENCE_VALID_UNTIL PHARMACIST_NAME PHARMACIST_REG_NO LEGAL_SIGNOFF_BY LEGAL_SIGNOFF_DATE; do
  [ -n "$(get $k)" ] || { echo "✗ $k is empty in $FILE"; exit 1; }
done
[[ "$(get PHARMACY_LICENCE_VALID_UNTIL)" > "$(date +%F)" ]] || { echo "✗ the drug licence has expired"; exit 1; }
cp "$ENV" "$ENV.before-rx-$(date +%Y%m%d-%H%M%S)"
psql < "$SRC/infra/scripts/sql/online-rx.sql"
psql -q -v by="$(get LEGAL_SIGNOFF_BY)" -v at="$(get LEGAL_SIGNOFF_DATE)" <<'Q'
UPDATE markets SET legal_basis='SIGNED_OFF', legal_signoff_by=:'by', legal_signoff_at=:'at'::date,
       rx_sales_enabled=TRUE WHERE code='IN';
Q
for k in PHARMACY_LICENCE_NUMBERS PHARMACY_LICENCE_VALID_UNTIL PHARMACIST_NAME PHARMACIST_REG_NO; do set_env "$k" "$(get $k)"; done
export VITE_PHARMACY_LICENCE="$(get PHARMACY_LICENCE_NUMBERS)" VITE_PHARMACIST="$(get PHARMACIST_NAME) (Reg. no. $(get PHARMACIST_REG_NO))"
if ! RX_MODE=true "$SRC/infra/scripts/enable-ordering.sh"; then
  psql -qc "UPDATE markets SET rx_sales_enabled=FALSE WHERE code='IN'"
  echo "✗ not switched on"; exit 1
fi
