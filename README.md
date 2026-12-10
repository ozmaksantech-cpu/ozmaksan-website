# ÖZMAKSAN Web — Cloudflare Pages + Decap CMS

Kurumsal site:
- İçerik `content/` altındaki JSON dosyalarından statik HTML olarak üretilir.
- 4 dil: Türkçe kökte, İngilizce `/en/`, Rusça `/ru/`, Arapça `/ar/`.
- Düzenleme paneli `/admin/` adresindedir (Decap CMS, GitHub ile giriş).

Yayın ve panel akışı (ücretsiz): **[UCRETSIZ-SISTEM.md](UCRETSIZ-SISTEM.md)**

## Yerel

```bash
npm run build:cf     # katalog + 4 dil HTML + dist/ (Cloudflare yayın klasörü)
npm run serve        # dist/ → http://127.0.0.1:8790
npm run dev          # depo kökünü sunar (build-all sonrası)
npm run cms          # Decap yerel sunucusu (admin → local_backend)
```

`npm run serve` ve `npm run dev`, Cloudflare Pages'i taklit eder: uzantısız adresler, `_redirects`, `_headers`, en yakın `404.html`.

## İçerik yapısı

| Yol | Ne | Panel |
|-----|-----|--------|
| `content/site.json` | Firma, Hakkımızda, SSS, referanslar, sertifikalar, sektörler, tarihçe | 3 · Firma bilgileri |
| `content/products/*.json` | Ürünler | 1 · Ürünler |
| `content/news/*.json` | Haberler | 2 · Haberler |
| `content/catalog.json`, `content/i18n/` | Ürün/haber listesi ve çeviri önbelleği (GitHub Action üretir) | — |
| `assets/products/`, `assets/news/`, `assets/catalogs/`, `assets/uploads/` | Panelden yüklenen görsel ve PDF'ler | Medya |
| `assets/media/refs/` | Referans logoları (`<referans-adı>.jpg/png/svg`) | — |

## Kod

| Dosya | Ne |
|---|---|
| `_build/build.mjs` | Sayfa şablonları (bir dil); `build-all.mjs` 4 dili + `sitemap.xml` / `robots.txt` üretir |
| `_build/site-url.mjs` | Sitenin ana adresi (canonical, hreflang, sitemap) |
| `_build/make-dist.mjs` | Cloudflare yayın klasörü `dist/` |
| `_build/translate.mjs` | Çeviri önbelleği (GitHub Action'da çalışır) |
| `ozmaksan-live-content.js` | Panel değişikliklerini build beklemeden sayfaya uygular |
| `_redirects`, `_headers` | Cloudflare yönlendirme ve güvenlik başlıkları |
| `cms-oauth/worker.js` | Panel girişi (GitHub OAuth, Cloudflare Worker) |
| `.github/workflows/catalog.yml` | Katalog + çeviri + gecikmeli tek yayın |
| `netlify.toml`, `_build/should-build.sh` | Eski Netlify ayarları (yedek) |

## Komutlar

| Komut | Açıklama |
|--------|---------|
| `npm run build:cf` | Cloudflare build'i (yerelde de aynı) |
| `npm run serve` / `npm run dev` | Yerel önizleme (`dist/` / depo kökü) |
| `npm run translate` | Çeviri önbelleğini güncelle |
| `npm run cms` | Decap local backend |
| `npm run reencode:hero` | Ana sayfa videosunu yeniden sıkıştır (ffmpeg-static) |
| `npm run fetch:news` / `npm run fetch:products` | Eski siteden içerik çek |
