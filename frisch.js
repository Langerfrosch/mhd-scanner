// Schätzwerte für Obst und Gemüse, ganz und ungeschnitten. Zum Anpassen einfach die Zahlen ändern.
// Name: [Tage bis reif, wenn unreif (0 = reift nicht nach), Tage reif bei Raumtemperatur, Tage reif im Kühlschrank]
(function () {
  const OBST = {
    Ananas: [0, 3, 5], Apfel: [0, 7, 28], Aprikose: [2, 2, 5], Avocado: [5, 2, 4], Banane: [4, 4, 5], Birne: [3, 2, 5],
    Blaubeeren: [0, 1, 8], Brombeeren: [0, 1, 2], Erdbeeren: [0, 1, 3], Grapefruit: [0, 7, 14], Himbeeren: [0, 1, 2],
    Kirschen: [0, 1, 4], Kiwi: [4, 3, 7], Mandarine: [0, 7, 14], Mango: [4, 2, 6], Melone: [2, 3, 5], Nektarine: [2, 2, 5],
    Orange: [0, 7, 21], Papaya: [3, 2, 4], Pfirsich: [2, 2, 5], Pflaume: [2, 2, 4], Wassermelone: [0, 7, 14],
    Weintrauben: [0, 1, 7], Zitrone: [0, 7, 21],
  };
  const GEMUESE = {
    Aubergine: [0, 3, 5], Brokkoli: [0, 1, 4], Champignons: [0, 1, 5], Gurke: [0, 3, 6], Karotten: [0, 3, 21],
    Kartoffeln: [0, 30, 30], Paprika: [0, 3, 7], Salat: [0, 1, 5], Spinat: [0, 1, 3], Tomate: [3, 6, 7],
    Zucchini: [0, 3, 5], Zwiebeln: [0, 60, 60],
  };
  const ANDERE = 'Andere Sorte';
  const werte = (sorte) => OBST[sorte] || GEMUESE[sorte] || [3, 3, 5];
  const plus = (iso, n) => new Date((Datum.zahl(iso) + n) * 864e5).toISOString().slice(0, 10);

  // Unreifes liegt erst bei Raumtemperatur, danach zählt der gewählte Lagerort.
  function schaetze(sorte, reife, ort, ab = Datum.heuteIso()) {
    const [reifen, raum, kuehl] = werte(sorte);
    const haltbar = ort === 'kuehl' ? kuehl : raum;
    if (reife === 'unreif') return { reifAb: plus(ab, reifen), mhd: plus(ab, reifen + haltbar) };
    return { reifAb: null, mhd: plus(ab, reife === 'weich' ? Math.max(1, Math.round(haltbar * 0.4)) : haltbar) };
  }
  window.Frisch = {
    OBST, GEMUESE, ANDERE, schaetze,
    // "Bananen" oder "Äpfel" auf dem Einkaufszettel der passenden Sorte zuordnen
    sorteZu(name) {
      const f = (w) => Angebote.formen(Angebote.glatt(w.trim())), g = f(name);
      return [...Object.keys(OBST), ...Object.keys(GEMUESE)].find((s) => f(s).some((x) => g.includes(x))) || null;
    },
    reiftNach: (s) => werte(s)[0] > 0,
    standardOrt: (s) => (werte(s)[1] <= 1 ? 'kuehl' : 'raum'),
    nochUnreif: (f) => !!f && f.reife === 'unreif' && Datum.heuteIso() < f.reifAb,
  };
})();
