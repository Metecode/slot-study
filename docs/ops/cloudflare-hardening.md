# Cloudflare arkasında VPS sertleştirme

Sunucu: Netcup VPS, `89.58.42.101`, Debian 13. `slot.meteucar.com` Cloudflare
proxy'sinin (turuncu bulut) arkasında, SSL modu **Full (strict)**.

Bu runbook'taki komutları sunucuda elle sen çalıştırırsın. Repo yalnızca
dosyaları ve sırayı tutar. Her adımda üç bölüm var: **Uygula**, **Doğrula**,
**Geri al**. Bir adımın doğrulaması geçmeden sonrakine geçme.

| # | Adım | Nerede |
|---|---|---|
| 0 | Hazırlık ve yedek | sunucu |
| 1 | artibiryorum'u kapat | sunucu |
| 2 | nginx gerçek IP (Cloudflare) | sunucu |
| 3 | Cloudflare Origin CA sertifikası, Let's Encrypt'i kaldır | Cloudflare paneli + sunucu |
| 4 | nginx rate limit, gövde sınırı, zaman aşımları | sunucu |
| 5 | Docker kaynak sınırları, Hikari havuzu | PR → CI deploy |
| 6 | Firewall: 80/443 yalnızca Cloudflare'e | sunucu |
| 7 | SSH: anahtarla giriş, parola kapalı, fail2ban | yerel + sunucu |

Sıranın nedenleri:

- 2, 4'ten önce gelir. Gerçek IP ayarı olmadan bütün ziyaretçiler birkaç
  Cloudflare IP'sinden geliyor görünür ve rate limit onları birlikte keser.
- 1 ve 3, 6'dan önce gelir. Firewall Cloudflare'e kapalı her şeyi keser:
  proxy'siz bir siteyi ve doğrudan bağlantı isteyen sertifika yenilemelerini.
- 7 en sondadır. Kilitlenme riski olan tek adım bu.

## Genel kurallar

- **Bir root oturumu baştan sona açık kalsın.** ufw ve sshd'yi yeniden
  yüklemek açık bağlantıları koparmaz. Bir şey ters giderse geri alma
  komutlarını o oturumdan çalıştırırsın. Her testi **yeni bir pencereden** yap.
- **Acil durum yolu: Netcup SCP konsolu.** https://www.servercontrolpanel.de
  → sunucu → Screen (VNC konsolu). Bu SSH değil, yerel konsol girişi:
  firewall ya da sshd ayarı bozuk olsa da root parolasıyla girilir. Adım
  0'da bir kez giriş yapıp çalıştığını gör. Root parolasını silme ve
  kilitleme (`passwd -l root` yok): konsol ona dayanıyor.
- Komut bloklarının başında **Sunucuda** ya da **Yerelde** yazar. Yerel
  komutlar Windows'ta **Git Bash** içindir; PowerShell'e özel olanlar ayrıca
  belirtilmiştir.

---

## Adım 0 — Hazırlık ve yedek

### Uygula

**Yerelde** (repo kökünden): dosyaları sunucuya kopyala.

```sh
scp -r deploy/host root@89.58.42.101:/root/hardening
```

**Sunucuda:** yedek al. Yedek klasörünün yolu `LATEST` dosyasına yazılır.
Sonraki adımlar yeni bir kabukta da `BK`'yi buradan okur.

```sh
BK=/root/hardening-backup/$(date +%Y%m%d-%H%M)
mkdir -p "$BK" && chmod 700 /root/hardening-backup "$BK"
echo "$BK" > /root/hardening-backup/LATEST

tar -czf "$BK/etc-nginx.tgz"       -C / etc/nginx
tar -czf "$BK/etc-letsencrypt.tgz" -C / etc/letsencrypt
tar -czf "$BK/etc-ssh.tgz"         -C / etc/ssh
cp -a /etc/ufw "$BK/etc-ufw"
ufw status numbered > "$BK/ufw-status.txt"
ls -l "$BK"
```

**Sunucuda:** ön kontroller.

```sh
free -h; nproc                       # 3.8 GB, 2 vCPU beklenir
nginx -v                             # 1.22+ (Debian 13: 1.26)
ls -l /etc/nginx/sites-enabled/      # slot ve artibiryorum; symlink mi düz dosya mı?
grep -n 'error_log' /etc/nginx/nginx.conf
#   "error_log /var/log/nginx/error.log;" (seviyesiz) beklenir. Seviye warn,
#   notice, info ya da debug ise adım 4'teki /api/events ayarı IP'yi
#   error.log'a yazdırır; önce bunu konuş.
systemctl is-active cron || echo "cron yok: apt install -y cron"
which curl
# Let's Encrypt sertifikasının bitiş tarihi. Adım 3'ün geri alması yalnızca
# bu tarihe kadar geçerli; bir yere not et.
openssl x509 -noout -enddate -in /etc/letsencrypt/live/slot.meteucar.com/cert.pem
```

