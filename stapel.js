// Viele Produkte hintereinander scannen und erst danach gesammelt prüfen.
(function () {
  let liste = [], aktuell = null, gesperrt = null, ungesehen = 0, ton = null, speichert = Promise.resolve();
  const merke = () => { speichert = speichert.then(() => S.setzeWert('stapel', liste)).catch(console.error); return speichert; };
  const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Kurzer Ton als Bestätigung: man muss nicht auf den Bildschirm sehen. Fürs iPhone, das nicht vibrieren kann.
  function bereiteTon() {
    try { ton ||= new AudioContext(); ton.resume(); } catch { /* dann eben leise */ }
  }
  function piep(hoehen) {
    navigator.vibrate?.(hoehen.length > 1 ? [60, 60, 60] : 60);
    if (!ton || ton.state !== 'running') return;
    hoehen.forEach((hz, i) => {
      const o = ton.createOscillator(), g = ton.createGain(), t = ton.currentTime + i * 0.12;
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g).connect(ton.destination);
      o.start(t);
      o.stop(t + 0.12);
    });
  }

  /* ---------- Scannen ---------- */
  function beginne() { bereiteTon(); aktuell = null; gesperrt = null; zeigeLeiste(); }
  // Liegt das eben gescannte Produkt noch im Bild, zählt sein Barcode nicht gleich noch einmal.
  function darf(code) {
    if (!gesperrt) return true;
    if (code === gesperrt) { ungesehen = 0; return false; }
    if (code || ++ungesehen >= 6) gesperrt = null;
    return true;
  }
  function neuesProdukt(code) {
    aktuell = { id: neueId(), code, name: '', mhd: '', anzahl: 1, tk: false, foto: null, sicher: false, andere: [] };
    if (code) { piep([880]); sucheName(aktuell); }
  }
  async function sucheName(p) {
    try {
      const n = await Barcode.name(p.code);
      if (n && !p.name) p.name = n;
      p.unbekannt = !n;
    } catch { p.unbekannt = false; } // kein Netz: beim Prüfen noch einmal versuchen
    if (liste.includes(p)) { await merke(); zeigeLeiste(); trageNamenEin(p); }
  }
  // fund = { datum, ohneJahr, anderes } oder null, wenn das Datum erst später eingetragen wird
  function fertig(fund, andere, bild, sicher) {
    const p = aktuell || { id: neueId(), code: null, name: '', anzahl: 1, tk: false };
    aktuell = null;
    p.mhd = fund?.datum || '';
    p.sicher = !!fund && sicher && !fund.anderes;
    p.ohneJahr = !!fund?.ohneJahr;
    p.andere = [...new Set([fund?.anderes, ...andere.map((x) => x.datum)])].filter((d) => d && d !== p.mhd).slice(0, 3);
    p.foto = bild ? Ocr.skaliere(bild, 560).toDataURL('image/jpeg', 0.75) : null;
    const gleiches = p.code && p.mhd && liste.find((x) => x.code === p.code && x.mhd === p.mhd);
    if (gleiches) { // dasselbe Produkt mit demselben Datum: nur die Stückzahl erhöhen
      gleiches.anzahl = Math.min(99, gleiches.anzahl + 1);
      gleiches.zusammen = true;
      liste = [...liste.filter((x) => x !== gleiches), gleiches];
    } else liste.push(p);
    gesperrt = p.code;
    ungesehen = 0;
    piep(fund ? [880, 1320] : [440]);
    merke();
    zeigeLeiste();
  }
  // Letztes Datum verwerfen und noch einmal lesen
  function zurueck() {
    const p = liste.at(-1);
    if (!p) return;
    if (p.zusammen) { p.anzahl--; p.zusammen = false; } else liste.pop();
    aktuell = { id: neueId(), code: p.code, name: p.name, unbekannt: p.unbekannt, mhd: '', anzahl: 1, tk: p.tk, foto: null, sicher: false, andere: [] };
    merke();
    zeigeLeiste();
    return aktuell.code;
  }
  function zeigeLeiste() {
    const p = liste.at(-1), n = liste.reduce((s, x) => s + x.anzahl, 0);
    $('kameraZu').classList.toggle('voll', n > 0);
    $('kameraZu').textContent = n ? `Fertig (${n})` : 'Abbrechen';
    $('stapelHinweis').hidden = !n;
    $('stapelHinweis').textContent = n === 1 ? '1 gescanntes Produkt prüfen' : `${n} gescannte Produkte prüfen`;
    $('scanLetzter').hidden = !p;
    if (!p) return;
    $('scanName').textContent = (p.anzahl > 1 ? p.anzahl + ' × ' : '') + (p.name || (p.unbekannt ? 'Name fehlt noch' : p.code ? 'Name wird gesucht …' : 'Ohne Barcode'));
    $('scanDatum').textContent = p.mhd ? 'Haltbar bis ' + zeigeDatum(p.mhd) : 'Datum fehlt noch';
    $('blitzName').textContent = $('scanName').textContent;
    $('blitzDatum').textContent = !p.mhd ? 'Datum trägst du am Ende ein' : $('scanDatum').textContent + (p.sicher ? '' : ', am Ende bitte prüfen');
  }
  // Kamera zu: Angefangenes nicht verlieren, dann prüfen
  function kameraZu() {
    if (aktuell?.code) fertig(null, [], null, false);
    aktuell = null;
    zeigeLeiste();
    if (liste.length) pruefe();
  }

  /* ---------- Prüfen ---------- */
  const fehlt = (p) => !p.name.trim() || !p.mhd;
  function pruefe() {
    // Was Aufmerksamkeit braucht, steht oben
    const rang = (p) => (fehlt(p) ? 0 : p.sicher && !p.ohneJahr ? 2 : 1);
    liste = [...liste].sort((a, b) => rang(a) - rang(b));
    $('pruefListe').replaceChildren(...liste.map(karte));
    zeigeStand();
    if (!$('pruefen').open) $('pruefen').showModal();
    $('pruefen').scrollTop = 0;
    liste.filter((p) => p.code && !p.name && !p.unbekannt).forEach(sucheName);
  }
  function zeigeStand() {
    const offen = liste.filter(fehlt).length, n = liste.length;
    $('pruefStand').textContent = offen ? `Bei ${offen} von ${n} fehlt noch etwas.` : 'Vergleiche jedes Datum mit dem Foto und stell die Menge ein.';
    $('pruefJa').textContent = n === 1 ? 'Speichern' : `Alle ${n} speichern`;
  }
  function hinweis(p) {
    if (!p.mhd) return 'Datum nicht erkannt. Trag es nach dem Foto ein.';
    if (p.ohneJahr && p.andere.length && p.mhd < Datum.heuteIso()) return 'Ohne Jahr aufgedruckt, wohl schon abgelaufen. Stimmt das Jahr?';
    if (p.ohneJahr) return `Ohne Jahr aufgedruckt, ergänzt wurde ${p.mhd.slice(0, 4)}.`;
    return p.sicher ? '' : 'Datum unsicher, bitte genau vergleichen.';
  }
  function karte(p) {
    const k = el('li', 'karte');
    k.dataset.id = p.id;
    const nameFeld = el('input'), datum = el('input'), tipp = el('p', 'tipp'), wahl = el('div', 'knoepfe');
    nameFeld.value = p.name;
    nameFeld.maxLength = 80;
    nameFeld.setAttribute('list', 'namen');
    nameFeld.placeholder = p.unbekannt ? 'Unbekannter Barcode: Name?' : 'Artikel';
    nameFeld.setAttribute('aria-label', 'Artikel');
    datum.type = 'date';
    datum.value = p.mhd;
    datum.setAttribute('aria-label', 'Haltbar bis');
    const zeige = () => {
      k.classList.toggle('offen', fehlt(p));
      tipp.textContent = hinweis(p);
      tipp.hidden = !tipp.textContent;
      zeigeStand();
    };
    const geaendert = () => { p.sicher = true; p.ohneJahr = false; wahl.remove(); zeige(); merke(); };
    nameFeld.oninput = () => { p.name = nameFeld.value; zeige(); merke(); };
    datum.onchange = () => { p.mhd = datum.value; geaendert(); };
    for (const d of p.andere || []) {
      const b = el('button', '', zeigeDatum(d));
      b.onclick = () => { p.mhd = datum.value = d; geaendert(); };
      wahl.append(b);
    }
    if (p.foto) { const i = el('img'); i.src = p.foto; i.alt = 'Foto des Datums'; k.append(i); }
    const reihe = el('div', 'reihe'), zahl = el('output', '', p.anzahl);
    const knopf = (t, titel, fn) => { const b = el('button', '', t); b.setAttribute('aria-label', titel); b.onclick = fn; return b; };
    const aendere = (d) => () => { p.anzahl = Math.min(99, Math.max(1, p.anzahl + d)); zahl.textContent = p.anzahl; merke(); };
    const eis = el('label', 'haken'), box = el('input');
    box.type = 'checkbox';
    box.checked = p.tk;
    box.onchange = () => { p.tk = box.checked; merke(); };
    eis.append(box, 'Tiefkühler');
    const weg = knopf('', 'Nicht übernehmen', () => {
      liste = liste.filter((x) => x !== p);
      k.remove();
      merke();
      zeigeStand();
      zeigeLeiste();
      if (!liste.length) $('pruefen').close();
    });
    weg.className = 'weg';
    weg.append(symbol('weg'));
    const menge = el('div', 'anzahl');
    menge.append(el('span', '', 'Menge'), knopf('−', 'Eins weniger', aendere(-1)), zahl, knopf('+', 'Eins mehr', aendere(1)));
    reihe.append(eis, weg);
    k.append(nameFeld, datum, tipp);
    if (wahl.children.length) k.append(wahl);
    k.append(menge, reihe);
    zeige();
    return k;
  }
  // Name kam erst an, als die Prüfliste schon offen war
  function trageNamenEin(p) {
    const f = document.querySelector(`.karte[data-id="${p.id}"] input[list]`);
    if (f && !f.value && p.name) { f.value = p.name; f.oninput(); }
    else if (f && p.unbekannt) f.placeholder = 'Unbekannter Barcode: Name?';
  }
  async function speichere() {
    const erster = liste.find(fehlt);
    if (erster) {
      const k = document.querySelector(`.karte[data-id="${erster.id}"]`);
      k.scrollIntoView({ block: 'center' });
      k.querySelector(erster.name.trim() ? 'input[type=date]' : 'input').focus();
      $('pruefStand').textContent = erster.name.trim() ? 'Hier fehlt noch das Datum.' : 'Hier fehlt noch der Name.';
      return;
    }
    $('pruefJa').disabled = true;
    const neu = liste.map((p) => ({
      id: p.id, name: p.name.trim(), mhd: p.mhd, code: p.code, anzahl: p.anzahl, foto: p.foto,
      tk: p.tk ? { art: Tk.PACKUNG, seit: null } : null, frisch: null, geoeffnet: null, reifGemeldet: false, gemeldet: S.stufe(p.mhd, vorlauf),
    }));
    try {
      for (const a of neu) {
        await S.sichern(a);
        if (a.code) await Barcode.merke(a.code, a.name);
      }
    } catch (f) {
      console.error(f);
      $('pruefStand').textContent = 'Speichern hat nicht geklappt. Ist der Gerätespeicher voll?';
      return;
    } finally { $('pruefJa').disabled = false; }
    liste = [];
    await merke();
    $('pruefen').close();
    navigator.storage?.persist?.();
    zeigeLeiste();
    await aktualisiere();
    melde(neu.length === 1 ? `${S.bezeichnung(neu[0])} gespeichert` : `${neu.length} Artikel gespeichert`);
  }

  $('stapelHinweis').onclick = pruefe;
  $('pruefJa').onclick = speichere;
  $('pruefWeiter').onclick = () => { $('pruefen').close(); oeffneKamera('barcode', false); };
  $('pruefZu').onclick = () => $('pruefen').close();

  window.Stapel = { beginne, darf, neuesProdukt, fertig, zurueck, kameraZu, liste: () => liste };
  // Wurde die App mittendrin geschlossen, ist noch alles da.
  (async () => { liste = [...await S.wert('stapel', []), ...liste]; zeigeLeiste(); })();
})();
