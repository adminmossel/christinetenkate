// app.js
// Universele pagina-loader. Wordt door index.html gebruikt voor élke
// pagina — ook de homepage (slug "home"). Leest de URL (bijv. /over-mij),
// zoekt de bijbehorende pagina in Firestore op en rendert de inhoud.
//
// Waarom één bestand voor alle pagina's: Cloudflare Workers static assets
// (waar deze site op draait) kent geen "_redirects"-bestand zoals het
// oudere Cloudflare Pages. In plaats daarvan serveert Cloudflare voor élke
// URL die geen bestaand bestand is (dus elke door oma aangemaakte pagina)
// gewoon dit index.html terug (zie wrangler.jsonc,
// "not_found_handling": "single-page-application"), en bepaalt dít
// script — puur aan de hand van de adresbalk — welke pagina getoond moet
// worden.

import { db } from "./firebase-init.js";
import { collection, query, where, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { initLayout } from "./layout.js";
import { renderBlocks, collectPageMediaIds, applyPageTheme } from "./render.js";
import { fetchMediaMap } from "../admin/js/media-picker.js";
import { initContactForms } from "./contact-form.js";
import { initCookieBanner } from "./cookie-banner.js";
import { trackVisit } from "./analytics.js";

function currentSlug() {
  const path = location.pathname.replace(/^\/|\/$/g, "");
  return path === "" ? "home" : path;
}

/** De oorspronkelijke typografie wint van eventuele losse lettertypekeuzes per pagina. */
function enforceGlobalTypography() {
  // Houd de oorspronkelijke kop- en leesteksttypografie ook op pagina's met een eigen thema vast.
  const displayFont = '"Fraunces", Georgia, serif';
  const bodyFont = '"Work Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  document.documentElement.style.setProperty("--font-display", displayFont);
  document.documentElement.style.setProperty("--font-body", bodyFont);
  document.body.style.setProperty("--font-display", displayFont);
  document.body.style.setProperty("--font-body", bodyFont);
}

/** Houdt alle interne links in de tijdelijke voorbeeldmodus, ook links die rechtstreeks in bestaande rijke tekst staan. */
function preservePreviewLinks() {
  if (new URLSearchParams(location.search).get("redesignPreview") !== "1") return;
  document.querySelectorAll("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href") || "";
    if (!href || href.startsWith("#") || /^(mailto:|tel:|data:|javascript:)/i.test(href)) return;
    try {
      const url = new URL(href, location.href);
      if (url.origin !== location.origin) return;
      url.searchParams.set("redesignPreview", "1");
      anchor.setAttribute("href", `${url.pathname}${url.search}${url.hash}`);
    } catch { /* Ongewone links blijven ongemoeid. */ }
  });
}

