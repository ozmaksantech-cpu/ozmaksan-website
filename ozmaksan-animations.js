/**
 * ÖZMAKSAN Corporate — Animations & Interactions
 * WordPress: wp_enqueue_script ile footer'a ekleyin
 */

(function () {
  "use strict";

  /* ── Header scroll ── */
  const header = document.querySelector(".site-header");
  let lastScroll = 0;

  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    header?.classList.toggle("is-scrolled", y > 40);
    header?.classList.toggle("is-hidden", y > lastScroll && y > 400);
    lastScroll = y;
  }, { passive: true });

  /* ── Mobile nav ── */
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  const overlay = document.querySelector(".nav-overlay");

  function closeNav() {
    nav?.classList.remove("open");
    overlay?.classList.remove("open");
    toggle?.setAttribute("aria-expanded", "false");
    document.body.classList.remove("nav-open");
  }

  toggle?.addEventListener("click", () => {
    const open = nav?.classList.toggle("open");
    overlay?.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-open", open);
  });

  overlay?.addEventListener("click", closeNav);
  nav?.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeNav));

  /* ── Ürünler açılır menüsü: solda kategoriler, sağda ürünler ──
     Masaüstü: üzerine gelince açılır (kapanırken kısa gecikme, fare başlıktan menüye inerken kapanmasın).
     Mobil: ok butonu ana menüyü, kategori butonları alt listeleri açar. */
  const drawerItem = document.querySelector(".nav-item.has-drawer");
  const drawerToggle = drawerItem?.querySelector(".nav-drawer-toggle");
  const desktopHover = window.matchMedia("(min-width: 1151px) and (hover: hover)");
  let drawerCloseTimer;

  function setDrawer(open) {
    if (!drawerItem) return;
    drawerItem.classList.toggle("open", open);
    drawerToggle?.setAttribute("aria-expanded", String(open));
  }

  drawerToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    setDrawer(!drawerItem.classList.contains("open"));
  });
  drawerItem?.addEventListener("mouseenter", () => {
    if (!desktopHover.matches) return;
    clearTimeout(drawerCloseTimer);
    setDrawer(true);
  });
  drawerItem?.addEventListener("mouseleave", () => {
    if (!desktopHover.matches) return;
    drawerCloseTimer = setTimeout(() => setDrawer(false), 220);
  });
  // Kategori düğmesi: sağ panelde o kategorinin ürünlerini açar (mobilde akordeon)
  drawerItem?.querySelectorAll(".nav-cat-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const cat = btn.closest(".nav-cat");
      const open = !cat.classList.contains("open");
      drawerItem.querySelectorAll(".nav-cat.open").forEach((c) => {
        c.classList.remove("open");
        c.querySelector(".nav-cat-btn")?.setAttribute("aria-expanded", "false");
      });
      cat.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
    });
  });
  document.addEventListener("click", (e) => {
    if (drawerItem && !drawerItem.contains(e.target)) setDrawer(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setDrawer(false);
  });

  /* ── Ürünler sayfası: #kategori ile gelinince o kategorinin ilk ürün kartına kaydır ── */
  // Görseller yüklenince yerleşim kayabildiği için sayfa yüklendiğinde konumu tekrar düzelt
  const categoryTarget = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id && document.getElementById(id);
    return el && el.matches(".product-tile") ? el : null;
  };
  if (categoryTarget()) {
    window.addEventListener("load", () => categoryTarget()?.scrollIntoView({ block: "start" }));
  }

  /* ── Language dropdown ── */
  const langSwitcher = document.querySelector(".lang-switcher");
  const langToggle = langSwitcher?.querySelector(".lang-toggle");

  langToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = langSwitcher.classList.toggle("open");
    langToggle.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("click", (e) => {
    if (langSwitcher && !langSwitcher.contains(e.target)) {
      langSwitcher.classList.remove("open");
      langToggle?.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      langSwitcher?.classList.remove("open");
      langToggle?.setAttribute("aria-expanded", "false");
    }
  });

  /* ── Media galleries (scroll-snap carousel) ── */
  document.querySelectorAll("[data-gallery]").forEach((gallery) => {
    const track = gallery.querySelector(".gallery-track");
    const dots = [...gallery.querySelectorAll(".gallery-dot")];
    const count = dots.length;
    if (!track || count < 2) return;

    const slideW = () => track.clientWidth;
    const currentIndex = () => Math.round(track.scrollLeft / slideW());
    const goTo = (i) => {
      const idx = Math.max(0, Math.min(count - 1, i));
      track.scrollTo({ left: idx * slideW(), behavior: "smooth" });
    };

    gallery.querySelector(".gallery-prev")?.addEventListener("click", () => goTo(currentIndex() - 1));
    gallery.querySelector(".gallery-next")?.addEventListener("click", () => goTo(currentIndex() + 1));
    dots.forEach((d, i) => d.addEventListener("click", () => goTo(i)));

    let scrollTimer;
    track.addEventListener("scroll", () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const idx = currentIndex();
        dots.forEach((d, i) => d.classList.toggle("active", i === idx));
      }, 80);
    }, { passive: true });
  });

  /* ── Hero video: mobil autoplay + bozuk dosya poster yedegi ── */
  const video = document.querySelector(".hero-video");
  if (video) {
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");

    const tryPlay = () => {
      const p = video.play();
      if (p && typeof p.then === "function") {
        p.then(() => video.classList.add("is-playing")).catch(() => {});
      }
    };

    tryPlay();
    video.addEventListener("loadeddata", tryPlay, { once: true });
    video.addEventListener("canplay", tryPlay, { once: true });
    video.addEventListener("error", () => video.classList.add("is-fallback"));

    const unlock = () => {
      tryPlay();
      document.removeEventListener("touchstart", unlock, true);
      document.removeEventListener("click", unlock, true);
    };
    document.addEventListener("touchstart", unlock, { once: true, passive: true, capture: true });
    document.addEventListener("click", unlock, { once: true, capture: true });

    document.addEventListener("visibilitychange", () => {
      document.hidden ? video.pause() : tryPlay();
    });
  }

  /* ── Smooth anchor offset for fixed header ── */
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const id = anchor.getAttribute("href");
      if (!id || id === "#") return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const offset = header?.offsetHeight ?? 80;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior: "smooth" });
    });
  });

})();