Netcup SCP konsoluna bir kez giriş yapıp çalıştığını doğrula (yukarıda).

### Doğrula

`ls -l "$BK"` dört dosya ve bir klasör gösterir, hiçbiri boş değil.

### Geri al

Bu adım hiçbir şeyi değiştirmez.

---

## Adım 1 — artibiryorum'u kapat

Site kullanılmıyor. nginx bloğu devre dışı kalır, sertifikası silinir.
Firewall adımından önce yapılır: o adımdan sonra site zaten erişilemezdi
ve sertifika yenilemesi her seferinde hata verirdi.

### Uygula

**Sunucuda:** önce gerçekten ölü olduğunu gör.

```sh
ss -ltnp | grep ':3000' || echo "3000'de dinleyen yok"
curl -sS -m 5 -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/ || true   # 000 beklenir
docker ps -a --format '{{.Names}}' | grep -i arti || echo "artibiryorum konteyneri yok"
```

Bir şey dinliyorsa dur ve önce onun ne olduğunu çöz.

```sh
BK=$(cat /root/hardening-backup/LATEST)
if [ -L /etc/nginx/sites-enabled/artibiryorum ]; then
  rm /etc/nginx/sites-enabled/artibiryorum
else
  # Düz dosyaysa silinmez, yedeğe taşınır (sites-available'da kopyası olmayabilir).
  mv /etc/nginx/sites-enabled/artibiryorum "$BK/artibiryorum.site"
fi
nginx -t && systemctl reload nginx

certbot delete --cert-name artibiryorum.com
```

### Doğrula

```sh
nginx -T 2>/dev/null | grep -n 'server_name'     # yalnızca slot.meteucar.com
certbot certificates                             # artibiryorum.com yok
curl -sS -o /dev/null -w '%{http_code}\n' https://slot.meteucar.com/api/health   # 200
```

slot artık 80 ve 443'te tek (dolayısıyla varsayılan) sunucu. Bu beklenen
durum.

### Geri al

```sh
BK=$(cat /root/hardening-backup/LATEST)
# Symlink'ti ise:
ln -s /etc/nginx/sites-available/artibiryorum /etc/nginx/sites-enabled/artibiryorum
# Düz dosyaydıysa:
#   cp "$BK/artibiryorum.site" /etc/nginx/sites-enabled/artibiryorum
tar -xzf "$BK/etc-letsencrypt.tgz" -C / \
  etc/letsencrypt/live/artibiryorum.com \
  etc/letsencrypt/archive/artibiryorum.com \
  etc/letsencrypt/renewal/artibiryorum.com.conf
nginx -t && systemctl reload nginx
```

---

## Adım 2 — nginx gerçek IP

`deploy/host/cloudflare-ips.sh`, Cloudflare'in yayımladığı aralıklardan
`/etc/nginx/conf.d/cloudflare-realip.conf`'u üretir
(`set_real_ip_from` + `real_ip_header CF-Connecting-IP`). İndirilen liste
doğrulanmadan hiçbir şeye dokunmaz, `nginx -t` düşerse önceki dosyayı geri
yazar. `CF-Connecting-IP`'ye yalnızca Cloudflare aralıklarından gelince
güvenilir: başka yerden gelen biri başlığı sahteleyemez.

### Uygula

**Sunucuda:**

```sh
install -m 755 /root/hardening/cloudflare-ips.sh /usr/local/sbin/cloudflare-ips.sh
cloudflare-ips.sh --dry-run          # üretilecek dosyayı gör, 22 aralık
cloudflare-ips.sh                    # yazar, nginx -t, reload

# Haftalık güncelleme (pazartesi 04:17 UTC). Adım 6'ya kadar yalnızca nginx.
install -m 644 /root/hardening/cron/cloudflare-ips /etc/cron.d/cloudflare-ips
```

### Doğrula

**Yerelde:** tarayıcıda https://slot.meteucar.com/cdn-cgi/trace aç,
`ip=` satırını not et. Sonra siteyi yenile.

**Sunucuda:**

```sh
nginx -T 2>/dev/null | grep -c 'set_real_ip_from'   # 22
nginx -T 2>/dev/null | grep 'real_ip_header'        # CF-Connecting-IP
tail -n 5 /var/log/nginx/access.log
# Satır başındaki adres senin IP'n olmalı, 172.64.x / 104.x / 162.158.x
# gibi bir Cloudflare adresi değil.
```

