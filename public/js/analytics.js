// analytics.js
// Privacyvriendelijke bezoekstatistieken: geen opgeslagen IP-adres en maximaal
// één registratie per browsersessie. Ingelogde beheerders worden overgeslagen.
import { auth, db } from "./firebase-init.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { collection, addDoc, serverTimestamp, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const SESSION_KEY = "visit-logged";

function detectDevice(ua) {
  if (/ipad|tablet/i.test(ua)) return "Tablet";
  if (/mobile|android|iphone/i.test(ua)) return "Mobiel";
  return "Desktop";
}

function detectBrowser(ua) {
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/") && !ua.includes("Chromium")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/") && !ua.includes("Chrome")) return "Safari";
  return "Overig";
}

function currentUser() {
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user || null);
    }, () => resolve(null));
  });
}

async function isAdminSession() {
  const user = await currentUser();
  if (!user) return false;
  try {
    const adminDocument = await getDoc(doc(db, "admins", user.uid));
    return adminDocument.exists();
  } catch (error) {
    // Bij een ingelogde gebruiker liever geen intern bezoek registreren als
    // de controle op beheerdersrechten tijdelijk niet kan worden uitgevoerd.
    console.warn("Beheerdersstatus kon niet worden gecontroleerd; bezoek overgeslagen.", error);
    return true;
  }
}

async function lookupApproxLocation() {
  try {
    const response = await fetch("https://ipapi.co/json/");
    if (!response.ok) return {};
    const data = await response.json();
    const latitude = Number(data.latitude);
    const longitude = Number(data.longitude);
    const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude)
      && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
    return {
      city: data.city || null,
      region: data.region || null,
      country: data.country_name || null,
      // Afronden op één decimaal houdt de kaart bewust op globaal plaatsniveau.
      ...(hasCoordinates ? {
        lat: Math.round(latitude * 10) / 10,
        lon: Math.round(longitude * 10) / 10,
      } : {}),
    };
  } catch {
    return {};
  }
}

export async function trackVisit() {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return;
    if (await isAdminSession()) return;
    sessionStorage.setItem(SESSION_KEY, "1");

    const geo = await lookupApproxLocation();
    await addDoc(collection(db, "visits"), {
      path: window.location.pathname,
      referrer: document.referrer ? new URL(document.referrer).hostname : null,
      device: detectDevice(navigator.userAgent),
      browser: detectBrowser(navigator.userAgent),
      city: geo.city || null,
      region: geo.region || null,
      country: geo.country || null,
      ...(Number.isFinite(geo.lat) && Number.isFinite(geo.lon) ? { lat: geo.lat, lon: geo.lon } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.error("Bezoek kon niet worden geregistreerd:", error);
  }
}
