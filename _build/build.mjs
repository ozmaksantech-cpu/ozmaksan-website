import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { loadLocalizedData } from "./i18n-loader.mjs";
import { LOCALES, getLocale } from "./locales.mjs";
import { escHtml, mdInline, mdBlocks, descBlocks, stripBullet } from "./markdown.mjs";
import { SITE_URL } from "./site-url.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const localeCode = process.env.BUILD_LOCALE || "tr";
const locale = getLocale(localeCode);
const {
  company, nav, categories, products, auxiliaries, certs, sectors,
  references, faq, about, exportCountries, news, t, trText,
  featuredProducts, referencesFile, corporate, pageMedia, sectorGroups, certGroups, history, historyOutro,
} = loadLocalizedData(localeCode);
// Mutlak adresler (canonical, hreflang, paylaşım önizlemesi): SITE_URL → _build/site-url.mjs
const OG_LOCALE = { tr: "tr_TR", en: "en_US", ru: "ru_RU", ar: "ar_AR" };
const absUrl = (p) => {
  const s = String(p || "");
  return /^https?:\/\//i.test(s) ? s : `${SITE_URL}/${encodeURI(s.replace(/^\/+/, ""))}`;
};
const relRoot = localeCode === "tr" ? "" : "..";
const outRoot = localeCode === "tr" ? ROOT : path.join(ROOT, localeCode);
if (localeCode !== "tr") fs.mkdirSync(outRoot, { recursive: true });

const exportSvg = fs.readFileSync(path.join(ROOT, "export-map-generated.svg"), "utf8")
  .replace(/<\?xml[^>]*\?>\s*/i, "");

/* ---------- helpers ---------- */
const esc = escHtml;
// Öznitelik değeri için: escHtml tırnak işaretini kaçırmaz
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
// Canlı içerik betiğine (ozmaksan-live-content.js) sayfanın dilindeki arayüz metinlerini taşır
const jsonAttr = (o) => escAttr(JSON.stringify(o));
/** Statik site: göreli varlık yolu; alt dil klasörlerinde ../ ile köke çıkar */
const asset = (_mode, p) => {
  const clean = String(p || "").replace(/^\/+/, "");
  return relRoot ? `${relRoot}/${clean}` : clean;
};
/* Uzantısız adresler: /urunler, /en/kurumsal; ana sayfa klasör adresi: /, /en/.
   Cloudflare Pages .html adresini uzantısız adrese yönlendirir (Netlify ikisini de sunar). */
function link(_mode, slug) {
  return slug === "index" ? "./" : slug;
}
function langHref(targetLocale, slug) {
  const file = slug === "index" ? "" : slug;
  if (targetLocale === localeCode) return file || "./";
  if (targetLocale === "tr") return `../${file}`;
  if (localeCode === "tr") return `${targetLocale}/${file}`;
  return `../${targetLocale}/${file}`;
}
/** Site kökünden mutlak yol (canonical, hreflang, sitemap) */
function sitePath(targetLocale, slug) {
  const file = slug === "index" ? "" : slug;
  return targetLocale === "tr" ? `/${file}` : `/${targetLocale}/${file}`;
}
/* Bayraklar — 24x16 inline SVG */
const FLAG = {
  tr: `<svg class="flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" fill="#e30a17"/><circle cx="9.4" cy="8" r="4" fill="#fff"/><circle cx="10.4" cy="8" r="3.2" fill="#e30a17"/><path fill="#fff" d="m14.2 8 2.6.85-1.6-2.2v2.7l1.6-2.2z"/></svg>`,
  en: `<svg class="flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" fill="#012169"/><path d="M0 0l24 16M24 0L0 16" stroke="#fff" stroke-width="3.2"/><path d="M0 0l24 16M24 0L0 16" stroke="#c8102e" stroke-width="1.6"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="5"/><path d="M12 0v16M0 8h24" stroke="#c8102e" stroke-width="3"/></svg>`,
  ru: `<svg class="flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="5.33" y="0" fill="#fff"/><rect width="24" height="5.33" y="5.33" fill="#0039a6"/><rect width="24" height="5.34" y="10.66" fill="#d52b1e"/></svg>`,
  ar: `<svg class="flag" viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" fill="#006c35"/><rect x="4" y="6" width="16" height="1.6" rx="0.8" fill="#fff"/><rect x="5.5" y="9.4" width="13" height="1.3" rx="0.65" fill="#fff"/></svg>`,
};

function langSwitcher(pageSlug) {
  /* Kapalı durumda: TR sayfada UK bayrağı, diğer dillerde o dilin bayrağı */
  const triggerFlagCode = localeCode === "tr" ? "en" : localeCode;
  const current = LOCALES.find((l) => l.code === localeCode);
  const items = LOCALES.map((loc) => {
    const href = langHref(loc.code, pageSlug);
    const active = loc.code === localeCode ? ' class="active" aria-current="true"' : "";
    return `<a href="${href}" hreflang="${loc.htmlLang}" lang="${loc.htmlLang}" data-oz-lang="${loc.code}"${active}>${FLAG[loc.code]}<span>${loc.name}</span></a>`;
  }).join("\n          ");
  return `<button type="button" class="lang-toggle" aria-haspopup="true" aria-expanded="false" aria-label="${escAttr(t("lang.switch"))}">
          ${FLAG[triggerFlagCode]}<span class="lang-code">${current.label}</span>
          <svg class="lang-caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </button>
        <div class="lang-menu" role="menu">
          ${items}
        </div>`;
}
/* Adresler: ürün ve kategori sayfaları sitenin kökünde (steamax-buhar-kazanlari, buhar-kazanlari), haberler haber-….
   Ürün slug'ı _build/slug.mjs'te üretilir (sabit sayfa ve kategori adlarıyla çakışmaz).
   ozmaksan-live-content.js productHref/newsHref ile aynı kalmalı. */
const productSlug = (p) => p.slug;
const newsSlug = (n) => `haber-${n.slug}`;
const categoryOf = (key) => categories.find((c) => c.key === key);

