import { categories } from "./data.mjs";

/**
 * Ürün/haber adresi (slug) üretimi — build (content-loader.mjs) ve canlı katalog (write-catalog.mjs) AYNI kuralı kullanır.
 * Panelde "Slug" alanı boş bırakılırsa addan/başlıktan üretilir: "Yeni Kızgın Yağ Kazanı" → "yeni-kizgin-yag-kazani".
 */
export function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s")
    .replace(/ı/g, "i").replace(/ö/g, "o").replace(/ç/g, "c")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    .slice(0, 60);
}

/* Ürün sayfaları sitenin kökündedir (ozmaksan.com.tr/steamax-buhar-kazanlari); sabit sayfalar ve kategori
   sayfaları da orada. Panelde yazılan adres temizlenir (küçük harf, Türkçe karakter yok, boşluk yerine -);
   bu adlarla çakışırsa sonuna "-urun" eklenir; "haber-" ile başlayan (haber adresi gibi görünen) ürüne "urun-" öneki gelir. */
const RESERVED = new Set([
  "index", "404", "kurumsal", "urunler", "haberler", "referanslar", "sertifikalar", "sektorler", "iletisim",
  "admin", "assets", "content", "en", "ru", "ar",
  ...categories.map((c) => c.slug),
]);
export const productSlugOf = (p, file = "") => {
  const s = slugify(String(p?.slug || "").trim()) || slugify(p?.name) || file;
  if (RESERVED.has(s)) return `${s}-urun`;
  return s.startsWith("haber-") ? `urun-${s}` : s;
};
export const newsSlugOf = (n, file = "") => String(n?.slug || "").trim() || slugify(n?.title) || file || "haber";
