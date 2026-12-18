importScripts('datum.js', 'speicher.js');
const CACHE = 'mhd-v1';
const DATEIEN = ['./', 'index.html', 'stil.css', 'datum.js', 'speicher.js', 'frisch.js', 'tiefkuehler.js', 'geoeffnet.js', 'ocr.js', 'barcode.js', 'barcode/zxing.js', 'barcode/zxing_reader.wasm', 'app.js', 'stapel.js', 'angebote.js', 'einkauf.js', 'sync.js', 'push.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maske-512.png', 'icon.svg', 'badge-96.png', 'schrift/rubik.woff2', 'schrift/doto.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('mhd-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const holen = async () => {
    const antwort = await fetch(e.request);
    if (antwort.ok) (await caches.open(CACHE)).put(e.request, antwort.clone());
    return antwort;
  };
  e.respondWith((async () => {
    // Die großen Bibliotheken ändern sich nie: erst Cache. Alles andere: erst Netz, damit Updates ankommen.
    if (/\/(ocr|barcode)\//.test(url.pathname)) return (await caches.match(e.request)) || holen();
    try { return await holen(); }
    catch (f) { return (await caches.match(e.request, { ignoreSearch: true })) || Response.error(); }
  })());
});
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'mhd-pruefung') e.waitUntil(Speicher.pruefeUndMelde(self.registration));
});
self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* leere Nachricht */ }
  e.waitUntil((async () => {
    if (navigator.setAppBadge && Number.isInteger(n.anzahl)) await (n.anzahl ? navigator.setAppBadge(n.anzahl) : navigator.clearAppBadge()).catch(() => {});
    await self.registration.showNotification(n.titel || 'MHD-Scanner', { body: n.text || 'Schau in deinen Vorrat.', icon: 'icon-192.png', badge: 'badge-96.png', tag: 'mhd', renotify: true });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const fenster = await self.clients.matchAll({ type: 'window' });
    return fenster.length ? fenster[0].focus() : self.clients.openWindow('./');
  })());
});