const MONTH_NAMES = {
  tr: ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ru: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
};
function formatNewsDate(iso) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(String(iso || ""))) return String(iso || "");
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  const months = MONTH_NAMES[localeCode] || MONTH_NAMES.tr;
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`;
}

const ICON = {
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5A2.5 2.5 0 002.5 6 2.5 2.5 0 005 8.5 2.5 2.5 0 007.5 6 2.5 2.5 0 004.98 3.5zM3 9h4v12H3zM10 9h3.8v1.7h.1c.5-1 1.8-2 3.7-2 4 0 4.7 2.6 4.7 6V21h-4v-5.3c0-1.3 0-2.9-1.8-2.9s-2 1.4-2 2.8V21h-4z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23 12s0-3.2-.4-4.7a2.5 2.5 0 00-1.8-1.8C19.3 5 12 5 12 5s-7.3 0-8.8.5A2.5 2.5 0 001.4 7.3C1 8.8 1 12 1 12s0 3.2.4 4.7a2.5 2.5 0 001.8 1.8C4.7 19 12 19 12 19s7.3 0 8.8-.5a2.5 2.5 0 001.8-1.8C23 15.2 23 12 23 12zM9.8 15.3V8.7l5.7 3.3z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012 4.2 2 2 0 014 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8 9.8a16 16 0 006 6l1.2-1.2a2 2 0 012.1-.5c.9.3 1.8.6 2.8.7A2 2 0 0122 16.9z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6L9 17l-5-5"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  fax: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 9V2h12v7M6 18h12v4H6zM6 14h12M4 9h16a2 2 0 012 2v5a2 2 0 01-2 2h-1"/></svg>',
  building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 21h18M5 21V5a2 2 0 012-2h7a2 2 0 012 2v16M16 9h2a2 2 0 012 2v10M8 7h2M8 11h2M8 15h2M12 7h1M12 11h1M12 15h1"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20"/></svg>',
};

// Bölüm başı sola hizalı; etiket kalır (ör. müşterinin istediği "Üretim Anlayışımız")
function sectionHead(label, titleHtml, desc = "") {
  return `<div class="section-head">
    <span class="section-label">${esc(label)}</span>
    <h2 class="section-title">${titleHtml}</h2>
    ${desc ? `<p class="section-desc">${esc(desc)}</p>` : ""}
  </div>`;
}

// Sayılar HTML'de gerçek değeriyle; dile göre binlik ayırıcı ("17.000", "17,000", "17 000")
const numberFmt = new Intl.NumberFormat(localeCode === "ar" ? "ar-u-nu-latn" : localeCode, { maximumFractionDigits: 0 });
function statsHtml() {
  return about.stats
    .map((s) => {
      const n = numberFmt.format(Number(s.value) || 0);
      const value = s.prefix === "%" && localeCode !== "tr" ? `${n}%` : `${s.prefix || ""}${n}${s.suffix || ""}`;
      return `<div class="stat"><strong>${esc(value)}</strong><span>${esc(s.label)}</span></div>`;
    })
    .join("");
}

/* ---------- ürün grupları (kategori → alt grup → ürün) ---------- */
function groupProducts(items) {
  const groups = [];
  for (const p of items) {
    const key = p.subcategory || "";
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, items: [] }));
    g.items.push(p);
  }
  // Ürünler zaten "order" alanına göre sıralı; grup sırası da en küçük sıra numarasına göre oluşur
  // (ör. sıcak suda önce Katı Yakıtlılar, kızgın yağda önce Sıvı/Gaz — ana kategori listesindeki gibi)
  return groups;
}
const CARET = '<svg class="caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

/* ---------- referans kartları ----------
   Logo dosyası varsa (assets/media/refs/<ad-slug>.svg|png|webp|jpg) logo, yoksa firma adı yazı olarak gösterilir.
   Örn. "Abdi İbrahim" → assets/media/refs/abdi-ibrahim.png */
const REF_LOGO_DIR = path.join(ROOT, "assets", "media", "refs");
const refLogoFiles = fs.existsSync(REF_LOGO_DIR) ? fs.readdirSync(REF_LOGO_DIR) : [];
function refSlug(name) {
  const map = { ç: "c", ğ: "g", ı: "i", i̇: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
  return String(name)
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşüâîû]|i̇/g, (ch) => map[ch] || ch)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
function refCard(mode, name) {
  const slug = refSlug(name);
  const file = ["svg", "png", "webp", "jpg"].map((ext) => `${slug}.${ext}`).find((f) => refLogoFiles.includes(f));
  // Logolar eski siteden alınıp tek tip 400x200 (2:1) beyaz zemine oturtuldu
  const inner = file
    ? `<img src="${asset(mode, `assets/media/refs/${file}`)}" alt="${escAttr(name)}" width="400" height="200" loading="lazy" />`
    : `<span class="ref-name">${esc(name)}</span>`;
  return `<li class="ref-card${file ? " ref-card--logo" : ""}">${inner}</li>`;
}

// Ürünler sayfası ve menü aynı sırayı kullanır: kategori → alt grup → ürün "sıra" alanı
function productsInOrder() {
  const inCategories = categories.flatMap((c) =>
    groupProducts(products.filter((p) => p.category === c.key)).flatMap((g) => g.items));
  return [...inCategories, ...products.filter((p) => !inCategories.includes(p))];
}

/* Başlıktaki "Ürünler" menüsü. Durumu ozmaksan-animations.js yönetir; aynı anda yalnızca bir kategori açıktır.
   Masaüstü: solda kategoriler, ortada seçili kategorinin ürünleri, sağda üzerine gelinen ürünün önizlemesi.
   Mobil (≤1150 px): kayan katmanlar — Menü → Ürünler (kategoriler) → Kategori (ürünler). */
const CHEVRON = '<svg class="chev" viewBox="0 0 6 10" aria-hidden="true"><path d="M1 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Mobil katmanlardaki geri düğmesi (Ürünler çekmecesi ve Anasayfa alt menüsü)
const navBack = (label) =>
  `<button type="button" class="nav-back" aria-label="${escAttr(t("nav.back"))}: ${escAttr(label)}">${CHEVRON}<span>${esc(label)}</span></button>`;

/* Başlıktaki "Anasayfa" alt menüsü (müşteri isteği: kullanıcı başlıkları bir listede görmezse yok sanıyor).
   Bölümlere doğrudan gider: Hakkımızda/Tarihçe/Üretim Anlayışımız/Kurumsal Yaklaşımımız → Kurumsal sayfasındaki başlık,
   Sektörler → Sektörler sayfası ("Tüm Sektörleri Keşfedin" ile aynı), İhracat ve Merak Edilenler → ana sayfadaki bölüm.
   Ürünler çekmecesinden ayrı ve basit: masaüstünde küçük açılır liste, mobilde (≤1150 px) kayan katman. Durumu ozmaksan-animations.js yönetir. */
function homeSub(mode) {
  const homeLabel = nav.find((n) => n.href === "index")?.label || t("nav.home");
  const items = [
    [t("home.aboutLabel"), `${link(mode, "kurumsal")}#hakkimizda`],
    [t("history.label"), `${link(mode, "kurumsal")}#tarihce`],
    [t("page.values"), `${link(mode, "kurumsal")}#uretim-anlayisimiz`],
    [t("corporate.sectionLabel"), `${link(mode, "kurumsal")}#kurumsal-yaklasimimiz`],
    [t("home.sectors"), link(mode, "sektorler")],
    [t("home.export"), `${link(mode, "index")}#ihracat`],
    [String(t("home.faqTitle")).replace(/<[^>]*>/g, ""), `${link(mode, "index")}#sss`],
  ];
  return `<div class="nav-sub" id="nav-sub-home">
          <div class="nav-layer-head">${navBack(t("aria.menu"))}</div>
          <a class="nav-sub-all" href="${link(mode, "index")}">${esc(homeLabel)} ${ICON.arrow}</a>
          <ul class="nav-sub-list" aria-label="${escAttr(homeLabel)}">
            ${items.map(([label, href]) => `<li><a href="${href}">${esc(label)}</a></li>`).join("\n            ")}
          </ul>
        </div>`;
}

function productsDrawer(mode) {
  const productsLabel = nav.find((n) => n.href === "urunler")?.label || t("nav.products");
  const back = navBack;
  // Tüm kategoriler basılır; ürünü olmayan kategori gizli kalır. Panelden ürün eklenip silinince
  // ozmaksan-live-content.js listeleri content/catalog.json'a göre build beklemeden günceller.
  const cats = categories.map((c) => ({ c, items: products.filter((p) => p.category === c.key) }));
  const catItems = cats
    .map(({ c, items }) => `<li${items.length ? "" : " hidden"}><button type="button" class="nav-cat-btn" id="navcat-${c.key}-btn" data-cat="${c.key}" aria-controls="navcat-${c.key}" aria-expanded="false"><span>${esc(c.label)}</span>${CHEVRON}</button></li>`)
    .join("\n              ");
  const panels = cats
    .map(({ c, items }) => {
      const groups = groupProducts(items)
        .map((g) => `${g.key ? `<p class="nav-subcat" data-subcat="${escAttr(g.key)}">${esc(t(`subcat.${g.key}`))}</p>` : ""}<ul class="nav-prod-list">${g.items
          .map((p) => `<li><a href="${link(mode, productSlug(p))}" data-live-pname="${escAttr(p.slug)}" data-img="${escAttr(asset(mode, p.image))}" data-tagline="${escAttr(p.tagline || "")}">${esc(p.name)}</a></li>`)
          .join("")}</ul>`)
        .join("\n              ");
      return `<div class="nav-cat-panel" id="navcat-${c.key}" data-cat="${c.key}" role="group" aria-labelledby="navcat-${c.key}-btn"${items.length ? "" : " hidden"}>
              <div class="nav-layer-head">${back(productsLabel)}</div>
              <a class="nav-cat-all" href="${link(mode, c.slug)}">${esc(c.label)} ${ICON.arrow}</a>
              ${groups}
            </div>`;
    })
    .join("\n            ");
  return `<div class="nav-drawer" id="nav-drawer">
        <div class="nav-drawer-inner">
          <div class="nav-cats">
            <div class="nav-layer-head">${back(t("aria.menu"))}<p class="nav-layer-title">${esc(productsLabel)}</p></div>
            <ul class="nav-cat-list">
              ${catItems}
            </ul>
            <a class="nav-drawer-all" href="${link(mode, "urunler")}">${esc(t("nav.allProducts"))} ${ICON.arrow}</a>
          </div>
          <div class="nav-panels" data-subcats="${jsonAttr({ sivigaz: t("subcat.sivigaz"), kati: t("subcat.kati") })}">
            ${panels}
          </div>
          <a class="nav-preview" href="${link(mode, "urunler")}" tabindex="-1" aria-hidden="true">
            <span class="nav-preview-media"><img alt="" decoding="async" /></span>
            <strong class="nav-preview-name"></strong>
            <span class="nav-preview-tag"></span>
            <span class="nav-preview-more">${esc(t("product.view"))} ${ICON.arrow}</span>
          </a>
        </div>
      </div>`;
}

