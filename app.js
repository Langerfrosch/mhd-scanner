const $ = (id) => document.getElementById(id);
const S = Speicher;
const zeigeDatum = (iso) => iso.split('-').reverse().join('.');
let vorlauf = 3, artikel = [], offen = null, bildchen = null, stueck = 1, istFrisch = false, filter = 'alle', nachSpeichern = null, mindestNeu = null, lauf = 0, strom = null, registrierung = null, meldeUhr;

/* ---------- Liste ---------- */
async function zeichne() {
  artikel = (await S.alle()).sort((a, b) => a.mhd.localeCompare(b.mhd));
  const art = (a) => (a.tk ? 'tk' : a.frisch ? 'frisch' : 'packung');
  const arten = new Set(artikel.map(art));
  if (!arten.has(filter)) filter = 'alle';
  $('filter').hidden = arten.size < 2;
  for (const b of $('filter').children) {
    b.hidden = b.dataset.filter !== 'alle' && !arten.has(b.dataset.filter);
    b.setAttribute('aria-pressed', b.dataset.filter === filter);
  }
  $('suche').hidden = !artikel.length;
  const gesucht = artikel.length ? Angebote.glatt($('suche').value.trim()) : '';
  const sichtbar = artikel.filter((a) => (filter === 'alle' || filter === art(a)) && Angebote.glatt(a.name).includes(gesucht));
  zeigeLage();
  const ziel = $('liste');
  ziel.replaceChildren();
  if (!artikel.length) {
    const p = el('div', 'leer');
    const bild = el('img'), b = el('button', 'haupt', 'Ersten Artikel scannen');
    bild.src = 'icon.svg';
    bild.alt = '';
    b.onclick = () => oeffneKamera('barcode', false);
    p.append(bild, el('strong', '', 'Dein Vorrat ist noch leer'), 'Scanne einen Artikel, dann erinnert dich die App rechtzeitig.', el('br'), b);
    ziel.append(p);
  }
  if (artikel.length && !sichtbar.length) {
    const d = el('div', 'nichts'), wort = $('suche').value.trim(), b = el('button', '', 'Auf die Einkaufsliste');
    b.onclick = async () => { await Einkauf.dazu(wort); melde(`${wort} steht auf der Einkaufsliste`); };
    d.append(el('p', '', `„${wort}“ ist hier nicht dabei.`), b);
    ziel.append(d);
  }
  for (const [titel, stufen, gefroren] of [['Datum überschritten', [3]], ['Bald aufbrauchen', [2, 1]], ['Noch haltbar', [0], false], ['Im Tiefkühler', [0], true]]) {
    const teil = sichtbar.filter((a) => stufen.includes(S.stufe(a.mhd, vorlauf)) && (gefroren === undefined || gefroren === !!a.tk));
    if (!teil.length) continue;
    const ul = el('ul');
    ul.append(...teil.map(zeile));
    ziel.append(el('h2', 'gruppe', titel), ul);
  }
  const namen = [...new Set(artikel.filter((a) => !a.frisch).map((a) => a.name))];
  const optionen = (l) => l.map((n) => { const o = el('option'); o.value = n; return o; });
  $('namen').replaceChildren(...optionen(namen));
  $('namenKauf').replaceChildren(...optionen([...new Set([...namen, ...Object.keys(Frisch.OBST), ...Object.keys(Frisch.GEMUESE)])]));
}
function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text != null) e.textContent = text;
  return e;
}
function symbol(name) {
  const NS = 'http://www.w3.org/2000/svg', v = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  v.setAttribute('class', 'i');
  v.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#i-' + name);
  v.append(u);
  return v;
}
// Die Überschrift sagt gleich, was ansteht.
function zeigeLage() {
  const n = (s) => artikel.filter((a) => S.stufe(a.mhd, vorlauf) === s);
  const heute = n(2), drueber = n(3).length, bald = n(1).length;
  if ($('vorrat').hidden) $('lage').textContent = 'Einkaufsliste';
  else if (!artikel.length) $('lage').textContent = 'MHD-Scanner';
  else if (heute.length === 1) $('lage').textContent = `${heute[0].name} heute aufbrauchen`;
  else if (heute.length) $('lage').textContent = `${heute.length} Artikel heute aufbrauchen`;
  else if (bald) $('lage').textContent = `${bald} Artikel bald aufbrauchen`;
  else if (drueber) $('lage').textContent = `${drueber} Artikel prüfen`;
  else $('lage').textContent = 'Alles noch gut';
}
function zustand(a) {
  if (a.tk && a.tk.art !== Tk.PACKUNG) return `Eingefroren am ${zeigeDatum(a.tk.seit)}, am besten bis ${zeigeDatum(a.mhd)}`;
  if (a.tk) return 'Tiefgekühlt, haltbar bis ' + zeigeDatum(a.mhd);
  if (a.geoeffnet) return `Geöffnet am ${zeigeDatum(a.geoeffnet.am)}, ${a.geoeffnet.geschaetzt ? 'gut bis etwa' : 'haltbar bis'} ${zeigeDatum(a.mhd)}`;
  if (!a.frisch) return 'Haltbar bis ' + zeigeDatum(a.mhd);
  if (Frisch.nochUnreif(a.frisch)) return 'Unreif, reif etwa ab ' + zeigeDatum(a.frisch.reifAb);
  return (Datum.tageBis(a.mhd) < 0 ? 'Bitte prüfen, geschätzt bis ' : 'Geschätzt gut bis ') + zeigeDatum(a.mhd);
}
// Früher reif als gedacht: ab heute neu rechnen.
async function istReif(a) {
  const { mhd } = Frisch.schaetze(a.frisch.sorte, 'reif', a.frisch.ort);
  await S.sichern({ ...a, mhd, gemeldet: S.stufe(mhd, vorlauf), frisch: { ...a.frisch, reife: 'reif', reifAb: null } });
  await aktualisiere();
  melde(`${a.name}: gut bis etwa ${zeigeDatum(mhd)}`, async () => { await S.sichern(a); await aktualisiere(); });
}
function zeile(a) {
  const t = Datum.tageBis(a.mhd), li = el('li');
  const tage = el('div', `tage s${S.stufe(a.mhd, vorlauf)}${a.tk ? ' eis' : ''}`);
  if (t === 0) tage.append(el('b', '', '0'), 'heute');
  else tage.append(el('b', Math.abs(t) > 99 ? 'lang' : '', Math.abs(t)), (Math.abs(t) === 1 ? 'Tag' : 'Tage') + (t < 0 ? ' drüber' : ''));
  const b = el('button', 'eintrag');
  const art = a.tk ? 'eis' : a.geoeffnet ? 'offen' : a.frisch ? 'frisch' : null, stand = el('small');
  if (art) stand.append(symbol(art));
  stand.append(el('span', '', zustand(a)));
  stand.lastChild.style.fontSize = 'inherit';
  b.append(el('span', '', S.bezeichnung(a)), stand);
  b.onclick = () => zeigeAktionen(a);
  const weg = el('button', 'weg');
  weg.append(symbol('haken'));
  weg.setAttribute('aria-label', `${a.name}: ${a.anzahl > 1 ? 'eins verbraucht' : 'verbraucht'}`);
  weg.onclick = () => verbraucht(a);
  li.append(tage, b, weg);
  return li;
}
const verbraucht = (a) => (a.anzahl > 1 ? nimmEins(a) : entferne(a, 'verbraucht'));

