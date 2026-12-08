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

export const productSlugOf = (p, file = "") => String(p?.slug || "").trim() || slugify(p?.name) || file;
export const newsSlugOf = (n, file = "") => String(n?.slug || "").trim() || slugify(n?.title) || file || "haber";