/* ---------- chrome ---------- */
function header(mode, active, pageSlug = active) {
  const links = nav
    .map((n) => {
      const a = `<a href="${link(mode, n.href)}"${n.href === active ? ' class="active"' : ""}>${esc(n.label)}</a>`;
      // "has-drawer" sınıfı yalnızca Ürünler'de: animations.js çekmeceyi bu sınıfla bulur
      if (n.href === "index") {
        return `<div class="nav-item has-sub">
        ${a}<button type="button" class="nav-sub-toggle" aria-expanded="false" aria-controls="nav-sub-home" aria-label="${escAttr(t("nav.homeMenu"))}">${CARET}</button>
        ${homeSub(mode)}
      </div>`;
      }
      if (n.href !== "urunler") return a;
      return `<div class="nav-item has-drawer">
        ${a}<button type="button" class="nav-drawer-toggle" aria-expanded="false" aria-controls="nav-drawer" aria-label="${escAttr(t("nav.productsMenu"))}">${CARET}</button>
        ${productsDrawer(mode)}
      </div>`;
    })
    .join("\n        ");
  return `<header class="site-header" id="top">
    <div class="header-inner">
      <a href="${link(mode, "index")}" class="logo">
        <img src="${asset(mode, "assets/media/logo-cropped.png")}" alt="${escAttr(company.brand)} — ${escAttr(company.slogan)}" width="213" height="44" />
      </a>
      <nav class="main-nav" id="main-nav" aria-label="${escAttr(t("aria.mainNav"))}">
        <div class="mnav-body">
        ${links}
        <a href="${link(mode, "iletisim")}" class="btn btn-primary mnav-cta">${esc(t("cta.quote"))} ${ICON.arrow}</a>
        </div>
      </nav>
      <div class="lang-switcher" aria-label="${escAttr(t("lang.switch"))}">
        ${langSwitcher(pageSlug)}
      </div>
      <a href="${link(mode, "iletisim")}" class="btn btn-primary btn-sm">${esc(t("cta.quote"))}</a>
      <button type="button" class="menu-toggle" aria-label="${escAttr(t("aria.menu"))}" aria-expanded="false" aria-controls="main-nav"><span></span><span></span><span></span></button>
    </div>
  </header>
  <div class="nav-overlay" aria-hidden="true"></div>`;
}