### Geri al

```sh
rm /etc/nginx/conf.d/cloudflare-realip.conf /etc/cron.d/cloudflare-ips
nginx -t && systemctl reload nginx
```

Adım 4 kuruluysa önce onu geri al. Gerçek IP olmadan rate limit herkesi
birlikte keser.

---

## Adım 3 — Cloudflare Origin CA sertifikası

Let's Encrypt'ten Cloudflare Origin CA'ya geçiş. 80/443 yalnızca
Cloudflare'e açık olacak ve Full (strict) modunda Cloudflare'e origin'i
doğrulatmak yetiyor. Origin CA sertifikası 15 yıl geçerli. Cloudflare
arkasında bozulabilecek bir yenileme süreci kalmıyor.

**Bedeli:** Origin CA sertifikasına yalnızca Cloudflare güvenir.
`slot.meteucar.com` DNS kaydı "DNS only"ye (gri bulut) çevrilirse
ziyaretçiler sertifika hatası görür. Proxy'yi kapatmak gerekirse önce
geçerli bir sertifika (Let's Encrypt) geri gelmeli.

### Uygula

**Cloudflare panelinde:**

1. `meteucar.com` → **SSL/TLS** → **Overview**: modun **Full (strict)**
   olduğunu gör.
2. **SSL/TLS** → **Origin Server** → **Create Certificate**.
3. "Generate private key and CSR with Cloudflare". Anahtar tipi **ECC**
   (RSA 2048 de olur).
4. Hostnames: varsayılan `*.meteucar.com` ve `meteucar.com`'u sil, yalnızca
   `slot.meteucar.com` yaz. Bu anahtar yalnızca bu sunucuda duracak; başka
   alt alan adlarını kapsaması gerekmiyor.
5. Geçerlilik **15 yıl**. **Create**.
6. Format **PEM**. "Origin Certificate" ve "Private Key" kutularını
   sunucuya koyana kadar sayfayı kapatma. **Özel anahtar yalnızca bu ekranda
   gösterilir**, sonra panelden alınamaz.

**Sunucuda:** dosyaları bir editörle oluştur. Anahtar kabuk geçmişine
girmesin diye `echo` ile yazılmaz.

```sh
install -d -m 700 -o root -g root /etc/ssl/cloudflare
nano /etc/ssl/cloudflare/slot.meteucar.com.pem   # Origin Certificate'i yapıştır
nano /etc/ssl/cloudflare/slot.meteucar.com.key   # Private Key'i yapıştır
chown root:root /etc/ssl/cloudflare/slot.meteucar.com.*
chmod 600 /etc/ssl/cloudflare/slot.meteucar.com.*

# Sertifika ve anahtar eşleşiyor mu? İki özet aynı olmalı.
openssl x509 -noout -pubkey -in /etc/ssl/cloudflare/slot.meteucar.com.pem | sha256sum
openssl pkey -pubout -in /etc/ssl/cloudflare/slot.meteucar.com.key | sha256sum
openssl x509 -noout -issuer -enddate -ext subjectAltName \
  -in /etc/ssl/cloudflare/slot.meteucar.com.pem
#   issuer: ... CloudFlare Origin ...   SAN: DNS:slot.meteucar.com
```

nginx yalnızca sertifika satırlarında değişir. Rate limit ve geri kalanı
adım 4'te gelir. nginx ana süreci root olarak okuduğu için 600 izni yeterli.

```sh
SITE=$(readlink -f /etc/nginx/sites-enabled/slot); echo "$SITE"
sed -i \
  -e 's#/etc/letsencrypt/live/slot.meteucar.com/fullchain.pem#/etc/ssl/cloudflare/slot.meteucar.com.pem#' \
  -e 's#/etc/letsencrypt/live/slot.meteucar.com/privkey.pem#/etc/ssl/cloudflare/slot.meteucar.com.key#' \
  "$SITE"
grep -n 'ssl_certificate' "$SITE"     # iki satır da /etc/ssl/cloudflare/...
nginx -t && systemctl reload nginx
```

### Doğrula

**Sunucuda:** origin artık Origin CA sertifikasını sunuyor.

```sh
echo | openssl s_client -connect 127.0.0.1:443 -servername slot.meteucar.com 2>/dev/null \
  | openssl x509 -noout -issuer -enddate
#   issuer: ... CloudFlare Origin ...   notAfter: 15 yıl sonrası
```

**Yerelde:** Cloudflare origin sertifikasını Full (strict) ile doğruluyor.
Hata olsaydı 526 dönerdi.

```sh
curl -sS -o /dev/null -w '%{http_code}\n' https://slot.meteucar.com/api/health   # 200
curl -sS -o /dev/null -w '%{http_code}\n' https://slot.meteucar.com/             # 200
```

Tarayıcıda da siteyi aç ve GitHub ile giriş yap.

**Ancak bunlar geçtikten sonra** Let's Encrypt sertifikasını sil:

```sh
certbot delete --cert-name slot.meteucar.com
certbot certificates                  # "No certificates found."
```

certbot paketi kurulu kalır (geri alma için). Zamanlayıcısının
yenileyecek sertifikası kalmadığı için bir şey yapmaz.

### Geri al

Silmeden önceyse yalnızca site dosyasını geri yükle. Sildikten sonraysa
sertifikayı da geri yükle:

```sh
BK=$(cat /root/hardening-backup/LATEST)
SITE=$(readlink -f /etc/nginx/sites-enabled/slot)
tar -xzf "$BK/etc-nginx.tgz" -C / "${SITE#/}"
tar -xzf "$BK/etc-letsencrypt.tgz" -C / \
  etc/letsencrypt/live/slot.meteucar.com \
  etc/letsencrypt/archive/slot.meteucar.com \
  etc/letsencrypt/renewal/slot.meteucar.com.conf
nginx -t && systemctl reload nginx
```

Yedekteki Let's Encrypt sertifikası **yalnızca adım 0'da not ettiğin bitiş
tarihine kadar** işe yarar. O tarihten sonra yeni sertifika gerekir
(`certbot certonly --nginx -d slot.meteucar.com`). Firewall adımından
sonra bu yalnızca Cloudflare üzerinden doğrulanabilir; Cloudflare'in
`/.well-known/acme-challenge/` isteğini HTTPS'e yönlendirmediğinden emin ol.

---

## Adım 4 — Rate limit, gövde sınırı, zaman aşımları

Repo'daki `deploy/host/nginx/slot.conf` canlı site dosyasının yerine geçer.
`slot-limits.conf` http bağlamındaki zone'ları tanımlar.

| Zone | Yollar | Hız | Burst |
|---|---|---|---|
| `slot_api` | `/api/` (events ve progress dahil) | 10 r/s | 20 |
| `slot_session` | `/api/auth/refresh`, `/api/auth/logout` | 30 r/m | 30 |
| `slot_auth` | `/oauth2/`, `/login/` | 5 r/m | 10 |

Hepsi `nodelay`, sınırı aşan istek 429 alır.

- **Gövde sınırı:** genel 1 MB. `/api/progress` 4 MB, çünkü ilk girişteki
  merge bütün ilerlemeyi tek istekte gönderiyor. `/api/events` 64 KB.
- **Zaman aşımları:** proxy bağlantı 5 sn, okuma/yazma 30 sn, istemci
  başlık/gövde 10 sn, gönderim 15 sn. `keepalive_timeout` bilerek
  varsayılanda: Cloudflare origin bağlantılarını uzun tutuyor, erken kapatma
  520 hatası getirebilir.
- **`/api/events`:** ret satırı error.log'a IP yazmasın diye
  `limit_req_log_level warn` kullanılıyor.

### Uygula

**Önkoşul (sunucuda):** adım 2 ve 3 kurulu.

```sh
nginx -T 2>/dev/null | grep -q 'real_ip_header CF-Connecting-IP' && echo "gerçek IP tamam"
ls /etc/ssl/cloudflare/slot.meteucar.com.pem /etc/ssl/cloudflare/slot.meteucar.com.key
```

**Sunucuda:** canlı dosyayla repodakini karşılaştır. Farklar yalnızca
rate limit, zaman aşımı, ssl_session ve certbot satırları olmalı.
Repodakinde olmayan bir location ya da başlık görürsen dur. Önce repoya
işlenmeli, yoksa kaybolur.

```sh
SITE=$(readlink -f /etc/nginx/sites-enabled/slot)
diff -u "$SITE" /root/hardening/nginx/slot.conf | less
```

```sh
BK=$(cat /root/hardening-backup/LATEST)
cp -p "$SITE" "$BK/slot.after-step3"           # bu adımın geri alma noktası
install -m 644 /root/hardening/nginx/slot-limits.conf /etc/nginx/conf.d/slot-limits.conf
install -m 644 /root/hardening/nginx/slot.conf "$SITE"
nginx -t && systemctl reload nginx
```

### Doğrula

**Yerelde (Git Bash).** İstekler paralel gider: sırayla atılan curl
saniyede 10'u geçmeyebilir. Testler senin IP'ni bir süre kısar. Session
testinden sonra ~1 dakika, auth testinden sonra ~2 dakika tarayıcıda giriş
yapma; refresh 429 alırsa uygulama seni misafir gösterir.

```sh
URL=https://slot.meteucar.com

# Genel API: çoğu 200, bir kısmı 429.
seq 60 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' $URL/api/health | sort | uniq -c

# Session: ~31 adet 401 (cookie yok), gerisi 429.
seq 45 | xargs -P 10 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST $URL/api/auth/refresh | sort | uniq -c

# Auth: ~11 adet 302 (GitHub'a yönlendirme), gerisi 429.
seq 15 | xargs -P 5 -I{} curl -s -o /dev/null -w '%{http_code}\n' $URL/oauth2/authorization/github | sort | uniq -c

# Ölçüm: 400 (boş batch) ve 429.
seq 60 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H 'Content-Type: application/json' -d '{}' $URL/api/events | sort | uniq -c

# Gövde sınırı: /api/progress 2 MB'ı kabul eder (token yok, 401),
# başka bir uç 413 verir.
head -c 2000000 /dev/zero | curl -s -o /dev/null -w '%{http_code}\n' -X PUT \
  -H 'Content-Type: application/json' --data-binary @- $URL/api/progress    # 401
head -c 2000000 /dev/zero | curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H 'Content-Type: application/json' --data-binary @- $URL/api/me         # 413
```

**Sunucuda:**

```sh
grep 'limiting requests' /var/log/nginx/error.log | tail -n 3   # api/refresh/oauth2 satırları
grep 'limiting requests' /var/log/nginx/error.log | grep -c '/api/events'   # 0
tail -n 500 /var/log/nginx/access.log | grep -c '/api/events'  # 0 (access_log off)
```

Uygulamayı uçtan uca dene: siteyi aç, GitHub ile giriş yap, bir soru
cevapla, sekmeyi arka plana al (senkron gider), üst çubukta
"Senkronlanamadı" görünmemeli.

### Geri al

Sıra önemli. Önce site dosyası geri gelir: zone'lar silinip site dosyası
onları kullanmaya devam ederse `nginx -t` düşer.

```sh
BK=$(cat /root/hardening-backup/LATEST)
SITE=$(readlink -f /etc/nginx/sites-enabled/slot)
install -m 644 "$BK/slot.after-step3" "$SITE"
rm /etc/nginx/conf.d/slot-limits.conf
nginx -t && systemctl reload nginx
```

Sınırları ayarlamak için `/etc/nginx/conf.d/slot-limits.conf`'ta hızı,
site dosyasında burst'ü değiştir. Aynı değişikliği repodaki
`deploy/host/nginx/`'e de işle.

---

## Adım 5 — Docker kaynak sınırları ve Hikari

Sunucuda elle bir şey yapılmaz. `docker-compose.prod.yml` ve
`application.yml` değişiklikleri PR `main`'e birleşince Deploy
workflow'uyla kurulur.

| Servis | mem_limit | cpus | pids_limit |
|---|---|---|---|
| backend | 1g (imajda `-Xmx512m`; 768m'nin altına inmemeli) | 1.5 | 512 |
| postgres | 512m | 1.0 | 200 |
| frontend | 128m | 0.5 | 100 |

- Hikari `maximum-pool-size: 5` (varsayılan 10).
- Postgres portu zaten yayınlanmıyor, bu değişmedi. Backend ve frontend
  yalnızca `127.0.0.1`'e bağlı. Docker'ın iptables kuralları ufw'yi atlar,
  ama yalnızca `0.0.0.0`'a yayınlanan portlar için. Compose dosyasında port
  satırı değişirse bunu hatırla.
- Sınır değiştiği için deploy üç konteyneri de yeniden oluşturur. Birkaç
  saniyelik kesinti olur, sakin bir saatte birleştir. Postgres
  `postgres:16-alpine`'ın güncel imajıyla açılabilir (aynı ana sürüm, veri
  uyumlu).

### Doğrula

**Sunucuda:** `docker compose` burada kullanılmaz: compose dosyası image
etiketinde `${IMAGE_TAG:?}` istiyor ve `ps`/`exec` bile etiketsiz
çalışmıyor. Konteynerler adlarıyla çağrılır; compose projesi `/opt/mulakat`
klasöründen adını aldığı için adlar `mulakat-<servis>-1`.

```sh
C="mulakat-backend-1 mulakat-postgres-1 mulakat-frontend-1"
docker ps --filter name=mulakat- --format '{{.Names}}\t{{.Status}}'   # üçü de (healthy)
docker inspect -f '{{.Name}} mem={{.HostConfig.Memory}} cpus={{.HostConfig.NanoCpus}} pids={{.HostConfig.PidsLimit}}' $C
#   backend mem=1073741824 cpus=1500000000, postgres 536870912 / 1000000000, frontend 134217728 / 500000000
docker stats --no-stream $C                          # MEM USAGE / LIMIT sütunu

# Backend'in Postgres bağlantı sayısı: en fazla 5.
docker exec mulakat-postgres-1 sh -c \
  'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select count(*) from pg_stat_activity where usename = current_user and pid <> pg_backend_pid()"'

# Dışarıya açık port yok: yalnızca 127.0.0.1:8081/8082, 5432 hiç yok.
ss -ltnp | grep -E ':(5432|8081|8082)\b'
docker port mulakat-postgres-1 || true               # boş
```

**Yerelde (PowerShell):** iki satır da `TcpTestSucceeded : False` vermeli.

```powershell
Test-NetConnection 89.58.42.101 -Port 5432
Test-NetConnection 89.58.42.101 -Port 8082
```

Birkaç gün sonra OOM kontrolü. `true` ya da artan yeniden başlatma
sayısı, sınırın dar kaldığını gösterir.

```sh
docker inspect -f '{{.Name}} oom={{.State.OOMKilled}} restarts={{.RestartCount}}' \
  mulakat-backend-1 mulakat-postgres-1 mulakat-frontend-1
```

### Geri al

[docs/deploy.md](../deploy.md) → "Geri alma", Yöntem 1: önceki SHA'nın
Deploy çalıştırmasında yalnızca "Sunucuya kur" job'ını yeniden çalıştır.
O commit'in compose dosyası (sınırsız) ve imajı birlikte gelir. Kalıcı
çözüm: commit'leri `git revert` ile geri alıp push et.

---

## Adım 6 — Firewall: 80/443 yalnızca Cloudflare'e

Hedef: 22 herkese açık kalır, 80/443 yalnızca Cloudflare aralıklarına açık
olur. Doğrudan IP'ye gelen istek (Cloudflare'i atlayan tarama, origin'e
doğrudan saldırı) bağlantı bile kuramaz.

