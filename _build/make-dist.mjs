// Cloudflare Pages yayın klasörü: build çıktısını ve sitenin herkese açık dosyalarını dist/ altına kopyalar.
// Depodaki geliştirme dosyaları (_build, .github, cms-oauth, content, node_modules, *.md, package*.json …) yayına çıkmaz.
// Kullanım: npm run build:cf  (write-catalog → build-all → bu betik). Cloudflare "Build output directory": dist
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");

// Kökteki herkese açık dosyalar: sayfalar, stil/betikler, simgeler, sitemap/robots ve Cloudflare ayar dosyaları
const ROOT_FILE = /^(?:[^._][^/]*\.(?:html|css|js|ico|png|jpe?g|webp|svg|xml|txt|webmanifest)|_redirects|_headers)$/i;
// Herkese açık klasörler: medya, yönetim paneli, dil klasörleri
const DIRS = ["assets", "admin", "en", "ru", "ar"];

// Cloudflare Pages ücretsiz plan sınırları
const MAX_FILES = 20000;
const MAX_BYTES = 25 * 1024 * 1024;

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const f of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (f.isFile() && ROOT_FILE.test(f.name)) fs.copyFileSync(path.join(ROOT, f.name), path.join(DIST, f.name));
}
for (const d of DIRS) {
  const src = path.join(ROOT, d);
  if (!fs.existsSync(src)) throw new Error(`make-dist: klasör yok: ${d} (önce build-all çalışmalı)`);
  fs.cpSync(src, path.join(DIST, d), { recursive: true, filter: (p) => !/(^|[\\/])(\.DS_Store|Thumbs\.db)$/i.test(p) });
}

// Kontroller: zorunlu dosyalar, dosya sayısı ve boyutu
const required = ["index.html", "404.html", "_redirects", "_headers", "sitemap.xml", "robots.txt", "admin/index.html", "admin/config.yml", "en/index.html", "en/404.html"];
const missing = required.filter((r) => !fs.existsSync(path.join(DIST, r)));
if (missing.length) throw new Error(`make-dist: eksik dosya: ${missing.join(", ")}`);

let count = 0;
let bytes = 0;
const tooBig = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      const size = fs.statSync(p).size;
      count++;
      bytes += size;
      if (size > MAX_BYTES) tooBig.push(`${path.relative(DIST, p)} (${(size / 1048576).toFixed(1)} MB)`);
    }
  }
})(DIST);
if (tooBig.length) throw new Error(`make-dist: 25 MB'tan büyük dosya Cloudflare'e yüklenemez: ${tooBig.join(", ")}`);
if (count > MAX_FILES) throw new Error(`make-dist: ${count} dosya > ${MAX_FILES} sınırı`);
console.log(`[dist] ${count} dosya, ${(bytes / 1048576).toFixed(1)} MB → dist/`);