function footer(mode) {
  const s = company.social;
  const social = `<div class="footer-social">
        <a href="${escAttr(s.instagram)}" data-live-co="social.instagram" target="_blank" rel="noopener" aria-label="Instagram">${ICON.instagram}</a>
        <a href="${escAttr(s.linkedin)}" data-live-co="social.linkedin" target="_blank" rel="noopener" aria-label="LinkedIn">${ICON.linkedin}</a>
        <a href="${escAttr(s.youtube)}" data-live-co="social.youtube" target="_blank" rel="noopener" aria-label="YouTube">${ICON.youtube}</a>
      </div>`;
  const catLinks = categories
    .map((c) => `<li><a href="${link(mode, c.slug)}">${esc(c.label)}</a></li>`)
    .join("\n          ");
  const quick = nav.slice(1)
    .map((n) => `<li><a href="${link(mode, n.href)}">${esc(n.label)}</a></li>`)
    .join("\n          ");
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <img src="${asset(mode, "assets/media/logo-cropped.png")}" alt="${escAttr(company.brand)}" width="190" height="40" />
        <p>${t("footer.blurb", { founded: company.founded })}</p>
        ${social}
      </div>
      <div>
        <h4>${esc(t("footer.corporate"))}</h4>
        <ul>${quick}</ul>
      </div>
      <div>
        <h4>${esc(t("footer.productGroups"))}</h4>
        <ul>${catLinks}</ul>
      </div>
      <div>
        <h4>${esc(t("footer.contact"))}</h4>
        <ul class="footer-contact">
          <li>${ICON.pin}<span data-live-co="address">${esc(company.address)}</span></li>
          <li>${ICON.phone}<a href="tel:${escAttr(company.phones[0].replace(/\s/g, ""))}" data-live-co="phone">${esc(company.phones[0])}</a></li>
          <li>${ICON.mail}<a href="mailto:${escAttr(company.email)}" data-live-co="email">${esc(company.email)}</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <div class="container">
        <p>© ${new Date().getFullYear()} ${esc(company.legalName)} — ${esc(t("footer.rights"))}</p>
        <p>${esc(company.slogan)} · <span>${esc(company.sloganEn)}</span></p>
        <p class="footer-credit">${esc(t("footer.credit"))} <a href="https://www.linkedin.com/in/g%C3%B6khan-can-%C3%B6zdemir-6b59b7246/" target="_blank" rel="noopener">Gökhan Can Özdemir</a></p>
      </div>
    </div>
  </footer>`;
}

function bodyInner(mode, active, main, pageSlug = active) {
  return `${header(mode, active, pageSlug)}
  <main>
${main}
  </main>
  ${footer(mode)}`;
}

// Ürün kartı haber kartıyla aynı sade yapıda: görsel, seri kodu (haberdeki tarih yerinde), ad, kısa açıklama, İncele.
// anchorId: Ürünler sayfasında her kategorinin ilk kartı eski "urunler#buhar" bağlantılarının hedefidir (artık kategori sayfaları var).
function productCard(mode, p, anchorId = "") {
  const href = link(mode, productSlug(p));
  return `<article class="news-card product-tile"${anchorId ? ` id="${escAttr(anchorId)}"` : ""} data-product-slug="${escAttr(p.slug)}">
        <a class="news-card-media" href="${href}"><img src="${escAttr(asset(mode, p.image))}" alt="${escAttr(p.name)}" loading="lazy" /></a>
        <div class="news-card-body">
          <span class="news-date">${p.series ? esc(p.series) : "&nbsp;"}</span>
          <h3><a href="${href}">${esc(p.name)}</a></h3>
          <p>${esc(p.tagline)}</p>
          <a href="${href}" class="news-link">${esc(t("product.view"))} ${ICON.arrow}</a>
        </div>
      </article>`;
}

/* Canlı listeler: ozmaksan-live-content.js content/catalog.json'a göre yeni ürün/haberi ekler, silineni çıkarır, sırayı
   düzeltir (panel kaydı build almaz). category: yalnızca o kategori (benzer ürünler); anchors: kategori ilk kartına id. */
function productListAttrs({ category = null, exclude = null, limit = 0, anchors = false } = {}) {
  return [
    `data-live-list="products"`,
    `data-cat-order="${escAttr(categories.map((c) => c.key).join(","))}"`,
    category !== null ? `data-category="${escAttr(category)}"` : "",
    exclude !== null ? `data-exclude="${escAttr(exclude)}"` : "",
    limit ? `data-limit="${limit}"` : "",
    anchors ? "data-anchors" : "",
    `data-label-view="${escAttr(t("product.view"))}"`,
  ].filter(Boolean).join(" ");
}
function newsListAttrs({ exclude = "", limit = 0 } = {}) {
  return [
    `data-live-list="news"`,
    exclude ? `data-exclude="${escAttr(exclude)}"` : "",
    limit ? `data-limit="${limit}"` : "",
    `data-label-more="${escAttr(t("news.readMore"))}"`,
  ].filter(Boolean).join(" ");
}

function newsCard(mode, n, featured = false) {
  const img = n.image
    ? `<img src="${escAttr(asset(mode, n.image))}" alt="${escAttr(n.title)}" loading="lazy" />`
    : `<div class="news-card-placeholder">${ICON.web}</div>`;
  return `<article class="news-card${featured ? " news-card-featured" : ""}" data-news-slug="${escAttr(n.slug)}">
        <a class="news-card-media" href="${link(mode, newsSlug(n))}">${img}</a>
        <div class="news-card-body">
          <time class="news-date" datetime="${escAttr(n.date)}">${esc(n.dateLabel || formatNewsDate(n.date))}</time>
          <h3><a href="${link(mode, newsSlug(n))}">${esc(n.title)}</a></h3>
          <p>${mdInline(n.excerpt)}</p>
          <a href="${link(mode, newsSlug(n))}" class="news-link">${esc(t("news.readMore"))} ${ICON.arrow}</a>
        </div>
      </article>`;
}

function specTable(p) {
  if (!p.specs) return "";
  const head = p.specs.columns.map((c) => `<th>${esc(c)}</th>`).join("");
  const rows = p.specs.rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("\n            ");
  return `<div class="spec-table-wrap">
        <h3 class="block-title">${esc(t("product.specTable"))}</h3>
        <table class="spec-table">
          <thead><tr>${head}</tr></thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
        <p class="spec-note">${esc(t("product.specNote"))}</p>
      </div>`;
}

/* ---------- page: home ---------- */
function homeMain(mode) {
  const featuredSlugs = featuredProducts?.length
    ? featuredProducts
    : ["steamax-buhar-kazanlari", "maxidens-sicak-su-kazanlari", "scotchsuper-kizgin-su-kazanlari", "tempoil-kizgin-yag-kazanlari", "automass-sicak-su-kazanlari", "econox-sicak-su-kazanlari"];
  // Panelde ürünün adresi (slug) ya da dosya adı yazılabilir
  const featured = featuredSlugs
    .map((s) => products.find((p) => p.slug === s) || products.find((p) => p.file === s))
    .filter(Boolean);
  const stats = statsHtml();
  // Ana sayfa Hakkımızda: kuruluş paragrafı (intro[0]) Kurumsal sayfada kalır; burada üretim/süreç/pazar paragrafları
  const aboutIdx = about.intro.length > 5 ? [3, 4, 5] : about.intro.length > 3 ? [3] : [0, 1];
  const aboutParas = aboutIdx
    .filter((i) => about.intro[i])
    .map((i) => `<p data-live-site="about.intro.${i}">${mdInline(about.intro[i])}</p>`)
    .join("\n          ");
  // Sektör şeridi: kesintisiz kayma için liste iki kez basılır, ikinci kopya ekran okuyuculardan gizlenir
  const sectorPills = sectors.map((s, i) => `<li class="sector-pill" data-live-site="sectors.${i}">${esc(s)}</li>`).join("");
  const refCards = references.map((r) => refCard(mode, r)).join("\n          ");
  const certItems = certs.slice(0, 8).map((c) => `<li><strong>${esc(c.code)}</strong><span>${esc(c.note)}</span></li>`).join("\n        ");
  const countryItems = exportCountries.map((c) => `<li>${esc(c)}</li>`).join("\n        ");
  const faqItems = faq.map((f, i) => `<details class="faq-item"${i === 0 ? " open" : ""}>
          <summary data-live-site="faq.${i}.q">${esc(f.q)}</summary>
          <p data-live-site="faq.${i}.a">${mdInline(f.a)}</p>
        </details>`).join("\n        ");

  return `    <section class="hero" aria-label="${escAttr(t("aria.hero"))}">
      <div class="hero-media">
        <video class="hero-video" autoplay muted loop playsinline webkit-playsinline
          preload="metadata"
          poster="${asset(mode, "assets/media/hero-poster.jpg")}">
          <source src="${asset(mode, "assets/media/hero-web-giris.mp4")}" type="video/mp4" />
        </video>
        <div class="hero-overlay"></div>
      </div>
      <div class="container hero-inner">
        <div class="hero-text">
          <p class="hero-badge">${t("hero.badge", { founded: company.founded, years: company.years })}</p>
          <h1>${t("hero.title")}</h1>
          <p class="hero-desc">${esc(t("hero.desc"))}</p>
          <div class="hero-actions">
            <a href="${link(mode, "urunler")}" class="btn btn-primary btn-lg">${esc(t("hero.products"))} ${ICON.arrow}</a>
            <a href="${link(mode, "iletisim")}" class="btn btn-outline btn-lg">${esc(t("cta.quoteFull"))}</a>
          </div>
        </div>
      </div>
    </section>

    <section class="section about about-home">
      <div class="container about-grid">
        <div class="about-visual">
          <div class="about-img-stack"><img src="${asset(mode, pageMedia?.homeAbout || "assets/media/home-factory.jpg")}" alt="${escAttr(t("alt.homeAbout", { brand: company.brand }))}" loading="lazy" /></div>
        </div>
        <div class="about-text">
          <span class="section-label">${esc(t("home.aboutLabel"))}</span>
          <h2 class="section-title">${t("home.aboutTitle")}</h2>
          ${aboutParas}
          <div class="about-stats">${stats}</div>
          <a href="${link(mode, "kurumsal")}" class="btn btn-blue">${esc(t("nav.corporate"))} ${ICON.arrow}</a>
        </div>
      </div>
    </section>

    <section class="section" id="urunler">
      <div class="container">
        ${sectionHead(t("home.productGroups"), t("home.productGroupsTitle"), t("home.productGroupsDesc"))}
        <div class="products-grid" data-live-prune="products">
        ${featured.map((p) => productCard(mode, p)).join("\n        ")}
        </div>
        <div class="center-cta"><a href="${link(mode, "urunler")}" class="btn btn-primary btn-lg">${esc(t("home.allProducts"))} ${ICON.arrow}</a></div>
      </div>
    </section>

    <section class="section sectors sectors-home">
      <div class="container">${sectionHead(t("home.sectors"), t("home.sectorsTitle"), t("home.sectorsDesc"))}</div>
      <div class="sectors-marquee">
        <div class="sectors-marquee-wrap">
          <div class="sectors-marquee-track">
            <ul class="sector-pills">${sectorPills}</ul>
            <ul class="sector-pills" aria-hidden="true">${sectorPills}</ul>
          </div>
        </div>
      </div>
      <div class="container center-cta"><a href="${link(mode, "sektorler")}" class="btn btn-outline">${esc(t("home.allSectors"))} ${ICON.arrow}</a></div>
    </section>

    <section class="cta-band">
      <div class="container cta-inner">
        <div><h2>${esc(t("home.engineering"))}</h2><p>${esc(t("home.engineeringDesc"))}</p></div>
        <a href="${link(mode, "iletisim")}" class="btn btn-ghost btn-lg">${esc(t("cta.quoteRequest"))} ${ICON.arrow}</a>
      </div>
    </section>

    <section class="section refs-home">
      <div class="container">
        ${sectionHead(t("home.references"), t("home.referencesTitle"), t("home.referencesDesc"))}
        <div class="ref-carousel" data-ref-carousel>
          <ul class="ref-track" tabindex="0" aria-label="${escAttr(t("home.references"))}">
          ${refCards}
          </ul>
          <div class="ref-controls">
            <div class="ref-dots"></div>
            <div class="ref-arrows">
              <button type="button" class="ref-arrow ref-prev" aria-label="${escAttr(t("aria.prev"))}">${ICON.arrow}</button>
              <button type="button" class="ref-arrow ref-next" aria-label="${escAttr(t("aria.next"))}">${ICON.arrow}</button>
            </div>
          </div>
        </div>
        <div class="center-cta"><a href="${link(mode, "referanslar")}" class="btn btn-primary">${esc(t("home.allReferences"))} ${ICON.arrow}</a></div>
      </div>
    </section>

    <section class="section news-home">
      <div class="container">
        ${sectionHead(t("home.news"), t("home.newsTitle"), t("home.newsDesc"))}
        <div class="news-grid" ${newsListAttrs({ limit: 4 })}>
        ${news.slice(0, 4).map((n) => newsCard(mode, n)).join("\n        ")}
        </div>
        <div class="center-cta"><a href="${link(mode, "haberler")}" class="btn btn-outline">${esc(t("home.allNews"))} ${ICON.arrow}</a></div>
      </div>
    </section>

    <section class="section sectors">
      <div class="container">
        ${sectionHead(t("home.certs"), t("home.certsTitle"))}
        <ul class="index-list index-list--pairs">
        ${certItems}
        </ul>
        <div class="center-cta"><a href="${link(mode, "sertifikalar")}" class="btn btn-outline">${esc(t("home.allCerts"))} ${ICON.arrow}</a></div>
      </div>
    </section>

    <section class="section export" id="ihracat">
      <div class="container">
        ${sectionHead(t("home.export"), t("home.exportTitle", { count: exportCountries.length }), t("home.exportDesc"))}
        <div class="export-map-wrap">
          <div id="export-map" class="export-map" role="img" aria-label="${escAttr(t("aria.exportMap", { brand: company.brand }))}">
            ${exportSvg}
          </div>
          <div class="export-map-legend">
            <span class="export-legend-item export-legend-hub"><i></i> ${esc(t("home.exportHub"))}</span>
            <span class="export-legend-item export-legend-country"><i></i> ${esc(t("home.exportCountry"))}</span>
            <span class="export-legend-item export-legend-route"><i></i> ${esc(t("home.exportRoute"))}</span>
          </div>
        </div>
        <ul class="export-countries">
        ${countryItems}
        </ul>
      </div>
    </section>

    <section class="section" id="sss">
      <div class="container faq-grid">
        <div class="faq-intro">
          <span class="section-label">${esc(t("home.faqAbbr"))}</span>
          <h2 class="section-title">${t("home.faqTitle")}</h2>
          <p class="section-desc">${esc(t("home.faqDesc"))}</p>
          <a href="${link(mode, "iletisim")}" class="btn btn-blue">${esc(t("home.contactUs"))} ${ICON.arrow}</a>
        </div>
        <div class="faq-list">
        ${faqItems}
        </div>
      </div>
    </section>`;
}

/* ---------- page: urunler ---------- */
function urunlerMain(mode) {
  // Haberler sayfası gibi düz ızgara; üstte kategori sayfalarının bağlantıları. Sıra: kategori → alt grup → ürün "sıra" alanı.
  const ordered = productsInOrder();
  const anchored = new Set();
  const cards = ordered
    .map((p) => {
      const anchor = p.category && !anchored.has(p.category) ? (anchored.add(p.category), p.category) : "";
      return productCard(mode, p, anchor);
    })
    .join("\n        ");

  return `    ${pageHero(mode, t("page.products"), t("page.productsTitle"), t("page.productsDesc"), "factory-production.jpg", "heroProducts")}
    <section class="section products-page-section">
      <div class="container">
        ${categoryNav(mode, "")}
        <div class="news-grid news-grid-all" ${productListAttrs({ anchors: true })}>
        ${cards}
        </div>
      </div>
    </section>
    ${ctaBand(mode)}`;
}

/* Kategori bağlantıları (Ürünler ve kategori sayfalarının üstünde): Tüm Ürünler + her kategori.
   Ürünü olmayan kategori gizli basılır. */
function categoryNav(mode, activeKey) {
  const item = (slug, label, active, hidden) =>
    `<a href="${link(mode, slug)}"${active ? ' aria-current="page"' : ""}${hidden ? " hidden" : ""}>${esc(label)}</a>`;
  const items = [
    item("urunler", t("nav.allProducts"), !activeKey, false),
    ...categories.map((c) => item(c.slug, c.label, c.key === activeKey, c.key !== activeKey && !products.some((p) => p.category === c.key))),
  ].join("\n          ");
  return `<nav class="cat-nav" aria-label="${escAttr(t("footer.productGroups"))}">
          ${items}
        </nav>`;
}

/* ---------- page: kategori (ör. /buhar-kazanlari) ----------
   Kategorinin ürünleri listelenir; ürün sayfaları da kökte (ör. /steamax-buhar-kazanlari).
   Panelden eklenen/silinen ürünü canlı içerik betiği bu listeye ekler/çıkarır (data-category). */
function categoryMain(mode, c) {
  const items = productsInOrder().filter((p) => p.category === c.key);
  return `    ${pageHero(mode, t("page.products"), esc(c.label), c.desc, "factory-production.jpg", "heroProducts")}
    <section class="section products-page-section">
      <div class="container">
        ${categoryNav(mode, c.key)}
        <div class="news-grid news-grid-all" ${productListAttrs({ category: c.key })}>
        ${items.map((p) => productCard(mode, p)).join("\n        ")}
        </div>
      </div>
    </section>
    ${ctaBand(mode)}`;
}

/* ---------- media gallery (scroll-snap carousel) ---------- */
function mediaGallery(mode, images, alt, extraClass = "") {
  const list = [...new Set(images.filter(Boolean))];
  if (!list.length) return "";
  if (list.length === 1) {
    return `<img src="${asset(mode, list[0])}" alt="${escAttr(alt)}" />`;
  }
  const slides = list
    .map((img, i) => `<div class="gallery-slide"><img src="${asset(mode, img)}" alt="${escAttr(alt)} — ${i + 1}"${i ? ' loading="lazy"' : ""} /></div>`)
    .join("\n            ");
  const dots = list.map((_, i) => `<button type="button" class="gallery-dot${i ? "" : " active"}" data-index="${i}" aria-label="${i + 1}"></button>`).join("");
  return `<div class="media-gallery ${extraClass}" data-gallery>
          <div class="gallery-track">
            ${slides}
          </div>
          <button type="button" class="gallery-arrow gallery-prev" aria-label="${escAttr(t("aria.prev"))}">${ICON.arrow}</button>
          <button type="button" class="gallery-arrow gallery-next" aria-label="${escAttr(t("aria.next"))}">${ICON.arrow}</button>
          <div class="gallery-dots">${dots}</div>
        </div>`;
}

/* ---------- page: product detail ---------- */
function productMain(mode, p) {
  const related = productsInOrder().filter((r) => r.category === p.category && r.slug !== p.slug).slice(0, 3);
  // Hızlı özellikler: ürün dokümanındaki tablo birebir (quickSpecs); seri/model kodu en üstte ve çevrilmez
  const seriesRow = p.series
    ? `<div class="qs-series"><dt>${esc(t("spec.series"))}</dt><dd>${esc(p.series)}</dd></div>`
    : "";
  const quickRows = (p.quickSpecs?.length
    ? p.quickSpecs.map((q) => [q.label, q.value])
    : [[t("spec.fuel"), p.fuel], [t("spec.type"), p.type], [t("spec.capacity"), p.capacity],
       [t("spec.pressure"), p.pressure], [t("spec.efficiency"), p.efficiency]])
    .filter(([k, v]) => k && v && v !== "—")
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  const quick = seriesRow + quickRows;
  // Öne çıkan özellikler: tüm ürünlerde aynı standart (tik); metne yazılmış "•" işaretleri atılır
  const features = p.features.map((f) => `<li>${ICON.check}<span>${mdInline(stripBullet(f))}</span></li>`).join("\n          ");
  const usage = p.usage
    ? `<div class="usage-block"><h3 class="block-title">${esc(t("product.usage"))}</h3><div class="usage-chips">${p.usage.map((u) => `<span>${esc(u)}</span>`).join("")}</div></div>`
    : "";
  // Benzer ürünler: boşsa gizli basılır; canlı içerik betiği katalogdan doldurur (panelden eklenen ürün dahil)
  const catLabel = categories.find((c) => c.key === p.category)?.label || "";
  const relatedHtml = `<section class="section sectors" data-live-related${related.length ? "" : " hidden"}><div class="container">
        ${sectionHead(t("product.similar"), esc(catLabel))}
        <div class="products-grid" ${productListAttrs({ category: p.category || "", exclude: p.slug, limit: 3 })}>${related.map((r) => productCard(mode, r)).join("")}</div>
      </div></section>`;
  // Panelden gelen değişiklikleri (galeri, PDF, özellikler…) sayfanın dilinde kurmak için gereken arayüz metinleri
  const labels = {
    prev: t("aria.prev"), next: t("aria.next"), doc: t("product.catalogDownload"), features: t("product.features"),
    fuel: t("spec.fuel"), type: t("spec.type"), capacity: t("spec.capacity"), pressure: t("spec.pressure"), efficiency: t("spec.efficiency"),
    cats: Object.fromEntries(categories.map((c) => [c.key, c.label])),
    catSlugs: Object.fromEntries(categories.map((c) => [c.key, c.slug])),
  };
  const intro = descBlocks(p.intro);
  // Kategori sayfası ürünün üst sayfasıdır (Ana Sayfa › Ürünler › Buhar Kazanları › ürün). 404 şablonunda boş ve gizlidir;
  // canlı içerik betiği ürünün kategorisine göre doldurur.
  const cat = categoryOf(p.category);
  const catSep = ICON.arrow.replace("<svg", `<svg data-live="crumbCatSep"${cat ? "" : ' style="display:none"'}`);
  const crumbCat = `<a href="${link(mode, cat ? cat.slug : "urunler")}" data-live="crumbCat"${cat ? "" : " hidden"}>${esc(cat?.label || "")}</a> ${catSep} `;

  return `    <div data-live-product="${escAttr(p.file || p.slug)}" data-slug="${escAttr(p.slug)}" data-category="${escAttr(p.category || "")}" data-labels="${jsonAttr(labels)}">
    <nav class="breadcrumb"><div class="container"><a href="${link(mode, "index")}">${esc(t("breadcrumb.home"))}</a> ${ICON.arrow} <a href="${link(mode, "urunler")}">${esc(t("breadcrumb.products"))}</a> ${ICON.arrow} ${crumbCat}<span data-live="crumb">${esc(p.name)}</span></div></nav>
    <section class="section product-hero-sec">
      <div class="container product-hero">
        <div class="product-hero-media">${mediaGallery(mode, [p.image, ...(p.images || [])], p.name)}</div>
        <div class="product-hero-info">
          <h1 data-live="name">${esc(p.name)}</h1>
          <p class="product-tagline" data-live="tagline">${esc(p.tagline)}</p>
          <dl class="quick-specs" data-live="quickSpecs" data-series-label="${escAttr(t("spec.series"))}">${quick}</dl>
          <div class="product-hero-actions" data-pdf="${escAttr(p.pdf || "")}">
            <a href="${link(mode, "iletisim")}" class="btn btn-primary btn-lg">${esc(t("cta.quote"))} ${ICON.arrow}</a>
            ${p.pdf ? `<a href="${escAttr(asset(mode, p.pdf))}" target="_blank" rel="noopener" class="btn btn-outline btn-lg btn-doc" data-live="pdf">${ICON.doc} ${esc(t("product.catalogDownload"))}</a>` : ""}
          </div>
        </div>
      </div>
    </section>
    <section class="section product-detail">
      <div class="container product-detail-grid${features ? "" : " product-detail-grid--single"}">
        <div class="product-desc">
          <h2 class="section-title">${esc(t("product.description"))}</h2>
          <div class="desc" data-live="intro">
          ${intro}
          </div>
          ${usage}
        </div>
        ${features ? `<aside class="product-features">
          <h3 class="block-title">${esc(t("product.features"))}</h3>
          <ul class="feature-list" data-live="features">
          ${features}
          </ul>
        </aside>` : ""}
      </div>
      <div class="container">${specTable(p)}</div>
    </section>
    ${relatedHtml}
    ${ctaBand(mode)}
    </div>`;
}

/* ---------- page: kurumsal ---------- */
function kurumsalMain(mode) {
  const stats = statsHtml();
  const values = [
    [t("value.engineering"), t("value.engineeringDesc")],
    [t("value.quality"), t("value.qualityDesc")],
    [t("value.traceability"), t("value.traceabilityDesc")],
    [t("value.sustainability"), t("value.sustainabilityDesc")],
  ].map(([title, desc]) => `<div class="value-card"><h3>${esc(title)}</h3><p>${esc(desc)}</p></div>`).join("\n        ");
  const missionCards = [
    [t("corporate.vision"), corporate?.vision, "corporate.vision"],
    [t("corporate.mission"), corporate?.mission, "corporate.mission"],
    [t("corporate.companies"), corporate?.companies, "corporate.companies"],
  ].filter(([, text]) => text)
    .map(([title, text, key]) => `<div class="mission-card"><h3>${esc(title)}</h3><div data-live-site="${key}">${mdBlocks(text)}</div></div>`)
    .join("\n        ");
  // Tarihçe (site.json → history): yıl, başlık, metin; istenirse küçük görsel (ör. 1993 logosu)
  const timeline = history
    .map((h, i) => `<li class="timeline-item">
            <span class="timeline-year">${esc(h.year)}</span>
            <div class="timeline-body">
              ${h.image ? `<img class="timeline-img" src="${asset(mode, h.image)}" alt="${escAttr(`${company.brand} ${h.year}`)}" loading="lazy" />` : ""}
              <h3 data-live-site="history.${i}.title">${esc(h.title)}</h3>
              <p data-live-site="history.${i}.text">${mdInline(h.text)}</p>
            </div>
          </li>`)
    .join("\n          ");
  const historySection = history.length
    ? `<section class="section history" id="tarihce">
      <div class="container">
        ${sectionHead(t("history.label"), t("history.title"), t("history.desc"))}
        <ol class="timeline">
          ${timeline}
        </ol>
        ${historyOutro ? `<p class="timeline-outro" data-live-site="historyOutro">${mdInline(historyOutro)}</p>` : ""}
      </div>
    </section>`
    : "";

  return `    ${pageHero(mode, t("page.corporate"), t("page.corporateTitle"), t("page.corporateDesc"), "corporate-wide.jpg", "heroCorporate")}
    <section class="section about" id="hakkimizda">
      <div class="container about-grid">
        <div class="about-visual">
          <div class="about-img-stack"><img src="${asset(mode, pageMedia?.corporateAbout || "assets/media/factory-2026.jpg")}" alt="${escAttr(t("page.factoryAlt"))}" loading="lazy" /></div>
        </div>
        <div class="about-text">
          <span class="section-label">${esc(t("home.aboutLabel"))}</span>
          <h2 class="section-title">${t("page.corporateProfile")}</h2>
          ${about.intro.map((para, i) => `<p data-live-site="about.intro.${i}">${mdInline(para)}</p>`).join("\n          ")}
          <div class="about-stats">${stats}</div>
        </div>
      </div>
    </section>
    ${historySection}
    <section class="section sectors" id="uretim-anlayisimiz">
      <div class="container">
        ${sectionHead(t("page.values"), t("page.valuesTitle"))}
        <div class="value-grid">
        ${values}
        </div>
      </div>
    </section>
    <section class="section process" id="kurumsal-yaklasimimiz">
      <div class="container">
        ${sectionHead(t("corporate.sectionLabel"), t("corporate.sectionTitle"))}
        <div class="mission-grid">
        ${missionCards}
        </div>
      </div>
    </section>
    ${ctaBand(mode)}`;
}

/* ---------- page: haberler ---------- */
function haberlerMain(mode) {
  const cards = news.map((n) => newsCard(mode, n)).join("\n        ");
  return `    ${pageHero(mode, t("page.news"), t("page.newsTitle"), t("page.newsDesc"), "factory-aerial.jpg", "heroNews")}
    <section class="section">
      <div class="container">
        <div class="news-grid news-grid-all" ${newsListAttrs()}>
        ${cards}
        </div>
      </div>
    </section>
    ${ctaBand(mode)}`;
}

function newsDetailMain(mode, n) {
  const related = news.filter((x) => x.slug !== n.slug).slice(0, 3);
  const rawBody = String(n.body || "");
  const bodyHtml =
    /\n\s*\n/.test(rawBody) || /\*\*/.test(rawBody)
      ? mdBlocks(rawBody)
      : rawBody
          .split(/(?<=[.!?])\s+/)
          .filter(Boolean)
          .map((p) => `<p>${mdInline(p)}</p>`)
          .join("\n          ");
  const galleryHtml = mediaGallery(mode, [n.image, ...(n.images || [])], n.title);
  const img = galleryHtml
    ? `<figure class="news-detail-figure">${galleryHtml}</figure>`
    : "";
  return `    <article class="news-detail" data-live-news="${escAttr(n.file || n.slug)}" data-slug="${escAttr(n.slug)}" data-label-prev="${escAttr(t("aria.prev"))}" data-label-next="${escAttr(t("aria.next"))}">
      <div class="container news-detail-inner">
        <nav class="breadcrumb" aria-label="Konum">
          <a href="${link(mode, "index")}">${esc(t("breadcrumb.home"))}</a><span>/</span>
          <a href="${link(mode, "haberler")}">${esc(t("breadcrumb.news"))}</a><span>/</span>
          <span data-live="crumb">${esc(n.title.length > 50 ? `${n.title.slice(0, 50)}…` : n.title)}</span>
        </nav>
        <header class="news-detail-head">
          <time datetime="${escAttr(n.date)}" data-live="date">${esc(n.dateLabel || formatNewsDate(n.date))}</time>
          <h1 data-live="title">${esc(n.title)}</h1>
        </header>
        ${img}
        <div class="news-detail-body" data-live="body">
          ${bodyHtml}
        </div>
        ${related.length ? `<section class="news-related">
          <h2 class="block-title">${esc(t("news.other"))}</h2>
          <div class="news-grid news-grid-compact" ${newsListAttrs({ exclude: n.slug, limit: 3 })}>
          ${related.map((r) => newsCard(mode, r)).join("\n          ")}
          </div>
        </section>` : ""}
        <div class="news-back"><a href="${link(mode, "haberler")}" class="btn btn-outline">${esc(t("news.allBack"))}</a></div>
      </div>
    </article>
    ${ctaBand(mode)}`;
}

/* ---------- page: referanslar ---------- */
function referanslarMain(mode) {
  // Üstteki 6 fotoğraflık galeri (ref-photo-grid) müşteri isteğiyle şimdilik kaldırıldı; yerine firma logoları kartlarda
  const grid = references.map((r) => refCard(mode, r)).join("\n        ");
  const fileBtn = referencesFile
    ? `<div class="center-cta"><a href="${asset(mode, referencesFile)}" target="_blank" rel="noopener" class="btn btn-primary btn-lg">${esc(t("page.referencesFileBtn"))} ${ICON.arrow}</a></div>`
    : "";
  return `    ${pageHero(mode, t("nav.references"), t("page.referencesTitle"), t("page.referencesDesc"), "corporate-hero.jpg", "heroReferences")}
    <section class="section">
      <div class="container">
        <ul class="ref-wall">
        ${grid}
        </ul>
        ${fileBtn}
      </div>
    </section>
    ${ctaBand(mode)}`;
}

/* ---------- page: sertifikalar ---------- */
function sertifikalarMain(mode) {
  // Standart grupları (site.json → certGroups); yoksa eski düz sertifika listesi
  const grid = certGroups.length
    ? certGroups.map((g, gi) => `<div class="cert-group">
          <h2 class="cert-group-title" data-live-site="certGroups.${gi}.title">${esc(g.title)}</h2>
          <ul class="cert-list">
            ${g.items.map((c, ci) => `<li><strong>${esc(c.code)}</strong><span data-live-site="certGroups.${gi}.items.${ci}.note">${esc(c.note)}</span></li>`).join("\n            ")}
          </ul>
        </div>`).join("\n        ")
    : `<ul class="index-list index-list--pairs">${certs.map((c) => `<li><strong>${esc(c.code)}</strong><span>${esc(c.note)}</span></li>`).join("\n        ")}</ul>`;
  return `    ${pageHero(mode, t("nav.certs"), t("page.certsTitle"), t("page.certsDesc"), "factory-hall.jpg", "heroCerts")}
    <section class="section">
      <div class="container">
        <figure class="certs-banner"><img src="${asset(mode, "assets/media/certs-banner.jpg")}" alt="${escAttr(t("alt.certsBanner", { brand: company.brand }))}" loading="lazy" /></figure>
        <p class="lead">${esc(t("page.certsLead"))}</p>
        <div class="cert-groups">
        ${grid}
        </div>
      </div>
    </section>
    ${ctaBand(mode)}`;
}

/* ---------- page: sektorler ---------- */
function sektorlerMain(mode) {
  const groups = sectorGroups
    .map((g, gi) => `<div class="sector-group">
          <span class="sector-group-no">${String(gi + 1).padStart(2, "0")}</span>
          <h2 data-live-site="sectorGroups.${gi}.title">${esc(g.title)}</h2>
          <ul>
            ${g.items.map((it, ii) => `<li data-live-site="sectorGroups.${gi}.items.${ii}">${esc(it)}</li>`).join("\n            ")}
          </ul>
        </div>`)
    .join("\n        ");
  return `    ${pageHero(mode, t("page.sectors"), t("page.sectorsTitle"), t("page.sectorsDesc"), "factory-aerial.jpg", "heroSectors")}
    <section class="section">
      <div class="container">
        <div class="sector-groups">
        ${groups}
        </div>
      </div>
    </section>
    ${ctaBand(mode)}`;
}

/* ---------- page: iletisim ---------- */
function iletisimMain(mode) {
  const phones = company.phones.map((p) => `<a href="tel:${p.replace(/\s/g, "")}">${esc(p)}</a>`).join("<br />");
  const s = company.social;
  return `    ${pageHero(mode, t("nav.contact"), t("page.contactTitle"), t("page.contactDesc"), "contact-flags.jpg", "heroContact")}
    <section class="section contact">
      <div class="container contact-grid">
        <div class="contact-info">
          <h3 class="contact-info-title">${esc(t("contact.info"))}</h3>
          <ul class="contact-list">
            <li><div class="contact-icon">${ICON.pin}</div><div><strong>${esc(t("contact.factory"))}</strong><span data-live-co="address">${esc(company.address)}</span></div></li>
            <li><div class="contact-icon">${ICON.phone}</div><div><strong>${esc(t("contact.phone"))}</strong><span data-live-co="phones">${phones}</span></div></li>
            ${company.companies?.length ? `<li><div class="contact-icon">${ICON.building}</div><div><strong>${esc(t("contact.companies"))}</strong><span data-live-co="companies">${company.companies.map(esc).join("<br />")}</span></div></li>` : ""}
            <li><div class="contact-icon">${ICON.mail}</div><div><strong>${esc(t("contact.email"))}</strong><a href="mailto:${escAttr(company.email)}" data-live-co="email">${esc(company.email)}</a></div></li>
            <li><div class="contact-icon">${ICON.web}</div><div><strong>${esc(t("contact.web"))}</strong><a href="https://${escAttr(company.web)}" data-live-co="web" target="_blank" rel="noopener">${esc(company.web)}</a></div></li>
          </ul>
          <div class="footer-social dark">
            <a href="${escAttr(s.instagram)}" data-live-co="social.instagram" target="_blank" rel="noopener" aria-label="Instagram">${ICON.instagram}</a>
            <a href="${escAttr(s.linkedin)}" data-live-co="social.linkedin" target="_blank" rel="noopener" aria-label="LinkedIn">${ICON.linkedin}</a>
            <a href="${escAttr(s.youtube)}" data-live-co="social.youtube" target="_blank" rel="noopener" aria-label="YouTube">${ICON.youtube}</a>
          </div>
        </div>
        <form class="contact-form" name="teklif" method="POST" data-form-email="${escAttr(company.email)}" action="${link(mode, "iletisim")}">
          <input type="hidden" name="locale" value="${localeCode}" />
          <p class="contact-form-honeypot" hidden aria-hidden="true">
            <label>Bot: <input name="_honey" tabindex="-1" autocomplete="off" /></label>
          </p>
          <span hidden data-contact-msg="error">${esc(t("contact.error"))}</span>
          <span hidden data-contact-msg="sending">${esc(t("contact.sending"))}</span>
          <h3>${esc(t("contact.form"))}</h3>
          <div class="form-row">
            <label>${esc(t("contact.name"))}<input type="text" name="name" required placeholder="${escAttr(t("contact.namePh"))}" autocomplete="name" /></label>
            <label>${esc(t("contact.company"))}<input type="text" name="company" placeholder="${escAttr(t("contact.companyPh"))}" autocomplete="organization" /></label>
          </div>
          <div class="form-row">
            <label>${esc(t("contact.phone"))}<input type="tel" name="phone" required placeholder="${escAttr(t("contact.phonePh"))}" autocomplete="tel" /></label>
            <label>${esc(t("contact.email"))}<input type="email" name="email" required placeholder="${escAttr(t("contact.emailPh"))}" autocomplete="email" /></label>
          </div>
          <label>${esc(t("contact.subject"))}<input type="text" name="subject" placeholder="${escAttr(t("contact.subjectPh"))}" /></label>
          <label>${esc(t("contact.message"))}<textarea name="message" rows="4" placeholder="${escAttr(t("contact.messagePh"))}"></textarea></label>
          <div class="contact-form-status" hidden role="status" aria-live="polite"></div>
          <button type="submit" class="btn btn-primary btn-lg btn-full">${esc(t("cta.sendQuote"))} ${ICON.arrow}</button>
          <div class="contact-form-done">
            <div class="cf-done-inner">
              <svg class="cf-check" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25" /><path d="M17 29.5l7.5 7.5L40 21" /></svg>
              <h3 class="cf-done-title" tabindex="-1">${esc(t("contact.successTitle"))}</h3>
              <p class="cf-done-text">${esc(t("contact.success"))}</p>
              <button type="button" class="btn btn-outline cf-again">${esc(t("contact.sendAnother"))}</button>
            </div>
          </div>
        </form>
      </div>
      <div class="container map-wrap">
        <iframe title="${escAttr(t("contact.mapTitle"))}" src="https://www.google.com/maps?q=${encodeURIComponent("ÖZMAKSAN 4. Organize Sanayi Bölgesi Başpınar Gaziantep")}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>
    </section>`;
}

/* ---------- page: 404 + panelden eklenen yeni ürün/haber ----------
   Panelden yeni ürün/haber eklenince build alınmaz (kredi harcanmaz); o adresin HTML dosyası henüz yoktur.
   Sunucu (Cloudflare Pages / Netlify) bu durumda en yakın 404.html'i (dil klasöründekini) gösterir; ozmaksan-live-content.js adresteki ürün (kökte tek parça) / haber- adını
   content/catalog.json'dan bulur, içeriği GitHub'dan çekip aşağıdaki şablonlarla sayfayı kurar. Bulamazsa 404 metni kalır.
   Sonraki kod yayınında (build) bu sayfalar normal statik sayfa olarak üretilir. */
function notFoundMain(mode) {
  const skeletonProduct = {
    slug: "", file: "", name: "", tagline: "", image: "", images: [], intro: [], features: [], quickSpecs: [],
    pdf: "", category: "", series: "", fuel: "—", type: "—", capacity: "", pressure: "—", efficiency: "—",
  };
  const skeletonNews = { slug: "", file: "", title: "", date: "", dateLabel: " ", body: "", image: "", images: [] };
  const data = { brand: company.brand, cats: Object.fromEntries(categories.map((c) => [c.key, c.label])) };
  return `    <section class="section notfound-sec" data-live-404>
      <div class="container notfound">
        <span class="section-label">404</span>
        <h1>${esc(t("notfound.title"))}</h1>
        <p>${esc(t("notfound.desc"))}</p>
        <div class="notfound-actions">
          <a href="${link(mode, "index")}" class="btn btn-primary btn-lg">${esc(t("notfound.home"))} ${ICON.arrow}</a>
          <a href="${link(mode, "urunler")}" class="btn btn-outline btn-lg">${esc(t("notfound.products"))}</a>
        </div>
      </div>
    </section>
    <template id="oz-tpl-product">${productMain(mode, skeletonProduct)}</template>
    <template id="oz-tpl-news">${newsDetailMain(mode, skeletonNews)}</template>
    <script type="application/json" id="oz-404-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

/* ---------- shared page pieces ---------- */
function pageHero(mode, label, titleHtml, desc, bgFile, mediaKey) {
  const override = mediaKey && pageMedia?.[mediaKey];
  const bgPath = override || (bgFile ? `assets/media/${bgFile}` : "");
  const bg = bgPath
    ? ` style="background-image:linear-gradient(105deg,rgba(255,255,255,0.86) 0%,rgba(240,246,252,0.62) 55%,rgba(240,246,252,0.35) 100%),url('${asset(mode, bgPath)}')"`
    : "";
  return `<section class="page-hero"${bg}>
      <div class="container">
        <span class="section-label">${esc(label)}</span>
        <h1>${titleHtml}</h1>
        <p>${esc(desc)}</p>
      </div>
    </section>`;
}
function ctaBand(mode) {
  return `<section class="cta-band">
      <div class="container cta-inner">
        <div><h2>${esc(t("cta.title"))}</h2><p>${esc(t("cta.desc"))}</p></div>
        <a href="${link(mode, "iletisim")}" class="btn btn-ghost btn-lg">${esc(t("cta.quoteRequest"))} ${ICON.arrow}</a>
      </div>
    </section>`;
}

/* Stil ve kod dosyalarının adresine içeriğin kısa özeti eklenir (ör. ozmaksan-corporate.css?v=3f2a9c01be).
   ozmaksan.com.tr'de Cloudflare bu dosyaları tarayıcıda 4 saat saklatır (Browser Cache TTL); dosya değişince adres
   de değiştiği için ziyaretçi yeni sürümü hemen alır. Dosya değişmezse adres aynı kalır, önbellek boşa gitmez. */
const assetVersions = new Map();
function versioned(file) {
  if (!assetVersions.has(file)) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, file))).digest("hex").slice(0, 10);
    assetVersions.set(file, hash);
  }
  return `${relRoot ? `${relRoot}/${file}` : file}?v=${assetVersions.get(file)}`;
}