Kilitlenme riski düşük: bu adım 22'ye dokunmuyor ve `ufw` yeniden
yüklemesi açık SSH oturumunu koparmıyor. Sıra yine de önemli: **önce
Cloudflare kuralları eklenir ve doğrulanır, genel 80/443 kuralları ancak
ondan sonra silinir.** Ters sırada site aradaki süre boyunca kapalı kalır.

### Uygula

**Önkoşul (sunucuda):** adım 1 (artibiryorum kapalı) ve adım 3 (Let's
Encrypt kaldırıldı) tamam. Root oturumun açık.

```sh
nginx -T 2>/dev/null | grep -n 'server_name'   # yalnızca slot.meteucar.com
certbot certificates                           # "No certificates found."
ufw status verbose                             # 22/tcp ALLOW IN Anywhere (v4 ve v6)
```

**Yerelde:** temel durum. Bu adımdan önce doğrudan IP'ye bağlantı kuruluyor:

```sh
curl -sk -m 5 -o /dev/null -w '%{http_code}\n' https://89.58.42.101/   # bir HTTP kodu döner
```

**Sunucuda:**

```sh
# 1) Cloudflare aralıklarına 80,443 izni ("cloudflare" yorumlu, 22 kural).
cloudflare-ips.sh --ufw --dry-run
cloudflare-ips.sh --ufw
ufw status | grep -c '# cloudflare'            # 22
```

