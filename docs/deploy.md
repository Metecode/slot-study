# Canlıya çıkış

Canlı adres: https://slot.meteucar.com

```
internet ──> Cloudflare proxy ──443──> host nginx (Origin CA, gerçek IP, rate limit)
              (Full strict)               ├─ /api/, /oauth2/, /login/ ──> 127.0.0.1:8082  backend  (konteyner 8080)
                                          └─ /                         ──> 127.0.0.1:8081  frontend (konteyner 80)
                                                                           backend ──> postgres (port açmaz)
```

- Sunucuya 80/443 yalnızca Cloudflare IP aralıklarından açık (ufw), 22
  herkese açık. Site yalnızca turuncu bulutla çalışır: origin sertifikası
  Cloudflare Origin CA, tarayıcılar ona güvenmez.
- Host nginx'in site dosyası, rate limit zone'ları, Cloudflare IP betiği,
  sshd ve fail2ban ayarları `deploy/host/`'ta. Kurulum, doğrulama ve geri
  alma adımları: [ops/cloudflare-hardening.md](ops/cloudflare-hardening.md).
  Sunucuda değiştirilen dosya repoda da değiştirilir.

- Image'lar GitHub Actions'ta derlenir, `ghcr.io/metecode/slot-frontend` ve
  `ghcr.io/metecode/slot-backend` olarak itilir. Etiket her zaman commit
  SHA'sıdır; `latest` kullanılmaz.
- Sunucuda build yapılmaz. `/opt/mulakat` altında yalnızca
  `docker-compose.prod.yml`, `.env` ve `deploy-history.txt` durur.
- Konteyner portları yalnızca `127.0.0.1`'e bağlıdır. Docker kendi iptables
  kurallarını yazdığı için `0.0.0.0`'a bağlanan port UFW'yi atlar; compose
  dosyasındaki port satırlarını değiştirirken buna dikkat et.

## Akış

| Tetik | Workflow | Ne yapar |
|---|---|---|
| PR (kod değişikliği) | `ci.yml` | Frontend: lint, typecheck, test, build. Backend: `./mvnw verify` (Testcontainers ile gerçek Postgres). İki image push edilmeden derlenir. |
| `main`'e push | `deploy.yml` | Testler → iki image'ı derle, ghcr.io'ya it → compose dosyasını scp ile kopyala → SSH ile `pull` + `up -d` → `/api/health` 200 dönene kadar 3 dk bekle. |

Testler geçmezse `build` ve `deploy` job'ları hiç çalışmaz. İki image'dan
biri derlenemezse hiçbiri kurulmaz: compose ikisini aynı `IMAGE_TAG` ile
çeker, yalnızca backend'i kurmanın yolu yok. Yalnızca `docs/` ya da `.md`
değişen push'lar deploy tetiklemez.

Canlıdaki soru içeriğinin bir commit'le aynı olup olmadığını
`npm run check:live -- [revizyon]` gösterir (varsayılan `HEAD`, fark varsa çıkış kodu 1).

`ci.yml` yalnızca ilgili yollar değişince çalışır. Branch protection'da
bu job'lar zorunlu kontrol yapılırsa, yalnızca doküman değiştiren bir PR
kontrolün gelmesini sonsuza kadar bekler; zorunlu yapmadan önce bunu
hesaba kat.

## GitHub secrets

Repo → Settings → Secrets and variables → Actions. Deploy job'u
`production` ortamında çalışır; secret'ları oraya da koyabilirsin, o zaman
ortama onay kuralı eklemek mümkün olur.

| Secret | İçerik |
|---|---|
| `VPS_HOST` | Sunucunun adresi (IP ya da alan adı). |
| `VPS_USER` | Deploy kullanıcısı. `docker` grubunda olmalı ve `/opt/mulakat`'a yazabilmeli. |
| `VPS_SSH_KEY` | Deploy kullanıcısına giriş yapan özel anahtarın tamamı (`-----BEGIN ...` satırları dahil). Yalnızca bu iş için üretilmiş, parolasız bir anahtar olsun. |
| `VPS_KNOWN_HOSTS` | Sunucunun host anahtarı satırları. Aşağıdaki gibi üretilir. |