/* Google'daki site adı ve logo: kök ana sayfada WebSite + Organization yapılandırılmış verisi.
   Google site adını yalnızca alan adının kök ana sayfasından okur (/en/ gibi alt klasörlerden değil). */
const ldJson = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
function homeStructuredData() {
  const home = `${SITE_URL}/`;
  const brand = String(company.brand || "").trim();
  // Yedek adlar: OZMAKSAN, Özmaksan (Google tercih edilen adı kullanamazsa)
  const alternateName = [
    brand.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
    brand.charAt(0) + brand.slice(1).toLocaleLowerCase("tr"),
  ].filter((n, i, all) => n && n !== brand && all.indexOf(n) === i);
  const sameAs = Object.values(company.social || {}).filter((u) => /^https:\/\//i.test(String(u || "")));
  const phone = (company.phones || [])[0] || company.mobile;
  const org = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${home}#organization`,
    name: brand,
    url: home,
    logo: absUrl("assets/media/logo-cropped.png"),
  };
  if (company.legalName) org.legalName = company.legalName;
  if (company.founded) org.foundingDate = String(company.founded);
  if (company.email) org.email = company.email;
  if (phone) org.telephone = phone;
  if (sameAs.length) org.sameAs = sameAs;
  const site = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${home}#website`,
    name: brand,
    url: home,
    inLanguage: locale.htmlLang,
    publisher: { "@id": `${home}#organization` },
  };
  if (alternateName.length) site.alternateName = alternateName;
  return [ldJson(site), ldJson(org)].join("\n  ");
}

