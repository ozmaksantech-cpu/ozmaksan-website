/**
 * Cloudflare Worker — Decap CMS GitHub girişi (OAuth), ücretsiz.
 *
 * Güvenlik:
 *  - Giriş anahtarı (token) YALNIZCA aşağıdaki site adreslerine gönderilir (ALLOWED_ORIGINS);
 *    başka bir site bu pencereyi açsa bile anahtarı alamaz.
 *  - GitHub izni "public_repo": yalnızca açık depolara yazma; kişinin özel depolarına erişim yok.
 *  - "state" doğrulaması (CSRF koruması): giriş akışını başlatan tarayıcı ile dönen tarayıcı aynı olmalı.
 *  - Anahtar içeren sayfa önbelleğe alınmaz (Cache-Control: no-store).
 *
 * Kurulum (bir kez):
 *  1. GitHub → Settings → Developer settings → OAuth Apps → (mevcut uygulama)
 *     Authorization callback URL: https://ozmaksan-cms-auth.<HESAP>.workers.dev/callback
 *  2. Değişkenler (Cloudflare → Workers → ozmaksan-cms-auth → Settings → Variables and Secrets):
 *     GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET (gizli), isteğe bağlı EXTRA_ORIGINS (virgülle ayrılmış ek site adresleri)
 *  3. Bu dosyayı panelde "Edit code" ile yapıştırıp Deploy edin (ya da: npx wrangler deploy)
 *
 * Yeni bir site adresi (alan adı / pages.dev) eklenirse ALLOWED_ORIGINS listesine yazın.
 */
const ALLOWED_ORIGINS = [
  "https://ozmaksan.pages.dev",
  "https://www.ozmaksan.com.tr",
  "https://ozmaksan.com.tr",
  "https://ozmaksan2.netlify.app",
];
// Cloudflare Pages önizleme adresleri: <kod>.ozmaksan.pages.dev
const ALLOWED_PREVIEW_SUFFIXES = [".ozmaksan.pages.dev"];

const GITHUB_SCOPE = "public_repo";
const STATE_COOKIE = "oz_oauth_state";

function allowedOrigins(env) {
  const extra = String(env.EXTRA_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter((s) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(s));
  return [...ALLOWED_ORIGINS, ...extra];
}

function randomState() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

// Sabit zamanlı karşılaştırma (state)
function safeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

/**
 * Decap CMS ile el sıkışma: pencere önce "authorizing:github" gönderir; açan sayfa aynı mesajla yanıt verir.
 * Yanıt veren sayfanın adresi (event.origin) izinli listedeyse anahtar YALNIZCA o adrese gönderilir.
 */
function resultPage(status, payload, origins) {
  const message = `authorization:github:${status}:${JSON.stringify(payload)}`;
  const js = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
  const body = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>ÖZMAKSAN panel girişi</title></head><body>
<p id="m">${status === "success" ? "Giriş yapılıyor…" : "Giriş başarısız."}</p>
<script>
(function () {
  var allowed = ${js(origins)};
  var suffixes = ${js(ALLOWED_PREVIEW_SUFFIXES)};
  var message = ${js(message)};
  function ok(origin) {
    if (allowed.indexOf(origin) !== -1) return true;
    try {
      var u = new URL(origin);
      return u.protocol === "https:" && !u.port && suffixes.some(function (s) { return u.hostname.slice(-s.length) === s; });
    } catch (e) { return false; }
  }
  window.addEventListener("message", function (e) {
    if (e.data !== "authorizing:github" || !ok(e.origin) || e.source !== window.opener) return;
    window.opener.postMessage(message, e.origin);
    document.getElementById("m").textContent = "Giriş tamam. Bu pencere kapanabilir.";
  }, false);
  if (window.opener) window.opener.postMessage("authorizing:github", "*");
  else document.getElementById("m").textContent = "Bu sayfa panel penceresinden açılmalı.";
})();
</script></body></html>`;
  return new Response(body, { headers: { "Content-Type": "text/html;charset=utf-8", ...SECURITY_HEADERS } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/auth") {
      const provider = url.searchParams.get("provider") || "github";
      if (provider !== "github") return new Response("Unsupported provider", { status: 400, headers: SECURITY_HEADERS });
      if (!env.GITHUB_CLIENT_ID) return new Response("GITHUB_CLIENT_ID missing", { status: 500, headers: SECURITY_HEADERS });
      const state = randomState();
      const authorize = new URL("https://github.com/login/oauth/authorize");
      authorize.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      authorize.searchParams.set("scope", GITHUB_SCOPE);
      authorize.searchParams.set("state", state);
      authorize.searchParams.set("allow_signup", "false");
      return new Response(null, {
        status: 302,
        headers: {
          Location: authorize.toString(),
          "Set-Cookie": `${STATE_COOKIE}=${state}; Path=/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
          ...SECURITY_HEADERS,
        },
      });
    }

    if (url.pathname === "/callback") {
      const origins = allowedOrigins(env);
      const clearState = `${STATE_COOKIE}=; Path=/callback; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
      const fail = (msg) => {
        const res = resultPage("error", { message: msg }, origins);
        res.headers.append("Set-Cookie", clearState);
        return res;
      };

      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      if (url.searchParams.get("error")) return fail(url.searchParams.get("error_description") || "GitHub girişi iptal edildi");
      if (!code) return fail("Missing code");
      if (!safeEqual(state || "", readCookie(request, STATE_COOKIE))) return fail("Geçersiz veya süresi dolmuş giriş isteği (state). Tekrar deneyin.");

      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "ozmaksan-cms-auth" },
        body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
      });
      let tokenJson = {};
      try {
        tokenJson = await tokenRes.json();
      } catch {
        /* GitHub JSON dönmediyse aşağıda hata */
      }
      if (!tokenRes.ok || !tokenJson.access_token) {
        return fail(tokenJson.error_description || tokenJson.error || `GitHub token alınamadı (${tokenRes.status})`);
      }

      const res = resultPage("success", { token: tokenJson.access_token, provider: "github" }, origins);
      res.headers.append("Set-Cookie", clearState);
      return res;
    }

    return new Response("ÖZMAKSAN CMS OAuth", { headers: SECURITY_HEADERS });
  },
};
