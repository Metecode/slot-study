#!/usr/bin/env bash
# Cloudflare'in yayımladığı IP aralıklarından host nginx'in gerçek IP
# ayarını üretir; --ufw ile 80/443 güvenlik duvarı kurallarını da eşitler.
#
# Kullanım (root):
#   cloudflare-ips.sh             nginx: /etc/nginx/conf.d/cloudflare-realip.conf
#   cloudflare-ips.sh --ufw       nginx + ufw (80,443/tcp yalnızca Cloudflare'den)
#   cloudflare-ips.sh --dry-run   hiçbir şeye dokunmaz, yapacağını yazar
#
# Kurulum ve cron: docs/ops/cloudflare-hardening.md.
#
# Güvenlik ilkesi: indirilen liste doğrulanmadan hiçbir şey değişmez.
# Boş, kısa ya da bozuk bir yanıt (Cloudflare kesintisi, araya giren bir
# hata sayfası) gerçek IP ayarını silseydi rate limit herkesi birkaç
# Cloudflare IP'sinde toplardı; ufw kurallarını silseydi site kapanırdı.
set -euo pipefail

V4_URL="https://www.cloudflare.com/ips-v4"
V6_URL="https://www.cloudflare.com/ips-v6"
NGINX_CONF="${NGINX_CONF:-/etc/nginx/conf.d/cloudflare-realip.conf}"
UFW_COMMENT="cloudflare"
UFW_PORTS="80,443"
# 2026 itibarıyla 15 v4, 7 v6 aralık var. Alt sınırlar bozuk yanıtı
# yakalamak için; Cloudflare aralık eklerse sorun değil.
MIN_V4=10
MIN_V6=5

DRY_RUN=0
WITH_UFW=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --ufw) WITH_UFW=1 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Bilinmeyen argüman: $arg" >&2; exit 2 ;;
  esac
done

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
die() { log "HATA: $*" >&2; exit 1; }

# Listeyi indirir; CR ve boş satırları atar (dosyanın sonunda satır sonu
# olmayabiliyor).
fetch() {
  curl -fsS --max-time 20 --retry 3 --retry-delay 2 "$1" | tr -d '\r' | sed '/^[[:space:]]*$/d'
}

# Her satır CIDR olmalı ve en az $3 satır olmalı.
validate() {
  local list="$1" pattern="$2" min="$3" name="$4" count bad
  count=$(printf '%s\n' "$list" | grep -c . || true)
  [ "$count" -ge "$min" ] || die "$name listesinde $count satır var, en az $min bekleniyordu."
  bad=$(printf '%s\n' "$list" | grep -Ev "$pattern" || true)
  [ -z "$bad" ] || die "$name listesinde CIDR olmayan satır: $(printf '%s' "$bad" | head -n 1)"
}

V4=$(fetch "$V4_URL") || die "$V4_URL indirilemedi."
V6=$(fetch "$V6_URL") || die "$V6_URL indirilemedi."
validate "$V4" '^([0-9]{1,3}\.){3}[0-9]{1,3}/[0-9]{1,2}$' "$MIN_V4" "IPv4"
validate "$V6" '^[0-9a-fA-F:]+/[0-9]{1,3}$' "$MIN_V6" "IPv6"
ALL=$(printf '%s\n%s\n' "$V4" "$V6")

# ---- nginx -----------------------------------------------------------

render_nginx() {
  echo "# cloudflare-ips.sh tarafından üretilir; elle düzenleme, bir sonraki"
  echo "# çalıştırmada üzerine yazılır. Kaynak: $V4_URL, $V6_URL"
  echo "#"
  echo "# Yalnızca bu aralıklardan gelen CF-Connecting-IP'ye güvenilir; başka"
  echo "# bir adresten gelen istekte başlık yok sayılır ve \$remote_addr bağlantının"
  echo "# kendisi kalır. Rate limit (\$binary_remote_addr) buna dayanıyor."
  printf '%s\n' "$ALL" | sed 's/^/set_real_ip_from /; s/$/;/'
  echo "real_ip_header CF-Connecting-IP;"
}

update_nginx() {
  local new backup=""
  new=$(mktemp)
  render_nginx > "$new"

  if [ "$DRY_RUN" -eq 1 ]; then
    log "[dry-run] $NGINX_CONF şu içerikle yazılırdı:"
    cat "$new"
    rm -f "$new"
    return
  fi

  if [ -f "$NGINX_CONF" ] && cmp -s "$new" "$NGINX_CONF"; then
    log "nginx: aralıklar değişmemiş, dokunulmadı."
    rm -f "$new"
    return
  fi

  # Yedek conf.d'nin dışında: nginx conf.d/*.conf'u okuyor, yedek orada
  # kalsaydı aynı yönergeler iki kez yüklenirdi.
  if [ -f "$NGINX_CONF" ]; then
    backup=$(mktemp)
    cp -p "$NGINX_CONF" "$backup"
  fi
  install -m 644 "$new" "$NGINX_CONF"
  rm -f "$new"

  if nginx -t 2>/dev/null; then
    systemctl reload nginx
    log "nginx: $NGINX_CONF güncellendi ve nginx yeniden yüklendi."
    rm -f "$backup"
  else
    if [ -n "$backup" ]; then
      install -m 644 "$backup" "$NGINX_CONF"
      rm -f "$backup"
    else
      rm -f "$NGINX_CONF"
    fi
    nginx -t || true
    die "nginx -t başarısız; önceki ayar geri yüklendi, nginx yeniden yüklenmedi."
  fi
}

# ---- ufw -------------------------------------------------------------

# "# cloudflare" yorumlu kuralların kaynak adresleri. ufw status'ta v6
# satırlarında "(v6)" sütunu fazladan geldiği için kaynak, "#"dan önceki
# alan olarak okunuyor.
current_ufw_sources() {
  ufw status | awk -v c="$UFW_COMMENT" '
    $NF == c && $(NF-1) == "#" { print $(NF-2) }' | sort -u
}

update_ufw() {
  local current desired to_add to_remove cidr
  command -v ufw >/dev/null || die "ufw bulunamadı."
  current=$(current_ufw_sources)
  desired=$(printf '%s\n' "$ALL" | sort -u)
  to_add=$(comm -13 <(printf '%s\n' "$current") <(printf '%s\n' "$desired") | sed '/^$/d')
  to_remove=$(comm -23 <(printf '%s\n' "$current") <(printf '%s\n' "$desired") | sed '/^$/d')

  if [ -z "$to_add" ] && [ -z "$to_remove" ]; then
    log "ufw: Cloudflare kuralları güncel."
    return
  fi

  # Önce ekle, sonra sil: arada Cloudflare trafiğinin kapalı kaldığı an olmasın.
  for cidr in $to_add; do
    if [ "$DRY_RUN" -eq 1 ]; then
      log "[dry-run] ufw allow proto tcp from $cidr to any port $UFW_PORTS"
    else
      ufw allow proto tcp from "$cidr" to any port "$UFW_PORTS" comment "$UFW_COMMENT" >/dev/null
      log "ufw: eklendi $cidr"
    fi
  done
  for cidr in $to_remove; do
    if [ "$DRY_RUN" -eq 1 ]; then
      log "[dry-run] ufw delete allow proto tcp from $cidr to any port $UFW_PORTS"
    else
      ufw delete allow proto tcp from "$cidr" to any port "$UFW_PORTS" >/dev/null
      log "ufw: silindi $cidr (artık Cloudflare listesinde yok)"
    fi
  done
}

update_nginx
if [ "$WITH_UFW" -eq 1 ]; then
  update_ufw
fi
