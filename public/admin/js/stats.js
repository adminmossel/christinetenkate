// stats.js — overzichtelijke, privacyvriendelijke bezoekstatistieken.
import { requireAdmin } from "./admin-auth.js";
import { renderAdminShell } from "./admin-shell.js";
import { db } from "../../js/firebase-init.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

let visitDocs = [];
let trendDays = 30;

async function boot() {
  const admin = await requireAdmin();
  renderAdminShell("stats", admin);
  document.querySelectorAll(".stats-range button").forEach((button) => {
    button.addEventListener("click", () => {
      trendDays = Number(button.dataset.days) || 30;
      document.querySelectorAll(".stats-range button").forEach((item) => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      renderTrendChart(visitDocs, trendDays);
    });
  });
  await loadStats();
}

function startOfDay(date) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function daysAgo(days) {
  const date = startOfDay(new Date());
  date.setDate(date.getDate() - days);
  return date;
}

function countBetween(docs, start, end) {
  return docs.filter((visit) => {
    const date = visit.createdAt.toDate();
    return date >= start && date < end;
  }).length;
}

async function loadStats() {
  const updated = document.getElementById("stats-updated");
  try {
    const snapshot = await getDocs(collection(db, "visits"));
    visitDocs = snapshot.docs
      .map((document) => document.data())
      .filter((visit) => visit.createdAt?.toDate);
  } catch (error) {
    console.error("Kon bezoekstatistieken niet laden:", error);
    updated.textContent = "Gegevens konden niet worden geladen";
    document.querySelectorAll(".stats-empty").forEach((element) => {
      element.textContent = "De statistieken konden niet worden opgehaald. Vernieuw de pagina of probeer het later opnieuw.";
    });
    return;
  }

  const todayStart = startOfDay(new Date());
  const tomorrow = new Date(todayStart);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const sevenStart = daysAgo(6);
  const thirtyStart = daysAgo(29);
  const previousThirtyStart = daysAgo(59);

  const today = countBetween(visitDocs, todayStart, tomorrow);
  const lastSeven = countBetween(visitDocs, sevenStart, tomorrow);
  const lastThirty = countBetween(visitDocs, thirtyStart, tomorrow);
  const previousThirty = countBetween(visitDocs, previousThirtyStart, thirtyStart);

  setText("stat-today", formatNumber(today));
  setText("stat-7d", formatNumber(lastSeven));
  setText("stat-30d", formatNumber(lastThirty));
  setText("stat-total", formatNumber(visitDocs.length));

  const delta = lastThirty - previousThirty;
  const deltaPercent = previousThirty > 0 ? Math.round((delta / previousThirty) * 100) : null;
  const note = document.getElementById("stat-30d-note");
  if (previousThirty > 0) {
    note.textContent = `${delta >= 0 ? "+" : ""}${formatNumber(delta)} ten opzichte van de 30 dagen daarvoor (${deltaPercent >= 0 ? "+" : ""}${deltaPercent}%)`;
    note.classList.toggle("is-positive", delta > 0);
    note.classList.toggle("is-negative", delta < 0);
  } else {
    note.textContent = "Inclusief vandaag · nog geen vergelijkbare periode";
  }

  renderTrendChart(visitDocs, trendDays);
  renderRankedList("stat-top-pages", groupCount(visitDocs, (visit) => cleanPath(visit.path)), "sessies", 8);
  renderRankedList("stat-top-locations", groupCount(visitDocs, locationLabel), "sessies", 8);
  renderRankedList("stat-devices", groupCount(visitDocs, (visit) => visit.device || "Onbekend"), "sessies", 6);
  renderRankedList("stat-browsers", groupCount(visitDocs, (visit) => visit.browser || "Onbekend"), "sessies", 6);
  renderRankedList("stat-referrers", groupCount(visitDocs.filter((visit) => visit.referrer), (visit) => visit.referrer), "sessies", 6);
  renderLocationMap(visitDocs);
  updated.textContent = `Bijgewerkt op ${new Date().toLocaleString("nl-NL", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function formatNumber(value) {
  return new Intl.NumberFormat("nl-NL").format(value);
}

function cleanPath(path) {
  if (!path || path === "/") return "Homepage";
  return String(path).replace(/^\/+|\/+$/g, "").replace(/[-_]/g, " ") || "Homepage";
}

function locationLabel(visit) {
  return [visit.city, visit.region, visit.country].filter(Boolean).join(", ") || "Locatie onbekend";
}

function groupCount(docs, keyFn) {
  const counts = new Map();
  docs.forEach((visit) => {
    const label = keyFn(visit);
    counts.set(label, (counts.get(label) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function renderRankedList(elementId, entries, unit, limit = 8) {
  const container = document.getElementById(elementId);
  container.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "stats-empty";
    empty.textContent = "Nog geen gegevens in deze categorie.";
    container.appendChild(empty);
    return;
  }

  const max = Math.max(1, entries[0][1]);
  entries.slice(0, limit).forEach(([label, count], index) => {
    const row = document.createElement("div");
    row.className = "stats-rank-row";

    const name = document.createElement("span");
    name.className = "stats-rank-row__name";
    name.textContent = label;
    name.title = label;

    const track = document.createElement("span");
    track.className = "stats-rank-row__track";
    const fill = document.createElement("span");
    fill.className = "stats-rank-row__fill";
    fill.style.width = `${Math.max(3, (count / max) * 100)}%`;
    fill.style.setProperty("--rank-index", index);
    track.appendChild(fill);

    const total = document.createElement("span");
    total.className = "stats-rank-row__total";
    total.textContent = formatNumber(count);

    row.append(name, track, total);
    row.setAttribute("aria-label", `${label}: ${formatNumber(count)} ${unit}`);
    container.appendChild(row);
  });
}

function renderTrendChart(docs, numberOfDays) {
  const container = document.getElementById("stats-trend-chart");
  const todayStart = startOfDay(new Date());
  const days = [];

  for (let offset = numberOfDays - 1; offset >= 0; offset--) {
    const day = new Date(todayStart);
    day.setDate(day.getDate() - offset);
    const nextDay = new Date(day);
    nextDay.setDate(nextDay.getDate() + 1);
    days.push({
      date: day,
      label: day.toLocaleDateString("nl-NL", { day: "numeric", month: "short" }),
      count: countBetween(docs, day, nextDay),
    });
  }

  const total = days.reduce((sum, day) => sum + day.count, 0);
  const average = days.length ? total / days.length : 0;
  const peak = days.reduce((best, day) => day.count > best.count ? day : best, { count: 0, label: "—" });
  setText("stats-trend-summary", `${formatNumber(total)} sessies · gemiddeld ${average.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} per dag · piek ${peak.label} (${formatNumber(peak.count)})`);

  const width = 920;
  const height = 270;
  const left = 46;
  const right = 18;
  const top = 20;
  const bottom = 222;
  const max = Math.max(1, ...days.map((day) => day.count));
  const usableWidth = width - left - right;
  const usableHeight = bottom - top;
  const x = (index) => left + (days.length <= 1 ? 0 : (index / (days.length - 1)) * usableWidth);
  const y = (value) => bottom - (value / max) * usableHeight;
  const points = days.map((day, index) => [x(index), y(day.count)]);
  const line = points.map(([px, py], index) => `${index === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  const area = `${line} L ${points[points.length - 1][0].toFixed(1)} ${bottom} L ${points[0][0].toFixed(1)} ${bottom} Z`;
  const ticks = 4;
  const gridLines = Array.from({ length: ticks + 1 }, (_, index) => {
    const value = Math.round((max / ticks) * index);
    const yy = y(value);
    return `<line x1="${left}" y1="${yy}" x2="${width - right}" y2="${yy}" class="stats-svg__grid"/><text x="${left - 12}" y="${yy + 4}" text-anchor="end" class="stats-svg__axis">${value}</text>`;
  }).join("");
  const labelStep = Math.max(1, Math.ceil(days.length / 7));
  const labels = days.map((day, index) => {
    if (index % labelStep !== 0 && index !== days.length - 1) return "";
    return `<text x="${x(index)}" y="252" text-anchor="middle" class="stats-svg__axis">${day.label}</text>`;
  }).join("");
  const dots = points.map(([px, py], index) => (
    `<circle cx="${px}" cy="${py}" r="3.3" class="stats-svg__point"><title>${days[index].label}: ${days[index].count} sessies</title></circle>`
  )).join("");

  container.innerHTML = `
    <svg class="stats-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Lijngrafiek met het aantal sessies per dag over ${numberOfDays} dagen">
      <defs><linearGradient id="stats-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#315f91" stop-opacity=".24"/><stop offset="100%" stop-color="#315f91" stop-opacity="0"/></linearGradient></defs>
      ${gridLines}
      <path d="${area}" class="stats-svg__area"/>
      <path d="${line}" class="stats-svg__line"/>
      ${dots}
      ${labels}
    </svg>
  `;
}

const GEOCODE_CACHE_KEY = "ctk-stats-geo-v1";
const GEOCODE_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;

function readGeocodeCache() {
  try {
    return JSON.parse(localStorage.getItem(GEOCODE_CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

async function resolveCityCoordinates(entries) {
  const cache = readGeocodeCache();
  const found = [];
  let requestsMade = 0;

  for (const [label, count] of entries.slice(0, 8)) {
    if (!label || label === "Locatie onbekend") continue;

    const cached = cache[label];
    if (cached && Date.now() - cached.savedAt < GEOCODE_CACHE_TTL
      && Number.isFinite(cached.lat) && Number.isFinite(cached.lon)) {
      found.push({ label, count, lat: cached.lat, lon: cached.lon });
      continue;
    }

    // Het openbare Photon-demopunt wordt bewust spaarzaam gebruikt:
    // maximaal acht plaatsnamen en ten minste 1,1 seconde tussen verzoeken.
    if (requestsMade > 0) await new Promise((resolve) => window.setTimeout(resolve, 1100));
    requestsMade += 1;

    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(label)}&limit=1&lang=nl`;
      const response = await fetch(url, { headers: { Accept: "application/json" } });
      if (!response.ok) continue;
      const data = await response.json();
      const coordinates = data.features?.[0]?.geometry?.coordinates;
      if (!Array.isArray(coordinates) || coordinates.length < 2) continue;
      const lon = Number(coordinates[0]);
      const lat = Number(coordinates[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const point = {
        label,
        count,
        lat: Math.round(lat * 10) / 10,
        lon: Math.round(lon * 10) / 10,
      };
      cache[label] = { lat: point.lat, lon: point.lon, savedAt: Date.now() };
      found.push(point);
    } catch (error) {
      console.warn("Locatie kon niet op de kaart worden geplaatst:", label, error);
    }
  }

  try {
    localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(cache));
  } catch { /* De kaart blijft werken als lokale opslag niet beschikbaar is. */ }
  return found;
}

async function renderLocationMap(docs) {
  const mapElement = document.getElementById("stats-map");
  const note = document.getElementById("stats-map-note");
  const entries = groupCount(docs, locationLabel)
    .filter(([label]) => label !== "Locatie onbekend")
    .slice(0, 8);

  if (!entries.length) {
    mapElement.innerHTML = `<div class="stats-map__empty"><span aria-hidden="true">⌖</span><strong>Nog geen plaatsgegevens</strong><small>Wanneer bezoekers plaatsinformatie delen via de locatiedienst, verschijnen de globale plaatsen hier.</small></div>`;
    note.textContent = "Alleen globale plaatsnamen worden gebruikt; nooit een exact adres.";
    return;
  }

  mapElement.innerHTML = `<div class="stats-map__empty"><span aria-hidden="true">⌖</span><strong>De kaart wordt opgebouwd</strong><small>De belangrijkste plaatsen worden op de kaart opgezocht. Dit wordt lokaal bewaard zodat het de volgende keer sneller gaat.</small></div>`;
  note.textContent = "Plaatsen opzoeken…";

  const locations = await resolveCityCoordinates(entries);
  if (!locations.length) {
    mapElement.innerHTML = `<div class="stats-map__empty"><strong>Kaartlocaties tijdelijk niet beschikbaar</strong><small>De plaatsentelling blijft hieronder zichtbaar. De kaartdienst reageert mogelijk later weer.</small></div>`;
    note.textContent = "De globale locatiegegevens konden niet naar kaartpunten worden vertaald.";
    return;
  }

  if (!window.L) {
    mapElement.innerHTML = `<div class="stats-map__empty"><strong>Kaart niet beschikbaar</strong><small>De locatiecijfers staan hieronder wel gewoon vermeld.</small></div>`;
    note.textContent = "De kaartdienst kon niet worden geladen.";
    return;
  }

  const map = window.L.map(mapElement, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
  window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 12,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);

  const bounds = [];
  locations.forEach((location) => {
    const radius = Math.min(20, 7 + Math.sqrt(location.count) * 2.2);
    const marker = window.L.circleMarker([location.lat, location.lon], {
      radius,
      color: "#b94f59",
      weight: 2,
      opacity: 0.95,
      fillColor: "#315f91",
      fillOpacity: 0.72,
    }).addTo(map);
    marker.bindPopup(`<strong>${formatNumber(location.count)} sessies</strong><br>${escapeHtml(location.label)}<br><small>Globale plaatsindicatie</small>`);
    bounds.push([location.lat, location.lon]);
  });

  if (bounds.length === 1) map.setView(bounds[0], 6);
  else map.fitBounds(bounds, { padding: [28, 28], maxZoom: 7 });
  window.setTimeout(() => map.invalidateSize(), 120);
  note.textContent = `${formatNumber(locations.reduce((sum, point) => sum + point.count, 0))} bezoeken op de kaart · plaatsniveau, afgerond`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

boot();