/* Menü zu einem Artikel */
let aktiv = null;
function zeigeAktionen(a) {
  aktiv = a;
  $('aktTitel').textContent = S.bezeichnung(a);
  $('aktStand').textContent = zustand(a);
  $('aktWeg').lastElementChild.textContent = a.anzahl > 1 ? 'Eins verbraucht' : 'Verbraucht';
  $('aktAuf').hidden = !!(a.tk || a.frisch || a.geoeffnet);
  $('aktReif').hidden = !!a.tk || !Frisch.nochUnreif(a.frisch);
  $('aktEis').lastElementChild.textContent = a.tk ? 'Auftauen' : 'Einfrieren';
  $('nochmal').lastElementChild.textContent = a.frisch ? 'Gleiche Sorte, andere Reife' : 'Gleicher Artikel, anderes Datum';
  $('aktionen').showModal();
}
// Einfrieren und Auftauen laufen über das Formular, damit man das Datum sieht.
function wechsleTk(a) {
  oeffneFormular(a);
  $('tkAn').checked = !a.tk;
  schalteTk();
  if (!a.tk && !a.frisch) { $('tkArt').value = Tk.rate(a.name); rechneTk(); }
}

let wirdGeoeffnet = null;
function frageOeffnen(a) {
  wirdGeoeffnet = a;
  $('oeffnenTitel').textContent = a.name + ' geöffnet';
  $('oeffnenArt').value = Offen.rate(a.name);
  zeigeOeffnen();
  $('oeffnen').showModal();
}
function zeigeOeffnen() {
  const a = wirdGeoeffnet, bis = Offen.bis($('oeffnenArt').value, a.mhd);
  $('oeffnenText').textContent = (bis < a.mhd ? `Gut bis etwa ${zeigeDatum(bis)}. Steht auf der Packung eine Angabe, gilt die.` : `Das Datum bleibt beim ${zeigeDatum(a.mhd)}.`)
    + (a.anzahl > 1 ? ' Nur ein Stück wird als geöffnet geführt.' : '');
}
async function bestaetigeOeffnen() {
  const a = wirdGeoeffnet, mhd = Offen.bis($('oeffnenArt').value, a.mhd);
  const neu = { ...a, anzahl: 1, mhd, gemeldet: S.stufe(mhd, vorlauf), geoeffnet: { am: Datum.heuteIso(), geschaetzt: mhd < a.mhd } };
  if (a.anzahl > 1) { // eins abtrennen, der Rest bleibt zu
    neu.id = a.id + '-' + Date.now().toString(36);
    await S.sichern({ ...a, anzahl: a.anzahl - 1 });
  }
  await S.sichern(neu);
  $('oeffnen').close();
  await aktualisiere();
  melde(`${a.name}: ${mhd < a.mhd ? 'gut bis etwa' : 'haltbar bis'} ${zeigeDatum(mhd)}`, async () => {
    if (neu.id !== a.id) await S.loeschen(neu.id);
    await S.sichern(a);
    await aktualisiere();
  });
}
async function entferne(a, wie = 'gelöscht') {
  await S.loeschen(a.id);
  await aktualisiere();
  melde(`${S.bezeichnung(a)} ${wie}`, async () => { await S.sichern(a); await aktualisiere(); }, Einkauf.steht(a.name) ? null : a.name);
}
async function nimmEins(a) {
  await S.sichern({ ...a, anzahl: a.anzahl - 1 });
  await aktualisiere();
  melde(`${a.name}: noch ${a.anzahl - 1}`, async () => { await S.sichern(a); await aktualisiere(); });
}
function melde(text, rueckgaengig, nachkauf) {
  const m = $('meldung');
  m.firstElementChild.textContent = text;
  const b = m.lastElementChild;
  b.hidden = !rueckgaengig;
  $('nachkaufen').hidden = !nachkauf;
  $('nachkaufen').onclick = async () => { await Einkauf.dazu(nachkauf); melde(`${nachkauf} steht auf der Einkaufsliste`); };
  b.onclick = () => { m.hidden = true; rueckgaengig(); };
  m.hidden = false;
  clearTimeout(meldeUhr);
  meldeUhr = setTimeout(() => { m.hidden = true; }, 6000);
}
async function aktualisiere() {
  if (registrierung) await S.pruefeUndMelde(registrierung).catch(console.error);
  await zeichne();
  await Einkauf.pruefe(artikel);
}

