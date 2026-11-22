# Shared, safe reader for KEY=VALUE files (the server's .env and the local
# ~/.config/onetruedose/deploy.env). Source this file, then call
#
#   load_env_file FILE            # export every key not already set
#   load_env_file FILE --strict   # also require: regular file, not a symlink,
#                                 # owned by you, no group/other permissions
#
# The file is never `source`d or eval'd: values may contain spaces, quotes,
# $, `, ; or # and are taken literally. Inline " # comments" and one pair of
# surrounding quotes are stripped (as Docker Compose does). Variables already
# set in the environment win. Nothing is printed, so secrets never reach a
# terminal or log.

load_env_file() {
  local file="$1" mode="${2:-}" line key val perms owner
  [ -e "$file" ] || return 0
  if [ "$mode" = "--strict" ]; then
    if [ -L "$file" ] || [ ! -f "$file" ]; then
      echo "refusing $file: not a regular file" >&2; return 1
    fi
    owner="$(stat -c %u "$file")"; perms="$(stat -c %a "$file")"
    if [ "$owner" != "$(id -u)" ]; then echo "refusing $file: not owned by you" >&2; return 1; fi
    case "$perms" in 600|400) ;; *) echo "refusing $file: permissions $perms (must be 600)" >&2; return 1 ;; esac
  fi
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    key="${line%%=*}"; val="${line#*=}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    val="$(printf '%s' "$val" | sed -E 's/[[:space:]]+#.*$//; s/[[:space:]]+$//')"
    case "$val" in \"*\") val="${val:1:${#val}-2}" ;; \'*\') val="${val:1:${#val}-2}" ;; esac
    [ -n "${!key+x}" ] || export "$key=$val"
  done < "$file"
}
