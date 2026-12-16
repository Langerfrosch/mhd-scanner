// Sucht zu einem Artikel der Einkaufsliste passende Angebote.
(function (root) {
  const UNWICHTIG = new Set(['und', 'oder', 'mit', 'der', 'die', 'das', 'von', 'fur', 'bio', 'stuck', 'packung', 'pckg', 'flasche', 'dose', 'glas', 'liter', 'gramm', 'kilo', 'frische', 'frischer']);
  const glatt = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/cc/g, 'kk');
  // Im Deutschen steckt die Sache am Wortende: "Frischmilch" ist Milch, "Milchreis" nicht.
  const worte = (s) => (glatt(s).match(/[a-z0-9-]+/g) || []).filter((w) => !w.endsWith('-')).map((w) => w.split('-').pop()).filter((w) => /^[a-z]{2,}$/.test(w));
  const formen = (w) => [w, ...['en', 'er', 'n', 'e', 's'].filter((e) => w.endsWith(e) && w.length - e.length >= 3).map((e) => w.slice(0, -e.length))];
  const gleich = (gesucht, wort) => formen(gesucht).some((g) => formen(wort).some((w) => g === w || (g.length >= 4 && w.endsWith(g))));

  function passende(name, angebote) {
    const gesucht = [...new Set(worte(name))].filter((w) => w.length >= 3 && !UNWICHTIG.has(w));
    if (!gesucht.length) return [];
    const noetig = gesucht.length < 3 ? gesucht.length : Math.ceil(gesucht.length * 2 / 3);
    return angebote.map((a) => {
      const imNamen = worte(a.name), imText = worte(a.text || '');
      const n = gesucht.filter((g) => imNamen.some((w) => gleich(g, w))).length;
      const t = gesucht.filter((g) => [...imNamen, ...imText].some((w) => gleich(g, w))).length;
      return { a, n, t };
    }).filter((x) => x.t >= noetig).sort((x, y) => y.n - x.n || y.t - x.t || x.a.preis - y.a.preis).map((x) => x.a);
  }
  const euro = (n) => n.toFixed(2).replace('.', ',') + ' €';
  const preisText = (a) => euro(a.preis) + (a.statt ? ` statt ${euro(a.statt)}` : '');

  // Auf GitHub direkt aus dem Repository lesen: so sind neue Angebote ohne neue Veröffentlichung da.
  function adressen() {
    const { hostname, pathname } = location, l = ['angebote.json'];
    if (hostname.endsWith('.github.io')) {
      const repo = pathname.split('/')[1] || hostname;
      l.unshift(`https://raw.githubusercontent.com/${hostname.split('.')[0]}/${repo}/HEAD/angebote.json`);
    }
    return l;
  }
  async function lade() {
    for (const url of adressen()) {
      try {
        const r = await fetch(url);
        if (!r.ok) continue;
        const d = await r.json();
        if (d?.maerkte) return d;
      } catch { /* nächste Adresse */ }
    }
    return null;
  }
  const api = { passende, preisText, lade, worte, glatt, formen };
  root.Angebote = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
