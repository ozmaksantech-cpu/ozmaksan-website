/**
 * Türkçe içeriği EN / RU / AR'ye çevirir, önbelleğe yazar.
 * GitHub Actions: DEEPL_API_KEY gizli değişkeni. Yalnız ücretsiz anahtar (":fx" ile biter) kullanılır;
 * ücretli (Pro) anahtar ücret çıkarmasın diye yok sayılır.
 * Yoksa MyMemory (günlük limit) kullanılır; önbellek git'te tutulur.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { TARGET_LOCALES } from "./locales.mjs";
import * as trData from "./content-loader.mjs";
import { fixTerms, DEEPL_CONTEXT } from "./term-fixes.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const I18N_DIR = path.join(ROOT, "content", "i18n");
const UI_TR = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", "ui.tr.json"), "utf8"));

const MYMEMORY = {
  en: "tr|en",
  ru: "tr|ru",
  ar: "tr|ar",
  ru_en: "en|ru",
  ar_en: "en|ar",
};

const DEEPL_LANG = { en: "EN", ru: "RU", ar: "AR" };
const TURKISH_CHARS = /[ğüşıöçĞÜŞİÖÇ]/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function hashKey(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 16);
}

export function decodeEntities(s) {
  return String(s || "")
    .replace(/&uuml;/g, "ü").replace(/&Uuml;/g, "Ü")
    .replace(/&ouml;/g, "ö").replace(/&Ouml;/g, "Ö")
    .replace(/&ccedil;/g, "ç").replace(/&Ccedil;/g, "Ç")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function shouldSkip(text) {
  const t = String(text || "").trim();
  if (!t || t.length < 2) return true;
  if (/^[\d\s+().\-–—%°/,]+$/.test(t)) return true;
  if (/^\+?\d/.test(t) && t.includes("@")) return true;
  if (/^https?:\/\//i.test(t)) return true;
  if (/^[A-Z0-9][A-Z0-9\-./ ]{2,}$/.test(t) && !TURKISH_CHARS.test(t)) return true;
  return false;
}

// Büyük harfle başlayan kelimeler (Özmaksan, TÜBİTAK, Gaziantep…) özel ad olarak çeviride aynen kalır;
// Türkçe karakter kontrolü yalnızca geri kalan metinde yapılır, yoksa geçerli çeviriler atılıyordu.
const withoutProperNouns = (s) => String(s).replace(/\p{Lu}[\p{L}\d.\-]*/gu, "");

// {founded}, {brand} gibi yer tutucular çeviride büyük harfe dönebiliyor ({BRAND}); kaynaktaki yazıma geri çevir.
const PLACEHOLDER = /\{[A-Za-z_]+\}/g;
export function repairPlaceholders(source, translated) {
  const wanted = String(source || "").match(PLACEHOLDER);
  if (!wanted || !translated) return translated;
  let out = translated;
  for (const p of wanted) {
    if (out.includes(p)) continue;
    const re = new RegExp("\\{\\s*" + p.slice(1, -1) + "\\s*\\}", "i");
    if (re.test(out)) out = out.replace(re, p);
  }
  return out;
}

export function isValidTranslation(source, translated, lang) {
  if (!translated || translated === source) return false;
  if (/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translated)) return false;
  // Yer tutucusu kaybolan/çevrilen metin ({основано} gibi) sayfada bozuk görünür
  for (const p of String(source).match(PLACEHOLDER) || []) if (!translated.includes(p)) return false;
  const rest = withoutProperNouns(translated);
  if (lang === "en" && TURKISH_CHARS.test(rest) && TURKISH_CHARS.test(source)) return false;
  if ((lang === "ru" || lang === "ar") && TURKISH_CHARS.test(rest)) return false;
  return true;
}

// Önbellekteki mevcut çevirilere terim/yer tutucu düzeltmelerini uygular; değişen girdi sayısını döndürür.
export function normalizeCache(cache, strings, lang) {
  let changed = 0;
  for (const text of strings) {
    const hk = hashKey(text);
    const v = cache[hk];
    if (!v) continue;
    const fixed = fixTerms(lang, text, repairPlaceholders(text, v));
    if (fixed !== v) {
      cache[hk] = fixed;
      changed += 1;
    }
  }
  return changed;
}

