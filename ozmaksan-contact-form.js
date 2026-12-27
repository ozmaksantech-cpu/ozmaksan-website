/**
 * Teklif formu — FormSubmit (ücretsiz, Netlify Forms gerekmez)
 * Gönder'e basınca anında geri bildirim: düğmede dönen simge + "Gönderiliyor…", formun üstünde ilerleme çizgisi.
 * Başarılı olunca form yerine onay ekranı (çizilen onay işareti + "Talebiniz gönderildi"), hata olursa düğmenin üstünde uyarı.
 */
(function () {
  "use strict";

  var form = document.querySelector(".contact-form");
  if (!form) return;

  var statusEl = form.querySelector(".contact-form-status");
  var submitBtn = form.querySelector('button[type="submit"]');
  var done = form.querySelector(".contact-form-done");
  var doneTitle = done && done.querySelector(".cf-done-title");
  var againBtn = done && done.querySelector(".cf-again");
  var defaultBtnHtml = submitBtn ? submitBtn.innerHTML : "";
  var email =
    form.getAttribute("data-form-email") ||
    "info@ozmaksan.com.tr";
  var smooth = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  function msg(key, fallback) {
    var el = form.querySelector('[data-contact-msg="' + key + '"]');
    return el ? el.textContent.trim() : fallback;
  }

  function fields() {
    return Array.prototype.slice.call(form.querySelectorAll("input:not([type=hidden]), textarea"));
  }

  // Öğe ekranda değilse ortalayarak getirir (telefonda düğme formun en altında, mesajlar görünmeyebilir)
  function reveal(el) {
    if (!el) return;
    var r = el.getBoundingClientRect();
    var top = (document.querySelector(".site-header") || {}).offsetHeight || 0;
    if (r.top < top || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center", behavior: smooth });
  }

  function showStatus(type, text) {
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.className = "contact-form-status contact-form-status--" + type;
    statusEl.textContent = text;
    reveal(statusEl);
  }

  function setSending(on) {
    form.classList.toggle("is-sending", on);
    form.setAttribute("aria-busy", String(on));
    fields().forEach(function (el) { el.readOnly = on; });
    if (!submitBtn) return;
    submitBtn.disabled = on;
    if (!on) {
      submitBtn.innerHTML = defaultBtnHtml;
      return;
    }
    var spinner = document.createElement("span");
    spinner.className = "btn-spinner";
    spinner.setAttribute("aria-hidden", "true");
    var label = document.createElement("span");
    label.textContent = msg("sending", "Gönderiliyor…");
    submitBtn.replaceChildren(spinner, label);
  }

  // Onay ekranı formun üzerine gelir; alttaki alanlar o sırada odak almaz
  function setSent(on) {
    if (!done) return;
    form.classList.toggle("is-sent", on);
    Array.prototype.forEach.call(form.children, function (el) {
      if (el !== done) el.inert = on;
    });
    if (on) {
      if (doneTitle) doneTitle.focus({ preventScroll: true });
      reveal(done.querySelector(".cf-done-inner"));
    }
  }

  againBtn && againBtn.addEventListener("click", function () {
    setSent(false);
    var first = fields().filter(function (el) { return el.name !== "_honey"; })[0];
    if (first) first.focus();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!submitBtn || submitBtn.disabled) return;

    // Alanlar salt okunur yapılmadan önce okunur
    var fd = new FormData(form);
    fd.append("_subject", "ÖZMAKSAN web teklif formu");
    fd.append("_template", "table");
    fd.append("_captcha", "false");

    if (statusEl) statusEl.hidden = true;
    setSending(true);

    fetch("https://formsubmit.co/ajax/" + encodeURIComponent(email), {
      method: "POST",
      body: fd,
      headers: { Accept: "application/json" },
    })
      .then(function (res) {
        if (!res.ok) throw new Error("submit failed");
        return res.json();
      })
      .then(function (data) {
        // FormSubmit, form henüz e-postadan etkinleştirilmemişse de HTTP 200 döner (success: "false");
        // bu durumda ziyaretçiye "gönderildi" denmez, hata gösterilir.
        if (!data || String(data.success) !== "true") throw new Error((data && data.message) || "not delivered");
        setSending(false);
        form.reset();
        if (done) setSent(true);
        else showStatus("success", msg("success", "Teşekkürler! Talebiniz alındı."));
      })
      .catch(function () {
        setSending(false);
        showStatus("error", msg("error", "Gönderim başarısız oldu."));
      });
  });
})();
