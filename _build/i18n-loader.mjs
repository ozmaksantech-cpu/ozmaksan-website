/**
 * Türkçe kaynak + çeviri önbelleği → locale verisi
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import * as tr from "./content-loader.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const I18N_DIR = path.join(ROOT, "content", "i18n");

function hashKey(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 16);
}

function readJson(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
}

// TR kaynak -> translate.mjs çıktısı -> elle yazılmış düzeltmeler (en öncelikli).
// Böylece ui.tr.json'a eklenen yeni anahtarlar, elle tutulan dosyada olmasa bile ham anahtar adı olarak görünmez.
function loadUi(locale) {
  const base = readJson(path.join(__dirname, "i18n", "ui.tr.json"));
  if (locale === "tr") return base;
  return {
    ...base,
    ...readJson(path.join(I18N_DIR, `ui.${locale}.json`)),
    ...readJson(path.join(__dirname, "i18n", `ui.${locale}.json`)),
  };
}

function loadCache(locale) {
  if (locale === "tr") return null;
  const file = path.join(I18N_DIR, `cache.${locale}.json`);
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// translate.mjs metinleri HTML karakter kodları çözülmüş hâliyle (&Uuml; → Ü) önbelleğe yazar
function decodeEntities(s) {
  return String(s || "")
    .replace(/&uuml;/g, "ü").replace(/&Uuml;/g, "Ü")
    .replace(/&ouml;/g, "ö").replace(/&Ouml;/g, "Ö")
    .replace(/&ccedil;/g, "ç").replace(/&Ccedil;/g, "Ç")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function trText(cache, text) {
  if (!cache || !text) return text;
  return cache[hashKey(String(text))] || cache[hashKey(decodeEntities(text))] || text;
}

function trList(cache, arr) {
  if (!Array.isArray(arr)) return arr;
  return arr.map((x) => trText(cache, x));
}

function trNav(cache, ui) {
  const map = {
    index: ui["nav.home"],
    kurumsal: ui["nav.corporate"],
    urunler: ui["nav.products"],
    haberler: ui["nav.news"],
    referanslar: ui["nav.references"],
    sertifikalar: ui["nav.certs"],
    iletisim: ui["nav.contact"],
  };
  return tr.nav.map((n) => ({ ...n, label: map[n.href] || trText(cache, n.label) }));
}

function trCategories(cache, ui) {
  const keys = ["buhar", "kizginsu", "sicaksu", "kizginyag", "enerji", "yardimci", "tank"];
  return tr.categories.map((c, i) => ({
    ...c,
    label: ui[`cat.${keys[i]}`] || trText(cache, c.label),
    desc: ui[`cat.${keys[i]}Desc`] || trText(cache, c.desc),
  }));
}

function trProducts(cache) {
  return tr.products.map((p) => {
    const out = { ...p };
    out.name = trText(cache, p.name);
    if (p.seoTitle) out.seoTitle = trText(cache, p.seoTitle);
    if (p.seoDescription) out.seoDescription = trText(cache, p.seoDescription);
    out.quickSpecs = (p.quickSpecs || []).map((q) => ({ label: trText(cache, q.label), value: trText(cache, q.value) }));
    out.tagline = trText(cache, p.tagline);
    out.intro = trList(cache, p.intro);
    out.features = trList(cache, p.features);
    out.usage = trList(cache, p.usage);
    if (p.fuel) out.fuel = trText(cache, p.fuel);
    if (p.type) out.type = trText(cache, p.type);
    if (p.capacity) out.capacity = trText(cache, p.capacity);
    if (p.pressure) out.pressure = trText(cache, p.pressure);
    if (p.efficiency) out.efficiency = trText(cache, p.efficiency);
    if (p.specs) {
      out.specs = {
        ...p.specs,
        columns: trList(cache, p.specs.columns),
      };
    }
    return out;
  });
}

function trNews(cache) {
  return tr.news.map((n) => ({
    ...n,
    title: trText(cache, n.title),
    excerpt: trText(cache, n.excerpt),
    body: trText(cache, n.body),
    dateLabel: n.dateLabel ? trText(cache, n.dateLabel) : "",
  }));
}

function trAbout(cache) {
  return {
    ...tr.about,
    intro: trList(cache, tr.about.intro),
    stats: (tr.about.stats || []).map((s) => ({ ...s, label: trText(cache, s.label) })),
  };
}

function trFaq(cache) {
  return (tr.faq || []).map((f) => ({ q: trText(cache, f.q), a: trText(cache, f.a) }));
}

function trCerts(cache) {
  return (tr.certs || []).map((c) => ({ ...c, note: trText(cache, c.note) }));
}

function trSectorGroups(cache) {
  return (tr.sectorGroups || []).map((g) => ({ title: trText(cache, g.title), items: trList(cache, g.items) }));
}

function trHistory(cache) {
  return (tr.history || []).map((h) => ({ ...h, title: trText(cache, h.title), text: trText(cache, h.text) }));
}

function trCertGroups(cache) {
  return (tr.certGroups || []).map((g) => ({
    title: trText(cache, g.title),
    items: g.items.map((c) => ({ ...c, note: trText(cache, c.note) })),
  }));
}

export function loadLocalizedData(locale = "tr") {
  const ui = loadUi(locale);
  const cache = loadCache(locale);

  return {
    locale,
    ui,
    company: tr.company,
    nav: locale === "tr" ? tr.nav : trNav(cache, ui),
    categories: locale === "tr" ? tr.categories : trCategories(cache, ui),
    products: locale === "tr" ? tr.products : trProducts(cache),
    news: locale === "tr" ? tr.news : trNews(cache),
    about: locale === "tr" ? tr.about : trAbout(cache),
    faq: locale === "tr" ? tr.faq : trFaq(cache),
    references: tr.references,
    certs: locale === "tr" ? tr.certs : trCerts(cache),
    sectors: locale === "tr" ? tr.sectors : trList(cache, tr.sectors),
    exportCountries: locale === "tr" ? tr.exportCountries : trList(cache, tr.exportCountries),
    auxiliaries: locale === "tr" ? tr.auxiliaries : trList(cache, tr.auxiliaries),
    featuredProducts: tr.featuredProducts,
    referencesFile: tr.referencesFile,
    pageMedia: tr.pageMedia,
    sectorGroups: locale === "tr" ? tr.sectorGroups : trSectorGroups(cache),
    certGroups: locale === "tr" ? tr.certGroups : trCertGroups(cache),
    history: locale === "tr" ? tr.history : trHistory(cache),
    historyOutro: locale === "tr" ? tr.historyOutro : trText(cache, tr.historyOutro),
    corporate: locale === "tr" ? tr.corporate : {
      vision: trText(cache, tr.corporate?.vision || ""),
      mission: trText(cache, tr.corporate?.mission || ""),
      companies: trText(cache, tr.corporate?.companies || ""),
    },
    t: (key, vars = {}) => {
      let s = ui[key] || key;
      // Çeviride yer tutucu büyük harfe dönebiliyor ({BRAND}); büyük/küçük harf duyarsız değiştir
      for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{\\s*${k}\\s*\\}`, "gi"), () => String(v));
      return s;
    },
    trText: (text) => (locale === "tr" ? text : trText(cache, text)),
  };
}
