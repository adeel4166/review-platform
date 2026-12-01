#!/usr/bin/env bash
# Production on ONE VPS for real users (docker-compose.staging.yml + docker-compose.vps.yml). Guide: docs/ops/vps-production.md
#
#   scripts/vps-deploy.sh setup          # first time: create .env.vps (secrets generated), then edit it: nano .env.vps
#   scripts/vps-deploy.sh deploy         # git pull (main) -> checks -> build -> start/restart -> wait until healthy
#   scripts/vps-deploy.sh create-admin   # create / reset the first admin (asks, or uses ADMIN_EMAIL + ADMIN_PASSWORD from env)
#   scripts/vps-deploy.sh backup         # database + uploaded media + .env.vps into BACKUP_DIR (keeps BACKUP_KEEP_DAYS days)
#   scripts/vps-deploy.sh status | logs [service] | restart | stop
#
# Secrets live only in .env.vps (gitignored, mode 600). This script prints variable NAMES, never values.
# Env: VPS_ENV_FILE (.env.vps), DEPLOY_BRANCH (main), NO_PULL=1 (deploy the current checkout), SKIP_DNS_CHECK=1.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
ENV_FILE="${VPS_ENV_FILE:-.env.vps}"
DC=(docker compose -p rp-prod -f docker-compose.staging.yml -f docker-compose.vps.yml --env-file "$ENV_FILE")
cmd="${1:-help}"; shift || true
# shellcheck source=scripts/vps-preflight.sh
. "$(dirname "$0")/vps-preflight.sh" # port_in_use, ipv4_class (sourcing runs nothing)

