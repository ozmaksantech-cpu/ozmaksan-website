// Yerel önizleme sunucusu — Cloudflare Pages davranışını taklit eder:
//  - uzantısız adres → .html dosyası (/urunler → urunler.html), klasör adresi → index.html
//  - /x.html → 308 /x, /x/index.html → 308 /x/, /klasor → 308 /klasor/ (index.html varsa), /x/ → 308 /x (x.html varsa)
//  - _redirects kuralları (statik, :placeholder, * splat; 200 = içerik yeniden yazma) dosyadan ÖNCE uygulanır
//  - _headers kuralları yanıtlara eklenir (aynı başlık birden fazla kurala uyarsa virgülle birleşir, "! Ad" kaldırır)
//  - bulunamayan adres → en yakın 404.html (durum 404)
// Kullanım: node _build/serve.mjs [port=8790] [klasör=depo kökü]     ör. Cloudflare çıktısı için: npm run serve (dist/)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.argv[2] || 8790);
const ROOT = path.resolve(REPO, process.argv[3] || ".");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".yml": "text/yaml; charset=utf-8", ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".svg": "image/svg+xml",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
  ".ico": "image/x-icon", ".pdf": "application/pdf", ".mp4": "video/mp4", ".webm": "video/webm",
  ".woff2": "font/woff2", ".geojson": "application/json",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const inRoot = (rel) => {
  const f = path.join(ROOT, rel);
  return f === ROOT || f.startsWith(ROOT + path.sep) ? f : null;
};
const fileAt = (rel) => { const f = inRoot(rel); return f && isFile(f) ? f : null; };

// "/a/:x/*" → RegExp + yer tutucu adları
function compilePattern(src) {
  const names = [];
  const re = src.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/:([A-Za-z]\w*)|\*/g, (m, name) => {
    names.push(name || "splat");
    return name ? "([^/]+)" : "(.*)";
  });
  return { re: new RegExp(`^${re}/?$`), names };
}
function loadRedirects() {
  const f = fileAt("_redirects");
  if (!f) return [];
  return fs.readFileSync(f, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const [from, to, status = "302"] = l.split(/\s+/);
    return { ...compilePattern(from), to, status: Number(status) };
  });
}
function loadHeaders() {
  const f = fileAt("_headers");
  if (!f) return [];
  const rules = [];
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) { rules.push({ ...compilePattern(line.trim()), set: [], detach: [] }); continue; }
    const rule = rules[rules.length - 1];
    if (!rule) continue;
    const t = line.trim();
    if (t.startsWith("!")) rule.detach.push(t.slice(1).trim().toLowerCase());
    else { const i = t.indexOf(":"); rule.set.push([t.slice(0, i).trim(), t.slice(i + 1).trim()]); }
  }
  return rules;
}
function headersFor(pathname) {
  const out = new Map();
  for (const r of loadHeaders()) {
    if (!r.re.test(pathname)) continue;
    for (const d of r.detach) out.delete(d);
    for (const [k, v] of r.set) {
      const key = k.toLowerCase();
      out.set(key, out.has(key) ? [out.get(key)[0], `${out.get(key)[1]}, ${v}`] : [k, v]);
    }
  }
  return Object.fromEntries([...out.values()]);
}

function nearest404(pathname) {
  let dir = path.posix.dirname(pathname.endsWith("/") ? pathname + "x" : pathname);
  for (;;) {
    const f = fileAt(path.posix.join(dir, "404.html"));
    if (f) return f;
    if (dir === "/" || dir === ".") return null;
    dir = path.posix.dirname(dir);
  }
}

function sendFile(req, res, file, status, extra) {
  const size = fs.statSync(file).size;
  const headers = { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store", "Accept-Ranges": "bytes", ...extra };
  const range = status === 200 && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start <= end && start < size) {
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
  }
  res.writeHead(status, { ...headers, "Content-Length": size });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}
const redirect = (res, status, location, extra) => { res.writeHead(status, { Location: location, ...extra }); res.end(); };

http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  let p;
  try { p = decodeURIComponent(u.pathname); } catch { p = u.pathname; }
  const qs = u.search;
  const hdr = headersFor(p);

  // 1) _redirects (Cloudflare: dosya olsa bile uygulanır)
  for (const r of loadRedirects()) {
    const m = r.re.exec(p);
    if (!m) continue;
    let to = r.to;
    r.names.forEach((n, i) => { to = to.split(`:${n}`).join(m[i + 1] ?? ""); });
    if (r.status === 200) { const f = fileAt(to.endsWith("/") ? to + "index.html" : to); if (f) return sendFile(req, res, f, 200, headersFor(to)); }
    return redirect(res, r.status, to + qs, hdr);
  }

  // 2) Statik dosyalar, Cloudflare'in uzantı / sondaki "/" kuralları
  if (p.endsWith("/index.html") && fileAt(p)) return redirect(res, 308, p.slice(0, -"index.html".length) + qs, hdr);
  if (p.endsWith(".html") && fileAt(p)) return redirect(res, 308, p.slice(0, -5) + qs, hdr);
  if (p.endsWith("/")) {
    const idx = fileAt(p + "index.html");
    if (idx) return sendFile(req, res, idx, 200, hdr);
    if (p !== "/" && fileAt(p.slice(0, -1) + ".html")) return redirect(res, 308, p.slice(0, -1) + qs, hdr);
  } else {
    const exact = !p.endsWith(".html") && fileAt(p);
    if (exact) return sendFile(req, res, exact, 200, hdr);
    const html = fileAt(p + ".html");
    if (html) return sendFile(req, res, html, 200, hdr);
    if (fileAt(p + "/index.html")) return redirect(res, 308, p + "/" + qs, hdr);
  }

  // 3) En yakın 404.html
  const nf = nearest404(p);
  if (nf) return sendFile(req, res, nf, 404, hdr);
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("404 Not Found");
}).listen(PORT, "127.0.0.1", () => console.log(`SERVER_READY http://127.0.0.1:${PORT}  (${path.relative(REPO, ROOT) || "."})`));