`GITHUB_TOKEN` otomatik gelir, eklenmez. Image'ları itmek ve sunucunun
çekmesi için o kullanılır; sunucuda `docker login` sadece çekme süresince
açık kalır, ardından `docker logout` yapılır.

### VPS_KNOWN_HOSTS nasıl üretilir

`ssh-keyscan` çıktısına körü körüne güvenme — ağda biri araya girmişse
onun anahtarını sabitlemiş olursun. Önce parmak izini sunucunun kendisinde
(konsol ya da zaten güvendiğin bir oturum) al:

```sh
# sunucuda
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

Sonra kendi makinende tara ve parmak izlerini karşılaştır:

```sh
ssh-keyscan -t ed25519 <VPS_HOST> > known_hosts.tmp
ssh-keygen -lf known_hosts.tmp
```

Eşleşiyorsa `known_hosts.tmp` içeriğini `VPS_KNOWN_HOSTS` secret'ına yapıştır.
SSH 22 dışında bir portta çalışıyorsa satır `[host]:port` biçiminde olmalı ve
workflow'a port eklenmesi gerekir.

Workflow `StrictHostKeyChecking=yes` ile bağlanır; sunucunun anahtarı
değişirse (yeniden kurulum gibi) deploy durur. Bu beklenen davranış: secret'ı
yeni parmak iziyle güncelle.

## İlk kurulum

Sunucu hazır sayılıyor: Debian 13, host nginx + TLS, Docker, deploy
kullanıcısı, `/opt/mulakat`. Cloudflare, firewall, rate limit ve SSH
ayarları [ops/cloudflare-hardening.md](ops/cloudflare-hardening.md)'de.
Kalan adımlar:

1. **GitHub OAuth uygulaması** (canlı için ayrı bir tane):
   - Homepage URL: `https://slot.meteucar.com`
   - Authorization callback URL: `https://slot.meteucar.com/login/oauth2/code/github`
2. **`/opt/mulakat/.env`** — `.env.example`'daki anahtarlar, canlı değerlerle:
   ```sh
   DB_NAME=mulakat_slot
   DB_USERNAME=mulakat_slot
   DB_PASSWORD=<openssl rand -base64 32>
   GITHUB_CLIENT_ID=<canlı OAuth uygulaması>
   GITHUB_CLIENT_SECRET=<canlı OAuth uygulaması>
   JWT_SECRET=<openssl rand -base64 48>
   APP_BASE_URL=https://slot.meteucar.com
   COOKIE_SECURE=true
   ```
   `DB_URL` yazılmaz; compose onu `postgres` servis adından üretir.
   Dosya yalnızca deploy kullanıcısı okuyabilsin: `chmod 600 .env`.
3. **Host nginx** backend'e giden bloklarda şu başlıkları iletmeli; Spring
   GitHub'a gönderdiği `redirect_uri`'yi bunlardan üretir
   (`server.forward-headers-strategy: framework`):
   ```nginx
   proxy_set_header Host              $host;
   proxy_set_header X-Forwarded-Proto $scheme;
   proxy_set_header X-Forwarded-Host  $host;
   proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
   ```
   Eksikse GitHub girişi `http://` ya da `127.0.0.1:8082` adresine dönmeye
   çalışır ve "redirect_uri mismatch" hatası verir.
4. **Secrets**'ı ekle (yukarıdaki tablo).
5. `main`'e push et ya da Actions → Deploy → "Re-run all jobs". İlk
   çalıştırmada Postgres volume'u oluşur, Flyway şemayı kurar, backend
   soruları yükler.