die() { echo "vps-deploy: $*" >&2; exit 1; }
getv() { local v=""; [ -f "$ENV_FILE" ] && v="$(grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- | sed -e "s/^'//" -e "s/'\$//" -e 's/^"//' -e 's/"$//')" || true; printf '%s' "$v"; }
rnd() { openssl rand -base64 "${1:-32}" | tr -d '\n=+/' | cut -c1-"${2:-40}"; }
b64key() { openssl rand -base64 32 | tr -d '\n'; }
add() { [ -n "$(getv "$1")" ] && return 0; dropv "$1"; printf "%s='%s'\n" "$1" "$2" >> "$ENV_FILE"; echo "  generated $1"; }
dropv() { { grep -vE "^$1=" "$ENV_FILE" 2>/dev/null || true; } > "$ENV_FILE.tmp"; mv "$ENV_FILE.tmp" "$ENV_FILE"; chmod 600 "$ENV_FILE"; }
setv() { dropv "$1"; printf "%s='%s'\n" "$1" "$2" >> "$ENV_FILE"; chmod 600 "$ENV_FILE"; }
need_docker() {
  command -v docker >/dev/null || die "docker not found. Install it: curl -fsSL https://get.docker.com | sh"
  docker compose version >/dev/null 2>&1 || die "docker compose v2 not found"
  docker info >/dev/null 2>&1 || die "cannot reach the Docker daemon (run as root or a user in the docker group)"
  local v; v="$(docker compose version --short 2>/dev/null | sed 's/^v//')"
  local major="${v%%.*}" rest="${v#*.}"; local minor="${rest%%.*}"
  { [ "${major:-0}" -gt 2 ] || { [ "${major:-0}" -eq 2 ] && [ "${minor:-0}" -ge 24 ]; }; } || die "docker compose $v is too old (need >= 2.24): apt-get install -y docker-compose-plugin"
}
[ -f "$ENV_FILE" ] || [ "$cmd" = setup ] || [ "$cmd" = help ] || die "$ENV_FILE not found: run scripts/vps-deploy.sh setup first"

# Generate every internal secret that is still missing (never overwrites, never prints values).
gen_secrets() {
  for n in MYSQL_ROOT_PASSWORD MYSQL_APP_PASSWORD REDIS_DEFAULT_PASSWORD REDIS_VERIF_EGRESS_PASSWORD MINIO_ROOT_PASSWORD RP_CORE_SECRET RP_MEDIA_SECRET RP_WEB_SECRET \
           S3_LEDGER_SECRET_ACCESS_KEY S3_LEDGER_READ_SECRET_ACCESS_KEY S3_AUDIT_ARCHIVE_SECRET_ACCESS_KEY; do add "$n" "$(rnd 48 40)"; done
  add MINIO_ROOT_USER rpminioroot
  for p in RP_CORE_KEY:rpcore RP_MEDIA_KEY:rpmedia RP_WEB_KEY:rpweb S3_LEDGER_ACCESS_KEY_ID:rpledgerw S3_LEDGER_READ_ACCESS_KEY_ID:rpledgerr S3_AUDIT_ARCHIVE_ACCESS_KEY_ID:rpauditw; do add "${p%%:*}" "${p##*:}"; done
  add IP_HASH_KEY "$(rnd 48 48)"; add AUTH_SECRET "$(b64key)"
  add TOTP_ENC_ACTIVE_KEY_ID p1; add TOTP_ENC_KEYS "{\"p1\":\"$(b64key)\"}"
  add RECOVERY_CODE_ACTIVE_KEY_ID p1; add RECOVERY_CODE_PEPPERS "{\"p1\":\"$(b64key)\"}"
  add ORDER_REF_HMAC_KEYS "1:$(b64key)" # purchase-proof order numbers are stored only as this keyed hash
  add LEDGER_RETENTION_DAYS 365
  # The base compose file requires DEMO_PASSWORD even though the demo seed is disabled here (compose interpolates every file before merging).
  add DEMO_PASSWORD "$(rnd 48 24)"
  add WEB_PORT 3000; add MINIO_PORT 9000
}

public_ip() { curl -4 -fsS --max-time 8 https://api.ipify.org 2>/dev/null || curl -4 -fsS --max-time 8 https://ifconfig.me 2>/dev/null || true; }

check_config() {
  local fails=0 d mod
  d="$(getv DOMAIN)"; mod="$(getv MODERATION_PROVIDER)"
  [[ "$d" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || { echo "  DOMAIN is missing or not a plain domain name (e.g. example.com, no https://)" >&2; fails=$((fails+1)); }
  case "$mod" in anthropic|gemini) ;; *) echo "  MODERATION_PROVIDER must be gemini or anthropic" >&2; fails=$((fails+1)) ;; esac
  [ -n "$(getv MODERATION_API_KEY)" ] || { echo "  MODERATION_API_KEY is empty" >&2; fails=$((fails+1)); }
  [[ "$(getv SMTP_URL)" =~ ^smtps?:// ]] || { echo "  SMTP_URL is empty or not smtp://... / smtps://..." >&2; fails=$((fails+1)); }
  [[ "$(getv MAIL_FROM)" =~ ^[^@[:space:]]+@[^@[:space:]]+$ ]] || { echo "  MAIL_FROM is not an email address" >&2; fails=$((fails+1)); }
  if [ "$(getv MEDIA_PUBLIC_STORE)" = cloudinary ]; then
    for n in CLOUDINARY_CLOUD_NAME CLOUDINARY_API_KEY CLOUDINARY_API_SECRET; do [ -n "$(getv "$n")" ] || { echo "  MEDIA_PUBLIC_STORE=cloudinary needs $n" >&2; fails=$((fails+1)); }; done
  fi
  [ "$fails" -eq 0 ] || die "$fails setting(s) in $ENV_FILE need fixing (nano $ENV_FILE), nothing was changed"
}

check_host() {
  local fails=0 kb d ip ip_app ip_s3 running
  kb="$(awk '/^MemTotal:/{print $2}' /proc/meminfo 2>/dev/null || echo 0)"
  [ "${kb:-0}" -ge 3670016 ] || { echo "  less than 4 GB RAM" >&2; fails=$((fails+1)); }
  if [ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo 1)" = 0 ] || [ "$(cat /proc/sys/user/max_user_namespaces 2>/dev/null || echo 1)" = 0 ]; then
    echo "  unprivileged user namespaces are off (media sandbox). Fix: sysctl -w kernel.unprivileged_userns_clone=1 user.max_user_namespaces=15000" >&2; fails=$((fails+1))
  fi
  running="$(docker ps -q --filter label=com.docker.compose.project=rp-prod 2>/dev/null || true)"
  if [ -z "$running" ]; then
    for p in 80 443; do port_in_use "$p" && { echo "  port $p is used by another program (stop it: e.g. systemctl disable --now apache2 nginx)" >&2; fails=$((fails+1)); }; done
  fi
  if [ "${SKIP_DNS_CHECK:-0}" != 1 ]; then
    d="$(getv DOMAIN)"; ip="$(public_ip)"
    ip_app="$(getent ahostsv4 "$d" 2>/dev/null | awk 'NR==1{print $1}')"; ip_s3="$(getent ahostsv4 "s3.$d" 2>/dev/null | awk 'NR==1{print $1}')"
    if [ -z "$ip" ]; then echo "  could not detect this server's public IP (set SKIP_DNS_CHECK=1 to skip the DNS check)" >&2; fails=$((fails+1))
    else
      [ "$ip_app" = "$ip" ] || { echo "  DNS: $d points to '${ip_app:-nothing}', expected this server ($ip). Add an A record for $d -> $ip" >&2; fails=$((fails+1)); }
      [ "$ip_s3" = "$ip" ] || { echo "  DNS: s3.$d points to '${ip_s3:-nothing}', expected this server ($ip). Add an A record for s3.$d -> $ip" >&2; fails=$((fails+1)); }
    fi
  fi
  [ "$fails" -eq 0 ] || die "$fails host check(s) failed (see above), nothing was changed"
}

load_apparmor() { # worker-core / worker-media security_opt names this profile (bwrap sandbox needs userns on Ubuntu 23.10+)
  [ -d /sys/kernel/security/apparmor ] || return 0
  local s=(); [ "$(id -u)" = 0 ] || s=(sudo)
  "${s[@]}" install -m 644 infra/apparmor/rp-worker-media /etc/apparmor.d/rp-worker-media && "${s[@]}" apparmor_parser -r /etc/apparmor.d/rp-worker-media \
    || die "could not load AppArmor profile infra/apparmor/rp-worker-media"
}

derive_endpoints() { # everything public is derived from DOMAIN so the app URL, upload endpoint, media URL and MinIO CORS always agree
  local d; d="$(getv DOMAIN)"
  setv APP_URL "https://$d"; setv TLS_APP_HOST "$d"; setv TLS_S3_HOST "s3.$d"
  setv S3_PUBLIC_ENDPOINT "https://s3.$d"; setv MEDIA_PUBLIC_BASE_URL "https://s3.$d/rp-public"
}

case "$cmd" in
  setup)
    command -v openssl >/dev/null || die "openssl not found (apt-get install -y openssl)"
    if [ ! -f "$ENV_FILE" ]; then
      cp .env.vps.example "$ENV_FILE"; chmod 600 "$ENV_FILE"; echo "created $ENV_FILE from .env.vps.example"
    fi
    gen_secrets
    echo
    echo "Next: open $ENV_FILE and fill DOMAIN, MODERATION_API_KEY, SMTP_URL, MAIL_FROM (and any optional keys):  nano $ENV_FILE"
    echo "Then point DNS A records for DOMAIN and s3.DOMAIN to this server, and run:  scripts/vps-deploy.sh deploy"
    ;;

  deploy)
    command -v openssl >/dev/null || die "openssl not found"
    need_docker
    if [ "${NO_PULL:-0}" != 1 ]; then
      branch="${DEPLOY_BRANCH:-main}"
      git diff --quiet && git diff --cached --quiet || die "the checkout has local changes; commit or discard them first (git status)"
      git fetch --quiet origin "$branch" && git checkout --quiet "$branch" && git pull --quiet --ff-only origin "$branch" || die "git pull of '$branch' failed"
      echo "code: $(git rev-parse --short HEAD) ($branch)"
    fi
    gen_secrets >/dev/null
    check_config
    check_host
    derive_endpoints
    load_apparmor
    "${DC[@]}" config -q || die "compose config is invalid (a required setting is missing)"
    echo "building and starting (first time: 10-20 minutes)..."
    "${DC[@]}" up -d --build --remove-orphans
    port="$(getv WEB_PORT)"
    for i in $(seq 1 180); do
      curl -fsS -o /dev/null "http://127.0.0.1:$port/api/health" 2>/dev/null && break
      for s in migrate minio-init; do
        cid="$("${DC[@]}" ps -a -q "$s" 2>/dev/null || true)"; [ -n "$cid" ] || continue
        st="$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' "$cid")"
        case "$st" in "exited 0"|running|created) ;; exited*) "${DC[@]}" logs --tail=40 "$s" >&2; die "$s failed ($st)" ;; esac
      done
      [ "$i" -lt 180 ] || { "${DC[@]}" ps >&2; die "web did not become healthy in 15 minutes (scripts/vps-deploy.sh logs web)"; }
      sleep 5
    done
    "${DC[@]}" ps --format 'table {{.Service}}\t{{.State}}\t{{.Health}}'
    docker image prune -f >/dev/null 2>&1 || true
    echo "live: $(getv APP_URL)   (first HTTPS certificate can take a minute)"
    ;;

  create-admin)
    need_docker
    # Non-interactive when ADMIN_EMAIL / ADMIN_PASSWORD are set in the environment (automation); otherwise asks.
    admin_email="${ADMIN_EMAIL:-}"; admin_pw="${ADMIN_PASSWORD:-}"
    [ -n "$admin_email" ] || read -rp "Admin email: " admin_email
    [ -n "$admin_pw" ] || { read -rsp "Admin password (min 12 characters, not shown): " admin_pw; echo; }
    [ "${#admin_pw}" -ge 12 ] || die "password must be at least 12 characters"
    ADMIN_EMAIL="$admin_email" ADMIN_PASSWORD="$admin_pw" "${DC[@]}" run --rm --no-deps -e ADMIN_EMAIL -e ADMIN_PASSWORD \
      --entrypoint /bin/sh migrate -c "pnpm --filter @rp/db exec tsx prisma/create-admin.ts" | grep -E "ADMIN_READY|required" || die "admin creation failed"
    unset admin_pw
    echo "Sign in at $(getv APP_URL)/login. Admins must set up 2FA on first sign-in (authenticator app); save the recovery codes."
    ;;

  backup)
    need_docker
    dir="$(getv BACKUP_DIR)"; dir="${dir:-/var/backups/review-platform}"; keep="$(getv BACKUP_KEEP_DAYS)"; keep="${keep:-14}"
    mkdir -p "$dir"; chmod 700 "$dir"; ts="$(date -u +%Y%m%d-%H%M%S)"
    "${DC[@]}" exec -T mysql sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --no-tablespaces review_platform' | gzip > "$dir/db-$ts.sql.gz"
    docker run --rm -v rp-prod_minio-data:/data:ro -v "$dir:/backup" alpine:3.20 tar czf "/backup/media-$ts.tgz" -C /data .
    cp "$ENV_FILE" "$dir/env-$ts"; chmod 600 "$dir"/*
    find "$dir" -maxdepth 1 -type f \( -name 'db-*' -o -name 'media-*' -o -name 'env-*' \) -mtime +"$keep" -delete
    echo "backup written to $dir (db-$ts.sql.gz, media-$ts.tgz, env-$ts). Copy it off this server regularly."
    ;;

  status)  need_docker; "${DC[@]}" ps ;;
  logs)    need_docker; exec "${DC[@]}" logs --tail=200 -f "$@" ;;
  restart) need_docker; "${DC[@]}" restart "$@" ;;
  stop)    need_docker; "${DC[@]}" stop ;;
  help|*)  sed -n '2,12p' "$0" ;;
esac
