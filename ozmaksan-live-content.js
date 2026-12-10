/**
 * ÖZMAKSAN — içerik GitHub'dan gelir; CMS Publish = deploy DEĞİL (Netlify kredisi harcanmaz).
 * Yönetim panelinde yapılan her değişiklik, build beklemeden bu betikle sayfaya yansır:
 *  - ürün sayfası: ad, kısa açıklama, hızlı özellikler, açıklama, özellikler (bölüm eklenir/kalkar),
 *    fotoğraf galerisi (ek fotoğraf eklenince galeri kurulur), Teknik Doküman (PDF) butonu, benzer ürünler;
 *  - haber sayfası: başlık, tarih, metin, fotoğraf;
 *  - menü, Ürünler/Haberler listeleri, ana sayfa: content/catalog.json'a göre yeni ürün/haber eklenir,
 *    silinen çıkar, sıra güncellenir;
 *  - panelden yeni eklenen ürün/haberin henüz HTML dosyası yoktur: sunucu 404.html'i gösterir, bu betik
 *    adresteki ürün (kökte tek parça: /yeni-urun) ya da haber (haber-…) adını katalogda bulup sayfayı şablondan kurar.
 * Yeni yüklenen görsel/PDF sonraki build'e kadar sitede olmadığından GitHub'dan (raw / jsDelivr) gösterilir.
 *
 * Dil desteği: sayfa /en /ru /ar altındaysa, GitHub'dan gelen (kaynağı
 * her zaman Türkçe olan) metin önce content/i18n/cache.<dil>.json içindeki
 * hazır çeviriyle (translate.mjs'in ürettiği önbellek) eşleştirilir; orada
 * yoksa tarayıcıda canlı ve ücretsiz bir çeviri servisiyle (MyMemory / Google)
 * anında çevrilir. Böylece yeni yayınlanan bir ürün/haber, çeviri önbelleği
 * henüz güncellenmemiş olsa bile hiçbir dilde Türkçe kelime bırakmaz.
 */