**Yerelde:** site hâlâ çalışıyor:

```sh
curl -sS -o /dev/null -w '%{http_code}\n' https://slot.meteucar.com/api/health   # 200
```

**Sunucuda:**

```sh
# 2) Herkese açık 80/443 kurallarını sil (v4 ve v6 birlikte silinir).
ufw delete allow 80/tcp
ufw delete allow 443/tcp
ufw status verbose

# 3) Haftalık cron ufw'yi de eşitlesin: Cloudflare yeni aralık eklerse o
#    aralıktan gelen trafik kesilmesin.
sed -i 's#cloudflare-ips.sh >>#cloudflare-ips.sh --ufw >>#' /etc/cron.d/cloudflare-ips
grep 'cloudflare-ips.sh' /etc/cron.d/cloudflare-ips
```

### Doğrula

**Yerelde:**

```sh
curl -sS -o /dev/null -w '%{http_code}\n' https://slot.meteucar.com/api/health   # 200
curl -sS -o /dev/null -w '%{http_code}\n' http://slot.meteucar.com/              # 301
curl -sk -m 5 https://89.58.42.101/; echo "çıkış=$?"   # zaman aşımı (çıkış 28)
curl -s  -m 5 http://89.58.42.101/;  echo "çıkış=$?"   # zaman aşımı (çıkış 28)
```

