/**
 * ÖZMAKSAN Corporate — Animations & Interactions
 * WordPress: wp_enqueue_script ile footer'a ekleyin
 */

(function () {
  "use strict";

  /* ── Başlık, mobil menü ve "Ürünler" çekmecesi ──
     Tek durum: menü açık mı (mobil), çekmece açık mı, etkin kategori hangisi. Aynı anda yalnızca bir kategori paneli görünür.
     Masaüstü (≥1151 px): fare üzerine gelince açılır; kategori kısa bir beklemeyle değişir (fare ürünlere çapraz inerken
     başka kategoriye atlamasın); klavyede ok tuşları, Enter ve Esc çalışır.
     Mobil: kayan katmanlar — Menü → Ürünler → Kategori; geri düğmeleri ve Esc bir üst katmana döner. */
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  const overlay = document.querySelector(".nav-overlay");
  const mnavBody = nav?.querySelector(".mnav-body");
  const drawerItem = nav?.querySelector(".nav-item.has-drawer");
  const drawer = drawerItem?.querySelector(".nav-drawer");
  const drawerToggle = drawerItem?.querySelector(".nav-drawer-toggle");
  const productsLink = drawerItem?.querySelector(":scope > a");
  const catsLayer = drawer?.querySelector(".nav-cats");
  const catBtns = drawer ? [...drawer.querySelectorAll(".nav-cat-btn")] : [];
  const panels = drawer ? [...drawer.querySelectorAll(".nav-cat-panel")] : [];
  const preview = drawer?.querySelector(".nav-preview");
  // "Anasayfa" alt menüsü (bölümlere bağlantılar): çekmeceden ayrı, basit liste. "has-drawer" sınıfı yok, yukarıdaki seçiciye takılmaz.
  const subItem = nav?.querySelector(".nav-item.has-sub");
  const sub = subItem?.querySelector(".nav-sub");
  const subToggle = subItem?.querySelector(".nav-sub-toggle");
  const homeLink = subItem?.querySelector(":scope > a");
  const subLinks = sub ? [...sub.querySelectorAll(".nav-sub-list a")] : [];
  const desktopMq = window.matchMedia("(min-width: 1151px)");
  const isDesktop = () => desktopMq.matches;
  const isRtl = () => getComputedStyle(document.documentElement).direction === "rtl";
  const isOpen = (el) => !!el?.classList.contains("open");
  const focusEl = (el) => el?.focus({ preventScroll: true });
  // Klavye odağı mı? (:focus-visible desteklemeyen eski tarayıcılarda seçici hata verir)
  const keyboardFocus = (el) => { try { return el.matches(":focus-visible"); } catch { return lastPointer !== "mouse"; } };
  // Menü açıkken arkadaki sayfa klavye/ekran okuyucu için devre dışı (görünmez öğelere odak gitmesin)
  const pageParts = [...document.body.children].filter((el) => el !== header && el !== overlay && !/^(SCRIPT|NOSCRIPT|TEMPLATE|STYLE|LINK)$/.test(el.tagName));
  let lastPointer = "mouse";
  let activeCat = null;
  let openTimer, closeTimer, catTimer, catResetTimer, navResetTimer, subOpenTimer, subCloseTimer;

  document.addEventListener("pointerdown", (e) => { lastPointer = e.pointerType; }, true);

  // Bulunulan ürünü menüde işaretle; çekmece o ürünün kategorisiyle açılır
  const pagePath = (u) => new URL(u, location.href).pathname.replace(/\.html$/, "").replace(/\/index$/, "/");
  const here = pagePath(location.href);
  const currentLink = drawer && [...drawer.querySelectorAll(".nav-prod-list a")].find((a) => pagePath(a.href) === here);
  currentLink?.setAttribute("aria-current", "page");
  catBtns.find((b) => b.dataset.cat === currentLink?.closest(".nav-cat-panel")?.dataset.cat)?.classList.add("is-current");
  // Canlı içerik betiği menüye panelden eklenen ürünü sonradan ekleyip işaretleyebilir; bu yüzden her açılışta bakılır
  const currentCat = () => drawer?.querySelector('.nav-prod-list a[aria-current="page"]')?.closest(".nav-cat-panel")?.dataset.cat || null;
  // Ürünü olmayan kategori gizlidir (canlı içerik betiği açar/gizler); klavye gezintisi yalnızca görünenler arasında
  const visibleCats = () => catBtns.filter((b) => !b.closest("li")?.hidden);

  /* Önizleme (masaüstü, sağ sütun): üzerine gelinen/odaklanan ürünün görseli ve kısa açıklaması */
  const pvImg = preview?.querySelector("img");
  const pvName = preview?.querySelector(".nav-preview-name");
  const pvTag = preview?.querySelector(".nav-preview-tag");
  pvImg?.addEventListener("load", () => pvImg.classList.add("is-loaded"));
  function showPreview(a) {
    if (!preview || !a) return;
    preview.setAttribute("href", a.getAttribute("href"));
    pvName.textContent = a.textContent.trim();
    pvTag.textContent = a.dataset.tagline || "";
    const src = a.dataset.img;
    if (pvImg && src && pvImg.getAttribute("src") !== src) {
      pvImg.classList.remove("is-loaded");
      pvImg.src = src;
    }
  }

  // Mobil: üstte açık katmanın altında kalan öğeler odak alamaz (inert)
  function syncInert() {
    const mobile = !isDesktop();
    const drawerOpen = mobile && isOpen(drawerItem);
    const subOpen = mobile && !drawerOpen && isOpen(subItem);
    const catOpen = drawerOpen && !!activeCat;
    const layerItem = drawerOpen ? drawerItem : subOpen ? subItem : null;
    if (mnavBody) [...mnavBody.children].forEach((el) => { el.inert = !!layerItem && el !== layerItem; });
    if (productsLink) productsLink.inert = drawerOpen;
    if (drawerToggle) drawerToggle.inert = drawerOpen;
    if (homeLink) homeLink.inert = subOpen;
    if (subToggle) subToggle.inert = subOpen;
    if (catsLayer) catsLayer.inert = catOpen;
  }

  function setCat(key, { focus = false } = {}) {
    clearTimeout(catTimer);
    activeCat = key && panels.some((p) => p.dataset.cat === key && !p.hidden) ? key : null;
    catBtns.forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.cat === activeCat)));
    panels.forEach((p) => p.classList.toggle("is-active", p.dataset.cat === activeCat));
    syncInert();
    const panel = activeCat && panels.find((p) => p.dataset.cat === activeCat);
    if (!panel) return;
    if (isDesktop()) showPreview(panel.querySelector('[aria-current="page"]') || panel.querySelector(".nav-prod-list a"));
    if (focus) focusEl(isDesktop() ? panel.querySelector(".nav-cat-all") : panel.querySelector(".nav-back"));
  }

  function setDrawer(open, { focus = false } = {}) {
    if (!drawerItem) return;
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    clearTimeout(catResetTimer);
    const was = isOpen(drawerItem);
    if (open) setSub(false);
    drawerItem.classList.toggle("open", open);
    drawerToggle?.setAttribute("aria-expanded", String(open));
    if (open && !was) setCat(isDesktop() ? currentCat() || visibleCats()[0]?.dataset.cat : null);
    else syncInert();
    if (open && focus) {
      focusEl(isDesktop() ? catBtns.find((b) => b.dataset.cat === activeCat) || visibleCats()[0] : drawer.querySelector(".nav-cats .nav-back"));
    }
    // Kapanırken içerik değişmesin (masaüstünde solarak, mobilde kayarak kapanır). Masaüstünde bir sonraki açılış
    // kategoriyi zaten yeniden seçer; mobilde kategori katmanı animasyon bitince sıfırlanır.
    if (!open && was && !isDesktop()) {
      catResetTimer = setTimeout(() => { if (!isOpen(drawerItem)) setCat(null); }, 320);
    }
  }

  // Alt katmanları anında kapatır (menü paneli gizliyken ya da masaüstü/mobil geçişinde)
  function resetLayers() {
    clearTimeout(catResetTimer);
    drawerItem?.classList.remove("open");
    drawerToggle?.setAttribute("aria-expanded", "false");
    subItem?.classList.remove("open");
    subToggle?.setAttribute("aria-expanded", "false");
    setCat(null);
  }

  /* Anasayfa alt menüsü: masaüstünde başlığın alt kenarından açılan küçük liste, mobilde kayan katman */
  function setSub(open, { focus = false } = {}) {
    if (!subItem) return;
    clearTimeout(subOpenTimer);
    clearTimeout(subCloseTimer);
    if (open) {
      setDrawer(false);
      // Liste başlık çubuğunun alt kenarında başlasın (Ürünler çekmecesi gibi); aradaki boşluk fareyle geçilirken kapanmaz
      if (isDesktop() && header) sub.style.setProperty("--sub-gap", `${Math.max(0, Math.round(header.getBoundingClientRect().bottom - subItem.getBoundingClientRect().bottom))}px`);
    }
    subItem.classList.toggle("open", open);
    subToggle?.setAttribute("aria-expanded", String(open));
    syncInert();
    if (open && focus) focusEl(isDesktop() ? subLinks[0] : sub.querySelector(".nav-back"));
  }

  function setNav(open, { focus = false } = {}) {
    if (!nav) return;
    clearTimeout(navResetTimer);
    nav.classList.toggle("open", open);
    overlay?.classList.toggle("open", open);
    toggle?.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-open", open);
    pageParts.forEach((el) => { el.inert = open; });
    if (open && focus) focusEl(mnavBody?.querySelector("a, button"));
    // Panel kayarak kapandıktan sonra alt katmanlar sıfırlanır; bir sonraki açılış ana menüden başlar
    if (!open) navResetTimer = setTimeout(() => { if (!isOpen(nav)) resetLayers(); }, 360);
  }

  function closeAll() {
    [openTimer, closeTimer, catTimer, subOpenTimer, subCloseTimer].forEach(clearTimeout);
    setNav(false);
    clearTimeout(navResetTimer);
    resetLayers();
  }

  toggle?.addEventListener("click", (e) => setNav(!isOpen(nav), { focus: e.detail === 0 }));
  overlay?.addEventListener("click", () => setNav(false));

  // Menüdeki bağlantılar: tıklanınca her şey kapanır (aynı sayfadaki #kategori bağlantıları dahil).
  // Mobilde "Ürünler" bağlantısı sayfaya gitmez, ürün katmanını açar ("Tüm ürünler" o katmanda).
  nav?.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    const plain = e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (a === productsLink && !isDesktop() && plain) {
      e.preventDefault();
      setDrawer(true, { focus: e.detail === 0 });
      return;
    }
    if (a === homeLink && !isDesktop() && plain) {
      e.preventDefault();
      setSub(true, { focus: e.detail === 0 });
      return;
    }
    if (plain) {
      setNav(false);
      setDrawer(false);
      setSub(false);
    }
  });

  drawerToggle?.addEventListener("click", (e) => {
    const keyboard = e.detail === 0;
    // Farede çekmece üzerine gelince zaten açılır; tıklama onu kapatmasın
    if (isDesktop() && !keyboard && lastPointer === "mouse") setDrawer(true);
    else setDrawer(!isOpen(drawerItem), { focus: keyboard });
  });

  // Masaüstü fare: üzerine gelince açılır, ayrılınca kısa gecikmeyle kapanır (başlıktan çekmeceye inerken kapanmasın)
  drawerItem?.addEventListener("pointerenter", (e) => {
    if (!isDesktop() || e.pointerType !== "mouse") return;
    clearTimeout(closeTimer);
    if (!isOpen(drawerItem)) {
      clearTimeout(openTimer);
      openTimer = setTimeout(() => setDrawer(true), 90);
    }
  });
  drawerItem?.addEventListener("pointerleave", (e) => {
    if (!isDesktop() || e.pointerType !== "mouse") return;
    clearTimeout(openTimer);
    clearTimeout(catTimer);
    if (isOpen(drawerItem)) closeTimer = setTimeout(() => setDrawer(false), 280);
  });

  // Klavye: "Ürünler" bağlantısı/oku üzerinde ↓ çekmeceyi açıp ilk kategoriye odaklanır (masaüstü)
  [productsLink, drawerToggle].forEach((el) => el?.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" || !isDesktop()) return;
    e.preventDefault();
    setDrawer(true, { focus: true });
  }));

  catBtns.forEach((btn) => {
    const key = btn.dataset.cat;
    btn.addEventListener("pointerenter", (e) => {
      if (!isDesktop() || e.pointerType !== "mouse" || activeCat === key) return;
      clearTimeout(catTimer);
      catTimer = setTimeout(() => setCat(key), activeCat ? 110 : 0);
    });
    btn.addEventListener("pointerleave", () => clearTimeout(catTimer));
    // Tıklama/Enter: kategoriyi seçer; klavyeyle (masaüstü) veya mobilde odak o kategorinin paneline geçer
    btn.addEventListener("click", (e) => setCat(key, { focus: !isDesktop() || e.detail === 0 }));
    btn.addEventListener("focus", () => {
      if (isDesktop() && activeCat !== key && keyboardFocus(btn)) setCat(key);
    });
    btn.addEventListener("keydown", (e) => {
      const list = visibleCats();
      const i = list.indexOf(btn);
      const n = list.length;
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
      if (to !== undefined && n) {
        e.preventDefault();
        focusEl(list[(to + n) % n]);
      } else if (isDesktop() && e.key === (isRtl() ? "ArrowLeft" : "ArrowRight")) {
        e.preventDefault();
        setCat(key, { focus: true });
      }
    });
  });

  // Panel içinde ↑/↓ ürünler arasında gezinir; ← (sağdan sola dillerde →) kategori listesine döner (masaüstü)
  panels.forEach((panel) => panel.addEventListener("keydown", (e) => {
    if (!isDesktop()) return;
    const links = [...panel.querySelectorAll("a")];
    const i = links.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      focusEl(links[(i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length]);
    } else if (e.key === (isRtl() ? "ArrowRight" : "ArrowLeft")) {
      e.preventDefault();
      focusEl(catBtns.find((b) => b.dataset.cat === panel.dataset.cat));
    }
  }));

  drawer?.addEventListener("pointerover", (e) => {
    const a = e.target.closest(".nav-prod-list a");
    if (a && isDesktop()) showPreview(a);
  });
  drawer?.addEventListener("focusin", (e) => {
    const a = e.target.closest(".nav-prod-list a");
    if (a && isDesktop()) showPreview(a);
  });

  // Geri düğmeleri (mobil katmanlar)
  drawer?.querySelectorAll(".nav-back").forEach((b) => b.addEventListener("click", () => {
    const panel = b.closest(".nav-cat-panel");
    if (panel) {
      setCat(null);
      focusEl(catBtns.find((x) => x.dataset.cat === panel.dataset.cat));
    } else {
      setDrawer(false);
      focusEl(productsLink);
    }
  }));

  // Masaüstü: dışarı tıklayınca ya da klavye odağı çekmeceden çıkınca kapanır
  document.addEventListener("click", (e) => {
    if (isDesktop() && isOpen(drawerItem) && !drawerItem.contains(e.target)) setDrawer(false);
  });
  drawerItem?.addEventListener("focusout", (e) => {
    if (isDesktop() && isOpen(drawerItem) && e.relatedTarget && !drawerItem.contains(e.relatedTarget)) setDrawer(false);
  });

  // Esc katman katman kapatır; odak bir üst katmandaki ilgili düğmeye döner
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!isDesktop() && isOpen(nav)) {
      if (isOpen(drawerItem) && activeCat) {
        const key = activeCat;
        setCat(null);
        focusEl(catBtns.find((b) => b.dataset.cat === key));
      } else if (isOpen(drawerItem)) {
        setDrawer(false);
        focusEl(productsLink);
      } else if (isOpen(subItem)) {
        setSub(false);
        focusEl(homeLink);
      } else {
        setNav(false);
        focusEl(toggle);
      }
    } else if (isOpen(drawerItem)) {
      const inside = drawerItem.contains(document.activeElement);
      setDrawer(false);
      if (inside) focusEl(drawerToggle);
    } else if (isOpen(subItem)) {
      const inside = subItem.contains(document.activeElement);
      setSub(false);
      if (inside) focusEl(subToggle);
    }
  });

  /* ── Anasayfa alt menüsü olayları ── */
  subToggle?.addEventListener("click", (e) => {
    const keyboard = e.detail === 0;
    // Farede liste üzerine gelince zaten açılır; tıklama onu kapatmasın
    if (isDesktop() && !keyboard && lastPointer === "mouse") setSub(true);
    else setSub(!isOpen(subItem), { focus: keyboard });
  });
  subItem?.addEventListener("pointerenter", (e) => {
    if (!isDesktop() || e.pointerType !== "mouse") return;
    clearTimeout(subCloseTimer);
    if (!isOpen(subItem)) {
      clearTimeout(subOpenTimer);
      subOpenTimer = setTimeout(() => setSub(true), 90);
    }
  });
  subItem?.addEventListener("pointerleave", (e) => {
    if (!isDesktop() || e.pointerType !== "mouse") return;
    clearTimeout(subOpenTimer);
    if (isOpen(subItem)) subCloseTimer = setTimeout(() => setSub(false), 280);
  });
  // Klavye (masaüstü): "Anasayfa" veya oku üzerinde ↓ listeyi açar; listede ↑/↓, Home/End gezinir
  [homeLink, subToggle].forEach((el) => el?.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" || !isDesktop()) return;
    e.preventDefault();
    setSub(true, { focus: true });
  }));
  sub?.addEventListener("keydown", (e) => {
    if (!isDesktop()) return;
    const i = subLinks.indexOf(document.activeElement);
    const n = subLinks.length;
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault();
    focusEl(subLinks[(to + n) % n]);
  });
  sub?.querySelector(".nav-back")?.addEventListener("click", () => {
    setSub(false);
    focusEl(homeLink);
  });
  document.addEventListener("click", (e) => {
    if (isDesktop() && isOpen(subItem) && !subItem.contains(e.target)) setSub(false);
  });
  subItem?.addEventListener("focusout", (e) => {
    if (isDesktop() && isOpen(subItem) && e.relatedTarget && !subItem.contains(e.relatedTarget)) setSub(false);
  });

  // Masaüstü/mobil sınırı geçilince (pencere boyutu, cihaz döndürme) her şey kapanır
  if (desktopMq.addEventListener) desktopMq.addEventListener("change", closeAll);
  else desktopMq.addListener?.(closeAll);
  // Geri tuşuyla önbellekten dönülünce menü açık kalmasın
  window.addEventListener("pageshow", (e) => { if (e.persisted) closeAll(); });

  /* ── Başlık: aşağı kaydırınca gizlenir (menü/çekmece açıkken gizlenmez) ── */
  let lastScroll = window.scrollY;
  const onScroll = () => {
    const y = window.scrollY;
    const menuOpen = document.body.classList.contains("nav-open") || isOpen(drawerItem) || isOpen(subItem);
    header?.classList.toggle("is-scrolled", y > 40);
    header?.classList.toggle("is-hidden", !menuOpen && y > lastScroll && y > 400);
    lastScroll = y;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ── #bağlantı ile gelinince hedefe kaydır: Ürünler sayfasında #kategori (o kategorinin ilk ürün kartı), menüdeki
     Anasayfa listesinden gelinen bölümler (#tarihce, #ihracat, #sss…). Görseller yüklenince yerleşim kayabildiği için
     sayfa yüklendiğinde konum tekrar düzeltilir; ziyaretçi bu arada kendisi kaydırdıysa dokunulmaz. */
  const hashTarget = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id && document.getElementById(id);
    return el && el.matches(".product-tile, section[id]") ? el : null;
  };
  if (hashTarget()) {
    let userMoved = false;
    const moved = () => { userMoved = true; };
    ["wheel", "touchstart", "keydown", "mousedown"].forEach((ev) => window.addEventListener(ev, moved, { once: true, passive: true }));
    window.addEventListener("load", () => { if (!userMoved) hashTarget()?.scrollIntoView({ block: "start" }); });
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

  // Sağdan sola sayfalarda (ar) scrollLeft 0'dan negatife gider: konum mutlak değerle, hedef işaretle hesaplanır
  const rtlSign = (el) => (getComputedStyle(el).direction === "rtl" ? -1 : 1);
  const smooth = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  /* ── Media galleries (scroll-snap carousel) ──
     Canlı içerik betiği (ozmaksan-live-content.js) CMS'ten yeni görsel gelince galeriyi sonradan kurar
     ve "oz:gallery" olayıyla buraya bildirir. */
  function initGallery(gallery) {
    if (!gallery || gallery.dataset.galleryReady) return;
    const track = gallery.querySelector(".gallery-track");
    const dots = [...gallery.querySelectorAll(".gallery-dot")];
    const count = dots.length;
    if (!track || count < 2) return;
    gallery.dataset.galleryReady = "1";

    const slideW = () => track.clientWidth;
    const currentIndex = () => Math.round(Math.abs(track.scrollLeft) / slideW());
    const goTo = (i) => {
      const idx = Math.max(0, Math.min(count - 1, i));
      track.scrollTo({ left: idx * slideW() * rtlSign(track), behavior: smooth });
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
  }
  document.querySelectorAll("[data-gallery]").forEach(initGallery);
  document.addEventListener("oz:gallery", (e) => initGallery(e.target.closest?.("[data-gallery]")));

  /* ── Referans kartları: 3 satırlı yatay kaydırıcı; sayfa sayısı ekran genişliğine göre hesaplanır ── */
  document.querySelectorAll("[data-ref-carousel]").forEach((carousel) => {
    const track = carousel.querySelector(".ref-track");
    const dotsWrap = carousel.querySelector(".ref-dots");
    const prev = carousel.querySelector(".ref-prev");
    const next = carousel.querySelector(".ref-next");
    if (!track || !dotsWrap) return;

    const gap = () => parseFloat(getComputedStyle(track).columnGap) || 0;
    const pageW = () => track.clientWidth + gap();
    const pageCount = () => Math.max(1, Math.ceil((track.scrollWidth - 2) / pageW()));
    const maxScroll = () => track.scrollWidth - track.clientWidth;
    const current = () => {
      const x = Math.abs(track.scrollLeft);
      return x >= maxScroll() - 2 ? pageCount() - 1 : Math.round(x / pageW());
    };
    const goTo = (i) => {
      const idx = Math.max(0, Math.min(pageCount() - 1, i));
      track.scrollTo({ left: Math.min(idx * pageW(), maxScroll()) * rtlSign(track), behavior: smooth });
    };

    let dots = [];
    const update = () => {
      const idx = current();
      dots.forEach((d, i) => {
        d.classList.toggle("active", i === idx);
        d.setAttribute("aria-current", i === idx ? "true" : "false");
      });
      if (prev) prev.disabled = idx === 0;
      if (next) next.disabled = idx >= dots.length - 1;
    };
    const renderDots = () => {
      const n = pageCount();
      if (n === dots.length) return update();
      dotsWrap.innerHTML = "";
      dots = Array.from({ length: n }, (_, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ref-dot";
        b.setAttribute("aria-label", `${i + 1} / ${n}`);
        b.addEventListener("click", () => goTo(i));
        dotsWrap.appendChild(b);
        return b;
      });
      carousel.classList.toggle("is-single", n < 2);
      update();
    };

    prev?.addEventListener("click", () => goTo(current() - 1));
    next?.addEventListener("click", () => goTo(current() + 1));
    let t;
    track.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(update, 80); }, { passive: true });
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(renderDots, 120); });
    renderDots();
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

  /* ── Kategori bağlantıları (telefonda tek satır, yana kayar): seçili kategori görünür olsun ── */
  document.querySelectorAll(".cat-nav").forEach((nav) => {
    const a = nav.querySelector('[aria-current="page"]');
    if (!a || nav.scrollWidth <= nav.clientWidth) return;
    const n = nav.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    nav.scrollLeft += r.left + r.width / 2 - (n.left + n.width / 2);
  });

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
