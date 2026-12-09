import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LOCALES } from "./locales.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const buildScript = path.join(__dirname, "build.mjs");

function buildLocale(code) {
  return new Promise((resolve, reject) => {
    console.log(`\n=== Build locale: ${code} ===`);
    const child = spawn(process.execPath, [buildScript], {
      env: { ...process.env, BUILD_LOCALE: code },
      stdio: "inherit",
    });
    child.on("exit", (codeStatus) => {
      if (codeStatus === 0) resolve();
      else reject(new Error(`Build failed for ${code} (exit ${codeStatus})`));
    });
    child.on("error", reject);
  });
}

await Promise.all(LOCALES.map((loc) => buildLocale(loc.code)));
console.log("\nAll locales built.");

// sitemap.xml + robots.txt — mutlak adresler (Netlify'da URL = sitenin ana adresi; özel alan adı bağlanınca o olur)
const ROOT = path.resolve(__dirname, "..");
const SITE_URL = String(process.env.URL || "https://ozmaksan2.netlify.app").replace(/\/+$/, "");
const urls = [];
for (const loc of LOCALES) {
  const dir = loc.code === "tr" ? ROOT : path.join(ROOT, loc.code);
  const prefix = loc.code === "tr" ? "/" : `/${loc.code}/`;
  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith(".html") && f !== "404.html")
    .sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)));
  for (const f of files) urls.push(SITE_URL + prefix + (f === "index.html" ? "" : f));
}
fs.writeFileSync(
  path.join(ROOT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`,
);
fs.writeFileSync(path.join(ROOT, "robots.txt"), `User-agent: *\nDisallow: /admin/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
console.log(`[sitemap] ${urls.length} adres → sitemap.xml, robots.txt`);