/* ---------- Kamera ---------- */
// Barcode und Datum werden von selbst erkannt. Danach wird der Bildschirm kurz grün,
// und das nächste Produkt ist dran, bis man auf „Fertig“ tippt (siehe stapel.js).
// Aus dem Formular heraus wird nur eins von beiden gelesen.
let modus = null, code = null, fuerFormular = false;

async function oeffneKamera(start, ausFormular) {
  fuerFormular = ausFormular;
  if (!ausFormular) { code = null; Stapel.beginne(); }
  if (ausFormular) { $('kameraZu').textContent = 'Abbrechen'; $('kameraZu').classList.remove('voll'); }
  if (start === 'datum' || !ausFormular) Ocr.vorladen();
  $('kamera').showModal();
  setzeModus(start);
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('keine Kamera');
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (!$('kamera').open) return s.getTracks().forEach((t) => t.stop());
    strom = s;
    const v = $('kamera').querySelector('video');
    v.srcObject = s;
    await v.play();
    const licht = s.getVideoTracks()[0].getCapabilities?.().torch;
    $('licht').hidden = !licht;
    $('licht').setAttribute('aria-pressed', false);
    if (modus === 'barcode') sucheBarcode(s); else sucheDatum(s);
  } catch (f) {
    if ($('kamera').open) $('kameraText').textContent = 'Kein Zugriff auf die Kamera. Erlaube ihn in den Browser-Einstellungen oder nimm ein Foto über „Aus Galerie“.';
  }
}
function setzeModus(m) {
  modus = m;
  $('ausloeser').hidden = m !== 'datum' || !fuerFormular;
  $('spaeter').hidden = m !== 'datum' || fuerFormular;
  $('ohneBarcode').hidden = m !== 'barcode' || fuerFormular;
  $('kamera').dataset.modus = m;
  $('ergebnis').hidden = m !== 'ergebnis';
  if (m === 'ergebnis') return;
  $('kameraText').textContent = m === 'barcode' ? 'Barcode in den blauen Rahmen halten' : 'Datum in den gelben Rahmen halten';
  // Aus dem Formular heraus gibt es nur einen Schritt
  $('schrittBarcode').hidden = fuerFormular && m !== 'barcode';
  $('schrittDatum').hidden = fuerFormular && m !== 'datum';
  $('schrittBarcode').classList.toggle('da', m === 'datum' && !!code);
}
// Liest laufend mit; erst zwei gleiche Ergebnisse hintereinander zählen.
async function sucheBarcode(s) {
  let letzter = null, gleiche = 0;
  while (strom === s && modus === 'barcode') {
    let c = null;
    const bild = ausschnittAusVideo();
    try { if (bild) c = await Barcode.lese(bild); }
    catch (f) {
      console.error(f);
      if (modus === 'barcode') $('kameraText').textContent = 'Der Barcode-Leser konnte nicht geladen werden.';
      return;
    }
    if (strom !== s || modus !== 'barcode') return;
    if (!fuerFormular) {
      const neu = Stapel.darf(c);
      if (!neu && ++gleiche === 8) $('kameraText').textContent = 'Den hast du schon. Wie viele es sind, gibst du am Ende an.';
      if (!neu) c = null;
    }
    if (c && c === letzter) return barcodeGefunden(c);
    letzter = c;
    await new Promise((ok) => setTimeout(ok, 120));
  }
}
function barcodeGefunden(c) {
  code = c;
  if (fuerFormular) { navigator.vibrate?.(60); $('kamera').close(); fuelleName(true); return; }
  Stapel.neuesProdukt(c);
  setzeModus('datum');
  if (strom) sucheDatum(strom);
}
let bisher = []; // Stand der Abstimmung, falls man das Datum überspringt
// Nimmt laufend Bilder auf, bis mehrere unabhängig dasselbe Datum ergeben.
async function sucheDatum(s) {
  const stimmen = new Map(), start = Date.now();
  bisher = [];
  for (let runde = 0; strom === s && modus === 'datum'; runde++) {
    const bild = ausschnittAusVideo();
    if (!bild) { await new Promise((ok) => setTimeout(ok, 100)); continue; }
    let f, angeschnitten;
    try { ({ funde: [f], angeschnitten } = await Ocr.leseBild(bild, runde)); }
    catch (e) {
      console.error(e);
      if (modus === 'datum') $('kameraText').textContent = 'Die Texterkennung konnte nicht geladen werden. Trag das Datum später ein.';
      return;
    }
    if (strom !== s || modus !== 'datum') return;
    if (angeschnitten) $('kameraText').textContent = 'Das ganze Datum in den Rahmen, mit etwas Rand';
    else if (f) {
      const x = stimmen.get(f.datum) || { ...f, anzahl: 0 };
      x.anzahl++;
      if (f.punkte > x.punkte) Object.assign(x, f);
      stimmen.set(f.datum, x);
      bisher = [...stimmen.values()].sort((a, b) => b.anzahl - a.anzahl || b.punkte - a.punkte);
      const [a, b] = bisher, noetig = a.punkte >= 70 ? 2 : 3; // Datum ohne Tag oder Jahr: strenger sein
      if (a.anzahl >= noetig && a.anzahl >= (b?.anzahl || 0) + 2) return datumGefunden(bisher, bild);
    }
    if (!angeschnitten && Date.now() - start > 8000) $('kameraText').textContent = fuerFormular ? 'Näher ran oder anders drehen. Du kannst auch selbst auslösen.' : 'Näher ran oder anders drehen. Oder „Datum später“: Das Foto wird behalten.';
    await new Promise((ok) => setTimeout(ok, 30));
  }
}
function datumGefunden(funde, bild) {
  if (fuerFormular) {
    navigator.vibrate?.(60);
    $('kamera').close();
    neuesFoto(bild);
    zeigeFunde(funde);
  } else naechstes(funde, bild, funde.length === 1); // ein Widerspruch genügt für "bitte genau prüfen"
}
function naechstes(funde, bild, sicher) {
  Stapel.fertig(funde[0] || null, funde.slice(1), bild, sicher);
  code = null;
  setzeModus('ergebnis');
  clearTimeout(blitzUhr);
  blitzUhr = setTimeout(weiterScannen, 1000);
}
let blitzUhr;
function weiterScannen() {
  clearTimeout(blitzUhr);
  if (modus !== 'ergebnis') return; // Kamera wurde inzwischen geschlossen
  setzeModus('barcode');
  if (strom) sucheBarcode(strom);
}
function datumNochmal() {
  code = Stapel.zurueck();
  setzeModus('datum');
  if (strom) sucheDatum(strom);
}
$('kamera').addEventListener('close', () => {
  const stapel = modus && !fuerFormular;
  modus = null;
  strom?.getTracks().forEach((t) => t.stop());
  strom = null;
  if (stapel) Stapel.kameraZu();
});
// Rahmen auf dem Bildschirm in Bildkoordinaten umrechnen (object-fit: cover)
function ausschnittAusVideo() {
  const v = $('kamera').querySelector('video');
  if (!v.videoWidth || !strom) return null;
  const vr = v.getBoundingClientRect(), r = $('kamera').querySelector('.sucher').getBoundingClientRect();
  const f = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight);
  const w = r.width / f, h = r.height / f;
  if (!(w > 10 && h > 10)) return null; // Kamera geht gerade auf oder zu
  const x = (r.left - vr.left + (v.videoWidth * f - vr.width) / 2) / f;
  const y = (r.top - vr.top + (v.videoHeight * f - vr.height) / 2) / f;
  const c = el('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  c.getContext('2d', { willReadFrequently: true }).drawImage(v, x, y, w, h, 0, 0, c.width, c.height);
  return c;
}
function knipse() {
  const c = ausschnittAusVideo();
  if (!c) return;
  $('kamera').close();
  verarbeite(c, true);
}
async function ausDatei(datei) {
  const bild = new Image(), url = URL.createObjectURL(datei);
  try {
    bild.src = url;
    await bild.decode();
    const c = el('canvas'), f = Math.min(1, 2400 / Math.max(bild.naturalWidth, bild.naturalHeight));
    c.width = Math.round(bild.naturalWidth * f); c.height = Math.round(bild.naturalHeight * f);
    c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
    if (modus === 'barcode') {
      const gefunden = await Barcode.lese(c);
      if (gefunden) barcodeGefunden(gefunden);
      else $('kameraText').textContent = 'Auf dem Foto ist kein Barcode zu erkennen.';
      return;
    }
    if (fuerFormular) { $('kamera').close(); verarbeite(c, false); return; }
    $('kameraText').textContent = 'Foto wird gelesen …';
    const funde = await Ocr.leseDatum(c, false);
    if (modus === 'datum') naechstes(funde, c, false);
  } catch (f) {
    console.error(f);
    $('kameraText').textContent = 'Dieses Bild lässt sich nicht lesen.';
  } finally { URL.revokeObjectURL(url); }
}
// Datum im Formular neu aufgenommen: alles andere behalten
function neuesFoto(canvas) {
  lauf++;
  bildchen = $('vorschau').src = Ocr.skaliere(canvas, 480).toDataURL('image/jpeg', 0.75);
  $('vorschau').hidden = false;
  $('mhd').value = '';
  $('vorschlaege').replaceChildren();
  if (!$('name').value) fuelleName(false);
}
async function verarbeite(canvas, ausschnitt) {
  neuesFoto(canvas);
  const meiner = lauf;
  stand('Datum wird gelesen …');
  let funde = [];
  try { funde = await Ocr.leseDatum(canvas, ausschnitt); }
  catch (f) {
    console.error(f);
    if (meiner === lauf) stand('Die Texterkennung konnte nicht geladen werden. Bitte trag das Datum ein.');
    return;
  }
  if (meiner !== lauf) return; // Formular wurde inzwischen geschlossen
  zeigeFunde(funde);
}
function zeigeFunde(funde) {
  if (!funde.length) return stand('Kein Datum erkannt. Bitte trag es ein oder fotografiere näher und ohne Spiegelung.');
  if (!$('mhd').value) $('mhd').value = funde[0].datum;
  const [erster] = funde, andere = funde.slice(1, 4);
  if (erster.ohneJahr && erster.anderes) {
    stand(`Auf dem Foto steht kein Jahr. Der ${zeigeDatum(erster.datum).slice(0, 6)} war erst vor Kurzem, der Artikel ist also wohl abgelaufen. Sonst wähle das andere Jahr.`);
    if (!andere.some((x) => x.datum === erster.anderes)) andere.unshift({ datum: erster.anderes });
  } else if (erster.ohneJahr) stand(`Auf dem Foto steht kein Jahr, ergänzt wurde ${erster.datum.slice(0, 4)}. Bitte kurz vergleichen.`);
  else stand('Datum erkannt. Bitte kurz mit dem Foto vergleichen.');
  if (andere.length) $('vorschlaege').replaceChildren('Oder:', ...andere.map((x) => {
    const b = el('button', '', zeigeDatum(x.datum));
    b.type = 'button';
    b.onclick = () => { $('mhd').value = x.datum; };
    return b;
  }));
}
function stand(text) { $('lesestand').textContent = text; $('lesestand').hidden = !text; }

