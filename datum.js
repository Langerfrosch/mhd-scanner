// Findet ein Mindesthaltbarkeitsdatum in (fehlerhaftem) OCR-Text.
(function (root) {
  const MONATE = { JAN: 1, FEB: 2, MAR: 3, MÄR: 3, MRZ: 3, APR: 4, MAI: 5, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OKT: 10, OCT: 10, NOV: 11, DEZ: 12, DEC: 12 };
  const MON = '(' + Object.keys(MONATE).join('|') + ')[A-ZÄ]*';
  const HINWEIS = /(HALTBAR|MHD|VERBRAUCH|BIS|EXP|BEST|BEFORE|BBE|ENDE)[^\d]{0,30}$/;
  const p2 = (n) => String(n).padStart(2, '0');
  const iso = (j, m, t) => `${j}-${p2(m)}-${p2(t)}`;
  const monatsEnde = (j, m) => new Date(Date.UTC(j, m, 0)).getUTCDate();

  function heuteIso(d = new Date()) { return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
  const zahl = (s) => { const [j, m, t] = s.split('-').map(Number); return Date.UTC(j, m - 1, t) / 864e5; };
  const tageBis = (mhd, heute = heuteIso()) => zahl(mhd) - zahl(heute);

  // Typische Verwechslungen nur dort korrigieren, wo ohnehin Ziffern mit Trennzeichen stehen.
  function korrigiere(text) {
    return text.replace(/[0-9OQDIL|SBZ]+(?:[.\/-][0-9OQDIL|SBZ]+)+/g, (s) =>
      (s.match(/\d/g) || []).length < 2 ? s :
        s.replace(/[OQD]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2'));
  }

  function findeDaten(roh, heute = heuteIso()) {
    const jetzt = Number(heute.slice(0, 4));
    let text = korrigiere(String(roh).toUpperCase().replace(/[,·•]/g, '.').replace(/[–—]/g, '-').replace(/[ \t]*([.\/-])[ \t]*/g, '$1'));
    const treffer = new Map();

    const jahr = (s) => (s.length === 2 ? 2000 + Number(s) : Number(s));
    const gueltig = (j, m, t) => j >= jetzt - 2 && j <= jetzt + 12 && m >= 1 && m <= 12 && t >= 1 && t <= monatsEnde(j, m);

    function suche(regex, punkte, lies) {
      text = text.replace(regex, (...a) => {
        const ganz = a[0], pos = a[a.length - 2];
        const d = lies(a);
        if (!d || !gueltig(d[0], d[1], d[2])) return ganz;
        const wert = iso(...d);
        const p = punkte + (HINWEIS.test(text.slice(Math.max(0, pos - 45), pos)) ? 25 : 0);
        if (!treffer.has(wert) || treffer.get(wert) < p) treffer.set(wert, p);
        return ' '.repeat(ganz.length); // nicht noch einmal als Teilstück lesen
      });
    }

    suche(/(?<!\d)(20\d\d)[.\/-](\d{1,2})[.\/-](\d{1,2})(?!\d)/g, 100, (a) => [+a[1], +a[2], +a[3]]);
    suche(/(?<!\d)(\d{1,2})[.\/-](\d{1,2})[.\/-](20\d\d|\d\d)(?!\d)/g, 100, (a) => [jahr(a[3]), +a[2], +a[1]]);
    suche(new RegExp(`(?<!\\d)(\\d{1,2})[. \\/-]*${MON}[. \\/-]*(20\\d\\d|\\d\\d)(?!\\d)`, 'g'), 100, (a) => [jahr(a[3]), MONATE[a[2]], +a[1]]);
    suche(/(?<!\d)(\d\d)[. ]+(\d\d)[. ]+(20\d\d|\d\d)(?!\d)/g, 80, (a) => [jahr(a[3]), +a[2], +a[1]]);
    const ende = (j, m) => [j, m, m >= 1 && m <= 12 ? monatsEnde(j, m) : 0];
    suche(new RegExp(`\\b${MON}[. \\/-]*(20\\d\\d|\\d\\d)(?!\\d)`, 'g'), 70, (a) => ende(jahr(a[2]), MONATE[a[1]]));
    suche(/(?<![\d.\/-])(\d{1,2})[.\/-](20\d\d)(?!\d)/g, 70, (a) => ende(+a[2], +a[1]));
    suche(/(?<![\d.\/-])(\d\d)[.\/-](\d\d)(?![\d.\/-])/g, 60, (a) => (+a[2] > 12 ? ende(jahr(a[2]), +a[1]) : null));
    suche(/(?<!\d)(\d\d)(\d\d)(20\d\d|\d\d)(?!\d)/g, 40, (a) => [jahr(a[3]), +a[2], +a[1]]);
    // Frische Ware: nur Tag und Monat, also das nächstliegende Jahr.
    suche(/(?<![\d.\/-])(\d{1,2})\.(\d\d)(?!\d)\.?/g, 30, (a) => {
      for (const j of [jetzt - 1, jetzt, jetzt + 1]) {
        if (!gueltig(j, +a[2], +a[1])) continue;
        const t = tageBis(iso(j, +a[2], +a[1]), heute);
        if (t >= -60 && t <= 300) return [j, +a[2], +a[1]];
      }
      return null;
    });

    // Bei Gleichstand gewinnt das spätere Datum (das frühere ist meist das Herstelldatum).
    return [...treffer].map(([datum, punkte]) => ({ datum, punkte }))
      .sort((a, b) => b.punkte - a.punkte || b.datum.localeCompare(a.datum));
  }

  const api = { findeDaten, tageBis, heuteIso, zahl };
  root.Datum = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
