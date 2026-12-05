/**
 * ÖZMAKSAN — içerik GitHub'dan gelir; CMS Publish = deploy DEĞİL.
 * Metin + görseller raw.githubusercontent üzerinden güncellenir.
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
  var CONTENT = RAW + "content";

  function currentLocale() {
    var m = location.pathname.match(/^\/(en|ru|ar)(?:\/|$)/);
    return m ? m[1] : "tr";
  }
  var LOCALE = currentLocale();

  function bust(url) {
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + "t=" + Date.now();
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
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

  /* Ürün açıklaması yapısı — _build/markdown.mjs descBlocks ile birebir aynı kurallar:
     tek başına **Başlık** → h3; "• madde" → liste; art arda "**Etiket:** metin" → etiketli liste;
     başlık altında yalnızca kısa notlar → sıkı paragraf grubu. */
  var BULLET_RE = /^\s*(?:[•·▪◦●‣]\s*|[-–]\s+)/;
  var HEADING_RE = /^\*\*([^*]+?)\*\*\s*:?\s*$/;
  var LABEL_RE = /^\*\*[^*]+?(?::\s*\*\*|\*\*\s*:)\s*\S/;
  var NOTE_MAX = 180;
  var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6L9 17l-5-5"/></svg>';

  function stripBullet(s) {
    return String(s == null ? "" : s).replace(BULLET_RE, "");
  }

  function descKind(text) {
    if (HEADING_RE.test(text)) return "h";
    if (BULLET_RE.test(text)) return "li";
    if (LABEL_RE.test(text)) return "dl";
    return "p";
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

  function applyProduct(root, data) {
    var nameEl = root.querySelector("[data-live='name']");
    var taglineEl = root.querySelector("[data-live='tagline']");
    var introEl = root.querySelector("[data-live='intro']");
    var featuresEl = root.querySelector("[data-live='features']");
    var specsEl = root.querySelector("[data-live='quickSpecs']");
    var qs = Array.isArray(data.quickSpecs) ? data.quickSpecs : [];

    return Promise.all([
      data.name ? translateText(data.name, LOCALE) : Promise.resolve(null),
      data.tagline != null ? translateText(data.tagline, LOCALE) : Promise.resolve(null),
      data.intro != null ? translateParts(data.intro, /\n\s*\n/, "\n\n") : Promise.resolve(null),
      data.features != null ? translateParts(data.features, /\n+/, "\n") : Promise.resolve(null),
      Promise.all(qs.map(function (q) {
        return Promise.all([translateText(q.label, LOCALE), translateText(q.value, LOCALE)]).then(function (lv) {
          return { label: lv[0], value: lv[1] };
        });
      })),
    ]).then(function (res) {
      var name = res[0], tagline = res[1], intro = res[2], features = res[3], specs = res[4];
      if (nameEl && name) nameEl.textContent = name;
      if (taglineEl && tagline != null) taglineEl.textContent = tagline;
      if (introEl && intro != null) introEl.innerHTML = introHtml(intro);
      if (featuresEl && features != null) {
        var html = featuresHtml(features);
        if (html) featuresEl.innerHTML = html;
      }
      if (specsEl && specs.length) {
        // Seri satırının başlığı build'de sayfanın diline göre data-series-label'a yazıldı
        specsEl.innerHTML = quickSpecsHtml(data.series, specs);
        var dt = specsEl.querySelector(".qs-series dt");
        if (dt) dt.textContent = specsEl.getAttribute("data-series-label") || "";
      }
      if (data.image) {
        root.querySelectorAll(".product-hero-media img, .gallery-slide img").forEach(function (img, i) {
          if (i === 0) img.src = assetUrl(data.image);
        });
      }
    });
  }

  function applyNews(root, data) {
    var titleEl = root.querySelector("[data-live='title']");
    var bodyEl = root.querySelector("[data-live='body']");

    return Promise.all([
      data.title ? translateText(data.title, LOCALE) : Promise.resolve(null),
      data.body != null ? translateText(data.body, LOCALE) : Promise.resolve(null),
    ]).then(function (res) {
      var title = res[0], body = res[1];
      if (titleEl && title) titleEl.textContent = title;
      if (bodyEl && body != null) bodyEl.innerHTML = bodyHtml(body);
      if (data.image) {
        var img = root.querySelector(".news-detail-figure img, .gallery-slide img");
        if (img) img.src = assetUrl(data.image);
      }
    });
  }

  function applyCard(el, item, kind) {
    if (!item) return;
    var titleEl = el.querySelector("h3 a, h3");
    var pEl = el.querySelector("p");
    var img = el.querySelector("img");
    var titleText = kind === "product" ? item.name : item.title;
    var descText = kind === "product" ? item.tagline : item.excerpt;

    Promise.all([
      titleText ? translateText(titleText, LOCALE) : Promise.resolve(null),
      descText != null ? translateText(descText, LOCALE) : Promise.resolve(null),
    ]).then(function (res) {
      var title = res[0], desc = res[1];
      if (titleEl && title) titleEl.textContent = title;
      if (pEl && desc != null) {
        if (kind === "product") pEl.textContent = desc;
        else pEl.innerHTML = mdInline(desc);
      }
      if (img && item.image) img.src = assetUrl(item.image);
    });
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
      var clean = src.replace(/^https?:\/\/[^/]+\//, "").replace(/^\.\.\//, "").replace(/^\/+/, "");
      if (clean.indexOf("assets/") === 0) {
        t.src = assetUrl(clean);
      } else if (clean) {
        t.src = assetUrl(clean);
      }
    },
    true,
  );

  var productRoot = document.querySelector("[data-live-product]");
  if (productRoot) {
    fetchJson(CONTENT + "/products/" + encodeURIComponent(productRoot.getAttribute("data-live-product")) + ".json")
      .then(function (data) { return applyProduct(productRoot, data); })
      .catch(function () {});
  }

  var newsRoot = document.querySelector("[data-live-news]");
  if (newsRoot) {
    fetchJson(CONTENT + "/news/" + encodeURIComponent(newsRoot.getAttribute("data-live-news")) + ".json")
      .then(function (data) { return applyNews(newsRoot, data); })
      .catch(function () {});
  }

  var needCatalog =
    document.querySelector("[data-product-slug], [data-news-slug], [data-live-catalog], [data-live-pname]");
  if (needCatalog) {
    fetchJson(CONTENT + "/catalog.json")
      .then(function (cat) {
        var byProduct = {};
        (cat.products || []).forEach(function (p) { if (p.slug) byProduct[p.slug] = p; });
        var byNews = {};
        (cat.news || []).forEach(function (n) { if (n.slug) byNews[n.slug] = n; });
        document.querySelectorAll("[data-product-slug]").forEach(function (el) {
          applyCard(el, byProduct[el.getAttribute("data-product-slug")], "product");
        });
        document.querySelectorAll("[data-news-slug]").forEach(function (el) {
          applyCard(el, byNews[el.getAttribute("data-news-slug")], "news");
        });
        // Başlıktaki çekmeceli ürün menüsündeki adlar
        document.querySelectorAll("[data-live-pname]").forEach(function (el) {
          var p = byProduct[el.getAttribute("data-live-pname")];
          if (!p || !p.name) return;
          translateText(p.name, LOCALE).then(function (n) { if (n) el.textContent = n; });
        });
      })
      .catch(function () {});
  }

  /* Jenerik site.json metni: <p data-live-site="about.intro.0">...</p>
     TR'de de çalışır: CMS'teki "Firma bilgileri" değişiklikleri deploy beklemeden görünür. */
  var siteLiveNodes = document.querySelectorAll("[data-live-site]");
  if (siteLiveNodes.length) {
    fetchJson(CONTENT + "/site.json")
      .then(function (site) {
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