// Name zum Barcode nachschlagen. Überschreibt Eingetipptes nur, wenn im Formular neu gescannt wurde.
async function fuelleName(ueberschreiben) {
  if (!code) return;
  const meiner = lauf, gesucht = code, vorher = $('name').value;
  const sag = (t) => { $('namenstand').textContent = t; $('namenstand').hidden = !t; };
  sag('Artikel wird gesucht …');
  let n = null, text = 'Diesen Barcode kennt die Produktdatenbank nicht. Gib den Namen einmal ein, dann merkt ihn sich die App.';
  try { n = await Barcode.name(gesucht); }
  catch (f) { text = 'Die Produktdatenbank ist nicht erreichbar. Gib den Namen ein, dann merkt ihn sich die App.'; }
  if (meiner !== lauf || gesucht !== code) return;
  if (n && (!$('name').value || (ueberschreiben && $('name').value === vorher))) $('name').value = n;
  sag(n ? '' : text);
}

/* ---------- Formular ---------- */
function setzeAnzahl(n) {
  stueck = Math.min(99, Math.max(1, n));
  $('anzahl').textContent = stueck;
  $('weniger').disabled = stueck === 1;
  $('mehr').disabled = stueck === 99;
}
const gewaehlt = (n) => document.querySelector(`input[name=${n}]:checked`)?.value;
const waehle = (n, w) => { document.querySelector(`input[name=${n}][value=${w}]`).checked = true; };
function fuelleSorten() {
  const gruppe = (titel, namen) => { const g = el('optgroup'); g.label = titel; g.append(...namen.map((n) => el('option', '', n))); return g; };
  const leer = el('option', '', 'Bitte wählen'); leer.value = '';
  $('sorte').replaceChildren(leer, gruppe('Obst', Object.keys(Frisch.OBST)), gruppe('Gemüse', Object.keys(Frisch.GEMUESE)), gruppe('Sonstiges', [Frisch.ANDERE]));
}
/* Sorte suchen */
let vorne = -1; // mit den Pfeiltasten angewählter Vorschlag
function zeigeSorten() {
  const text = $('sorteSuche').value.trim(), funde = Frisch.suche(text), liste = $('sorteListe');
  vorne = -1;
  liste.replaceChildren(...funde.map((f) => {
    const b = el('button', '', f.auch ? `${f.auch} (${f.sorte})` : f.sorte);
    b.append(el('small', '', f.art));
    b.onclick = () => waehleSorte(f.sorte, f.auch || f.sorte);
    return b;
  }));
  // Nicht in der Liste? Dann geht jeder Name, mit vorsichtiger Schätzung.
  if (text.length > 1 && !funde.some((f) => [f.sorte, f.auch].some((n) => n && Angebote.glatt(n) === Angebote.glatt(text))) && Frisch.sorteZu(text) === null) {
    const b = el('button', 'eigene', `„${text}“ eintragen`);
    b.onclick = () => waehleSorte(Frisch.ANDERE, text);
    liste.append(b);
  }
  [...liste.children].forEach((b, i) => { b.type = 'button'; b.id = 'vorschlag' + i; b.tabIndex = -1; b.setAttribute('role', 'option'); });
  liste.hidden = false;
  liste.scrollTop = 0;
  $('sorteSuche').setAttribute('aria-expanded', true);
}
function schliesseSorten() {
  $('sorteListe').hidden = true;
  $('sorteSuche').setAttribute('aria-expanded', false);
  $('sorteSuche').removeAttribute('aria-activedescendant');
}
function waehleSorte(sorte, text = sorte) {
  $('sorteSuche').value = text;
  $('sorte').value = sorte;
  $('sorte').onchange();
  $('sorteSuche').blur(); // Tastatur zu
  schliesseSorten();
}
// Getippt, aber nichts angetippt: "tomaten" ist trotzdem die Tomate
function deuteSorte() {
  const text = $('sorteSuche').value.trim();
  if (!istFrisch || !text || $('sorte').value) return;
  const sorte = Frisch.sorteZu(text);
  const auch = Frisch.suche(text).find((f) => f.auch && Angebote.glatt(f.auch) === Angebote.glatt(text));
  waehleSorte(sorte || auch?.sorte || Frisch.ANDERE, sorte || auch?.auch || text);
}
function zeigeFrisch(frisch) {
  istFrisch = !!frisch;
  $('frisch').hidden = !istFrisch;
  $('barcodeAuf').hidden = istFrisch;
  $('sorteSuche').required = istFrisch;
  schliesseSorten();
  if (istFrisch) {
    $('sorte').value = frisch.sorte || '';
    $('sorteSuche').value = offen?.name || frisch.sorte || '';
    waehle('reife', frisch.reife === 'unreif' && !Frisch.nochUnreif(frisch) ? 'reif' : frisch.reife || 'reif');
    waehle('ort', frisch.ort || 'raum');
  }
  passeFrischAn();
}
function passeFrischAn() {
  const s = $('sorte').value, reift = !s || Frisch.reiftNach(s);
  $('nameFeld').hidden = istFrisch;
  $('name').required = !istFrisch;
  if (!istFrisch) return;
  if (!reift && gewaehlt('reife') === 'unreif') waehle('reife', 'reif');
  $('unreifWahl').hidden = !reift;
  $('reifText').textContent = reift ? 'Reif' : 'Frisch';
  $('weichText').textContent = reift ? 'Sehr reif' : 'Nicht mehr ganz frisch';
  $('ortText').textContent = gewaehlt('reife') === 'unreif' ? 'Lagerung, sobald reif' : 'Lagerung';
  $('schaetzung').textContent = 'Das Datum ist eine Schätzung. Entscheide nach Aussehen und Geruch.';
}
function rechneFrisch() {
  passeFrischAn();
  if ($('tkAn').checked) return;
  const s = $('sorte').value;
  if (!s) return;
  const e = Frisch.schaetze(s, gewaehlt('reife'), gewaehlt('ort'));
  $('mhd').value = e.mhd;
  if (e.reifAb) $('schaetzung').textContent = `Reif etwa ab ${zeigeDatum(e.reifAb)}. Lass es bis dahin bei Raumtemperatur liegen. Das Datum ist eine Schätzung.`;
}
/* Tiefkühler */
function zeigeTk(tk) {
  $('tkAn').checked = !!tk;
  $('tkArt').value = tk?.art || (istFrisch ? artZurSorte() : Tk.PACKUNG);
  $('tkSeit').value = tk?.seit || Datum.heuteIso();
  $('tkSeit').max = Datum.heuteIso();
  $('tkHinweis').hidden = true;
  passeTkAn();
}
const artZurSorte = () => (Frisch.GEMUESE[$('sorte').value] ? 'Gemüse' : 'Obst');
const tkGeschaetzt = () => $('tkAn').checked && $('tkArt').value !== Tk.PACKUNG;
function passeTkAn() {
  const an = $('tkAn').checked, geschaetzt = tkGeschaetzt();
  $('tk').hidden = !an;
  $('tkSeitFeld').hidden = !geschaetzt;
  $('tkSeit').required = geschaetzt;
  $('frischWahl').hidden = an;
  $('datumAuf').hidden = geschaetzt || (istFrisch && !an);
  $('mhdText').textContent = geschaetzt ? 'Am besten verbrauchen bis' : istFrisch && !an ? 'Voraussichtlich gut bis' : 'Haltbar bis';
}
function rechneTk() {
  passeTkAn();
  if (tkGeschaetzt() && $('tkSeit').value) $('mhd').value = Tk.schaetze($('tkArt').value, $('tkSeit').value);
}
let vorTk = '';
function schalteTk() {
  $('tkHinweis').hidden = true;
  if ($('tkAn').checked) {
    vorTk = $('mhd').value;
    if (istFrisch) $('tkArt').value = artZurSorte();
    return rechneTk();
  }
  passeTkAn();
  if (offen?.tk) { // war eingefroren, wird also gerade aufgetaut
    $('mhd').value = new Date((Datum.zahl(Datum.heuteIso()) + 1) * 864e5).toISOString().slice(0, 10);
    $('tkHinweis').textContent = 'Aufgetaut: Das Datum steht auf morgen. Im Kühlschrank auftauen und bald verbrauchen.';
    $('tkHinweis').hidden = false;
  } else if (istFrisch) rechneFrisch();
  else $('mhd').value = vorTk;
}
function oeffneFormular(a, foto, neuerCode, frisch = a?.frisch, tk = a?.tk) {
  offen = a; lauf++;
  nachSpeichern = null;
  mindestNeu = null;
  $('mindestZahl').textContent = a ? Einkauf.mindest(a.name) : 0;
  code = neuerCode || a?.code || null;
  setzeAnzahl(a?.anzahl || 1);
  zeigeFrisch(frisch);
  zeigeTk(tk);
  $('namenstand').hidden = true;
  bildchen = foto || a?.foto || null;
  $('formTitel').textContent = a ? 'Artikel bearbeiten' : tk ? 'In den Tiefkühler' : frisch ? 'Obst & Gemüse' : 'Neuer Artikel';
  $('mhd').value = a?.mhd || '';
  $('name').value = a?.name || '';
  $('vorschau').hidden = !bildchen;
  if (bildchen) $('vorschau').src = bildchen; else $('vorschau').removeAttribute('src');
  $('vorschlaege').replaceChildren();
  stand('');
  $('formular').showModal();
}
$('formular').addEventListener('close', () => { lauf++; });
$('formular').querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  deuteSorte();
  const sorte = $('sorte').value;
  if (istFrisch) $('name').value = $('sorteSuche').value; // z. B. "Petersilie", geschätzt wie Kräuter
  const mhd = $('mhd').value, name = $('name').value.trim();
  if (!name) { $('name').value = ''; $('name').reportValidity(); return; }
  const gleich = offen && offen.mhd === mhd;
  let frisch = null;
  if (istFrisch) {
    const reife = $('tkAn').checked ? 'reif' : gewaehlt('reife'), alt = offen?.frisch;
    const gleicheReife = alt && alt.reife === reife && alt.sorte === sorte;
    frisch = { sorte, reife, ort: gewaehlt('ort'), reifAb: gleicheReife ? alt.reifAb : Frisch.schaetze(sorte, reife, 'raum').reifAb };
  }
  const tk = $('tkAn').checked ? { art: $('tkArt').value, seit: tkGeschaetzt() ? $('tkSeit').value : null } : null;
  const a = {
    geoeffnet: tk || frisch ? null : offen?.geoeffnet || null,
    tk, frisch, reifGemeldet: frisch?.reife === 'unreif' && !!offen?.reifGemeldet,
    id: offen?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    name, mhd, code, anzahl: stueck, foto: bildchen,
    // Was beim Speichern schon bald abläuft, sieht man gerade selbst: nicht sofort melden.
    gemeldet: gleich ? offen.gemeldet || 0 : S.stufe(mhd, vorlauf),
  };
  try { await S.sichern(a); }
  catch (f) { stand('Speichern hat nicht geklappt. Ist der Gerätespeicher voll?'); return; }
  if (code) Barcode.merke(code, name);
  $('formular').close();
  navigator.storage?.persist?.();
  if (mindestNeu !== null) await Einkauf.setzeMindest(name, mindestNeu);
  const danach = nachSpeichern;
  nachSpeichern = null;
  if (danach) await danach();
  await aktualisiere();
  melde(`${S.bezeichnung(a)} gespeichert`);
});