/* ---------- static HTML doc wrapper ---------- */
function staticDoc({ title, description, active, main, pageSlug = active, extraHead = "", image = "", ogType = "website" }) {
  const cssHref = versioned("ozmaksan-corporate.css");
  const animHref = versioned("ozmaksan-animations.js");
  const mapHref = versioned("ozmaksan-export-map.js");
  const langScript = versioned("ozmaksan-lang.js");
  const liveHref = versioned("ozmaksan-live-content.js");
  const liveScript = `<script src="${liveHref}" defer></script>`;
  const contactScript = pageSlug === "iletisim" ? `<script src="${versioned("ozmaksan-contact-form.js")}"></script>` : "";
  // Teklif formu FormSubmit'e gider: bağlantı sayfa açılırken hazırlanır, gönderimde DNS/TLS beklenmez
  const contactHead = pageSlug === "iletisim" ? `<link rel="preconnect" href="https://formsubmit.co" crossorigin />` : "";
  // Arama motoru + paylaşım önizlemesi (WhatsApp, LinkedIn…). 404 sayfasında yok (noindex).
  const selfUrl = SITE_URL + sitePath(localeCode, pageSlug);
  const seoHead = pageSlug === "404" ? "" : [
    `<link rel="canonical" href="${selfUrl}" />`,
    ...LOCALES.map((loc) => `<link rel="alternate" hreflang="${loc.htmlLang}" href="${SITE_URL}${sitePath(loc.code, pageSlug)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}${sitePath("tr", pageSlug)}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:site_name" content="${escAttr(company.brand)}" />`,
    `<meta property="og:title" content="${escAttr(title)}" />`,
    `<meta property="og:description" content="${escAttr(description)}" />`,
    `<meta property="og:url" content="${selfUrl}" />`,
    `<meta property="og:image" content="${escAttr(absUrl(image || "assets/media/hero-poster.jpg"))}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[localeCode] || "tr_TR"}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n  ");
  const ldHead = pageSlug === "index" && localeCode === "tr" ? homeStructuredData() : "";
  return `<!DOCTYPE html>
<html lang="${locale.htmlLang}" dir="${locale.dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${extraHead}
  <title>${esc(title)}</title>
  <meta name="description" content="${escAttr(description)}" />
  ${seoHead}
  ${ldHead}
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/media/icons/icon-192.png" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  ${contactHead}
  <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=Barlow+Condensed:wght@600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="${cssHref}" />
  <script>
    (function () {
      var h = location.hash || "";
      if (/invite_token|confirmation_token|recovery_token|email_change_token|access_token/.test(h)) {
        location.replace("/admin/" + h);
      }
    })();
  </script>
  <script src="${langScript}"></script>
</head>
<body>
  ${bodyInner("static", active, main, pageSlug)}
  <script src="${animHref}"></script>
  <script src="${mapHref}"></script>
  ${liveScript}
  ${contactScript}
</body>
</html>`;
}

/* ---------- page registry ---------- */
const pages = [
  { slug: "index", title: t("meta.indexTitle", { brand: company.brand }), description: t("meta.indexDesc"), active: "index", main: homeMain, front: true },
  { slug: "kurumsal", title: `${t("nav.corporate")} | ${company.brand}`, description: t("meta.kurumsalDesc"), active: "kurumsal", main: kurumsalMain },
  { slug: "urunler", title: `${t("nav.products")} | ${company.brand}`, description: t("meta.urunlerDesc"), active: "urunler", main: urunlerMain },
  { slug: "haberler", title: `${t("nav.news")} | ${company.brand}`, description: t("meta.haberlerDesc"), active: "haberler", main: haberlerMain },
  { slug: "referanslar", title: `${t("nav.references")} | ${company.brand}`, description: t("meta.referanslarDesc"), active: "referanslar", main: referanslarMain },
  { slug: "sertifikalar", title: `${t("nav.certs")} | ${company.brand}`, description: t("meta.sertifikalarDesc"), active: "sertifikalar", main: sertifikalarMain },
  { slug: "sektorler", title: `${t("page.sectors")} | ${company.brand}`, description: t("page.sectorsDesc"), active: "sektorler", main: sektorlerMain },
  { slug: "iletisim", title: `${t("nav.contact")} | ${company.brand}`, description: t("meta.iletisimDesc"), active: "iletisim", main: iletisimMain },
];

/* ---------- write static site ---------- */
for (const pg of pages) {
  const html = staticDoc({ title: pg.title, description: pg.description, active: pg.active, main: pg.main("static"), pageSlug: pg.slug });
  fs.writeFileSync(path.join(outRoot, `${pg.slug}.html`), html);
}
// Kategori sayfaları (ör. /buhar-kazanlari, /en/buhar-kazanlari); paylaşım görseli kategorinin ilk ürünü
for (const c of categories) {
  const first = productsInOrder().find((p) => p.category === c.key);
  const html = staticDoc({
    title: `${c.label} | ${company.brand}`,
    description: c.desc,
    active: "urunler",
    main: categoryMain("static", c),
    pageSlug: c.slug,
    image: first?.image || "",
  });
  fs.writeFileSync(path.join(outRoot, `${c.slug}.html`), html);
}
for (const p of products) {
  const html = staticDoc({
    // Kategorisi seçilmemiş (panelde boş bırakılmış) ürün build'i durdurmasın
    title: p.seoTitle || `${p.name}${categories.find((c) => c.key === p.category) ? ` — ${categories.find((c) => c.key === p.category).label}` : ""} | ${company.brand}`,
    description: p.seoDescription
      || [`${p.name}: ${p.tagline}`, p.capacity, p.fuel].filter((x) => x && x !== "—" && !/^projeye özel$/i.test(x)).join(". ") + ".",
    active: "urunler",
    main: productMain("static", p),
    pageSlug: productSlug(p),
    image: p.image,
  });
  fs.writeFileSync(path.join(outRoot, `${productSlug(p)}.html`), html);
}
for (const n of news) {
  const html = staticDoc({
    title: `${n.title} | ${company.brand}`,
    description: n.excerpt,
    active: "haberler",
    main: newsDetailMain("static", n),
    pageSlug: newsSlug(n),
    image: n.image,
    ogType: "article",
  });
  fs.writeFileSync(path.join(outRoot, `${newsSlug(n)}.html`), html);
}
// 404: her dil klasöründe (Cloudflare Pages en yakın 404.html'i kendisi seçer; Netlify: netlify.toml /en/* kuralları). <base>: sayfa hangi adreste
// gösterilirse gösterilsin göreli bağlantılar doğru klasöre gider. Ürün (kökte tek parça) / haber- adreslerinde içerik kurulurken
// "bulunamadı" metni kısa süre gizli tutulur (oz-resolving; betik bitince ya da en geç 8 sn sonra kalkar).
fs.writeFileSync(path.join(outRoot, "404.html"), staticDoc({
  title: `${t("notfound.title")} | ${company.brand}`,
  description: t("notfound.desc"),
  active: "",
  main: notFoundMain("static"),
  pageSlug: "404",
  extraHead: `<base href="${localeCode === "tr" ? "/" : `/${localeCode}/`}" />
  <meta name="robots" content="noindex" />
  <script>
    (function () {
      var parts = location.pathname.split("/").filter(Boolean);
      if (parts.length > 1 && /^(${LOCALES.filter((l) => l.code !== "tr").map((l) => l.code).join("|")})$/.test(parts[0])) parts.shift();
      if (parts.length !== 1 || !/^[a-z0-9][a-z0-9-]*([.]html)?$/i.test(parts[0])) return;
      var root = document.documentElement;
      root.classList.add("oz-resolving");
      setTimeout(function () { root.classList.remove("oz-resolving"); }, 8000);
    })();
  </script>`,
}));
console.log(`[${localeCode}] Static pages written:`, pages.length + categories.length + products.length + news.length + 1);
console.log(`[${localeCode}] Products:`, products.length, "| News:", news.length);
