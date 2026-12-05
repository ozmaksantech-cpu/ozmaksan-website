/**
 * Hafif markdown: **kalın**, *italik*, [metin](url)
 * CMS markdown widget çıktısını güvenli HTML'e çevirir.
 */
export function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function mdInline(s) {
  let t = escHtml(s);
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  t = t.replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1<em>$2</em>");
  t = t.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  );
  return t;
}

/* Ürün açıklaması: CMS'te paragraf paragraf yazılan metni yapıya çevirir (aynısı ozmaksan-live-content.js'te).
   Tek başına **Başlık** → <h3>; "• madde" satırları → liste; art arda "**Etiket:** metin" → etiketli liste;
   başlık altında yalnızca kısa notlar varsa → sıkı paragraf grubu. Böylece tüm ürünlerde aralıklar aynı olur. */
const BULLET_RE = /^\s*(?:[•·▪◦●‣]\s*|[-–]\s+)/;
const HEADING_RE = /^\*\*([^*]+?)\*\*\s*:?\s*$/;
const LABEL_RE = /^\*\*[^*]+?(?::\s*\*\*|\*\*\s*:)\s*\S/;
const NOTE_MAX = 180;

export function stripBullet(s) {
  return String(s ?? "").replace(BULLET_RE, "");
}

function descKind(text) {
  if (HEADING_RE.test(text)) return "h";
  if (BULLET_RE.test(text)) return "li";
  if (LABEL_RE.test(text)) return "dl";
  return "p";
}

export function descBlocks(paras) {
  const items = (paras || [])
    .map((s) => String(s ?? "").trim())
    .filter(Boolean)
    .map((text) => ({ text, kind: descKind(text) }));
  const out = [];
  let i = 0;
  while (i < items.length) {
    const { text, kind } = items[i];
    if (kind === "h") {
      const group = items[i + 1]?.kind === "h";
      const title = text.match(HEADING_RE)[1].replace(/\s*:\s*$/, "");
      out.push(`<h3 class="desc-h${group ? " desc-h--group" : ""}">${mdInline(title)}</h3>`);
      i++;
      let j = i;
      while (j < items.length && items[j].kind === "p") j++;
      const run = items.slice(i, j);
      if ((j === items.length || items[j].kind === "h") && run.length >= 2 && run.every((x) => x.text.length <= NOTE_MAX)) {
        out.push(`<div class="desc-notes">${run.map((x) => `<p>${mdInline(x.text)}</p>`).join("")}</div>`);
        i = j;
      }
      continue;
    }
    if (kind === "li" || kind === "dl") {
      let j = i;
      while (j < items.length && items[j].kind === kind) j++;
      if (kind === "li" || j - i >= 2) {
        const cls = kind === "dl" ? "desc-list desc-list--labels" : "desc-list";
        const lis = items.slice(i, j).map((x) => `<li>${mdInline(kind === "li" ? stripBullet(x.text) : x.text)}</li>`);
        out.push(`<ul class="${cls}">${lis.join("")}</ul>`);
        i = j;
        continue;
      }
    }
    out.push(`<p>${mdInline(text)}</p>`);
    i++;
  }
  return out.join("\n          ");
}

/** Boş satırla ayrılmış paragraflar → <p>…</p> */
export function mdBlocks(s) {
  const raw = String(s ?? "").trim();
  if (!raw) return "";
  return raw
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${mdInline(p.replace(/\n/g, " "))}</p>`)
    .join("\n");
}
