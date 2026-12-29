import { requireAdmin } from "./admin-auth.js";
import { renderAdminShell, showToast } from "./admin-shell.js";
import { db } from "../../js/firebase-init.js";
import { collection, getDocs, query, orderBy, doc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const PREFIX = "__websitejournaal__:";

async function boot() {
  const admin = await requireAdmin();
  renderAdminShell("feedback", admin);
  await loadFeedback();
}

function formatDate(value) {
  if (!value?.toDate) return "Datum onbekend";
  return value.toDate().toLocaleString("nl-NL", { dateStyle: "long", timeStyle: "short" });
}

function makeButton(label, className, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className || "btn-admin";
  button.textContent = label;
  button.addEventListener("click", handler);
  return button;
}

async function loadFeedback() {
  const list = document.getElementById("feedback-list");
  const summary = document.getElementById("feedback-summary");
  list.replaceChildren();
  summary.textContent = "Meldingen worden geladen…";

  try {
    const q = query(collection(db, "submissions"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const entries = snap.docs.filter(function (item) {
      return String(item.data().page || "").startsWith(PREFIX);
    });

    const newCount = entries.filter(function (item) { return !item.data().read; }).length;
    summary.textContent = entries.length
      ? entries.length + (entries.length === 1 ? " melding" : " meldingen") + " ontvangen · " + newCount + " nieuw"
      : "Er zijn nog geen ideeën of problemen gemeld.";

    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "feedback-empty";
      empty.textContent = "Nieuwe ideeën en meldingen verschijnen hier zodra iemand ze via het Websitejournaal verstuurt.";
      list.appendChild(empty);
      return;
    }

    entries.forEach(function (entry) {
      const item = entry.data();
      const isProblem = String(item.page || "").endsWith(":problem");
      const card = document.createElement("article");
      card.className = "feedback-card";

      const top = document.createElement("div");
      top.className = "feedback-card__top";
      const heading = document.createElement("h2");
      heading.textContent = item.name || "Naam niet ingevuld";
      const type = document.createElement("span");
      type.className = "feedback-card__type" + (isProblem ? " is-problem" : "");
      type.textContent = isProblem ? "Probleem" : "Idee";
      const state = document.createElement("span");
      state.className = "status-pill " + (item.read ? "status-pill--published" : "status-pill--draft");
      state.textContent = item.read ? "Bekeken" : "Nieuw";
      top.append(heading, type, state);

      const meta = document.createElement("p");
      meta.className = "feedback-card__meta";
      meta.textContent = formatDate(item.createdAt);
      if (item.email) {
        meta.append(document.createTextNode(" · "));
        const email = document.createElement("a");
        email.href = "mailto:" + item.email;
        email.textContent = item.email;
        meta.appendChild(email);
      }

      const message = document.createElement("p");
      message.className = "feedback-card__message";
      message.textContent = item.message || "";

      const actions = document.createElement("div");
      actions.className = "feedback-card__actions";
      actions.appendChild(makeButton(item.read ? "Markeer als nieuw" : "Markeer als bekeken", "btn-admin", async function () {
        try {
          await updateDoc(doc(db, "submissions", entry.id), { read: !item.read });
          showToast(item.read ? "Melding weer als nieuw gemarkeerd." : "Melding als bekeken gemarkeerd.");
          await loadFeedback();
        } catch (error) {
          console.error(error);
          showToast("De status kon niet worden bijgewerkt.", true);
        }
      }));
      actions.appendChild(makeButton("Verwijderen", "btn-admin btn-admin--danger", async function () {
        if (!confirm("Deze melding verwijderen?")) return;
        try {
          await deleteDoc(doc(db, "submissions", entry.id));
          showToast("Melding verwijderd.");
          await loadFeedback();
        } catch (error) {
          console.error(error);
          showToast("De melding kon niet worden verwijderd.", true);
        }
      }));

      card.append(top, meta, message, actions);
      list.appendChild(card);
    });
  } catch (error) {
    console.error("Meldingen konden niet worden geladen:", error);
    summary.textContent = "De meldingen konden niet worden geladen.";
    const empty = document.createElement("div");
    empty.className = "feedback-empty";
    empty.textContent = "Controleer je verbinding en probeer de pagina opnieuw te laden.";
    list.appendChild(empty);
  }
}

boot();
