// Schätzwerte für Obst und Gemüse, ganz und ungeschnitten. Zum Anpassen einfach die Zahlen ändern.
// Name: [Tage bis reif, wenn unreif (0 = reift nicht nach), Tage reif bei Raumtemperatur, Tage reif im Kühlschrank]
(function () {
  const OBST = {
    Ananas: [0, 3, 5], Apfel: [0, 7, 28], Aprikose: [2, 2, 5], Avocado: [5, 2, 4], Banane: [4, 4, 5], Birne: [3, 2, 5],
    Blaubeeren: [0, 1, 8], Brombeeren: [0, 1, 2], Clementine: [0, 5, 14], Cranberrys: [0, 2, 21], Datteln: [0, 14, 60],
    Erdbeeren: [0, 1, 3], Feige: [1, 1, 3], Granatapfel: [0, 7, 28], Grapefruit: [0, 7, 14], Heidelbeeren: [0, 1, 8],
    Himbeeren: [0, 1, 2], Johannisbeeren: [0, 1, 3], Kaki: [4, 3, 7], Kirschen: [0, 1, 4], Kiwi: [4, 3, 7],
    Limette: [0, 7, 21], Litschi: [0, 2, 7], Mandarine: [0, 7, 14], Mango: [4, 2, 6], Melone: [2, 3, 5],
    Nektarine: [2, 2, 5], Orange: [0, 7, 21], Papaya: [3, 2, 4], Passionsfrucht: [2, 4, 7], Pfirsich: [2, 2, 5],
    Pflaume: [2, 2, 4], Pomelo: [0, 10, 21], Stachelbeeren: [0, 1, 4], Wassermelone: [0, 7, 14], Weintrauben: [0, 1, 7],
    Zitrone: [0, 7, 21], Zwetschge: [2, 2, 4],
  };
  const GEMUESE = {
    Aubergine: [0, 3, 5], Blumenkohl: [0, 1, 5], Brokkoli: [0, 1, 4], Champignons: [0, 1, 5], Chicorée: [0, 1, 6],
    Chili: [0, 4, 10], Chinakohl: [0, 2, 12], Eisbergsalat: [0, 1, 8], Feldsalat: [0, 1, 3], Fenchel: [0, 2, 8],
    Frühlingszwiebeln: [0, 2, 6], Grünkohl: [0, 1, 5], 'Grüne Bohnen': [0, 1, 4], Gurke: [0, 3, 6], Ingwer: [0, 7, 21],
    Karotten: [0, 3, 21], Kartoffeln: [0, 30, 30], Knoblauch: [0, 45, 45], Kohlrabi: [0, 2, 10], Kräuter: [0, 1, 5],
    Kürbis: [0, 45, 45], Lauch: [0, 2, 10], Maiskolben: [0, 1, 3], Mangold: [0, 1, 3], Möhren: [0, 3, 21], Paprika: [0, 3, 7],
    Pastinaken: [0, 3, 14], Porree: [0, 2, 10], Radieschen: [0, 1, 6], Rettich: [0, 2, 10], Rosenkohl: [0, 1, 6],
    'Rote Bete': [0, 5, 21], Rotkohl: [0, 5, 21], Rucola: [0, 1, 3], Salat: [0, 1, 5], Sellerie: [0, 3, 14],
    Spargel: [0, 1, 3], Spinat: [0, 1, 3], Spitzkohl: [0, 2, 10], Süßkartoffeln: [0, 14, 14], Tomate: [3, 6, 7],
    Weißkohl: [0, 5, 21], Wirsing: [0, 2, 10], Zucchini: [0, 3, 5], Zuckerschoten: [0, 1, 4], Zwiebeln: [0, 60, 60],
  };
  // Andere Namen, unter denen man suchen könnte
  const AUCH = { Pilze: 'Champignons', Apfelsine: 'Orange', Maracuja: 'Passionsfrucht', Trauben: 'Weintrauben', Kopfsalat: 'Salat', Ruccola: 'Rucola', Rauke: 'Rucola', Wurzeln: 'Karotten', Mais: 'Maiskolben', Honigmelone: 'Melone', Cocktailtomaten: 'Tomate', Kirschtomaten: 'Tomate', Rispentomaten: 'Tomate', Basilikum: 'Kräuter', Petersilie: 'Kräuter', Schnittlauch: 'Kräuter', Dill: 'Kräuter' };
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
    // Vorschläge beim Tippen: erst was so anfängt, dann was die Buchstaben weiter hinten enthält. Groß und klein ist egal.
    suche(text) {
      const g = Angebote.glatt(text.trim());
      const alle = [...Object.keys(OBST).map((s) => ({ sorte: s, art: 'Obst' })), ...Object.keys(GEMUESE).map((s) => ({ sorte: s, art: 'Gemüse' }))];
      const rang = (w) => { const x = Angebote.glatt(w); return x.startsWith(g) ? 0 : x.split(' ').some((t) => t.startsWith(g)) ? 1 : x.includes(g) ? 2 : 9; };
      const gemeint = g.length > 2 && this.sorteZu(text); // Mehrzahl: "gurken" findet die Gurke
      return alle.map((e) => {
        const eigen = e.sorte === gemeint ? 0 : rang(e.sorte);
        const auch = g && Object.keys(AUCH).filter((k) => AUCH[k] === e.sorte && rang(k) < eigen).sort((a, b) => rang(a) - rang(b))[0];
        return { ...e, auch: auch || '', rang: auch ? rang(auch) : eigen };
      }).filter((e) => e.rang < 9).sort((a, b) => a.rang - b.rang || a.sorte.localeCompare(b.sorte, 'de'));
    },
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