**Yeni bir pencerede** SSH ile bağlan: giriş hâlâ çalışıyor olmalı.

**Sunucuda:**

```sh
ufw status verbose
#   22/tcp ALLOW IN Anywhere (v4+v6)
#   80,443/tcp ALLOW IN <Cloudflare aralığı>  # cloudflare   (22 satır)
#   "80/tcp ALLOW IN Anywhere" ya da "443/tcp ALLOW IN Anywhere" YOK
```

GitHub Actions deploy'u SSH (22) ile bağlanıyor ve sağlık kontrolünü
Cloudflare üzerinden yapıyor; ikisi de etkilenmez. Bir sonraki deploy'un
yeşil geçtiğini gör.

### Geri al

Sunucuda, açık oturumdan. 80/443 anında herkese açılır:

```sh
ufw allow 80/tcp
ufw allow 443/tcp
sed -i 's#cloudflare-ips.sh --ufw >>#cloudflare-ips.sh >>#' /etc/cron.d/cloudflare-ips
```

"cloudflare" yorumlu kurallar zararsızdır, kalabilir. Tamamen eski haline
dönmek için `$BK/etc-ufw`'yi `/etc/ufw`'ye geri kopyalayıp `ufw reload`.

SSH oturumu kalmadıysa Netcup SCP konsolundan aynı komutlar çalıştırılır.