6. Doğrula:
   ```sh
   curl -i https://slot.meteucar.com/api/health
   ssh <VPS_USER>@<VPS_HOST> "docker ps --filter name=mulakat- --format '{{.Names}} {{.Status}}'"
   ```
   `/api/health` veritabanına da `SELECT 1` atar: 200 uygulamanın ve
   DB bağlantısının ayakta olduğunu, 503 `{"status":"down","db":"down"}`
   DB'ye erişilemediğini gösterir (ayrıntı backend logunda).
   Üç konteyner de (`mulakat-backend-1`, `-postgres-1`, `-frontend-1`)
   `(healthy)` olmalı. Compose yerine `docker ps` kullanılır: compose
   dosyası `IMAGE_TAG` olmadan `ps` bile çalıştırmıyor. Dışarıdan
   8081/8082'ye erişilemediğini de kontrol et:
   `curl -m 5 http://<VPS_HOST>:8082/api/health` zaman aşımına uğramalı.

## Kullanım ölçümü ucu (`/api/events`)

Olaylar hesapla ilişkilendirilmeyen, rastgele kurulum kimliğiyle gelir; IP
hiçbir yerde tutulmamalı. Canlıdaki blok `deploy/host/nginx/slot.conf`'ta;
aşağıdaki, oradaki ayarların gerekçesi. Uygulama IP saklamıyor (Tomcat erişim günlüğü
kapalı, tabloda IP kolonu yok), ama host nginx'in erişim günlüğü her isteğin
IP'sini yazar ve olay isteği o IP'yi kurulum kimliğinin gönderildiği anla
eşleştirmeye yeter. Bu uç için host nginx'e ayrı bir blok eklenir; `= `
tam eşleşmesi `/api/` önek bloğundan önce gelir:

```nginx
location = /api/events {
    # IP + zaman + kurulum kimliği eşleşmesi olmasın.
    access_log off;
    # 50 olaylık batch ~15 KB; varsayılan 1 MB'ın gereği yok.
    client_max_body_size 64k;
    # Rate limit reddi varsayılan olarak error.log'a "client: <IP>" yazar;
    # warn, error_log'un varsayılan seviyesinin altında kalır.
    limit_req zone=slot_api burst=20 nodelay;
    limit_req_log_level warn;

    proxy_pass http://127.0.0.1:8082;
    proxy_set_header Host              $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-Host  $host;
    # X-Forwarded-For bilerek iletilmiyor: IP backend'e de ulaşmasın.
}
```

Sonra `sudo nginx -t && sudo systemctl reload nginx`. Doğrulama:

```sh
curl -i -X POST https://slot.meteucar.com/api/events \
  -H 'Content-Type: application/json' -d '{}'
# 400 {"error":"invalid_batch"} beklenir; erişim günlüğünde satır olmamalı:
sudo tail -n 5 /var/log/nginx/access.log
```

`error_log` açık kalır ve bir hata olursa (ör. backend düşükken 502) istemci
IP'sini yazabilir; bu yalnızca hata anında ve sunucu kayıtlarının genel
saklama süresine tabi.

## Geri alma

Her `up -d` sonrası SHA `deploy-history.txt`'nin sonuna eklenir. Son satır
şu an çalışan (ya da son denenen) sürüm, bir üstü ondan öncekidir. Hangi
SHA'ya döneceğini buradan bul:

```sh
tail -n 5 /opt/mulakat/deploy-history.txt   # en alttaki en yeni
```

### Yöntem 1 — Actions'ta önceki deploy'u yeniden çalıştır (önerilen)

1. GitHub → Actions → **Deploy** workflow'u.
2. Dönmek istediğin SHA'nın son **başarılı** çalıştırmasını aç.
3. Sağ üstte **Re-run jobs** → yalnızca **Sunucuya kur** job'ını seç
   ("Re-run all jobs" değil — o testleri ve image derlemesini boşuna
   tekrarlar).

Job o commit'in SHA'sıyla ve o commit'teki `docker-compose.prod.yml` ile
çalışır, taze bir `GITHUB_TOKEN` alır; image'lar ghcr.io'da durduğu için
sunucuda ne kadar eski olursa olsun çekilebilir. Sağlık kontrolü de yine
koşar ve SHA `deploy-history.txt`'ye yazılır. Sunucuda elle token
gerekmez.