function applySeo(page) {
  const title = page.seo?.title || page.title;
  document.title = title ? `${title} — Christine ten Kate` : "Christine ten Kate";

  const setMeta = (name, content, property = false) => {
    if (!content) return;
    const attr = property ? "property" : "name";
    let tag = document.querySelector(`meta[${attr}="${name}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute(attr, name);
      document.head.appendChild(tag);
    }
    tag.setAttribute("content", content);
  };

  setMeta("description", page.seo?.description || "");
  setMeta("og:title", title, true);
  setMeta("og:description", page.seo?.description || "", true);
  setMeta("og:type", "website", true);
  setMeta("og:url", location.href, true);
  if (page.seo?.ogImage) setMeta("og:image", page.seo.ogImage, true);
}

/** Toont/verbergt de "terug naar boven"-knop; oma kan 'm per pagina uitzetten bij Instellingen in de editor. */
function initBackToTop(enabled) {
  const btn = document.getElementById("back-to-top");
  const dock = document.getElementById("back-to-top-dock");
  const progress = document.getElementById("reading-progress");
  const fill = document.getElementById("reading-progress-fill");
  if (!btn || !dock) return;
  if (btn._scrollHandler) {
    window.removeEventListener("scroll", btn._scrollHandler);
    window.removeEventListener("resize", btn._scrollHandler);
    btn._scrollHandler = null;
  }
  if (!enabled) {
    dock.hidden = true;
    dock.classList.remove("is-visible");
    return;
  }
  dock.hidden = false;
  const onScroll = () => {
    dock.classList.toggle("is-visible", window.scrollY > 480);
    const footer = document.getElementById("site-footer");
    const footerIsNear = footer && footer.getBoundingClientRect().top < window.innerHeight + 80;
    document.body.classList.toggle("back-to-top-near-footer", Boolean(footerIsNear && window.scrollY > 480));
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const percentage = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
    if (fill) fill.style.transform = `scaleX(${percentage / 100})`;
    if (progress) {
      progress.setAttribute("aria-valuenow", String(Math.round(percentage)));
      progress.classList.toggle("is-finishing", percentage >= 97);
      progress.classList.toggle("is-complete", percentage >= 99.5);
      progress.setAttribute("aria-label", percentage >= 99.5 ? "Pagina helemaal gelezen" : "Leesvoortgang");
    }
  };
  btn._scrollHandler = onScroll;
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();
  if (!btn._clickBound) {
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    btn._clickBound = true;
  }
}

function initScrollFade() {
  let ticking = false;
  const update = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      document.body.classList.toggle("has-scroll-fade", window.scrollY > 24);
      ticking = false;
    });
  };
  window.addEventListener("scroll", update, { passive: true });
  update();
}

/** Laat openbare contentblokken rustig binnenkomen zodra ze in beeld verschijnen.
 * Deze functie draait uitsluitend in de publieke app, niet in de pagina-editor.
 */
function initContentReveal() {
  const container = document.getElementById("page-content");
  if (!container) return;
  const blocks = Array.from(container.children).filter((node) => node.classList.contains("blk"));
  if (!blocks.length || !("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-content-revealed");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -8% 0px" });
  blocks.forEach((block) => {
    block.classList.add("is-content-reveal");
    observer.observe(block);
  });
}

/** Laat foto's afzonderlijk verschijnen zodra ze in beeld komen. */
function initImageReveal() {
  const container = document.getElementById("page-content");
  if (!container || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const images = Array.from(container.querySelectorAll("img"));
  if (!images.length || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-image-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -5% 0px" });

  images.forEach((img) => {
    img.classList.add("is-image-reveal");
    observer.observe(img);
  });
}

/** Laat de echte footer op iedere openbare pagina rustig omhoogschuiven.
 * De footer blijft zichtbaar tijdens de beweging: zo flitst er geen wit vlak tussendoor.
 */
function initFooterReveal() {
  const footer = document.getElementById("site-footer");
  if (!footer) return;
  footer.classList.remove("is-footer-reveal", "is-footer-revealed");
  document.body.classList.add("has-footer-reveal");
  document.body.classList.remove("is-near-footer");

  if (!("IntersectionObserver" in window)) {
    footer.classList.add("is-footer-revealed");
    document.body.classList.add("is-near-footer");
    return;
  }

  footer.classList.add("is-footer-reveal");
  const observer = new IntersectionObserver((entries) => {
    const nearFooter = entries.some((entry) => entry.isIntersecting);
    document.body.classList.toggle("is-near-footer", nearFooter);
    footer.classList.toggle("is-footer-revealed", nearFooter);
  }, { threshold: 0, rootMargin: "0px 0px -12% 0px" });
  observer.observe(footer);
}

function renderBreadcrumb(page, slug) {
  const el = document.getElementById("breadcrumb");
  if (!el) return;
  if (slug === "home") { el.innerHTML = ""; return; }
  const title = String(page.title || "Pagina").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  el.innerHTML = `
    <a class="breadcrumb__home" href="/" aria-label="Terug naar home">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m3.5 10.5 8.5-7 8.5 7"/>
        <path d="M5.5 9.5V20h13V9.5M9.5 20v-6h5v6"/>
      </svg>
    </a>
    <span class="breadcrumb__divider" aria-hidden="true"></span>
    <span class="breadcrumb__current" aria-current="page">${title}</span>
  `;
}

function showNotFound() {
  document.title = "Pagina niet gevonden — Christine ten Kate";
  const breadcrumb = document.getElementById("breadcrumb");
  if (breadcrumb) breadcrumb.innerHTML = "";
  document.getElementById("page-content").innerHTML = `
    <div class="notfound">
      <p class="notfound__code" aria-hidden="true">404</p>
      <svg class="notfound__trail" viewBox="0 0 260 60" fill="none" aria-hidden="true">
        <path d="M4 46 C 40 10, 90 66, 130 30 S 210 -4, 250 26" stroke="var(--color-accent)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="0.5 13"/>
        <circle cx="250" cy="26" r="4.5" fill="var(--color-primary)"/>
        <circle cx="250" cy="26" r="9" stroke="var(--color-primary)" stroke-width="1.6" opacity="0.35"/>
      </svg>
      <h1 class="notfound__title">Deze pagina is zoek</h1>
      <p class="notfound__text">Kinderen raken weleens een want kwijt, een schoen, af en toe een hele knuffel. Deze pagina blijkt hetzelfde te hebben gedaan — waarschijnlijk verplaatst, misschien nooit gemaakt.</p>
      <a href="/" class="btn">Terug naar de homepage</a>
      <p class="notfound__hint">Zoek je iets specifieks? Probeer de zoekbalk hierboven.</p>
    </div>
  `;
}

function hideLoader() {
  const loader = document.getElementById("site-loader");
  if (loader) loader.classList.add("is-hidden");
}

function renderHomepageTrustBadge(settings, slug) {
  const container = document.getElementById("page-content");
  if (!container || slug !== "home" || !settings?.trustBadgeUrl) return;

  // De badge komt uit dezelfde mediabibliotheek-instelling als voorheen.
  // We verplaatsen alleen de plek; beeldbestand en alternatieve tekst blijven gelijk.
  const section = document.createElement("section");
  section.className = "home-trust-badge";
  section.setAttribute("aria-label", settings.trustBadgeAlt || "Keurmerk");

  const frame = document.createElement("div");
  frame.className = "home-trust-badge__frame";
  const image = document.createElement("img");
  image.src = settings.trustBadgeUrl;
  image.alt = settings.trustBadgeAlt || "Keurmerk";
  image.loading = "lazy";
  image.decoding = "async";
  frame.appendChild(image);
  section.appendChild(frame);
  container.appendChild(section);
}

async function loadPage() {
  const slug = currentSlug();
  if (slug === "made-by-admin-mossel" || slug === "made-by-adminmossel") {
    location.replace("/made-by-admin-mossel.html");
    return;
  }
  if (slug === "made-by-admin-mossel.html") {
    document.body.classList.remove("page-home");
    document.body.classList.add("page-made-by-admin-mossel");
    document.body.dataset.pageSlug = "made-by-admin-mossel";
    const content = document.getElementById("page-content");
    content?.classList.add("madeby-page");
    renderBreadcrumb({ title: "Made by Admin Mossel" }, "made-by-admin-mossel");
    document.title = "Made by Admin Mossel — Christine ten Kate";
    enforceGlobalTypography();
    preservePreviewLinks();
    initBackToTop(true);
    initFooterReveal();
    hideLoader();
    return;
  }
  document.body.classList.toggle("page-home", slug === "home");
  document.body.dataset.pageSlug = slug;
  const content = document.getElementById("page-content");

  try {
    const q = query(
      collection(db, "pages"),
      where("slug", "==", slug),
      where("status", "==", "published"),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      if (slug === "home") {
        content.innerHTML = `<div class="state-message"><h1>Welkom</h1><p>De homepage is nog niet ingesteld. Ga naar het admin-paneel om de pagina met slug "home" te publiceren.</p></div>`;
        initBackToTop(false);
        hideLoader();
        return;
      }
      showNotFound();
      initBackToTop(false);
      hideLoader();
      return;
    }

    const page = snap.docs[0].data();
    applySeo(page);
    renderBreadcrumb(page, slug);
    const mediaMap = await fetchMediaMap(collectPageMediaIds(page));
    applyPageTheme(page.theme, mediaMap); // achtergrond, kleuren, lettertype per pagina
    renderBlocks(page.blocks || [], content, mediaMap);
    renderHomepageTrustBadge(siteSettings, slug);
    preservePreviewLinks();
    enforceGlobalTypography();
    initContentReveal();
    initImageReveal();
    initContactForms();
    initBackToTop(true);
    initFooterReveal();
    hideLoader();
  } catch (err) {
    console.error("Pagina kon niet geladen worden:", err);
    content.innerHTML = `<p class="state-message">Er ging iets mis bij het laden van deze pagina. Probeer de pagina te verversen.</p>`;
    initBackToTop(false);
    hideLoader();
  }
}

// initLayout() eerst (en gewacht) zodat de eigen kleuren van oma al
// toegepast zijn vóórdat de pagina-inhoud verschijnt — anders flitst de
// pagina heel even in de standaardkleuren.
const siteSettings = await initLayout();
initScrollFade();
initCookieBanner();
trackVisit();
loadPage();

// Noodstop: als er ooit iets vastloopt, verdwijnt het laadscherm sowieso
// na een paar seconden — nooit een eindeloos "laden"-scherm.
setTimeout(hideLoader, 6000);

// Registreert de service worker zodat Chrome de site als installeerbare
// app herkent (zie public/sw.js — cachet bewust niets).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((err) => console.error("Service worker registratie mislukt:", err));
}