---

## Adım 7 — SSH: anahtarla giriş, parola kapalı, fail2ban

Bugün root parolayla giriyor. Sıra şöyle:

1. Anahtarı kur.
2. Anahtarla girişi **yeni bir pencereden** test et.
3. Parolayı kapat.
4. **Yeni bir pencereden** tekrar test et.
5. Eski oturumu ancak bundan sonra kapat.

> ⚠️ **Bu adım boyunca mevcut root oturumunu kapatma.** sshd'yi yeniden
> yüklemek açık oturumları koparmaz. Yeni ayar seni dışarıda bırakırsa geri
> alma komutunu o oturumdan çalıştırırsın. Her test **ayrı, yeni bir
> pencereden** yapılır, açık oturumdan değil.

### 7a — Yerelde anahtar üret ve sunucuya ekle

**Yerelde (PowerShell):** anahtar zaten varsa (`~\.ssh\id_ed25519`)
`ssh-keygen` üzerine yazmak isteyip istemediğini sorar. `n` de ve var
olanı kullan. Anahtara bir parola (passphrase) koy.

```powershell
ssh-keygen -t ed25519 -C "slot-vps"
# Windows'ta ssh-copy-id yok; ortak anahtar SSH üzerinden eklenir
# (son kez root parolası sorulur):
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@89.58.42.101 "umask 077; mkdir -p ~/.ssh; cat >> ~/.ssh/authorized_keys"
```

### 7b — YENİ bir pencereden anahtarla girişi test et

**Yerelde, yeni bir PowerShell penceresinde:** parola yöntemi kapalıyken
bağlan. Yalnızca anahtar parolası sorulmalı (root parolası değil).

```powershell
ssh -o PreferredAuthentications=publickey -o PasswordAuthentication=no root@89.58.42.101 "echo anahtar-tamam; whoami"
#   anahtar-tamam
#   root
```

"Permission denied" görürsen **devam etme**. 7a'yı tekrarla ve
sunucuda `ls -la ~/.ssh` (700) ile `~/.ssh/authorized_keys` (600)
izinlerine bak.

**Sunucuda:** parolayla giren başka bir kullanıcı var mı? Deploy
kullanıcısı zaten anahtarla giriyor (GitHub Actions). Kabuğu olan herkesin
`authorized_keys`'i olmalı; yoksa parola kapanınca o kullanıcı da giremez.

```sh
awk -F: '$7 ~ /sh$/ {print $1, $6}' /etc/passwd      # nologin/false olanlar giremez zaten
# Her biri için:
ls -l /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys
```

### 7c — Parolayı kapat

**Sunucuda:**

```sh
# sshd_config.d en başta include ediliyor mu? (Debian 13'te evet.)
grep -n '^Include' /etc/ssh/sshd_config
# Aynı ayarları başka yerde yazan dosyalar. 00- önekli dosyamız ilk
# okunduğu için kazanır, ama neyin ezildiğini gör.
grep -rniE '^\s*(passwordauthentication|permitrootlogin|kbdinteractiveauthentication)' \
  /etc/ssh/sshd_config /etc/ssh/sshd_config.d/

install -m 644 /root/hardening/ssh/00-hardening.conf /etc/ssh/sshd_config.d/00-hardening.conf
sshd -t && echo "sözdizimi tamam"
sshd -T | grep -Ei '^(passwordauthentication|permitrootlogin|kbdinteractiveauthentication|pubkeyauthentication) '
#   passwordauthentication no
#   permitrootlogin without-password    (prohibit-password'ün eski adı, aynı şey)
#   kbdinteractiveauthentication no
#   pubkeyauthentication yes
systemctl reload ssh
```