(function () {
  "use strict";

  var OWNER = "ozmaksantech-cpu";
  var REPO = "ozmaksan-website";
  var BRANCH = "main";
  var SITE_PREFIX = "";
  var RAW =
    "https://raw.githubusercontent.com/" +
    OWNER +
    "/" +
    REPO +
    "/" +
    BRANCH +
    "/" +
    SITE_PREFIX;
  // PDF'ler için: raw.githubusercontent PDF'i indirir (octet-stream), jsDelivr tarayıcıda açar (application/pdf)
  var JSDELIVR = "https://cdn.jsdelivr.net/gh/" + OWNER + "/" + REPO + "@" + BRANCH + "/" + SITE_PREFIX;
  var CONTENT = RAW + "content";

  function currentLocale() {
    var m = location.pathname.match(/^\/(en|ru|ar)(?:\/|$)/);
    return m ? m[1] : "tr";
  }
  var LOCALE = currentLocale();
  // Sitedeki (Netlify) dosyalara göreli yol: dil klasörlerinde bir üst klasör
  var BASE_REL = LOCALE === "tr" ? "" : "../";

  function noop() {}

  function bust(url) {
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + "t=" + Date.now();
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escAttr(s) {
    return esc(s).replace(/"/g, "&quot;");
  }

  function mdInline(s) {
    var t = esc(s);
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    t = t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
    return t;
  }

  function assetUrl(p) {
    if (!p) return "";
    var s = String(p);
    if (/^https?:\/\//i.test(s)) return s;
    s = s.replace(/^\/+/, "").replace(/^\.\.\//, "");
    return RAW + s;
  }

  /* Varlık yolunu karşılaştırılabilir hâle getirir:
     "../assets/x.jpg", "/assets/x.jpg", "https://<site>/assets/x.jpg", raw/jsDelivr adresi → "assets/x.jpg" */
  function cleanPath(p) {
    var s = String(p == null ? "" : p).trim();
    if (!s) return "";
    if (/^https?:\/\//i.test(s)) {
      var gh =
        s.match(/^https?:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/([^?#]*)/i) ||
        s.match(/^https?:\/\/cdn\.jsdelivr\.net\/gh\/[^/]+\/[^/@]+@[^/]+\/([^?#]*)/i);
      if (gh) s = gh[1];
      else {
        try {
          var u = new URL(s);
          if (u.origin !== location.origin) return s;
          s = u.pathname;
        } catch (e) {
          return s;
        }
      }
      try { s = decodeURI(s); } catch (e2) {}
    }
    return s.split(/[?#]/)[0].replace(/^(\.\.\/)+/, "").replace(/^\.\//, "").replace(/^\/+/, "");
  }

  /* Sayfa yüklenirken HTML'de zaten bulunan (build'de siteye konmuş) varlıklar: bunlar Netlify'dan, yeni
     yüklenenler GitHub'dan gösterilir. Böylece değişmeyen görsel iki kez indirilmez. */
  var known = {};
  function rememberKnown() {
    document.querySelectorAll("img[src]").forEach(function (img) { known[cleanPath(img.getAttribute("src"))] = 1; });
    document.querySelectorAll("[data-img]").forEach(function (el) { known[cleanPath(el.getAttribute("data-img"))] = 1; });
    document.querySelectorAll("[data-pdf]").forEach(function (el) { known[cleanPath(el.getAttribute("data-pdf"))] = 1; });
    document.querySelectorAll("a.btn-doc[href]").forEach(function (el) { known[cleanPath(el.getAttribute("href"))] = 1; });
    delete known[""];
  }
  rememberKnown();

  function encPath(p) {
    try { return encodeURI(p); } catch (e) { return p; }
  }

  function srcFor(p) {
    var c = cleanPath(p);
    if (!c) return "";
    if (/^https?:\/\//i.test(c)) return c;
    return known[c] ? BASE_REL + encPath(c) : RAW + encPath(c);
  }

  /* Ürün açıklaması yapısı — _build/markdown.mjs descBlocks ile birebir aynı kurallar:
     tek başına **Başlık** → h3; "• madde" → liste; art arda "**Etiket:** metin" → etiketli liste;
     başlık altında yalnızca kısa notlar → sıkı paragraf grubu. */
  var BULLET_RE = /^\s*(?:[•·▪◦●‣]\s*|[-–]\s+)/;
  var HEADING_RE = /^\*\*([^*]+?)\*\*\s*:?\s*$/;
  var LABEL_RE = /^\*\*[^*]+?(?::\s*\*\*|\*\*\s*:)\s*\S/;
  var NOTE_MAX = 180;
  var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6L9 17l-5-5"/></svg>';
  var ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var DOC_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>';
  var WEB_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20"/></svg>';

  function stripBullet(s) {
    return String(s == null ? "" : s).replace(BULLET_RE, "");
  }

  function descKind(text) {
    if (HEADING_RE.test(text)) return "h";
    if (BULLET_RE.test(text)) return "li";
    if (LABEL_RE.test(text)) return "dl";
    return "p";
  }

  /* Panel alanı metin (markdown) ya da eski içerikte dizi olabilir → tek metin */
  function asText(v, sep, keys) {
    if (v == null) return "";
    if (Array.isArray(v)) {
      return v
        .map(function (x) {
          if (x && typeof x === "object") {
            for (var i = 0; i < keys.length; i++) if (x[keys[i]]) return String(x[keys[i]]);
            return "";
          }
          return String(x == null ? "" : x).trim();
        })
        .filter(Boolean)
        .join(sep);
    }
    return String(v);
  }

  function introHtml(intro) {
    var parts = [];
    if (typeof intro === "string") {
      parts = intro.split(/\n\s*\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    } else if (Array.isArray(intro)) {
      parts = intro
        .map(function (x) {
          if (x && typeof x === "object") return String(x.paragraph || x.p || x.text || "");
          return String(x || "").trim();
        })
        .filter(Boolean);
    }
    var items = parts.map(function (text) { return { text: text, kind: descKind(text) }; });
    var out = [];
    var i = 0;
    while (i < items.length) {
      var it = items[i];
      var j;
      if (it.kind === "h") {
        var group = items[i + 1] && items[i + 1].kind === "h";
        var title = it.text.match(HEADING_RE)[1].replace(/\s*:\s*$/, "");
        out.push('<h3 class="desc-h' + (group ? " desc-h--group" : "") + '">' + mdInline(title) + "</h3>");
        i++;
        j = i;
        while (j < items.length && items[j].kind === "p") j++;
        var run = items.slice(i, j);
        var allShort = run.every(function (x) { return x.text.length <= NOTE_MAX; });
        if ((j === items.length || items[j].kind === "h") && run.length >= 2 && allShort) {
          out.push('<div class="desc-notes">' + run.map(function (x) { return "<p>" + mdInline(x.text) + "</p>"; }).join("") + "</div>");
          i = j;
        }
        continue;
      }
      if (it.kind === "li" || it.kind === "dl") {
        j = i;
        while (j < items.length && items[j].kind === it.kind) j++;
        if (it.kind === "li" || j - i >= 2) {
          var isLi = it.kind === "li";
          var lis = items.slice(i, j).map(function (x) {
            return "<li>" + mdInline(isLi ? stripBullet(x.text) : x.text) + "</li>";
          });
          out.push('<ul class="desc-list' + (isLi ? "" : " desc-list--labels") + '">' + lis.join("") + "</ul>");
          i = j;
          continue;
        }
      }
      out.push("<p>" + mdInline(it.text) + "</p>");
      i++;
    }
    return out.join("");
  }

  function featuresHtml(features) {
    var lines = [];
    if (typeof features === "string") {
      lines = features.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    } else if (Array.isArray(features)) {
      lines = features
        .map(function (x) {
          if (x && typeof x === "object") return String(x.feature || x.f || x.text || "");
          return String(x || "");
        })
        .filter(Boolean);
    }
    // Build ile aynı: her maddede tik ikonu, metindeki "•" işareti atılır
    return lines.map(function (f) { return "<li>" + CHECK_SVG + "<span>" + mdInline(stripBullet(f)) + "</span></li>"; }).join("");
  }

  function bodyHtml(body) {
    var s = String(body || "").trim();
    if (!s) return "";
    if (/\n\s*\n/.test(s) || /\*\*/.test(s)) {
      return s
        .split(/\n\s*\n/)
        .map(function (p) { return p.trim(); })
        .filter(Boolean)
        .map(function (p) { return "<p>" + mdInline(p.replace(/\n/g, " ")) + "</p>"; })
        .join("");
    }
    return s
      .split(/(?<=[.!?])\s+/)
      .filter(Boolean)
      .map(function (p) { return "<p>" + mdInline(p) + "</p>"; })
      .join("");
  }

  function fetchJson(url) {
    return fetch(bust(url), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
  }

  function readJsonAttr(el, name) {
    try {
      return JSON.parse((el && el.getAttribute(name)) || "{}") || {};
    } catch (e) {
      return {};
    }
  }

  /* Haber tarihi: "Tarih etiketi" doluysa o (çevrilerek), boşsa tarih dile göre biçimlenir (build ile aynı) */
  var MONTH_NAMES = {
    tr: ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
    en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    ru: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
    ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
  };
  function formatDate(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || "");
    var months = MONTH_NAMES[LOCALE] || MONTH_NAMES.tr;
    return Number(m[3]) + " " + months[Number(m[2]) - 1] + " " + m[1];
  }
  function dateText(item) {
    return item.dateLabel ? translateText(item.dateLabel, LOCALE) : Promise.resolve(formatDate(item.date));
  }

  /* ---- Canlı çeviri (dil TR değilse) ---- */

  var i18nCachePromises = {};
  function getI18nCache(lang) {
    if (!i18nCachePromises[lang]) {
      i18nCachePromises[lang] = fetchJson(CONTENT + "/i18n/cache." + lang + ".json").catch(function () {
        return {};
      });
    }
    return i18nCachePromises[lang];
  }

  function sha256Hex16(str) {
    if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) {
      return Promise.resolve(null);
    }
    try {
      var data = new TextEncoder().encode(str);
      return window.crypto.subtle
        .digest("SHA-256", data)
        .then(function (buf) {
          var bytes = new Uint8Array(buf);
          var hex = "";
          for (var i = 0; i < bytes.length; i++) {
            hex += bytes[i].toString(16).padStart(2, "0");
          }
          return hex.slice(0, 16);
        })
        .catch(function () { return null; });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  function myMemoryTranslate(text, lang) {
    var url =
      "https://api.mymemory.translated.net/get?q=" +
      encodeURIComponent(text) +
      "&langpair=tr|" +
      lang;
    return fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var out = d && d.responseData && d.responseData.translatedText;
        if (!out || out === text || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(out)) return null;
        return out;
      })
      .catch(function () { return null; });
  }

  function googleTranslateFree(text, lang) {
    var url =
      "https://translate.googleapis.com/translate_a/single?client=gtx&sl=tr&tl=" +
      lang +
      "&dt=t&q=" +
      encodeURIComponent(text);
    return fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (Array.isArray(data) && Array.isArray(data[0])) {
          return data[0].map(function (p) { return p[0]; }).join("");
        }
        return null;
      })
      .catch(function () { return null; });
  }

  function liveTranslate(text, lang) {
    return myMemoryTranslate(text, lang).then(function (out) {
      if (out) return out;
      return googleTranslateFree(text, lang);
    });
  }

  function skipTranslate(text) {
    var t = String(text == null ? "" : text).trim();
    if (!t) return true;
    if (/^[\d\s+().\-–—%°/,]+$/.test(t)) return true;
    if (/^https?:\/\//i.test(t)) return true;
    return false;
  }

  // translate.mjs ile aynı: önbellek anahtarı HTML karakter kodları çözülmüş metinden (&Uuml; → Ü) üretilir
  function decodeEntities(s) {
    return String(s == null ? "" : s)
      .replace(/&uuml;/g, "ü").replace(/&Uuml;/g, "Ü")
      .replace(/&ouml;/g, "ö").replace(/&Ouml;/g, "Ö")
      .replace(/&ccedil;/g, "ç").replace(/&Ccedil;/g, "Ç")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  }

  var translateMemo = {};
  function translateText(text, lang) {
    if (!lang || lang === "tr" || skipTranslate(text)) return Promise.resolve(text);
    var memoKey = lang + "::" + text;
    if (translateMemo[memoKey]) return translateMemo[memoKey];

    var decoded = decodeEntities(text);
    var p = Promise.all([sha256Hex16(text), decoded !== text ? sha256Hex16(decoded) : Promise.resolve(null)])
      .then(function (hashes) {
        return getI18nCache(lang).then(function (cache) {
          var cached = cache ? (hashes[0] && cache[hashes[0]]) || (hashes[1] && cache[hashes[1]]) : null;
          if (cached) return cached;
          return liveTranslate(decoded, lang).then(function (out) { return out || text; });
        });
      })
      .catch(function () { return text; });

    translateMemo[memoKey] = p;
    return p;
  }

  /* ---- DOM güncelleme ---- */

  // Çeviri önbelleği (translate.mjs) açıklamayı paragraf paragraf, özellikleri satır satır tutar;
  // tek parça çevirmek önbellekle hiç eşleşmez ve uzun metinde ücretsiz servisler de başarısız olur.
  function translateParts(text, splitRe, joiner) {
    var parts = String(text).split(splitRe).map(function (s) { return s.trim(); }).filter(Boolean);
    return Promise.all(parts.map(function (p) { return translateText(p, LOCALE); })).then(function (out) {
      return out.join(joiner);
    });
  }

  function quickSpecsHtml(series, rows) {
    var html = "";
    if (series) html += '<div class="qs-series"><dt></dt><dd>' + esc(series) + "</dd></div>";
    rows.forEach(function (r) {
      if (r.label && r.value) html += "<div><dt>" + esc(r.label) + "</dt><dd>" + esc(r.value) + "</dd></div>";
    });
    return html;
  }

  /* Galeri: ana fotoğraf + ek fotoğraflar (build mediaGallery ile aynı işaretleme). Liste değiştiyse yeniden kurulur;
     kaydırma/nokta davranışını ozmaksan-animations.js "oz:gallery" olayıyla bağlar. */
  function mediaList(data) {
    var list = [];
    [data.image].concat(Array.isArray(data.images) ? data.images : []).forEach(function (x) {
      var p = x && typeof x === "object" ? x.image || x.src || x.photo || "" : x;
      p = cleanPath(p);
      if (p && list.indexOf(p) < 0) list.push(p);
    });
    return list;
  }

  function galleryHtml(list, alt, labels) {
    if (!list.length) return "";
    if (list.length === 1) return '<img src="' + escAttr(srcFor(list[0])) + '" alt="' + escAttr(alt) + '" />';
    var slides = list
      .map(function (p, i) {
        return '<div class="gallery-slide"><img src="' + escAttr(srcFor(p)) + '" alt="' + escAttr(alt + " — " + (i + 1)) + '"' + (i ? ' loading="lazy"' : "") + " /></div>";
      })
      .join("");
    var dots = list
      .map(function (_, i) {
        return '<button type="button" class="gallery-dot' + (i ? "" : " active") + '" data-index="' + i + '" aria-label="' + (i + 1) + '"></button>';
      })
      .join("");
    return (
      '<div class="media-gallery" data-gallery><div class="gallery-track">' + slides + "</div>" +
      '<button type="button" class="gallery-arrow gallery-prev" aria-label="' + escAttr(labels.prev || "") + '">' + ARROW_SVG + "</button>" +
      '<button type="button" class="gallery-arrow gallery-next" aria-label="' + escAttr(labels.next || "") + '">' + ARROW_SVG + "</button>" +
      '<div class="gallery-dots">' + dots + "</div></div>"
    );
  }

  function syncMedia(box, list, alt, labels) {
    var imgs = box.querySelectorAll("img");
    var current = Array.prototype.map.call(imgs, function (img) { return cleanPath(img.getAttribute("src")); });
    if (current.join("|") === list.join("|")) {
      // Aynı fotoğraflar: yalnızca alternatif metin (ad değiştiyse)
      if (imgs.length === 1) imgs[0].setAttribute("alt", alt);
      return;
    }
    box.innerHTML = galleryHtml(list, alt, labels);
    var gallery = box.querySelector("[data-gallery]");
    if (gallery) {
      var ev;
      try {
        ev = new CustomEvent("oz:gallery", { bubbles: true });
      } catch (e) {
        ev = document.createEvent("CustomEvent");
        ev.initCustomEvent("oz:gallery", true, false, null);
      }
      gallery.dispatchEvent(ev);
    }
  }

  /* Teknik Doküman (PDF) butonu: panelde eklenince gelir, kaldırılınca gider, değişince yeni dosyayı açar */
  function syncPdf(root, pdfPath, labels) {
    var actions = root.querySelector(".product-hero-actions");
    if (!actions) return;
    var want = cleanPath(pdfPath);
    var btn = actions.querySelector("[data-live='pdf'], .btn-doc");
    if (!want) {
      if (btn) btn.remove();
      return;
    }
    if (btn && cleanPath(btn.getAttribute("href")) === want) return;
    if (!btn) {
      btn = document.createElement("a");
      btn.className = "btn btn-outline btn-lg btn-doc";
      btn.setAttribute("data-live", "pdf");
      btn.setAttribute("target", "_blank");
      btn.setAttribute("rel", "noopener");
      btn.innerHTML = DOC_SVG + " " + esc(labels.doc || "PDF");
      actions.appendChild(btn);
    }
    if (known[want]) {
      btn.setAttribute("href", BASE_REL + encPath(want));
      return;
    }
    // Yeni yüklenen PDF henüz sitede yok (build alınmadı): önce indirilebilir GitHub adresi, jsDelivr erişilebilirse
    // (dosya 20 MB altındaysa) tarayıcıda açılan adres
    btn.setAttribute("href", RAW + encPath(want));
    var jsd = JSDELIVR + encPath(want);
    fetch(jsd, { method: "HEAD" })
      .then(function (r) {
        if (r.ok && cleanPath(btn.getAttribute("href")) === want) btn.setAttribute("href", jsd);
      })
      .catch(noop);
  }

  /* Öne çıkan özellikler: panelde doldurulunca yan sütun açılır, boşaltılınca kalkar (açıklama tam genişliğe geçer) */
  function syncFeatures(root, html, labels) {
    var grid = root.querySelector(".product-detail-grid");
    var aside = root.querySelector(".product-features");
    if (!html) {
      if (aside) aside.remove();
      if (grid) grid.classList.add("product-detail-grid--single");
      return;
    }
    if (!aside && grid) {
      aside = document.createElement("aside");
      aside.className = "product-features";
      aside.innerHTML = '<h3 class="block-title">' + esc(labels.features || "") + '</h3><ul class="feature-list" data-live="features"></ul>';
      grid.appendChild(aside);
    }
    if (grid) grid.classList.remove("product-detail-grid--single");
    var ul = aside && aside.querySelector("[data-live='features']");
    if (ul) ul.innerHTML = html;
  }

  function applyProduct(root, data) {
    var labels = readJsonAttr(root, "data-labels");
    var taglineEl = root.querySelector("[data-live='tagline']");
    var introEl = root.querySelector("[data-live='intro']");
    var specsEl = root.querySelector("[data-live='quickSpecs']");
    var qs = Array.isArray(data.quickSpecs) ? data.quickSpecs : [];
    var tech = data.tech && typeof data.tech === "object" ? data.tech : {};
    var pick = function (k) { return data[k] != null && String(data[k]).trim() !== "" ? data[k] : tech[k]; };
    // Build ile aynı: hızlı özellik tablosu boşsa yedek alanlar (yakıt, tip, kapasite, basınç, verim)
    var rows = qs.length
      ? qs.map(function (q) { return { label: String((q && q.label) || "").trim(), value: String((q && q.value) || "").trim(), tr: true }; })
      : [
          { label: labels.fuel, value: pick("fuel") },
          { label: labels.type, value: pick("type") },
          { label: labels.capacity, value: pick("capacity") || "Projeye özel" },
          { label: labels.pressure, value: pick("pressure") },
          { label: labels.efficiency, value: pick("efficiency") },
        ];
    rows = rows.filter(function (r) { return r.label && r.value && String(r.value).trim() !== "—"; });
    var intro = asText(data.intro, "\n\n", ["paragraph", "p", "text"]);
    var features = asText(data.features, "\n", ["feature", "f", "text"]);

    return Promise.all([
      data.name ? translateText(data.name, LOCALE) : Promise.resolve(null),
      data.tagline != null ? translateText(data.tagline, LOCALE) : Promise.resolve(null),
      data.intro != null ? translateParts(intro, /\n\s*\n/, "\n\n") : Promise.resolve(null),
      translateParts(features, /\n+/, "\n"),
      Promise.all(rows.map(function (r) {
        return Promise.all([r.tr ? translateText(r.label, LOCALE) : Promise.resolve(r.label), translateText(String(r.value), LOCALE)]).then(function (lv) {
          return { label: lv[0], value: lv[1] };
        });
      })),
    ]).then(function (res) {
      var name = res[0], tagline = res[1], introT = res[2], featuresT = res[3], specs = res[4];
      if (name) {
        root.querySelectorAll("[data-live='name'], [data-live='crumb']").forEach(function (el) { el.textContent = name; });
      }
      if (taglineEl && tagline != null) taglineEl.textContent = tagline;
      if (introEl && introT != null) introEl.innerHTML = introHtml(introT);
      syncFeatures(root, featuresHtml(featuresT), labels);
      if (specsEl) {
        // Seri satırının başlığı build'de sayfanın diline göre data-series-label'a yazıldı
        specsEl.innerHTML = quickSpecsHtml(pick("series"), specs);
        var dt = specsEl.querySelector(".qs-series dt");
        if (dt) dt.textContent = specsEl.getAttribute("data-series-label") || "";
      }
      var media = root.querySelector(".product-hero-media");
      if (media) syncMedia(media, mediaList(data), name || data.name || "", labels);
      syncPdf(root, pick("pdf"), labels);
      // Kategori panelde değiştiyse benzer ürünler o kategoriden gelir
      var category = data.category == null ? null : String(data.category);
      var related = root.querySelector("[data-live-related]");
      if (related && category !== null) {
        root.setAttribute("data-category", category);
        var grid = related.querySelector("[data-live-list]");
        if (grid) grid.setAttribute("data-category", category);
        var title = related.querySelector(".section-title");
        if (title && labels.cats && labels.cats[category]) title.textContent = labels.cats[category];
      }
      // Üst sayfa bağlantısı (Ürünler › Buhar Kazanları): 404'te kurulan yeni ürün ya da panelde değişen kategori
      var crumbCat = root.querySelector("[data-live='crumbCat']");
      if (crumbCat && category !== null) {
        var catLabel = labels.cats && labels.cats[category];
        var catSlug = labels.catSlugs && labels.catSlugs[category];
        crumbCat.hidden = !(catLabel && catSlug);
        if (!crumbCat.hidden) {
          crumbCat.textContent = catLabel;
          crumbCat.setAttribute("href", catSlug);
        }
        var crumbSep = root.querySelector("[data-live='crumbCatSep']");
        if (crumbSep) crumbSep.style.display = crumbCat.hidden ? "none" : "";
      }
      return { name: name || data.name || "", category: category };
    });
  }

  function applyNews(root, data) {
    var titleEl = root.querySelector("[data-live='title']");
    var bodyEl = root.querySelector("[data-live='body']");
    var crumbEl = root.querySelector("[data-live='crumb']");
    var dateEl = root.querySelector("[data-live='date']");

    return Promise.all([
      data.title ? translateText(data.title, LOCALE) : Promise.resolve(null),
      data.body != null ? translateText(data.body, LOCALE) : Promise.resolve(null),
      data.date || data.dateLabel ? dateText(data) : Promise.resolve(null),
    ]).then(function (res) {
      var title = res[0], body = res[1], date = res[2];
      if (titleEl && title) titleEl.textContent = title;
      if (crumbEl && title) crumbEl.textContent = title.length > 50 ? title.slice(0, 50) + "…" : title;
      if (bodyEl && body != null) bodyEl.innerHTML = bodyHtml(body);
      if (dateEl && date) {
        dateEl.textContent = date;
        if (data.date) dateEl.setAttribute("datetime", data.date);
      }
      // Fotoğraf: eklenince alan açılır, kaldırılınca kalkar
      var list = mediaList(data);
      var fig = root.querySelector(".news-detail-figure");
      if (!list.length) {
        if (fig) fig.remove();
      } else {
        if (!fig) {
          fig = document.createElement("figure");
          fig.className = "news-detail-figure";
          var head = root.querySelector(".news-detail-head");
          if (head && head.parentNode) head.parentNode.insertBefore(fig, head.nextSibling);
        }
        if (fig.parentNode) {
          syncMedia(fig, list, title || data.title || "", {
            prev: root.getAttribute("data-label-prev"),
            next: root.getAttribute("data-label-next"),
          });
        }
      }
      return { title: title || data.title || "" };
    });
  }

  function applyCard(el, item, kind) {
    if (!item) return;
    // Önce başlıktaki bağlantı: "h3 a, h3" seçicisi belge sırasına göre h3'ü döndürüp bağlantıyı siliyordu
    var titleEl = el.querySelector("h3 a") || el.querySelector("h3");
    var pEl = el.querySelector("p");
    var img = el.querySelector("img");
    var titleText = kind === "product" ? item.name : item.title;
    var descText = kind === "product" ? item.tagline : item.excerpt;

    Promise.all([
      titleText ? translateText(titleText, LOCALE) : Promise.resolve(null),
      descText != null ? translateText(descText, LOCALE) : Promise.resolve(null),
      kind === "news" && (item.date || item.dateLabel) ? dateText(item) : Promise.resolve(null),
    ]).then(function (res) {
      var title = res[0], desc = res[1], date = res[2];
      if (titleEl && title) titleEl.textContent = title;
      if (pEl && desc != null) {
        if (kind === "product") pEl.textContent = desc;
        else pEl.innerHTML = mdInline(desc);
      }
      if (img && title) img.setAttribute("alt", title);
      var dateEl = el.querySelector(".news-date");
      if (dateEl) {
        if (kind === "product") dateEl.innerHTML = item.series ? esc(item.series) : "&nbsp;";
        else if (date) dateEl.textContent = date;
      }
    });
    // Görsel yalnızca panelde değiştiyse değişir (aynı görsel GitHub'dan tekrar indirilmez)
    if (item.image && img && cleanPath(img.getAttribute("src")) !== cleanPath(item.image)) {
      img.src = srcFor(item.image);
    } else if (item.image && !img) {
      var media = el.querySelector(".news-card-media");
      if (media) media.innerHTML = '<img src="' + escAttr(srcFor(item.image)) + '" alt="' + escAttr(titleText || "") + '" loading="lazy" />';
    }
  }

  /* ---- Katalog: menü ve listeler (yeni ürün/haber eklenir, silinen çıkar, sıra güncellenir) ---- */

  // Uzantısız adresler (build.mjs productSlug/newsSlug ile aynı): ürün kökte (steamax-buhar-kazanlari), haber-y
  var productHref = function (slug) { return slug; };
  var newsHref = function (slug) { return "haber-" + slug; };

  // build.mjs productsInOrder ile aynı: kategori sırası → alt grup (ilk görünüş sırası) → "sıra" alanı
  function groupBySub(items) {
    var groups = [];
    items.forEach(function (p) {
      var key = p.subcategory || "";
      var g = null;
      for (var i = 0; i < groups.length; i++) if (groups[i].key === key) g = groups[i];
      if (!g) groups.push((g = { key: key, items: [] }));
      g.items.push(p);
    });
    return groups;
  }

  function productsInOrder(products, catOrder) {
    var out = [];
    catOrder.forEach(function (key) {
      groupBySub(products.filter(function (p) { return p.category === key; })).forEach(function (g) {
        out = out.concat(g.items);
      });
    });
    products.forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); });
    return out;
  }

  function productCardEl(p, labelView) {
    var href = escAttr(productHref(p.slug));
    var el = document.createElement("article");
    el.className = "news-card product-tile";
    el.setAttribute("data-product-slug", p.slug);
    el.innerHTML =
      '<a class="news-card-media" href="' + href + '">' +
      (p.image
        ? '<img src="' + escAttr(srcFor(p.image)) + '" alt="' + escAttr(p.name) + '" loading="lazy" />'
        : '<div class="news-card-placeholder">' + WEB_SVG + "</div>") +
      "</a>" +
      '<div class="news-card-body"><span class="news-date">' + (p.series ? esc(p.series) : "&nbsp;") + "</span>" +
      '<h3><a href="' + href + '">' + esc(p.name) + "</a></h3><p>" + esc(p.tagline || "") + "</p>" +
      '<a href="' + href + '" class="news-link">' + esc(labelView || "") + " " + ARROW_SVG + "</a></div>";
    return el;
  }

  function newsCardEl(n, labelMore) {
    var href = escAttr(newsHref(n.slug));
    var el = document.createElement("article");
    el.className = "news-card";
    el.setAttribute("data-news-slug", n.slug);
    el.innerHTML =
      '<a class="news-card-media" href="' + href + '">' +
      (n.image
        ? '<img src="' + escAttr(srcFor(n.image)) + '" alt="' + escAttr(n.title) + '" loading="lazy" />'
        : '<div class="news-card-placeholder">' + WEB_SVG + "</div>") +
      "</a>" +
      '<div class="news-card-body"><time class="news-date" datetime="' + escAttr(n.date || "") + '">' + esc(n.dateLabel || formatDate(n.date)) + "</time>" +
      '<h3><a href="' + href + '">' + esc(n.title) + "</a></h3><p>" + mdInline(n.excerpt || "") + "</p>" +
      '<a href="' + href + '" class="news-link">' + esc(labelMore || "") + " " + ARROW_SVG + "</a></div>";
    return el;
  }

  // Listeyi istenen sıraya getirir; var olan kartlar korunur (yalnızca taşınır), yoksa oluşturulur, fazlası silinir
  function reconcile(container, items, keyAttr, makeEl) {
    var existing = {};
    var current = [];
    Array.prototype.forEach.call(container.children, function (el) {
      var k = el.getAttribute(keyAttr);
      if (k == null) return;
      existing[k] = el;
      current.push(k);
    });
    var want = items.map(function (it) { return it.slug; });
    if (want.join("|") === current.join("|")) return false;
    var frag = document.createDocumentFragment();
    items.forEach(function (it) {
      var el = existing[it.slug] || makeEl(it);
      delete existing[it.slug];
      frag.appendChild(el);
    });
    Object.keys(existing).forEach(function (k) { existing[k].remove(); });
    container.appendChild(frag);
    return true;
  }

  function listItems(container, cat) {
    var kind = container.getAttribute("data-live-list");
    var items;
    if (kind === "products") {
      items = cat.products;
      if (container.hasAttribute("data-category")) {
        var c = container.getAttribute("data-category");
        // Kategori sayfası ve benzer ürünler: build.mjs ile aynı sıra (alt grup → "sıra" alanı)
        items = productsInOrder(items.filter(function (p) { return p.category === c; }), [c]);
      } else {
        items = productsInOrder(items, (container.getAttribute("data-cat-order") || "").split(",").filter(Boolean));
      }
    } else {
      items = cat.news;
    }
    var exclude = container.getAttribute("data-exclude");
    if (exclude) items = items.filter(function (x) { return x.slug !== exclude; });
    var limit = parseInt(container.getAttribute("data-limit"), 10);
    if (limit > 0) items = items.slice(0, limit);
    return items;
  }

  function syncLists(cat) {
    document.querySelectorAll("[data-live-list]").forEach(function (container) {
      var kind = container.getAttribute("data-live-list");
      if (kind === "products" && !cat.products.length) return;
      if (kind === "news" && !cat.news.length) return;
      var items = listItems(container, cat);
      if (kind === "products") {
        var labelView = container.getAttribute("data-label-view");
        reconcile(container, items, "data-product-slug", function (p) { return productCardEl(p, labelView); });
        // Ürünler sayfası: eski "urunler#buhar" bağlantıları her kategorinin ilk kartına gider
        if (container.hasAttribute("data-anchors")) {
          var keys = (container.getAttribute("data-cat-order") || "").split(",");
          var seen = {};
          Array.prototype.forEach.call(container.children, function (el) {
            var slug = el.getAttribute("data-product-slug");
            var p = slug && cat.bySlug[slug];
            if (keys.indexOf(el.id) >= 0) el.removeAttribute("id");
            if (p && p.category && !seen[p.category]) {
              seen[p.category] = 1;
              el.id = p.category;
            }
          });
        }
      } else {
        var labelMore = container.getAttribute("data-label-more");
        reconcile(container, items, "data-news-slug", function (n) { return newsCardEl(n, labelMore); });
      }
      var related = container.closest("[data-live-related]");
      if (related) related.hidden = !container.children.length;
    });
    // Ana sayfadaki seçili ürünler: yalnızca panelden silinen ürün kaldırılır
    if (cat.products.length) {
      document.querySelectorAll("[data-live-prune='products'] [data-product-slug]").forEach(function (el) {
        if (!cat.bySlug[el.getAttribute("data-product-slug")]) el.remove();
      });
    }
  }

  // Başlıktaki çekmeceli "Ürünler" menüsü: kategori panellerindeki ürünler katalogla eşitlenir
  var pagePath = function (u) {
    try {
      return new URL(u, document.baseURI).pathname.replace(/\.html$/, "").replace(/\/index$/, "/");
    } catch (e) {
      return "";
    }
  };
  function syncDrawer(cat) {
    var box = document.querySelector(".nav-panels");
    if (!box || !cat.products.length) return;
    var subLabels = readJsonAttr(box, "data-subcats");
    var here = pagePath(location.href);
    box.querySelectorAll(".nav-cat-panel[data-cat]").forEach(function (panel) {
      var key = panel.getAttribute("data-cat");
      var groups = groupBySub(cat.products.filter(function (p) { return p.category === key; }));
      var want = groups.map(function (g) { return g.key + ":" + g.items.map(function (p) { return p.slug; }).join(","); }).join("|");
      var lists = panel.querySelectorAll("ul.nav-prod-list");
      var current = Array.prototype.map.call(lists, function (ul) {
        var prev = ul.previousElementSibling;
        var sub = prev && prev.classList.contains("nav-subcat") ? prev.getAttribute("data-subcat") || prev.textContent.trim() : "";
        var slugs = Array.prototype.map.call(ul.querySelectorAll("a[data-live-pname]"), function (a) { return a.getAttribute("data-live-pname"); });
        return sub + ":" + slugs.join(",");
      }).join("|");
      if (want !== current) {
        var links = {};
        panel.querySelectorAll("a[data-live-pname]").forEach(function (a) { links[a.getAttribute("data-live-pname")] = a; });
        panel.querySelectorAll(".nav-subcat, ul.nav-prod-list").forEach(function (el) { el.remove(); });
        groups.forEach(function (g) {
          if (g.key) {
            var sub = document.createElement("p");
            sub.className = "nav-subcat";
            sub.setAttribute("data-subcat", g.key);
            sub.textContent = subLabels[g.key] || g.key;
            panel.appendChild(sub);
          }
          var ul = document.createElement("ul");
          ul.className = "nav-prod-list";
          g.items.forEach(function (p) {
            var a = links[p.slug];
            if (!a) {
              a = document.createElement("a");
              a.setAttribute("href", productHref(p.slug));
              a.setAttribute("data-live-pname", p.slug);
              a.textContent = p.name;
            }
            var li = document.createElement("li");
            li.appendChild(a);
            ul.appendChild(li);
          });
          panel.appendChild(ul);
        });
      }
      // Ürünü kalmayan kategori gizlenir, ilk ürünü eklenen kategori görünür
      var empty = !groups.length;
      panel.hidden = empty;
      var btn = document.getElementById("navcat-" + key + "-btn");
      var li = btn && btn.closest("li");
      if (li) li.hidden = empty;
    });
    // Önizleme verisi (görsel, kısa açıklama) ve bulunulan sayfanın işareti
    box.querySelectorAll("a[data-live-pname]").forEach(function (a) {
      var p = cat.bySlug[a.getAttribute("data-live-pname")];
      if (!p) return;
      if (p.image && cleanPath(a.getAttribute("data-img")) !== cleanPath(p.image)) a.setAttribute("data-img", srcFor(p.image));
      translateText(p.tagline || "", LOCALE).then(function (t) { a.setAttribute("data-tagline", t || ""); });
      translateText(p.name, LOCALE).then(function (n) { if (n) a.textContent = n; });
      if (pagePath(a.getAttribute("href")) === here && !a.hasAttribute("aria-current")) {
        a.setAttribute("aria-current", "page");
        var panel = a.closest(".nav-cat-panel");
        var btn = panel && document.getElementById("navcat-" + panel.getAttribute("data-cat") + "-btn");
        if (btn) btn.classList.add("is-current");
      }
    });
  }

  function applyCatalog(raw) {
    var cat = {
      products: Array.isArray(raw && raw.products) ? raw.products.filter(function (p) { return p && p.slug; }) : [],
      news: Array.isArray(raw && raw.news) ? raw.news.filter(function (n) { return n && n.slug; }) : [],
      bySlug: {},
      byNews: {},
    };
    cat.products.forEach(function (p) { cat.bySlug[p.slug] = p; });
    cat.news.forEach(function (n) { cat.byNews[n.slug] = n; });
    // İletişim bilgileri katalogda da var (her sayfa katalogu zaten okur; site.json ayrıca indirilmez).
    // site.json'ı zaten okuyan sayfada o esas alınır (panel kaydından hemen sonra katalogdan daha günceldir).
    if (raw && raw.company && !siteLiveNodes.length) applyCompany(raw);
    syncDrawer(cat);
    syncLists(cat);
    document.querySelectorAll("[data-product-slug]").forEach(function (el) {
      applyCard(el, cat.bySlug[el.getAttribute("data-product-slug")], "product");
    });
    document.querySelectorAll("[data-news-slug]").forEach(function (el) {
      applyCard(el, cat.byNews[el.getAttribute("data-news-slug")], "news");
    });
    return cat;
  }

  /* Görseller CDN'de yoksa GitHub'dan dene */
  document.addEventListener(
    "error",
    function (e) {
      var t = e.target;
      if (!t || t.tagName !== "IMG" || t.dataset.ghTried) return;
      var src = t.getAttribute("src") || "";
      if (!src || /raw\.githubusercontent\.com/i.test(src)) return;
      t.dataset.ghTried = "1";
      var clean = cleanPath(src);
      if (clean && !/^https?:\/\//i.test(clean)) t.src = RAW + encPath(clean);
    },
    true,
  );

  var catalogPromise = null;
  function getCatalog() {
    if (!catalogPromise) catalogPromise = fetchJson(CONTENT + "/catalog.json");
    return catalogPromise;
  }

  // Panelden silinen ürün/haberin eski sayfası (sonraki build'e kadar sitede durur) → liste sayfasına
  function handleMissing(kind, root, err) {
    if (!err || err.message !== "404") return;
    var file = root.getAttribute(kind === "product" ? "data-live-product" : "data-live-news");
    var slug = root.getAttribute("data-slug") || file;
    getCatalog()
      .then(function (raw) {
        var list = (raw && (kind === "product" ? raw.products : raw.news)) || [];
        if (!list.length) return;
        var still = list.some(function (x) { return x && (x.slug === slug || x.file === file); });
        if (!still) location.replace(kind === "product" ? "urunler" : "haberler");
      })
      .catch(noop);
  }

  function loadProduct(root) {
    return fetchJson(CONTENT + "/products/" + encodeURIComponent(root.getAttribute("data-live-product")) + ".json").then(
      function (data) { return applyProduct(root, data); },
      function (err) { handleMissing("product", root, err); },
    );
  }

  function loadNews(root) {
    return fetchJson(CONTENT + "/news/" + encodeURIComponent(root.getAttribute("data-live-news")) + ".json").then(
      function (data) { return applyNews(root, data); },
      function (err) { handleMissing("news", root, err); },
    );
  }

  /* 404 sayfası: panelden yeni eklenmiş ürün/haber mi? (adresi build'de henüz üretilmedi)
     Ürün adresi kökte tek parçadır (yeni-urun, en/yeni-urun); haber adresi haber-… */
  function resolveNotFound(box) {
    var done = function () { document.documentElement.classList.remove("oz-resolving"); };
    var parts = location.pathname.split("/").filter(Boolean);
    if (parts.length > 1 && /^(en|ru|ar)$/.test(parts[0])) parts.shift();
    var last = parts.length === 1 ? parts[0].replace(/\.html$/i, "") : "";
    try { last = decodeURIComponent(last); } catch (e) {}
    var m = last.match(/^haber-(.+)$/);
    var kind = m ? "news" : /^[a-z0-9][a-z0-9-]*$/i.test(last) ? "product" : "";
    if (!kind) {
      done();
      return Promise.resolve();
    }
    var slug = m ? m[1] : last.toLowerCase();
    return getCatalog()
      .catch(function () { return {}; })
      .then(function (raw) {
        var list = (raw && (kind === "product" ? raw.products : raw.news)) || [];
        var hit = null;
        for (var i = 0; i < list.length; i++) if (list[i] && list[i].slug === slug) hit = list[i];
        // Katalog henüz güncellenmediyse (GitHub Action ~1 dk) dosya adı = adres varsayılır
        var file = hit ? hit.file || hit.slug : slug;
        return fetchJson(CONTENT + (kind === "product" ? "/products/" : "/news/") + encodeURIComponent(file) + ".json").then(function (data) {
          return renderNotFound(box, kind, file, slug, data);
        });
      })
      .catch(noop)
      .then(done);
  }

  function renderNotFound(box, kind, file, slug, data) {
    var tpl = document.getElementById(kind === "product" ? "oz-tpl-product" : "oz-tpl-news");
    if (!tpl || !tpl.content || !box.parentNode) return;
    var meta = {};
    try { meta = JSON.parse((document.getElementById("oz-404-data") || {}).textContent || "{}"); } catch (e) {}
    var frag = tpl.content.cloneNode(true);
    var root = frag.querySelector(kind === "product" ? "[data-live-product]" : "[data-live-news]");
    if (!root) return;
    root.setAttribute(kind === "product" ? "data-live-product" : "data-live-news", file);
    root.setAttribute("data-slug", slug);
    frag.querySelectorAll("[data-live-list]").forEach(function (el) { el.setAttribute("data-exclude", slug); });
    box.parentNode.replaceChild(frag, box);
    // Dil seçici ve üst menü bu sayfaya göre
    var page = (kind === "product" ? "" : "haber-") + slug;
    document.querySelectorAll(".lang-menu a[href]").forEach(function (a) {
      a.setAttribute("href", a.getAttribute("href").replace(/404(\.html)?$/, page));
    });
    var navPage = kind === "product" ? "urunler" : "haberler";
    var navLink = document.querySelector('.main-nav a[href="' + navPage + '"], .main-nav a[href$="/' + navPage + '"], .main-nav a[href$="' + navPage + '.html"]');
    if (navLink) navLink.classList.add("active");
    var brand = meta.brand || "ÖZMAKSAN";
    if (kind === "product") {
      return applyProduct(root, data).then(function (r) {
        var cats = readJsonAttr(root, "data-labels").cats || meta.cats || {};
        var catLabel = r.category && cats[r.category];
        document.title = (r.name || slug) + (catLabel ? " — " + catLabel : "") + " | " + brand;
      });
    }
    return applyNews(root, data).then(function (r) {
      document.title = (r.title || slug) + " | " + brand;
    });
  }

  var tasks = [];
  var needCatalog = document.querySelector(
    "[data-product-slug], [data-news-slug], [data-live-list], [data-live-pname], .nav-panels, [data-live-404]",
  );
  if (needCatalog) getCatalog().catch(noop);

  var notFoundBox = document.querySelector("[data-live-404]");
  if (notFoundBox) tasks.push(resolveNotFound(notFoundBox));

  var productRoot = document.querySelector("[data-live-product]");
  if (productRoot) tasks.push(loadProduct(productRoot));

  var newsRoot = document.querySelector("[data-live-news]");
  if (newsRoot) tasks.push(loadNews(newsRoot));

  // Menü ve listeler, sayfanın kendi içeriği (ürün kategorisi, 404'te kurulan sayfa) belli olduktan sonra eşitlenir
  if (needCatalog) {
    Promise.all(tasks.map(function (t) { return t.catch(noop); }))
      .then(getCatalog)
      .then(applyCatalog)
      .catch(noop);
  }

  /* İletişim bilgileri (alt bilgi + İletişim sayfası): adres, telefon(lar), e-posta, şirketler, web, sosyal medya.
     Firma bilgileri tüm dillerde aynıdır (çevrilmez). Panelde boş bırakılan alan sayfadakini silmez. */
  function listValues(arr, keys) {
    return (Array.isArray(arr) ? arr : [])
      .map(function (x) {
        if (x && typeof x === "object") {
          for (var i = 0; i < keys.length; i++) if (x[keys[i]]) return String(x[keys[i]]);
          return "";
        }
        return String(x == null ? "" : x);
      })
      .map(function (x) { return x.trim(); })
      .filter(Boolean);
  }
  function setText(el, text) { if (text && el.textContent !== text) el.textContent = text; }
  function setHref(el, href) { if (href && el.getAttribute("href") !== href) el.setAttribute("href", href); }
  function applyCompany(site) {
    var co = (site && site.company) || {};
    var phones = listValues(co.phones, ["phone", "value", "label"]);
    var companies = listValues(co.companies, ["company", "name"]);
    var tel = function (p) { return "tel:" + p.replace(/\s/g, ""); };
    document.querySelectorAll("[data-live-co]").forEach(function (el) {
      var key = el.getAttribute("data-live-co");
      if (key === "address") setText(el, String(co.address || "").trim());
      else if (key === "phone" && phones[0]) { setText(el, phones[0]); setHref(el, tel(phones[0])); }
      else if (key === "phones" && phones.length) {
        var html = phones.map(function (p) { return '<a href="' + escAttr(tel(p)) + '">' + esc(p) + "</a>"; }).join("<br>");
        var now = Array.prototype.map.call(el.querySelectorAll("a"), function (a) { return a.textContent; }).join("|");
        if (now !== phones.join("|")) el.innerHTML = html;
      } else if (key === "companies" && companies.length) {
        if (el.textContent.replace(/\s+/g, "") !== companies.join("").replace(/\s+/g, "")) el.innerHTML = companies.map(esc).join("<br>");
      } else if (key === "email" && co.email) { setText(el, String(co.email).trim()); setHref(el, "mailto:" + String(co.email).trim()); }
      else if (key === "web" && co.web) {
        var web = String(co.web).trim().replace(/^https?:\/\//i, "");
        setText(el, web);
        setHref(el, "https://" + web);
      } else if (key.indexOf("social.") === 0) {
        var v = co.social && co.social[key.slice(7)];
        if (v && /^https?:\/\//i.test(String(v).trim())) setHref(el, String(v).trim());
      }
    });
  }

  /* Jenerik site.json metni: <p data-live-site="about.intro.0">...</p>
     TR'de de çalışır: CMS'teki "Firma bilgileri" değişiklikleri deploy beklemeden görünür. */
  var siteLiveNodes = document.querySelectorAll("[data-live-site]");
  if (siteLiveNodes.length) {
    fetchJson(CONTENT + "/site.json")
      .then(function (site) {
        applyCompany(site);
        siteLiveNodes.forEach(function (el) {
          var value = el
            .getAttribute("data-live-site")
            .split(".")
            .reduce(function (acc, key) { return acc && acc[key] !== undefined ? acc[key] : undefined; }, site);
          if (value == null) return;
          translateText(String(value), LOCALE).then(function (translated) {
            // Yalnızca DIV blok içerik (birden çok paragraf); p/summary/li/h2/span satır içi
            el.innerHTML = el.tagName === "DIV" ? bodyHtml(translated) : mdInline(translated);
          });
        });
      })
      .catch(function () {});
  }
})();