export function collectStrings() {
  const set = new Set();
  const add = (v) => {
    const d = decodeEntities(v);
    if (!shouldSkip(d)) set.add(d);
  };
  // Ürün adları çoğunlukla BÜYÜK HARF ("STEAMAX BUHAR KAZANLARI"); shouldSkip bunları kod sanıp atlıyordu.
  const addName = (v) => {
    const d = decodeEntities(v).trim();
    if (d.length >= 2) set.add(d);
  };

  for (const v of Object.values(UI_TR)) add(v);
  for (const n of trData.nav) add(n.label);
  for (const c of trData.categories) {
    add(c.label);
    add(c.desc);
  }
  for (const p of trData.about?.intro || []) add(p);
  for (const s of trData.about?.stats || []) add(s.label);
  for (const f of trData.faq || []) {
    add(f.q);
    add(f.a);
  }
  for (const c of trData.certs || []) add(c.note);
  for (const s of trData.sectors || []) add(s);
  for (const c of trData.exportCountries || []) add(c);
  for (const a of trData.auxiliaries || []) add(a);
  if (trData.corporate) {
    add(trData.corporate.vision);
    add(trData.corporate.mission);
    add(trData.corporate.companies);
  }
  for (const g of trData.sectorGroups || []) {
    add(g.title);
    for (const it of g.items || []) add(it);
  }
  for (const g of trData.certGroups || []) {
    add(g.title);
    for (const c of g.items || []) add(c.note);
  }
  for (const h of trData.history || []) {
    add(h.title);
    add(h.text);
  }
  add(trData.historyOutro);

  for (const p of trData.products) {
    addName(p.name);
    if (p.seoTitle) addName(p.seoTitle);
    if (p.seoDescription) add(p.seoDescription);
    for (const q of p.quickSpecs || []) {
      add(q.label);
      add(q.value);
    }
    add(p.tagline);
    for (const t of p.intro || []) add(t);
    for (const f of p.features || []) add(f);
    for (const u of p.usage || []) add(u);
    if (p.specs?.columns) for (const col of p.specs.columns) add(col);
    if (p.fuel && p.fuel !== "—") add(p.fuel);
    if (p.type && p.type !== "—") add(p.type);
    if (p.capacity && p.capacity !== "—") add(p.capacity);
    if (p.pressure && p.pressure !== "—") add(p.pressure);
    if (p.efficiency && p.efficiency !== "—") add(p.efficiency);
  }

  for (const n of trData.news) {
    add(n.title);
    add(n.excerpt);
    add(n.body);
    if (n.dateLabel) add(n.dateLabel);
  }

  return [...set];
}

// Ücret çıkmasın: yalnız ücretsiz DeepL anahtarı (":fx" ile biter) kullanılır. Ücretli (Pro) anahtar girilirse
// DeepL atlanır, sıradaki ücretsiz çeviri yolları denenir ve Actions çalıştırmasına uyarı düşülür.
let deeplKeyWarned = false;
export function freeDeeplKey() {
  const key = (process.env.DEEPL_API_KEY || "").trim();
  if (!key) return "";
  if (key.endsWith(":fx")) return key;
  if (!deeplKeyWarned) {
    deeplKeyWarned = true;
    console.log("::warning::DEEPL_API_KEY ücretsiz (:fx) anahtar değil; ücret çıkmasın diye DeepL kullanılmadı.");
  }
  return "";
}

async function deeplTranslate(text, lang, sourceLang = "TR") {
  const key = freeDeeplKey();
  if (!key) return null;
  const target = DEEPL_LANG[lang];
  const base = "https://api-free.deepl.com";
  const send = (withContext) =>
    fetch(`${base}/v2/translate`, {
      method: "POST",
      headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: [text],
        target_lang: target,
        source_lang: sourceLang,
        // Terim bağlamı (çevrilmez, ücretlendirilmez): kızgın yağ = thermal oil, kızgın su = superheated water…
        ...(withContext ? { context: DEEPL_CONTEXT } : {}),
      }),
    });
  let res = await send(true);
  if (res.status === 400) res = await send(false); // bağlam parametresi kabul edilmezse bağlamsız dene
  if (!res.ok) return null;
  const data = await res.json();
  return data.translations?.[0]?.text || null;
}

async function myMemoryTranslate(text, pair) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${pair}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const out = data.responseData?.translatedText;
  if (!out || out === text) return null;
  if (/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out)) return null;
  return out;
}

async function googleTranslate(text, targetLang) {
  try {
    const url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=tr&tl=" +
      targetLang +
      "&dt=t&q=" +
      encodeURIComponent(text);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; OzmaksanBuild/1.0)" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const out = Array.isArray(data?.[0]) ? data[0].map((p) => p[0]).join("") : null;
    return out || null;
  } catch {
    return null;
  }
}

async function translateDirect(text, lang) {
  const pair = MYMEMORY[lang];
  return (
    (await deeplTranslate(text, lang)) ||
    (await myMemoryTranslate(text, pair)) ||
    (await googleTranslate(text, lang)) ||
    null
  );
}

async function translateViaEnglish(text, lang, enText) {
  const pivotPair = MYMEMORY[lang === "ru" ? "ru_en" : "ar_en"];
  return (
    (await deeplTranslate(enText, lang, "EN")) ||
    (await myMemoryTranslate(enText, pivotPair)) ||
    (await googleTranslate(enText, lang)) ||
    null
  );
}

