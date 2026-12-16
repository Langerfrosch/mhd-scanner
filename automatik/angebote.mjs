// Liest einmal pro Lauf die öffentlichen Angebotsseiten der REWE-Märkte und schreibt angebote.json.
// Lehnt REWE den Abruf ab, bricht das Skript ab. Es versucht nicht, eine Sperre zu umgehen.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const MAERKTE = {
  541821: 'https://www.rewe.de/angebote/buxtehude/541821/rewe-center-konrad-adenauer-allee-3/',
  561159: 'https://www.rewe.de/angebote/buxtehude/561159/rewe-markt-eckdahl-96-98/',
  540610: 'https://www.rewe.de/angebote/buxtehude/540610/rewe-westmoor-2-d/',
};
const MINDESTENS = 20; // weniger Angebote deuten auf eine geänderte Seite hin
const PREIS = '(\\d{1,4},\\d{2}) €';
const UEBERSCHRIFT = new RegExp(`^(.+), (?:(?:[A-Za-zÄÖÜäöü]+preis) )?${PREIS}(?: statt ${PREIS})?`);
// Preisschild, das im Baum manchmal an der Beschreibung klebt
const PREISSCHILD = /\s*(?:Aktion|Knaller|Tiefpreis)?\s*(?:\d{1,4}(?:,\d{2})? €\*?\s*)+$/;
const zahl = (s) => (s ? Number(s.replace(',', '.')) : null);

// Eingabe ist der Zugänglichkeitsbaum der Seite, also das, was auch Vorleseprogramme bekommen.
export function liesBaum(baum) {
  const angebote = new Map();
  let letztes = null;
  for (const roh of baum.split('\n')) {
    let z = roh.trim().replace(/^- /, '');
    if (/^'.*'?:?$/.test(z)) z = z.replace(/^'/, '').replace(/'(:?)$/, '$1').replace(/''/g, "'");
    if (/^article\b/.test(z)) letztes = null;
    const h = z.match(/^heading "((?:[^"\\]|\\.)*)" \[level=3\]/);
    if (h) {
      const t = h[1].replace(/\\(.)/g, '$1').match(UEBERSCHRIFT);
      letztes = t ? { name: t[1], preis: zahl(t[2]), statt: zahl(t[3]), text: '' } : null;
      if (letztes) {
        const schluessel = letztes.name + letztes.preis;
        if (angebote.has(schluessel)) letztes = null; else angebote.set(schluessel, letztes);
      }
      continue;
    }
    const d = z.match(/^text: (.*)$/);
    if (d && letztes && !letztes.text) {
      const text = d[1].replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"').replace(PREISSCHILD, '').trim();
      if (text && text !== letztes.name) { letztes.text = text.slice(0, 200); letztes = null; }
    }
  }
  return [...angebote.values()];
}

export function liesZeitraum(baum, jetzt = new Date()) {
  const m = baum.match(/Diese Woche (\d{1,2})\.(\d{1,2})\. bis (\d{1,2})\.(\d{1,2})\./);
  if (!m) return null;
  const nah = (t, mon) => [-1, 0, 1].map((d) => new Date(Date.UTC(jetzt.getUTCFullYear() + d, mon - 1, t)))
    .sort((a, b) => Math.abs(a - jetzt) - Math.abs(b - jetzt))[0].toISOString().slice(0, 10);
  return { von: nah(+m[1], +m[2]), bis: nah(+m[3], +m[4]) };
}

export async function liesMarkt(browser, url) {
  const seite = await browser.newPage({ locale: 'de-DE', viewport: { width: 1280, height: 1000 } });
  try {
    const antwort = await seite.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (!antwort?.ok()) throw new Error(`REWE antwortet mit Status ${antwort?.status()}`);
    await seite.locator('article h3').first().waitFor({ timeout: 30000 });
    // Die Seite lädt Angebote erst, wenn sie ins Bild kommen.
    for (let runde = 0; runde < 2; runde++) {
      for (let y = 0; y < await seite.evaluate(() => document.documentElement.scrollHeight); y += 700) {
        await seite.evaluate((p) => scrollTo({ top: p, behavior: 'instant' }), y);
        await seite.waitForTimeout(250);
      }
      if (!await seite.getByRole('status', { name: 'Angebot wird geladen' }).count()) break;
    }
    const baum = await seite.locator('body').ariaSnapshot();
    const angebote = liesBaum(baum), zeitraum = liesZeitraum(baum);
    if (angebote.length < MINDESTENS) throw new Error(`nur ${angebote.length} Angebote gefunden`);
    if (!zeitraum) throw new Error('Gültigkeit nicht gefunden');
    return { ...zeitraum, angebote };
  } finally { await seite.close(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ziel = new URL('../angebote.json', import.meta.url);
  const daten = await readFile(ziel, 'utf8').then(JSON.parse).catch(() => ({ maerkte: {} }));
  const browser = await chromium.launch();
  let gelungen = 0;
  for (const [id, url] of Object.entries(MAERKTE)) {
    try {
      daten.maerkte[id] = { ...await liesMarkt(browser, url), abgerufen: new Date().toISOString() };
      console.log(`Markt ${id}: ${daten.maerkte[id].angebote.length} Angebote`);
      gelungen++;
    } catch (f) { console.log(`::warning::Markt ${id}: ${f.message.split('\n')[0]}`); }
  }
  await browser.close();
  if (!gelungen) { console.log('::error::Kein Markt konnte gelesen werden. Die bisherigen Angebote bleiben stehen.'); process.exit(1); }
  await writeFile(ziel, JSON.stringify(daten, null, 1) + '\n');
}
