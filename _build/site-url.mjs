// Sitenin ana adresi: canonical, hreflang, sitemap.xml, robots.txt ve paylaşım önizlemesi (og:url, og:image) bunu kullanır.
//
// Öncelik sırası:
//  1. SITE_URL ortam değişkeni (Cloudflare Pages → Settings → Variables and Secrets) — elle zorlamak için
//  2. PRODUCTION_URL (aşağıda) — alan adı (ozmaksan.com.tr) bu siteye bağlanınca buraya yazılır, commit edilir
//  3. Netlify build'i: URL (Netlify'ın verdiği ana adres)
//  4. Cloudflare Pages build'i: CF_PAGES_URL dağıtıma özel adrestir (abc123.ozmaksan.pages.dev) → proje adresi (ozmaksan.pages.dev)
//  5. Yerel build: FALLBACK_URL
export const PRODUCTION_URL = "https://ozmaksan.com.tr";
const FALLBACK_URL = "https://ozmaksan.pages.dev";

const clean = (u) => String(u || "").trim().replace(/\/+$/, "");

export function resolveSiteUrl(env = process.env) {
  if (clean(env.SITE_URL)) return clean(env.SITE_URL);
  if (clean(PRODUCTION_URL)) return clean(PRODUCTION_URL);
  if (env.NETLIFY && clean(env.URL)) return clean(env.URL);
  if (env.CF_PAGES && env.CF_PAGES_URL) {
    try {
      const u = new URL(env.CF_PAGES_URL);
      const parts = u.hostname.split(".");
      // <dağıtım-kodu veya dal>.<proje>.pages.dev → <proje>.pages.dev
      if (u.hostname.endsWith(".pages.dev") && parts.length > 3) u.hostname = parts.slice(-3).join(".");
      return clean(u.origin);
    } catch {
      /* geçersiz adres → varsayılan */
    }
  }
  return FALLBACK_URL;
}

export const SITE_URL = resolveSiteUrl();
