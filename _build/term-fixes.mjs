/**
 * Makine çevirisinde sık bozulan sektör terimlerini düzeltir (translate.mjs her çalıştığında uygulanır).
 *   kızgın yağ → thermal oil / термомасло / الزيت الحراري   (yanlış: hot oil, мазут, раскалённое масло…)
 *   kızgın su  → superheated water / перегретая вода / الماء فائق التسخين   (yanlış: boiling water, кипяток…)
 *   skoç tipi  → Scotch-type   (yanlış: Scottish-style)
 * Kurallar yalnızca Türkçe kaynakta ilgili terim geçiyorsa uygulanır; böylece "mazut" gibi
 * gerçek yakıt adları (fuel-oil) bozulmaz.
 */

const KIZGIN_YAG = /kızgın\s+yağ|kizgin\s+yag|termal\s+yağ/iu;
const KIZGIN_SU = /kızgın\s+su|kizgin\s+su/iu;
const SKOC = /skoç|skoc/iu;

// "hot oil" → "thermal oil", büyük/küçük harf yapısını koruyarak (TAMAMI BÜYÜK / Her Kelime Büyük / Cümle başı)
function matchCase(sample, word) {
  if (sample === sample.toUpperCase() && sample !== sample.toLowerCase()) return word.toUpperCase();
  const words = sample.split(/[\s-]+/).filter(Boolean);
  const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1) : w);
  if (words.length > 1 && words.every((w) => w[0] === w[0].toUpperCase())) return word.split(" ").map(cap).join(" ");
  if (sample[0] === sample[0].toUpperCase()) return cap(word);
  return word;
}

// Not: JS'te \w ve \b yalnızca ASCII'dir; Kiril için \p{L} ve lookaround kullanılır.
const RU_ADJ_SOFT_TO_HARD = { "ей": "ой", "ая": "ая", "ую": "ую", "ее": "ое" };

export function fixTerms(lang, source, text) {
  if (!text || typeof text !== "string") return text;
  const src = String(source || "").toLocaleLowerCase("tr-TR");
  let out = text;

  if (lang === "en") {
    if (SKOC.test(src)) out = out.replace(/\bScottish[- ](type|style)\b/gi, (m) => matchCase(m, "Scotch-type"));
    if (KIZGIN_YAG.test(src)) {
      out = out.replace(/\b(superheated|hot)[- ]oil\b/gi, (m) => matchCase(m, "thermal oil"));
    }
    if (KIZGIN_SU.test(src)) out = out.replace(/\bboiling[- ]water\b/gi, (m) => matchCase(m, "superheated water"));
  }

  if (lang === "ru") {
    if (KIZGIN_YAG.test(src)) {
      // "раскалённого масла", "горячим маслом", "нагретое масло"… → "термомасла", "термомаслом", "термомасло"
      out = out.replace(/(?<!\p{L})(раскал[её]нн|разгоряч[её]нн|горяч|нагрет|нагревательн)\p{L}*\s+(масл\p{L}*)/giu, (m, _a, noun) =>
        matchCase(m, "термо" + noun.toLowerCase()));
      out = out.replace(/(?<!\p{L})мазутн(\p{L}*)\s+котл/giu, (m, end) => matchCase(m, "термомаслян" + end.toLowerCase() + " котл"));
    }
    if (KIZGIN_SU.test(src)) {
      out = out.replace(/(?<!\p{L})кипят(ок|ка|ку|ком)(?!\p{L})/giu, (m, end) => {
        const map = { "ок": "перегретая вода", "ка": "перегретой воды", "ку": "перегретой воде", "ком": "перегретой водой" };
        const w = map[end.toLowerCase()];
        return m[0] === m[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;
      });
      out = out.replace(/(?<!\p{L})кипящ(ей|ая|ую|ее)\s+вод/giu, (m, end) =>
        (m[0] === m[0].toUpperCase() ? "П" : "п") + "ерегрет" + (RU_ADJ_SOFT_TO_HARD[end.toLowerCase()] || "ой") + " вод");
    }
  }

  if (lang === "ar") {
    if (KIZGIN_YAG.test(src)) {
      out = out.replace(/الزيت\s+(الساخن|المغلي|المغلّي|الحار)/gu, "الزيت الحراري");
      out = out.replace(/زيت\s+ساخن/gu, "زيت حراري");
    }
    if (KIZGIN_SU.test(src)) {
      out = out.replace(/(الماء|المياه)\s+(المغلية|المغلّية|المغلّي|المغلي|الحارق)/gu, "الماء فائق التسخين");
    }
  }

  return out;
}

// DeepL'e terimleri tanıtmak için bağlam metni (çevrilmez, ücretlendirilmez)
export const DEEPL_CONTEXT =
  "Industrial boiler manufacturer website. Terminology: 'kızgın yağ' = thermal oil (heat transfer oil), " +
  "'kızgın yağ kazanı' = thermal oil boiler; 'kızgın su' = superheated (high-temperature) water, " +
  "'kızgın su kazanı' = superheated water boiler; 'sıcak su kazanı' = hot water boiler; " +
  "'skoç tipi' = Scotch-type (fire-tube); 'degazör' = deaerator; 'stoker' = mechanical stoker (automatic fuel feeder).";
