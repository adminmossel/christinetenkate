import { initLayout } from "./layout.js";
import { db } from "./firebase-init.js";
import { addDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const REPOSITORY = "adminmossel/christinetenkate";
const API = "https://api.github.com/repos/" + REPOSITORY + "/commits";
const PAGE_SIZE = 30;
let currentPage = 1;
let loadedCommits = [];
let loading = false;
let hasMore = true;

const summaries = {
  "Add Websitejournaal and separate feedback inbox": "Een vaste pagina toegevoegd met automatische websitewijzigingen en een aparte plek voor ideeën en problemen.",
  "Polish Websitejournaal change descriptions": "De toelichting bij de websitewijzigingen verder verduidelijkt.",
  "Remove temporary publish bundle": "Tijdelijke publicatiebestanden opgeruimd.",
  "Refresh temporary bundle with desktop menu alignment": "De laatste afstemming van het desktopmenu klaargezet.",
  "Refresh desktop menu stylesheet cache version": "De bijgewerkte vormgeving van het desktopmenu direct zichtbaar gemaakt.",
  "Anchor desktop menu popover to the right of the header": "Het uitklapmenu op desktop netjes naast de menubalk geplaatst.",
  "Update temporary deploy bundle with final navigation polish": "De laatste verbeteringen aan de navigatie klaargezet voor publicatie.",
  "Consolidate temporary asset bundle for final site publish": "De websitebestanden samengevoegd voor een nieuwe publicatie.",
  "Refresh menu stylesheet cache version": "De opmaak van het menu bijgewerkt.",
  "Remove long underline from active menu item": "De markering van de actieve menuoptie rustiger gemaakt.",
  "Temporary asset bundle for website publish": "De websitebestanden klaargezet voor publicatie.",
  "Refresh navigation and progress assets": "Navigatie en leesvoortgang bijgewerkt.",
  "Animate reading progress into completion ring": "De leesvoortgang loopt nu door naar een afgeronde markering.",
  "Polish dock-matched navigation menu": "Het navigatiemenu verder afgestemd op de vaste menubalk.",
  "Refine reading progress line-to-ring animation": "De overgang van leesbalk naar afgeronde leesindicator verfijnd.",
  "Keep the dock label visible and reserve footer space reliably": "De terug-naar-bovenknop blijft goed zichtbaar en houdt ruimte bij de footer.",
  "Reserve footer space under the visible back-to-top dock": "De footer krijgt voldoende ruimte onder de terug-naar-bovenknop.",
  "Keep the compact dock clear of consent text": "De compacte terugknop blijft vrij van de cookiemelding.",
  "Keep back-to-top label visible and clear the consent notice": "De tekst bij de terugknop blijft zichtbaar en overlapt de cookiemelding niet.",
  "Refresh asset URLs for the compact dock updates": "De bijgewerkte onderdelen van de terugknop opnieuw gekoppeld.",
  "Always show compact back-to-top dock and keep it clear of consent banner": "De compacte terugknop blijft op de juiste plek en vrij van de cookiemelding.",
  "Restore compact scroll dock and remove remaining content side accents": "De compacte terugknop hersteld en overbodige zijaccenten verwijderd.",
  "Split global fixes into small always-loaded assets": "Algemene verbeteringen opgesplitst in kleinere bestanden die de site direct laadt.",
  "Move global visual fixes into a small always-loaded stylesheet": "Algemene vormgevingscorrecties ondergebracht in een klein stylesheet.",
  "Fix global navigation, progress bar and footer dock": "Navigatie, leesvoortgang en de terugknop onderaan verbeterd.",
  "Restructure reading progress markup": "De opbouw van de leesvoortgang vereenvoudigd.",
  "Polish reading progress indicator": "De leesvoortgang duidelijker en rustiger vormgegeven.",
  "Refine navigation, columns and mobile layout": "Navigatie, kolommen en de mobiele weergave verder verfijnd.",
  "Style fallbackkaart van de statistieken": "De bezoekerskaart heeft nu ook een passende weergave als de kaartgegevens ontbreken.",
  "Maak Leaflet laden flexibel voor bezoekerskaart": "De bezoekerskaart laadt de kaartbibliotheek alleen wanneer dat nodig is.",
  "Maak bezoekerskaart robuuster met plaats- en landfallback": "De bezoekerskaart kan beter omgaan met ontbrekende plaatsgegevens.",
  "Geef de website meer eigen redactioneel en minder template-achtig karakter": "De teksten en vormgeving kregen een meer eigen, redactionele uitstraling.",
  "Voeg een verzorgde homepageplek voor het keurmerk toe": "Het keurmerk kreeg een vaste, verzorgde plek op de homepage.",
  "Verplaats de terugknop bij de footer en animeer voltooiing": "De terugknop onderaan sluit beter aan op de footer en de leesvoortgang is verfijnd.",
  "Animeer leesvoortgang naar een vinkje onderaan de pagina": "Bij het uitlezen van een pagina verandert de leesvoortgang in een vinkje.",
  "Voeg voltooiingsicoon toe aan leesvoortgang": "De leesvoortgang toont nu ook wanneer een pagina helemaal is gelezen.",
  "Maak badge-instelling duidelijk voor de homepage": "De instelling voor het keurmerk op de homepage is duidelijker gemaakt.",
  "Toon het ingestelde keurmerk op de homepage": "Het ingestelde keurmerk wordt nu op de homepage getoond.",
  "Verplaats het keurmerk van de footer naar de homepage": "Het keurmerk is verplaatst naar de homepage.",
  "Behoud bestaande Firestore-regels voor bezoekstatistieken": "De bestaande privacy- en toegangsregels voor bezoekersstatistieken zijn behouden.",
  "Houd bezoekregistraties beperkt tot niet-herleidbare plaatsnamen": "Bezoekstatistieken bewaren alleen globale plaatsgegevens.",
  "Toon globale bezoekersplaatsen op een privacyvriendelijke kaart": "Bezoekersplaatsen zijn op een privacyvriendelijke kaart te bekijken.",
  "Maak rood-blauwe accenten en visuele blokvariatie sterker in redesign": "De alternatieve vormgeving kreeg duidelijkere accenten en meer afwisseling.",
  "Verfijn de pagina-editor met de nieuwe admin-huisstijl": "De pagina-editor sluit nu beter aan op de vernieuwde beheeromgeving.",
  "Geef beheeromgeving een rustigere rood-blauwe huisstijl": "De beheeromgeving kreeg een rustigere, samenhangende vormgeving.",
  "Sta afgeronde locatiecoordinaten toe voor statistieken": "De statistieken kunnen locatiecoördinaten nu correct verwerken.",
  "Sluit beheerders uit van bezoekmeting": "Bezoeken van beheerders tellen niet meer mee in de statistieken.",
  "Maak statistieken interactief en veiliger": "De statistieken zijn interactiever gemaakt en beter afgeschermd.",
  "Ontwerp statistieken dashboard": "Er is een overzichtelijk dashboard voor bezoekersstatistieken toegevoegd.",
  "Unify redesign section colors with site palette": "De kleuren van de nieuwe opmaak sluiten nu aan op de bestaande huisstijl.",
  "Polish homepage and preview navigation": "De homepage en de navigatie in de voorbeeldweergave verfijnd.",
  "Keep redesign backgrounds aligned with brand settings": "Achtergronden in de nieuwe opmaak volgen de ingestelde huisstijl.",
  "Polish page imagery and preserve original brand palette": "De afbeeldingen zijn verfijnd met behoud van de oorspronkelijke kleuren.",
  "Keep site palette consistent in redesign mode": "De kleuren blijven ook in de voorbeeldweergave overal gelijk.",
  "Polish redesign preview navigation and sizing": "De voorbeeldweergave van de nieuwe opmaak is verder afgestemd op verschillende schermen.",
  "Add optional editorial redesign styles": "Een alternatieve, redactionele vormgeving toegevoegd als optionele instelling.",
  "Add optional sitewide redesign preview and setting": "Een voorbeeldweergave en instelling voor een nieuwe vormgeving toegevoegd.",
  "Add global glass style toggle": "De glasstijl kan nu centraal worden in- of uitgeschakeld.",
  "Document the footer reveal refinement in V1.3 RELEASE_NOTES.md": "De verfijning van de footer is opgenomen in de releasenotities.",
  "Document the footer reveal refinement in V1.3 CHANGELOG.md": "De wijziging aan de footer is opgenomen in het wijzigingsoverzicht.",
  "Automate GitHub release and tag for version 1.3": "Nieuwe versies worden nu automatisch als GitHub-release vastgelegd.",
  "Add website V1.3 release notes": "De toelichting bij websiteversie 1.3 toegevoegd.",
  "Add version 1.3 changelog": "Het wijzigingsoverzicht voor versie 1.3 toegevoegd.",
  "Set website version to 1.3": "De websiteversie bijgewerkt naar 1.3.",
  "Document website version 1.3 in repository README": "De huidige websiteversie ook in de documentatie vermeld.",
  "Prepare existing block reveals for V1.3 heading animations": "Bestaande inhoudsblokken voorbereid op de nieuwe kopanimaties.",
  "Reveal photos individually as they enter the viewport": "Foto's verschijnen rustig zodra ze tijdens het scrollen in beeld komen.",
  "Fix Trust Guard badge position and add restrained V1.3 interactions": "Het Trust Guard-keurmerk beter geplaatst en kleine interacties toegevoegd.",
  "Refine the natural scroll reveal animation": "De animatie waarmee onderdelen in beeld verschijnen natuurlijker gemaakt."
};

function summarize(message) {
  const firstLine = String(message || "").split("\n")[0].trim();
  if (summaries[firstLine]) return summaries[firstLine];
  if (/^(add|create) /i.test(firstLine)) return "Een nieuw onderdeel aan de website toegevoegd.";
  if (/^(fix|repair) /i.test(firstLine)) return "Een probleem op de website opgelost.";
  if (/^(remove|delete|clean) /i.test(firstLine)) return "Overbodige onderdelen opgeruimd.";
  if (/^(update|refresh|adjust|change) /i.test(firstLine)) return "Een bestaand onderdeel bijgewerkt.";
  if (/^(improve|refine|polish) /i.test(firstLine)) return "Een bestaand onderdeel verder verfijnd.";
  if (/^(maak|voeg|toon|verplaats|behoud|houd|sluit|ontwerp|geef|verfijn)/i.test(firstLine)) return firstLine;
  return "Een technische verbetering aan de website doorgevoerd.";
}

function formatDate(value, options) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Datum onbekend";
  return new Intl.DateTimeFormat("nl-NL", options || { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function safeLink(url, label) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.className = "journal-card__link";
  link.textContent = label;
  return link;
}

function groupCommits(commits) {
  const grouped = new Map();
  commits.forEach(function (commit) {
    const date = formatDate(commit.commit?.author?.date || commit.commit?.committer?.date);
    const title = summarize(commit.commit?.message);
    const key = date + "|" + title;
    if (!grouped.has(key)) grouped.set(key, { date: date, title: title, commits: [] });
    grouped.get(key).commits.push(commit);
  });
  return Array.from(grouped.values());
}

function renderTimeline() {
  const timeline = document.getElementById("journal-timeline");
  timeline.replaceChildren();
  if (!loadedCommits.length) {
    const empty = document.createElement("div");
    empty.className = "journal-state";
    empty.textContent = "Er zijn nog geen wijzigingen gevonden.";
    timeline.appendChild(empty);
    return;
  }

  const days = new Map();
  groupCommits(loadedCommits).forEach(function (group) {
    if (!days.has(group.date)) days.set(group.date, []);
    days.get(group.date).push(group);
  });

  days.forEach(function (groups, date) {
    const day = document.createElement("section");
    day.className = "journal-day";
    const dateLabel = document.createElement("h3");
    dateLabel.className = "journal-day__date";
    dateLabel.textContent = date;
    const items = document.createElement("div");
    items.className = "journal-day__items";

    groups.forEach(function (group) {
      const card = document.createElement("article");
      card.className = "journal-card";

      const top = document.createElement("div");
      top.className = "journal-card__top";
      const kind = document.createElement("span");
      kind.className = "journal-card__kind";
      kind.textContent = "Websiteaanpassing";
      const count = document.createElement("span");
      count.textContent = group.commits.length > 1 ? group.commits.length + " bijbehorende pushes" : "GitHub-wijziging";
      top.append(kind, count);

      const heading = document.createElement("h3");
      heading.textContent = group.title;
      card.append(top, heading);

      const actions = document.createElement("div");
      actions.className = "journal-card__actions";
      const latest = group.commits[0];
      actions.appendChild(safeLink(latest.html_url, "Bekijk op GitHub"));

      const details = document.createElement("details");
      details.className = "journal-details";
      const summary = document.createElement("summary");
      summary.textContent = group.commits.length > 1
        ? "Bekijk de " + group.commits.length + " bijbehorende commits"
        : "Bekijk welke bestanden zijn aangepast";
      details.appendChild(summary);

      if (group.commits.length > 1) {
        const list = document.createElement("ul");
        list.className = "journal-details__commits";
        group.commits.forEach(function (commit) {
          const li = document.createElement("li");
          const time = formatDate(commit.commit?.author?.date || commit.commit?.committer?.date, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
          li.appendChild(safeLink(commit.html_url, time + " · " + commit.sha.slice(0, 7)));
          list.appendChild(li);
        });
        details.appendChild(list);
      } else {
        const fileList = document.createElement("ul");
        fileList.className = "journal-details__files";
        fileList.hidden = true;
        const loading = document.createElement("span");
        const loadButton = document.createElement("button");
        loadButton.type = "button";
        loadButton.className = "journal-button journal-button--quiet";
        loadButton.textContent = "Bestanden ophalen";
        loadButton.addEventListener("click", async function () {
          loadButton.disabled = true;
          loadButton.textContent = "Bezig…";
          fileList.hidden = false;
          fileList.replaceChildren();
          loading.textContent = "De bestandswijzigingen worden opgehaald…";
          fileList.appendChild(loading);
          try {
            const response = await fetch(latest.url, { cache: "no-store", headers: { Accept: "application/vnd.github+json" } });
            if (!response.ok) throw new Error("GitHub gaf status " + response.status);
            const detail = await response.json();
            fileList.replaceChildren();
            (detail.files || []).forEach(function (file) {
              const li = document.createElement("li");
              const statusText = file.status === "added" ? "toegevoegd" : file.status === "removed" ? "verwijderd" : file.status === "renamed" ? "verplaatst" : "bijgewerkt";
              li.textContent = file.filename + " · " + statusText + " · +" + (file.additions || 0) + " / −" + (file.deletions || 0);
              fileList.appendChild(li);
            });
            if (!detail.files?.length) {
              const li = document.createElement("li");
              li.textContent = "GitHub geeft voor deze wijziging geen bestandslijst terug.";
              fileList.appendChild(li);
            }
            loadButton.hidden = true;
          } catch (error) {
            fileList.replaceChildren();
            const li = document.createElement("li");
            li.textContent = "De details konden niet worden opgehaald. Open de wijziging op GitHub om de bestandsverschillen te bekijken.";
            fileList.appendChild(li);
            loadButton.disabled = false;
            loadButton.textContent = "Opnieuw proberen";
          }
        });
        details.appendChild(loadButton);
        details.appendChild(fileList);
      }

      actions.appendChild(details);
      card.appendChild(actions);
      items.appendChild(card);
    });

    day.append(dateLabel, items);
    timeline.appendChild(day);
  });
}

async function fetchPage(page, append) {
  const response = await fetch(API + "?per_page=" + PAGE_SIZE + "&page=" + page, {
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json" }
  });
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) throw new Error("GitHub heeft tijdelijk een limiet ingesteld. Probeer het later opnieuw.");
    throw new Error("De wijzigingsgeschiedenis kon niet worden opgehaald.");
  }
  const commits = await response.json();
  if (!Array.isArray(commits)) throw new Error("GitHub gaf een onverwacht antwoord.");
  if (append) {
    const seen = new Set(loadedCommits.map(function (item) { return item.sha; }));
    commits.forEach(function (item) { if (!seen.has(item.sha)) loadedCommits.push(item); });
  } else {
    loadedCommits = commits;
  }
  currentPage = page;
  hasMore = commits.length === PAGE_SIZE;
  renderTimeline();
  document.getElementById("journal-more").hidden = !hasMore;
  document.getElementById("journal-count").textContent = loadedCommits.length + (loadedCommits.length === 1 ? " wijziging geladen" : " wijzigingen geladen");
  document.getElementById("journal-last-sync").textContent = "Laatst bijgewerkt: " + formatDate(new Date().toISOString(), { hour: "2-digit", minute: "2-digit" });
}

async function refreshTimeline() {
  if (loading) return;
  loading = true;
  const refresh = document.getElementById("journal-refresh");
  const more = document.getElementById("journal-more");
  refresh.disabled = true;
  more.disabled = true;
  refresh.textContent = "Bijwerken…";
  try {
    await fetchPage(1, false);
  } catch (error) {
    document.getElementById("journal-timeline").innerHTML = "";
    const state = document.createElement("div");
    state.className = "journal-state";
    state.textContent = error.message || "De wijzigingen konden niet worden opgehaald.";
    document.getElementById("journal-timeline").appendChild(state);
    document.getElementById("journal-last-sync").textContent = "Geen verbinding met GitHub.";
  } finally {
    refresh.disabled = false;
    more.disabled = false;
    refresh.textContent = "Ververs overzicht";
    loading = false;
  }
}

async function loadOlder() {
  if (loading || !hasMore) return;
  loading = true;
  const more = document.getElementById("journal-more");
  more.disabled = true;
  more.textContent = "Oudere wijzigingen ophalen…";
  try {
    await fetchPage(currentPage + 1, true);
  } catch (error) {
    const state = document.createElement("p");
    state.className = "journal-state";
    state.textContent = error.message || "De oudere wijzigingen konden niet worden opgehaald.";
    document.getElementById("journal-timeline").appendChild(state);
  } finally {
    more.disabled = false;
    more.textContent = "Oudere wijzigingen laden";
    loading = false;
  }
}

function initFeedbackForm() {
  const form = document.getElementById("journal-feedback-form");
  const status = document.getElementById("journal-feedback-status");
  const submit = document.getElementById("journal-feedback-submit");
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const kind = data.get("kind") === "problem" ? "problem" : "idea";
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const message = String(data.get("message") || "").trim();
    if (!name || !message) return;

    submit.disabled = true;
    submit.textContent = "Versturen…";
    status.className = "journal-feedback__status";
    status.textContent = "";
    try {
      await addDoc(collection(db, "submissions"), {
        name: name,
        email: email,
        message: message,
        page: "__websitejournaal__:" + kind,
        createdAt: serverTimestamp(),
        read: false
      });
      form.reset();
      status.classList.add("is-success");
      status.textContent = "Bedankt. Je melding is bij het websitebeheer binnengekomen.";
    } catch (error) {
      console.error("Melding versturen mislukt:", error);
      status.classList.add("is-error");
      status.textContent = "De melding kon niet worden verstuurd. Probeer het later opnieuw.";
    } finally {
      submit.disabled = false;
      submit.textContent = "Melding versturen";
    }
  });
}