async function translateOne(text, lang, enCache) {
  const polish = (out) => (out ? fixTerms(lang, text, repairPlaceholders(text, out)) : out);
  let out = polish(await translateDirect(text, lang));
  if (isValidTranslation(text, out, lang)) return out;

  if ((lang === "ru" || lang === "ar") && enCache) {
    const en = enCache[hashKey(text)];
    if (en && en !== text) {
      out = polish(await translateViaEnglish(text, lang, en));
      if (isValidTranslation(text, out, lang)) return out;
    }
  }

  return null;
}

export function loadCache(lang) {
  const file = path.join(I18N_DIR, `cache.${lang}.json`);
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function saveCache(lang, cache) {
  fs.mkdirSync(I18N_DIR, { recursive: true });
  fs.writeFileSync(path.join(I18N_DIR, `cache.${lang}.json`), JSON.stringify(cache, null, 2), "utf8");
}

function buildUi(lang, cache) {
  const out = {};
  for (const [key, tr] of Object.entries(UI_TR)) {
    // collectStrings metinleri &amp; vb. çözülmüş hâliyle önbelleğe yazar; ham hâliyle de dene
    out[key] = cache[hashKey(tr)] || cache[hashKey(decodeEntities(tr))] || tr;
  }
  return out;
}

function exportTextMaps(strings) {
  const all = new Set(strings);
  for (const tr of Object.values(UI_TR)) all.add(tr);

  for (const lang of TARGET_LOCALES) {
    const cache = loadCache(lang);
    const map = {};
    for (const text of all) {
      const hk = hashKey(text);
      const translated = cache[hk];
      if (isValidTranslation(text, translated, lang)) map[text] = translated;
    }
    fs.writeFileSync(
      path.join(I18N_DIR, `text.${lang}.json`),
      JSON.stringify(map, null, 2),
      "utf8"
    );
    console.log(`Translate: text.${lang}.json → ${Object.keys(map).length} entries`);
  }
}

export function finalizeLocales(strings) {
  for (const lang of TARGET_LOCALES) {
    const cache = loadCache(lang);
    fs.writeFileSync(path.join(I18N_DIR, `ui.${lang}.json`), JSON.stringify(buildUi(lang, cache), null, 2), "utf8");
  }
  exportTextMaps(strings);
}

function purgeBad(cache, strings, lang) {
  let removed = 0;
  for (const text of strings) {
    const hk = hashKey(text);
    const v = cache[hk];
    if (v !== undefined && !isValidTranslation(text, v, lang)) {
      delete cache[hk];
      removed += 1;
    }
  }
  return removed;
}

async function main() {
  const strings = collectStrings();
  console.log("Translate: unique strings:", strings.length);

  for (const lang of TARGET_LOCALES) {
    const cache = loadCache(lang);
    // Önce düzeltilebilenleri düzelt (terimler, {BRAND} → {brand}), sonra hâlâ geçersiz olanları sil
    const fixed = normalizeCache(cache, strings, lang);
    const removed = purgeBad(cache, strings, lang);
    if (fixed || removed) {
      saveCache(lang, cache);
      console.log(`Translate: ${lang} — ${fixed} terim düzeltildi, ${removed} hatalı girdi silindi`);
    }
  }

  let pending = 0;
  for (const lang of TARGET_LOCALES) {
    const cache = loadCache(lang);
    pending += strings.filter((t) => !cache[hashKey(t)]).length;
  }

  if (pending === 0) {
    console.log("Translate: önbellek güncel.");
    finalizeLocales(strings);
    return;
  }

  console.log("Translate: çevrilecek metin:", pending);
  const delay = freeDeeplKey() ? 120 : 250;

  for (const lang of TARGET_LOCALES) {
    const cache = loadCache(lang);
    const enCache = lang === "ru" || lang === "ar" ? loadCache("en") : null;
    let added = 0;
    let failed = 0;
    for (const text of strings) {
      const hk = hashKey(text);
      if (cache[hk]) continue;
      const translated = await translateOne(text, lang, enCache);
      if (translated) {
        cache[hk] = translated;
        added += 1;
      } else {
        failed += 1;
      }
      if ((added + failed) % 5 === 0) {
        process.stdout.write(`  ${lang}: ${added} ok, ${failed} skip…\r`);
      }
      await sleep(delay);
    }
    saveCache(lang, cache);
    console.log(`\n${lang}: ${Object.keys(cache).length} cache (+${added} new, ${failed} failed)`);
  }

  finalizeLocales(strings);
}

// Yalnızca doğrudan çalıştırıldığında çevir (başka betikler yardımcı fonksiyonları içe aktarabilsin)
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
