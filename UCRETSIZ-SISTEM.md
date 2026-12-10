# Ücretsiz yayın sistemi — Cloudflare Pages + Decap CMS

Site **Cloudflare Pages**'te yayınlanır: trafik ve bant genişliği sınırsız, ücretsiz; kredi sistemi yok.
Panel (Decap CMS) değişiklikleri GitHub'a kaydeder; her kayıt ayrı bir build başlatmaz.

## Akış

| Panelde ne yapılırsa | Sitede ne zaman görünür | Nasıl |
|---|---|---|
| Ürün / haber ekle, sil, düzenle; görsel, PDF | Sayfa yenilenince hemen | `ozmaksan-live-content.js` içeriği GitHub'dan (raw / jsDelivr) okur; yeni sayfa `404.html` üzerinden kurulur |
| Firma bilgileri, referanslar, tarihçe, SSS, sertifikalar, sektörler, sayfa görselleri | ~10 dk | GitHub Action son kayıttan 5 dk sonra **tek** Cloudflare build'i aldırır |
| Google'ın gördüğü statik sayfalar (SEO) | ~10 dk | aynı build |
| Site kodu (şablon, CSS, JS) | ~2 dk | `main`'e push → Cloudflare build |

Ayrıntı:
- Panel commit'lerinin mesajı `[CF-Pages-Skip] … [skip netlify]` ile başlar/biter (`admin/config.yml` → `commit_messages`).
  Cloudflare bu etiketi yalnızca mesajın **başında** tanır.
- `.github/workflows/catalog.yml`:
  - `catalog` işi `content/catalog.json` ve çeviri önbelleğini (`content/i18n/`) günceller; commit'i yine etiketlidir.
  - `publish` işi `PUBLISH_DELAY_MIN` (5) dk bekler. Arada yeni kayıt gelirse iptal olur, sayaç baştan başlar.
  - Son commit etiketliyse etiketsiz boş bir commit atar; Cloudflare bunu build eder. Art arda 20 kayıt = 1 build.
  - Elle yayın: GitHub → Actions → *Content catalog, translations and site publish* → **Run workflow** (beklemeden build).
- Cloudflare ücretsiz plan:
  - ayda 500 build, aynı anda 1 build, build başına 20 dk;
  - dağıtım başına 20 000 dosya, dosya başına en fazla 25 MB.
  - `_build/make-dist.mjs` bu sınırları build sırasında kontrol eder.

## Cloudflare Pages kurulumu (bir kez)

1. dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → `ozmaksantech-cpu/ozmaksan-website`.
2. Ayarlar:
   - Project name: `ozmaksan`. Adres `https://ozmaksan.pages.dev` olur.
   - Production branch: `main`
   - Framework preset: `None`
   - Build command: `npm run build:cf`
   - Build output directory: `dist`
   - Root directory: boş
   - Environment variables: `SKIP_DEPENDENCY_INSTALL` = `1` (isteğe bağlı). Build npm paketlerine ihtiyaç duymaz; bu ayar build'i hızlandırır.
3. **Save and Deploy**.

Notlar:
- Depo kökünde `wrangler.toml` **olmamalı**. Cloudflare onu ayar kaynağı sayar ve paneldeki ayarları kilitler.
- Yayın klasörü `dist/` yalnızca herkese açık dosyaları içerir (`_build/make-dist.mjs`). Geliştirme dosyaları yayına çıkmaz.
- Yönlendirmeler `_redirects` dosyasındadır. Cloudflare bu kuralları dosya olsa bile uygular, bu yüzden yayındaki bir sayfanın adresini oraya yazmayın.
- Güvenlik başlıkları `_headers` dosyasındadır.
- Adresler uzantısızdır: `/urunler`, `/en/kurumsal`. Cloudflare `.html` ile gelen adresi uzantısız adrese yönlendirir.
- Dil klasörlerinde bulunamayan sayfalarda o dilin `404.html`'i gösterilir (en yakın `404.html`).

## Panel girişi (GitHub OAuth worker)

`cms-oauth/worker.js` → Cloudflare Worker `ozmaksan-cms-auth`.

**Güvenlik özellikleri:**
- Giriş anahtarı yalnızca `ALLOWED_ORIGINS` listesindeki site adreslerine gönderilir.
- GitHub izni yalnızca `public_repo`.
- `state` doğrulaması yapılır.
- Yanıtlar önbelleğe alınmaz.

**Kurulum veya güncelleme:**
- Cloudflare → Workers & Pages → `ozmaksan-cms-auth` → **Edit code** → dosyayı yapıştır → **Deploy**.
- Ya da komut satırından:
  ```bash
  cd cms-oauth && npx wrangler deploy
  ```
- Gerekli değişkenler: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (gizli).
- İsteğe bağlı: `EXTRA_ORIGINS`, virgülle ayrılmış ek site adresleri.

**GitHub tarafı:**
- GitHub OAuth App → *Authorization callback URL*: `https://ozmaksan-cms-auth.<hesap>.workers.dev/callback`
- Panele girecek GitHub hesapları depoya *collaborator* olarak eklenir. İki adımlı doğrulama (2FA) açık olmalı.

## Alan adı (ozmaksan.com.tr)

Alan adının DNS'i Cloudflare'de.

1. Pages projesi → **Custom domains** → `www.ozmaksan.com.tr` ve `ozmaksan.com.tr` ekleyin.
2. Alan adı aynı Cloudflare hesabındaysa kayıtlar otomatik eklenir. Başka hesaptaysa, o hesabın DNS'ine `CNAME` → `ozmaksan.pages.dev` (proxied) kaydı eklenir.
3. `_build/site-url.mjs` → `PRODUCTION_URL` alan adına ayarlanır (ör. `https://www.ozmaksan.com.tr`). Bu adres canonical, hreflang, sitemap ve paylaşım önizlemesinde kullanılır.
4. Alan adı `cms-oauth/worker.js` → `ALLOWED_ORIGINS` listesinde olmalı (www ve www'suz ikisi de listede).

## Netlify (eski)

Site Netlify'dan Cloudflare'e taşındı. `netlify.toml` yedek olarak duruyor.

`_build/should-build.sh`, Netlify'ın hiçbir push'ta kendiliğinden build almasını engeller, böylece Netlify kredisi harcanmaz.
Netlify'da yeniden yayın gerekirse commit mesajına `[netlify build]` yazılır.

Ek güvence için Netlify'da **Stop builds** de açılabilir. Alan adı taşındıktan sonra Netlify sitesi silinebilir.

## Yerel geliştirme

```bash
npm run build:cf     # katalog + 4 dil HTML + dist/
npm run serve        # dist/ → http://127.0.0.1:8790
npm run cms          # Decap yerel sunucusu: /admin/ GitHub'sız çalışır (local_backend)
```

`npm run serve`, Cloudflare'i taklit eder: uzantısız adresler, `_redirects`, `_headers`, en yakın `404.html`.