function ladeHerunter(inhalt, name, typ) {
  if (!inhalt) return;
  const l = el('a');
  l.href = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  l.download = name;
  document.body.append(l);
  l.click();
  l.remove();
  setTimeout(() => URL.revokeObjectURL(l.href), 60000);
}

/* ---------- Einstellungen ---------- */
async function planeHintergrund() {
  try {
    const p = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (p.state !== 'granted' || !registrierung.periodicSync) return false;
    await registrierung.periodicSync.register('mhd-pruefung', { minInterval: 12 * 3600e3 });
    return true;
  } catch { return false; }
}
async function zeigeMeldeStand(text) {
  const gibts = 'Notification' in window && registrierung, darf = gibts && Notification.permission;
  const push = Sync.verbunden() && await S.wert('push'), zuletzt = push && await S.wert('pushZuletzt');
  const fertig = darf === 'granted' && (push || !Sync.verbunden() || !Push.moeglich());
  $('erlauben').hidden = !gibts || darf === 'denied' || fertig;
  if (darf === 'granted') await planeHintergrund();
  $('meldeStand').textContent = text
    || (!gibts ? 'Auf dem iPhone gehen Erinnerungen erst, wenn du die App zum Home-Bildschirm hinzufügst und dort öffnest.'
    : darf === 'denied' ? 'Blockiert. Erlaube Mitteilungen für den MHD-Scanner in den Einstellungen deines Handys.'
    : !fertig ? 'Noch aus.'
    : !push ? 'An, aber nur wenn du die App öffnest. Verbinde unten GitHub, dann kommen sie auch bei geschlossener App.'
    : zuletzt ? `An. Zuletzt geprüft am ${new Date(zuletzt).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} Uhr.`
    : 'Dieses Handy ist angemeldet. Jetzt fehlt noch die Datei erinnern.yml in deinem Daten-Repository, siehe README.');
  // Schlüssel schon holen: Beim Tippen auf „Einschalten“ darf auf dem iPhone keine Wartezeit entstehen.
  if (gibts && !fertig && darf !== 'denied' && Sync.verbunden()) Push.vorbereite().catch(console.error);
}
$('erlauben').onclick = async () => {
  let text;
  try { await Push.schalteEin(); }
  catch (f) { console.error(f); text = 'Das Einschalten hat nicht geklappt: ' + f.message; }
  await zeigeMeldeStand(text);
};
$('einstellungenAuf').onclick = () => { $('vorlauf').value = vorlauf; $('einstellungen').showModal(); Push.pflege().then(() => zeigeMeldeStand()); zeigeMeldeStand(); };
$('vorlauf').onchange = async () => {
  const n = Math.round(Number($('vorlauf').value));
  vorlauf = Number.isFinite(n) ? Math.min(60, Math.max(0, n)) : 3;
  $('vorlauf').value = vorlauf;
  await S.setzeWert('vorlauf', vorlauf);
  await aktualisiere();
  Push.pflege();
};
$('sichern').onclick = async () => ladeHerunter(JSON.stringify({ artikel, einkauf: Einkauf.liste(), mindest: Einkauf.alleMindest(), namen: await S.alleNamen() }), 'mhd-sicherung.json', 'application/json');
function pruefeTk(t) {
  if (!t) return null;
  return Tk.ARTEN[t.art] && /^\d{4}-\d\d-\d\d$/.test(t.seit) ? { art: t.art, seit: t.seit } : { art: Tk.PACKUNG, seit: null };
}
function pruefeFrisch(f) {
  if (!f || typeof f.sorte !== 'string' || !['unreif', 'reif', 'weich'].includes(f.reife)) return null;
  const reifAb = /^\d{4}-\d\d-\d\d$/.test(f.reifAb) ? f.reifAb : null;
  return { sorte: f.sorte, reife: f.reife === 'unreif' && !reifAb ? 'reif' : f.reife, ort: f.ort === 'kuehl' ? 'kuehl' : 'raum', reifAb };
}
// Gilt für Sicherungen und für Daten von GitHub
function pruefeArtikel(a) {
  if (!a || typeof a.id !== 'string' || typeof a.name !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(a.mhd)) return null;
  return {
    id: a.id, name: a.name.slice(0, 80), anzahl: Math.min(99, Math.max(1, Math.round(Number(a.anzahl)) || 1)), mhd: a.mhd,
    code: /^\d{8,14}$/.test(a.code) ? a.code : null,
    frisch: pruefeFrisch(a.frisch), tk: pruefeTk(a.tk),
    geoeffnet: /^\d{4}-\d\d-\d\d$/.test(a.geoeffnet?.am) ? { am: a.geoeffnet.am, geschaetzt: !!a.geoeffnet.geschaetzt } : null,
    gemeldet: Number(a.gemeldet) || 0, reifGemeldet: !!a.reifGemeldet,
    foto: /^data:image\/jpeg;base64,/.test(a.foto) ? a.foto : null,
  };
}
$('laden').onchange = async (e) => {
  const datei = e.target.files[0];
  e.target.value = '';
  if (!datei) return;
  let text;
  try {
    const inhalt = JSON.parse(await datei.text());
    await Einkauf.ersetze(inhalt.einkauf, inhalt.mindest);
    const gut = (Array.isArray(inhalt) ? inhalt : inhalt.artikel).map(pruefeArtikel).filter(Boolean);
    for (const a of gut) await S.sichern(a);
    for (const [c, n] of Object.entries(inhalt.namen || {})) if (/^\d{8,14}$/.test(c) && typeof n === 'string') await Barcode.merke(c, n.slice(0, 80));
    text = `${gut.length} Artikel geladen`;
  } catch { text = 'Das ist keine gültige Sicherung.'; }
  $('einstellungen').close();
  await aktualisiere();
  melde(text);
};