### 7d — YENİ bir pencereden tekrar test et

**Yerelde, yine yeni bir pencerede:**

```powershell
# Anahtarla giriş çalışıyor:
ssh root@89.58.42.101 "echo anahtar-tamam"
# Parola artık reddediliyor; "Permission denied (publickey)." beklenir:
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password root@89.58.42.101
```

İkisi de beklendiği gibiyse eski oturumu kapatabilirsin. Deploy
kullanıcısının girişini bir sonraki deploy doğrular, ya da Actions → Deploy
→ "Sunucuya kur" job'ını yeniden çalıştır.

### 7e — fail2ban

**Sunucuda:** iki dosya kurulur: jail (`slot-sshd.conf`) ve filtre
düzeltmesi (`sshd.local`). Filtre düzeltmesi isteğe bağlı değil: Debian
13'teki OpenSSH 10 başarısız girişleri `sshd-session` süreci adıyla
yazıyor, birimin adı da `ssh.service`. Paketteki filtre ikisini de
tanımıyor; düzeltme olmadan journal dolu olduğu halde "Total failed"
sıfırda kalır ve fail2ban hiçbir şeyi engellemez.

```sh
apt update && apt install -y fail2ban python3-systemd
install -m 644 /root/hardening/fail2ban/slot-sshd.conf /etc/fail2ban/jail.d/slot-sshd.conf
install -m 644 /root/hardening/fail2ban/sshd.local /etc/fail2ban/filter.d/sshd.local
fail2ban-client -t && echo "yapılandırma tamam"
systemctl enable fail2ban
systemctl restart fail2ban
```

### Doğrula

```sh
fail2ban-client status sshd
# Port 22 internette sürekli taranıyor; journal'da başarısız denemeler zaten var:
journalctl -u ssh --since '-1h' | grep -cE 'Failed|Invalid user|Connection closed by authenticating'
# Filtre bu satırları yakalıyor mu? "Lines: ... matched" sıfırdan büyük olmalı:
fail2ban-regex systemd-journal sshd | grep -E '^Lines|Failregex'
```

Birkaç dakika sonra `fail2ban-client status sshd`'de "Total failed" ve
genelde "Currently banned" sıfırdan büyük olur.

Journal'da deneme olduğu halde eşleşme 0 ise filtre düzeltmesi
okunmuyordur: `ls -l /etc/fail2ban/filter.d/sshd.local` ile dosyanın
yerinde olduğuna bak, `systemctl restart fail2ban` ve doğrulamayı tekrarla.

### Geri al

**sshd (açık oturumdan):**

```sh
rm /etc/ssh/sshd_config.d/00-hardening.conf
sshd -t && systemctl reload ssh
```

**Dışarıda kaldıysan:** Netcup SCP → sunucu → Screen. Konsolda root
parolasıyla gir ve yukarıdaki iki komutu çalıştır. Konsol girişi SSH
ayarlarından etkilenmez.

**fail2ban:**

```sh
fail2ban-client set sshd unbanip <IP>     # kendini engellediysen
systemctl disable --now fail2ban          # tamamen kapat (bütün yasaklar kalkar)
```

Kendi IP'n engellendiyse başka bir ağdan (telefon paylaşımı) ya da SCP
konsolundan gir. Sabit bir IP'n varsa `slot-sshd.conf`'taki `ignoreip`'e
ekle.

---

## Bittiğinde

- Yedek klasörü (`/root/hardening-backup/...`) birkaç hafta kalsın, sonra
  silinir. `/root/hardening` (kopyalanan repo dosyaları) silinebilir.
- **Sunucuda bir dosyayı değiştirirsen repodaki karşılığını da değiştir**
  (`deploy/host/`). Bir sonraki kurulum repodan yapılacak ve elle yapılan
  değişiklik kaybolur.
- Cloudflare aralık güncellemelerinin izi `/var/log/cloudflare-ips.log`'da.
  "HATA" satırı görürsen o hafta hiçbir şey değişmemiştir (betik doğrulama
  düşünce dokunmuyor). Yine de nedenine bak.
- İleride değerlendirilebilir: Cloudflare **Authenticated Origin Pulls**
  (mTLS). IP listesine ek olarak, isteğin gerçekten bu hesabın Cloudflare
  bölgesinden geldiğini doğrular.
