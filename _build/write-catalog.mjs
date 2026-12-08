/**
 * content/catalog.json — CMS deploy olmadan liste sayfalarının, ürün menüsünün ve yeni ürün/haber sayfalarının canlı besini.
 * ozmaksan-live-content.js bu dosyayı GitHub'dan okur:
 *  - menüdeki ve listelerdeki ürün/haberleri ekler, siler, sıralar;
 *  - build'de henüz sayfası olmayan yeni ürün/haber adresini (404 sayfası) dosyasına (file) eşler.
 * slug kuralı build ile aynıdır (_build/slug.mjs).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { productSlugOf, newsSlugOf } from "./slug.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTENT = path.join(ROOT, "content");

function loadFolder(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "catalog.json")
    .sort()
    .map((f) => {
      try {
        let raw = fs.readFileSync(path.join(dir, f), "utf8");
        if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
        const data = JSON.parse(raw);
        return data && typeof data === "object" ? { ...data, file: f.replace(/\.json$/i, "") } : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function normalizeAsset(p) {
  if (!p || typeof p !== "string") return "";
  return p.replace(/^\/+/, "").replace(/\\/g, "/");
}

const products = loadFolder(path.join(CONTENT, "products"))
  .filter((p) => p.name)
  .map((p) => ({
    slug: productSlugOf(p, p.file),
    file: p.file,
    name: p.name,
    tagline: p.tagline || "",
    image: normalizeAsset(p.image),
    category: p.category || "",
    subcategory: p.subcategory || "",
    order: Number.isFinite(Number(p.order)) && p.order !== "" && p.order != null ? Number(p.order) : 999,
    series: p.series || "",
    fuel: p.fuel || "",
    capacity: p.capacity || "",
    pdf: normalizeAsset(p.pdf || p.tech?.pdf),
  }));

const news = loadFolder(path.join(CONTENT, "news"))
  .filter((n) => n.title)
  .map((n) => ({
    slug: newsSlugOf(n, n.file),
    file: n.file,
    title: n.title,
    excerpt: n.excerpt || "",
    date: n.date || "",
    dateLabel: n.dateLabel || "",
    image: normalizeAsset(n.image),
  }));

products.sort((a, b) => a.order - b.order || String(a.name || "").localeCompare(String(b.name || ""), "tr"));
news.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

// İletişim bilgileri (alt bilgi + İletişim sayfası canlı güncellenir; her sayfa bu dosyayı zaten okur)
const listOf = (arr, keys) =>
  (Array.isArray(arr) ? arr : [])
    .map((x) => (x && typeof x === "object" ? String(keys.map((k) => x[k]).find(Boolean) || "") : String(x ?? "")))
    .map((s) => s.trim())
    .filter(Boolean);
let site = {};
try {
  let raw = fs.readFileSync(path.join(CONTENT, "site.json"), "utf8");
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  site = JSON.parse(raw);
} catch {}
const co = site.company || {};
const company = {
  address: co.address || "",
  phones: listOf(co.phones, ["phone", "value", "label"]),
  email: co.email || "",
  web: co.web || "",
  companies: listOf(co.companies, ["company", "name"]),
  social: { instagram: co.social?.instagram || "", linkedin: co.social?.linkedin || "", youtube: co.social?.youtube || "" },
};

const catalog = {
  updatedAt: new Date().toISOString(),
  company,
  products,
  news,
};

const out = path.join(CONTENT, "catalog.json");
fs.writeFileSync(out, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`[catalog] products=${products.length} news=${news.length} → content/catalog.json`);