$('fotoAuf').onclick = () => oeffneKamera('barcode', false);
$('barcodeAuf').onclick = () => oeffneKamera('barcode', true);
$('datumAuf').onclick = () => oeffneKamera('datum', true);
$('ohneBarcode').onclick = () => { code = null; Stapel.neuesProdukt(null); setzeModus('datum'); if (strom) sucheDatum(strom); };
$('spaeter').onclick = () => naechstes(bisher, ausschnittAusVideo(), false);
$('ergebnis').onclick = weiterScannen; // wer schneller ist, tippt einfach
$('scanNochmal').onclick = datumNochmal;
$('scanAuf').onclick = () => oeffneKamera('barcode', false);
$('licht').onclick = async () => {
  const an = $('licht').getAttribute('aria-pressed') !== 'true';
  try { await strom.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: an }] }); $('licht').setAttribute('aria-pressed', an); } catch (f) { console.error(f); }
};
$('vonHand').onclick = () => oeffneFormular(null);
fuelleSorten();
{
  const gekauft = el('option', '', 'Gekauft, mit MHD auf der Packung');
  gekauft.value = Tk.PACKUNG;
  const g = el('optgroup');
  g.label = 'Selbst eingefroren';
  g.append(...Object.keys(Tk.ARTEN).map((n) => el('option', '', n)));
  $('tkArt').replaceChildren(gekauft, g);
}
$('tkAuf').onclick = () => oeffneFormular(null, null, null, null, { art: Tk.PACKUNG });
$('tkAn').onchange = schalteTk;
$('tkArt').onchange = $('tkSeit').onchange = rechneTk;
$('obstAuf').onclick = () => oeffneFormular(null, null, null, {});
$('sorteSuche').oninput = () => { $('sorte').value = ''; $('mhd').value = ''; passeFrischAn(); zeigeSorten(); };
$('sorteSuche').onfocus = () => { if (!$('sorte').value) zeigeSorten(); else $('sorteSuche').select(); };
$('sorteSuche').onkeydown = (e) => {
  const alle = [...$('sorteListe').children];
  if ($('sorteListe').hidden || !alle.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    vorne = (vorne + (e.key === 'ArrowDown' ? 1 : vorne < 0 ? 0 : -1) + alle.length) % alle.length;
    alle.forEach((b, i) => b.setAttribute('aria-selected', i === vorne));
    alle[vorne].scrollIntoView({ block: 'nearest' });
    $('sorteSuche').setAttribute('aria-activedescendant', alle[vorne].id);
  } else if (e.key === 'Enter') { e.preventDefault(); alle[Math.max(0, vorne)].click(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); schliesseSorten(); }
};
// Erst nach dem Tippen auf einen Vorschlag schließen
$('sorteFeld').addEventListener('focusout', () => setTimeout(() => { if (!$('sorteFeld').contains(document.activeElement)) { deuteSorte(); schliesseSorten(); } }, 150));
$('sorteListe').onmousedown = (e) => e.preventDefault();
$('sorte').onchange = () => { if ($('sorte').value) waehle('ort', Frisch.standardOrt($('sorte').value)); $('name').value = ''; rechneFrisch(); if ($('tkAn').checked) { $('tkArt').value = artZurSorte(); rechneTk(); } };
$('frisch').querySelectorAll('input').forEach((i) => { i.onchange = rechneFrisch; });
$('filter').onclick = (e) => { if (e.target.dataset.filter) { filter = e.target.dataset.filter; zeichne(); } };
$('suche').oninput = zeichne;
$('oeffnenArt').append(...Offen.ARTEN.map((n) => el('option', '', n)));
$('oeffnenArt').onchange = zeigeOeffnen;
$('oeffnenZu').onclick = () => $('oeffnen').close();
$('oeffnenJa').onclick = bestaetigeOeffnen;
const aendereMindest = (d) => {
  mindestNeu = Math.min(99, Math.max(0, Number($('mindestZahl').textContent) + d));
  $('mindestZahl').textContent = mindestNeu;
};
$('mindestWeniger').onclick = () => aendereMindest(-1);
$('mindestMehr').onclick = () => aendereMindest(1);
// Abgehaktes vom Einkaufszettel: Formular vorausfüllen, nach dem Speichern vom Zettel nehmen.
function raeumeEin(posten, danach) {
  const sorte = Frisch.sorteZu(posten.name);
  oeffneFormular(null, null, null, sorte ? { sorte, ort: Frisch.standardOrt(sorte) } : null);
  if (sorte) rechneFrisch(); else $('name').value = posten.name;
  setzeAnzahl(posten.anzahl);
  nachSpeichern = danach;
}
$('weniger').onclick = () => setzeAnzahl(stueck - 1);
$('mehr').onclick = () => setzeAnzahl(stueck + 1);
$('loeschen').onclick = () => { entferne(aktiv); };
$('nochmal').onclick = () => {
  const { name, code: c, frisch, tk } = aktiv;
  oeffneFormular(null, null, c, frisch && { sorte: frisch.sorte, ort: frisch.ort }, tk && { art: tk.art });
  if (frisch) $('sorteSuche').value = name;
  if (frisch) rechneFrisch();
  rechneTk();
  $('name').value = name;
};
$('aktWeg').onclick = () => verbraucht(aktiv);
$('aktAuf').onclick = () => frageOeffnen(aktiv);
$('aktReif').onclick = () => istReif(aktiv);
$('aktEis').onclick = () => wechsleTk(aktiv);
$('aktStift').onclick = () => oeffneFormular(aktiv);
$('neuAuf').onclick = () => $('neu').showModal();
// Menüs schließen sich nach jeder Wahl; ein Tipp neben ein Blatt schließt es auch.
for (const id of ['neu', 'aktionen']) $(id).addEventListener('click', (e) => { if (e.target.closest('button')) $(id).close(); }, true);
for (const id of ['neu', 'aktionen', 'oeffnen', 'einstellungen']) $(id).addEventListener('click', (e) => {
  const k = $(id).getBoundingClientRect();
  if (e.target === $(id) && (e.clientY < k.top || e.clientY > k.bottom || e.clientX < k.left || e.clientX > k.right)) $(id).close();
});
$('ausloeser').onclick = knipse;
$('kameraZu').onclick = () => $('kamera').close();
$('formZu').onclick = () => $('formular').close();
$('einZu').onclick = () => $('einstellungen').close();
$('datei').onchange = (e) => { const d = e.target.files[0]; e.target.value = ''; if (d) ausDatei(d); };
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') aktualisiere();
  else if ($('kamera').open) $('kamera').close();
});

addEventListener('DOMContentLoaded', async () => {
  vorlauf = await S.wert('vorlauf', 3);
  await zeichne();
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js');
      registrierung = await navigator.serviceWorker.ready;
      if ('Notification' in window && Notification.permission === 'granted') planeHintergrund();
      await aktualisiere();
    } catch (f) { console.error(f); }
  }
});
