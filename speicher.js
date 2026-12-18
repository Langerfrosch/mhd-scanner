// Datenbank und Benachrichtigungen. Wird von der Seite und vom Service Worker benutzt.
(function (root) {
  let verbindung;
  function db() {
    return verbindung ||= new Promise((ok, fehler) => {
      const r = indexedDB.open('mhd-scanner', 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('artikel', { keyPath: 'id' });
        r.result.createObjectStore('werte');
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fehler(r.error);
    });
  }
  async function mit(store, modus, fn) {
    const tx = (await db()).transaction(store, modus);
    const anfrage = fn(tx.objectStore(store));
    return new Promise((ok, fehler) => {
      tx.oncomplete = () => ok(anfrage && anfrage.result);
      tx.onerror = tx.onabort = () => fehler(tx.error);
    });
  }
  const alle = () => mit('artikel', 'readonly', (s) => s.getAll());
  // still = nicht an den GitHub-Abgleich melden
  const danach = async (p, still) => { const r = await p; if (!still) root.Speicher.beiAenderung?.(); return r; };
  const sichern = (a, still) => danach(mit('artikel', 'readwrite', (s) => s.put(a)), still);
  const loeschen = (id, still) => danach(mit('artikel', 'readwrite', (s) => s.delete(id)), still);
  const wert = async (k, sonst) => (await mit('werte', 'readonly', (s) => s.get(k))) ?? sonst;
  const setzeWert = (k, v, still) => danach(mit('werte', 'readwrite', (s) => s.put(v, k)), still || !/^(einkauf|mindest|ean:.*)$/.test(k));
  async function alleNamen() {
    const namen = {};
    for (const k of await mit('werte', 'readonly', (s) => s.getAllKeys())) if (String(k).startsWith('ean:')) namen[k.slice(4)] = await wert(k);
    return namen;
  }

  // 0 = noch lange gut, 1 = läuft bald ab, 2 = läuft heute ab, 3 = abgelaufen
  function stufe(mhd, vorlauf) {
    const t = Datum.tageBis(mhd);
    return t < 0 ? 3 : t === 0 ? 2 : t <= vorlauf ? 1 : 0;
  }
  function restText({ mhd, frisch, tk, geoeffnet }) {
    const t = Datum.tageBis(mhd);
    if (tk && tk.art !== 'packung') return t > 1 ? `im Tiefkühler, in den nächsten ${t} Tagen aufbrauchen` : 'im Tiefkühler, jetzt aufbrauchen';
    if (geoeffnet && geoeffnet.geschaetzt) return t > 1 ? `geöffnet, noch etwa ${t} Tage gut` : t === 1 ? 'geöffnet, bis morgen aufbrauchen' : t === 0 ? 'geöffnet, heute aufbrauchen' : 'geöffnet, bitte prüfen';
    if (frisch) return t > 1 ? `noch etwa ${t} Tage gut` : t === 1 ? 'bis morgen aufbrauchen' : t === 0 ? 'heute aufbrauchen' : 'bitte prüfen';
    if (t === 0) return 'läuft heute ab';
    if (t === 1) return 'läuft morgen ab';
    if (t > 1) return `läuft in ${t} Tagen ab`;
    return t === -1 ? 'ist gestern abgelaufen' : `ist seit ${-t} Tagen abgelaufen`;
  }

  const bezeichnung = (a) => (a.anzahl > 1 ? `${a.anzahl} × ${a.name}` : a.name);

  // Meldet jeden Artikel höchstens einmal pro Stufe.
  async function pruefeUndMelde(registrierung) {
    const vorlauf = await wert('vorlauf', 3);
    const artikel = await alle();
    const bald = artikel.filter((a) => stufe(a.mhd, vorlauf) > 0);
    if (navigator.setAppBadge) (bald.length ? navigator.setAppBadge(bald.length) : navigator.clearAppBadge()).catch(() => {});
    // Kommt die tägliche Nachricht zuverlässig an, meldet sich die App nicht doppelt.
    const zuletzt = await wert('push') && await wert('pushZuletzt');
    if (zuletzt && Date.now() - Date.parse(zuletzt) < 3 * 864e5) return 0;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return 0;
    const neu = bald.filter((a) => stufe(a.mhd, vorlauf) > (a.gemeldet || 0)).sort((a, b) => a.mhd.localeCompare(b.mhd));
    const reif = artikel.filter((a) => !a.tk && a.frisch?.reife === 'unreif' && !a.reifGemeldet && !neu.includes(a) && a.frisch.reifAb <= Datum.heuteIso());
    if (!neu.length && !reif.length) return 0;
    const zeilen = neu.map((a) => `${bezeichnung(a)}: ${restText(a)}`);
    zeilen.push(...reif.map((a) => `${bezeichnung(a)}: müsste jetzt reif sein`));
    await registrierung.showNotification(
      zeilen.length === 1 ? zeilen[0] : `${zeilen.length} Artikel im Blick behalten`,
      { body: zeilen.length === 1 ? 'Tippen, um die Liste zu öffnen.' : zeilen.slice(0, 6).join('\n'), icon: 'icon-192.png', badge: 'badge-96.png', tag: 'mhd', renotify: true });
    for (const a of neu) await sichern({ ...a, gemeldet: stufe(a.mhd, vorlauf) }, true);
    for (const a of reif) await sichern({ ...a, reifGemeldet: true }, true);
    return zeilen.length;
  }
  root.Speicher = { alle, sichern, loeschen, wert, setzeWert, alleNamen, stufe, restText, bezeichnung, pruefeUndMelde };
})(self);