function initJournalDock() {
  const dock = document.getElementById("journal-dock");
  const toggle = document.getElementById("journal-dock-toggle");
  const menu = document.getElementById("journal-dock-menu");
  const form = document.getElementById("journal-feedback-form");
  const kindField = form?.querySelector('[name="kind"]');
  const nameField = form?.querySelector('[name="name"]');
  const feedbackSection = document.getElementById("journal-feedback");
  if (!dock || !toggle || !menu || !form || !kindField) return;

  function setOpen(open) {
    dock.classList.toggle("is-open", open);
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }

  toggle.addEventListener("click", function () {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  menu.querySelectorAll("[data-journal-kind]").forEach(function (button) {
    button.addEventListener("click", function () {
      const kind = button.dataset.journalKind;
      if (kind !== "idea" && kind !== "problem") return;
      kindField.value = kind;
      setOpen(false);
      feedbackSection?.classList.add("journal-feedback--dock-target");
      feedbackSection?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center"
      });
      window.setTimeout(function () {
        feedbackSection?.classList.remove("journal-feedback--dock-target");
        nameField?.focus({ preventScroll: true });
      }, 650);
    });
  });

  document.addEventListener("click", function (event) {
    if (!dock.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      toggle.focus();
    }
  });
}

await initLayout();
document.getElementById("journal-refresh").addEventListener("click", refreshTimeline);
document.getElementById("journal-more").addEventListener("click", loadOlder);
initFeedbackForm();
initJournalDock();
refreshTimeline();