GitHub bir çalıştırmayı yalnızca ilk çalıştığı tarihten sonraki 30 gün
içinde yeniden çalıştırmaya izin verir. Daha eski bir sürüm için
Yöntem 2'yi kullan.

### Yöntem 2 — sunucuda elle (image 7 gün içinde sunucudaysa)

Sunucudaki image'lar 7 günden eskiyse `docker image prune` ile silinir.
Hâlâ duruyorsa çekmeye gerek yok, doğrudan başlatılır.

**1. Dönülecek SHA'yı bul.** Deploy SHA'yı `up -d`'den hemen sonra,
sağlık kontrolünden önce yazar. Sağlık kontrolünde düşen bir deploy'dan
sonra son satır o başarısız sürümdür; dönülecek sürüm son satırdan bir
öncekidir.

```sh
cd /opt/mulakat
tail -n 5 deploy-history.txt                 # en alttaki en yeni
PREV=$(tail -n 2 deploy-history.txt | head -n 1)
echo "$PREV"                                 # doğru SHA mı, gözle kontrol et
docker image ls 'ghcr.io/metecode/slot-*'    # bu SHA'nın etiketi listede mi?
```

Geri alma da dosyaya satır yazar. Arka arkaya ikinci bir geri almada
"sondan bir önceki" artık doğru sürüm değildir; SHA'yı listeye bakarak
elle seç (`PREV=<sha>`).

**2. Başlat ve geçmişe yaz.**

```sh
IMAGE_TAG=$PREV docker compose -f docker-compose.prod.yml up -d
echo "$PREV" >> deploy-history.txt           # geri alma da geçmişe yazılır
```

**3. Sağlık kontrolü.** Backend'in açılması (Flyway dahil) bir dakika
kadar sürebilir; 200 gelene kadar birkaç kez dene.

```sh
curl -i https://slot.meteucar.com/api/health  # 200 ve {"status":"up"}
docker ps --filter name=mulakat- --format '{{.Names}} {{.Status}}'  # backend (healthy)
```

503 `{"status":"down","db":"down"}` uygulamanın açıldığını ama
veritabanına erişemediğini gösterir; ayrıntı
`docker logs mulakat-backend-1`'de.

**Image sunucuda yoksa elle pull token gerekir.** ghcr.io paketleri
private; deploy job'unun token'ı job bitince geçersiz olur ve sunucuda
kayıtlı bir kimlik bilgisi bırakılmaz. Bu durumda `up -d` image'ı
çekmeye çalışır ve yetki hatasıyla düşer. Elle çekmek için:

1. GitHub → Settings → Developer settings → Personal access tokens
   (classic) → yalnızca `read:packages` kapsamlı, kısa süreli bir token üret.
2. Sunucuda:
   ```sh
   docker login ghcr.io -u <github-kullanıcısı>   # parola olarak token
   IMAGE_TAG=$PREV docker compose -f docker-compose.prod.yml pull
   docker logout ghcr.io
   IMAGE_TAG=$PREV docker compose -f docker-compose.prod.yml up -d
   ```
3. İş bitince token'ı GitHub'dan sil.

Bu yolda sunucudaki `docker-compose.prod.yml` son deploy'un sürümüdür, eski
commit'inki değil. Compose dosyası iki sürüm arasında değiştiyse Yöntem 1'i
tercih et.

### Dikkat

- Geri alma yalnızca kodu geri alır, **veritabanını değil**. Flyway
  migration'ları ileri yönlüdür. Eski sürüm, yeni sürümün eklediği tablo ve
  kolonları görmezden gelir (Flyway gelecekteki migration'ları varsayılan
  olarak yok sayar), ama bir migration kolon silmiş ya da yeniden
  adlandırmışsa eski sürüm `ddl-auto: validate`'te açılmaz. Böyle bir
  migration'ı canlıya çıkarmadan önce geri dönüş yolunu düşün.
- Geri aldıktan sonra `main`'e yapılan ilk push tekrar en yeni sürümü kurar.
  Hatalı commit'i `git revert` ile düzeltip push etmek kalıcı çözümdür.
