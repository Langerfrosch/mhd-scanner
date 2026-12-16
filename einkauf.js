// Einkaufsliste. Nutzt die Hilfsfunktionen aus app.js.
(function () {
  // Offizielle Angebotsseiten der REWE-Märkte in Buxtehude
  const MAERKTE = {
    541821: { name: 'REWE Center, Konrad-Adenauer-Allee 3', kurz: 'Center', url: 'https://www.rewe.de/angebote/buxtehude/541821/rewe-center-konrad-adenauer-allee-3/' },
    561159: { name: 'REWE, Eckdahl 96-98', kurz: 'Eckdahl', url: 'https://www.rewe.de/angebote/buxtehude/561159/rewe-markt-eckdahl-96-98/' },
    540610: { name: 'REWE, Westmoor 2 D', kurz: 'Westmoor', url: 'https://www.rewe.de/angebote/buxtehude/540610/rewe-westmoor-2-d/' },
  };
  let liste = [], daten = null, mindest = {};
  // "Bananen" auf dem Zettel und "Banane" im Vorrat sind dasselbe
  const schluessel = (n) => (Frisch.sorteZu(n) || n).trim().toLowerCase();
  const offener = (n) => liste.find((e) => !e.fertig && schluessel(e.name) === schluessel(n));
  const kurz = (iso) => iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.';
  // Leere Auswahl heißt: alle Märkte
  const gewaehlte = () => (MAERKTE[$('markt').value] ? [$('markt').value] : Object.keys(MAERKTE));
  const aktuelle = () => gewaehlte().filter((id) => daten?.maerkte?.[id]?.bis >= Datum.heuteIso());
  // Gleiches Angebot in mehreren Märkten nur einmal zeigen, mit allen Märkten dahinter
  function gueltige() {
    const ids = aktuelle(), alle = new Map();
    for (const id of ids) for (const a of daten.maerkte[id].angebote) {
      const k = `${a.name}|${a.preis}`;
      if (alle.has(k)) alle.get(k).maerkte.push(id); else alle.set(k, { ...a, maerkte: [id] });
    }
    return [...alle.values()];
  }
  const wo = (a) => (gewaehlte().length === 1 ? ''
    : a.maerkte.length === Object.keys(MAERKTE).length ? 'in allen 3 Märkten' : 'nur ' + a.maerkte.map((id) => MAERKTE[id].kurz).join(' und '));
  const sichern = () => S.setzeWert('einkauf', liste);
  const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  async function dazu(name) {
    name = name.trim().slice(0, 80);
    if (!name) return;
    const da = offener(name);
    if (da) { da.anzahl = Math.min(99, da.anzahl + 1); da.auto = false; }
    else liste.push({ id: neueId(), name, anzahl: 1, fertig: false });
    await sichern();
    zeichneEinkauf();
  }
  /* Mindestbestand: { schluessel: { name, min, ruhe } }
     ruhe = Bestand, bei dem du den Vorschlag von der Liste genommen hast. Erst wenn sich der Bestand ändert, kommt er wieder. */
  const bestand = (k) => artikel.filter((a) => schluessel(a.name) === k && Datum.tageBis(a.mhd) >= 0).reduce((n, a) => n + (a.anzahl || 1), 0);
  async function pruefe() {
    await bereit;
    for (const [k, m] of Object.entries(mindest)) {
      const da = bestand(k), fehlt = m.min - da, posten = offener(m.name);
      if (m.ruhe != null && m.ruhe !== da) m.ruhe = null;
      if (liste.some((e) => e.fertig && schluessel(e.name) === k)) continue; // gekauft, nur noch nicht eingeräumt
      if (fehlt > 0 && m.ruhe == null) {
        if (!posten) liste.push({ id: 'auto-' + k, name: m.name, anzahl: fehlt, fertig: false, auto: true });
        else if (posten.auto) posten.anzahl = fehlt;
        else posten.anzahl = Math.max(posten.anzahl, fehlt);
      } else if (posten?.auto) liste = liste.filter((e) => e !== posten);
    }
    await sichern();
    await S.setzeWert('mindest', mindest);
    zeichneEinkauf();
    zeichneMindest();
  }
  async function setzeMindest(name, min) {
    const k = schluessel(name), posten = offener(name);
    if (!k) return;
    if (min > 0) mindest[k] = { name: name.trim().slice(0, 80), min: Math.min(99, min), ruhe: null };
    else {
      delete mindest[k];
      if (posten?.auto) liste = liste.filter((e) => e !== posten);
    }
    await pruefe();
  }
  const merkeRuhe = (e) => { const m = mindest[schluessel(e.name)]; if (m) m.ruhe = bestand(schluessel(e.name)); S.setzeWert('mindest', mindest); };
  function zeichneMindest() {
    const ul = el('ul');
    ul.append(...Object.values(mindest).sort((a, b) => a.name.localeCompare(b.name, 'de')).map((m) => {
      const li = el('li', 'posten'), t = el('span', '', m.name);
      t.append(el('small', 'imVorrat', `${bestand(schluessel(m.name))} im Vorrat`));
      const k = (text, titel, d) => { const b = el('button', '', text); b.setAttribute('aria-label', titel); b.onclick = () => setzeMindest(m.name, m.min + d); return b; };
      li.append(t, k(m.min > 1 ? '−' : '✕', `${m.name}: Mindestbestand senken`, -1), el('output', '', m.min), k('+', `${m.name}: Mindestbestand erhöhen`, 1));
      return li;
    }));
    $('mindestListe').replaceChildren(...(ul.children.length ? [ul] : []));
  }
  function knopf(text, titel, fn, aus) {
    const b = el('button', '', text);
    b.setAttribute('aria-label', titel);
    b.disabled = !!aus;
    b.onclick = async () => { fn(); await sichern(); zeichneEinkauf(); };
    return b;
  }
  function zeichneEinkauf() {
    const offeneZahl = liste.filter((e) => !e.fertig).length;
    $('einkaufZahl').textContent = offeneZahl;
    $('einkaufZahl').hidden = !offeneZahl;
    const ul = el('ul'), angebote = gueltige();
    ul.append(...[...liste].sort((a, b) => a.fertig - b.fertig).map((e) => {
      const li = el('li', 'posten' + (e.fertig ? ' fertig' : '')), l = el('label'), c = el('input');
      c.type = 'checkbox';
      c.checked = e.fertig;
      c.onchange = async () => { e.fertig = c.checked; await sichern(); zeichneEinkauf(); };
      const text = el('div'), treffer = e.fertig ? [] : Angebote.passende(e.name, angebote);
      text.append(el('span', '', e.name), ...treffer.slice(0, 2).map((a) => el('small', 'imAngebot', [`${a.name}: ${Angebote.preisText(a)}`, wo(a)].filter(Boolean).join(', '))));
      if (treffer.length > 2) text.append(el('small', 'imAngebot', `und ${treffer.length - 2} weitere`));
      l.append(c, text);
      if (e.fertig) {
        const ein = el('button', 'ein', 'In den Vorrat');
        ein.setAttribute('aria-label', e.name + ' in den Vorrat');
        ein.onclick = () => raeumeEin(e, async () => { liste = liste.filter((x) => x.id !== e.id); await sichern(); zeichneEinkauf(); });
        li.append(l, ein);
        return li;
      }
      li.append(l,
        knopf(e.anzahl > 1 ? '−' : '✕', e.anzahl > 1 ? `${e.name}: eins weniger` : `${e.name} von der Liste nehmen`,
          () => { merkeRuhe(e); e.auto = false; if (e.anzahl > 1) e.anzahl--; else liste = liste.filter((x) => x !== e); }),
        el('output', '', e.anzahl),
        knopf('+', `${e.name}: eins mehr`, () => { e.auto = false; e.anzahl++; }, e.anzahl >= 99));
      return li;
    }));
    $('einkaufListe').replaceChildren(liste.length ? ul : el('p', 'leerKurz', 'Deine Einkaufsliste ist leer.'));
    $('fertigeWeg').hidden = !liste.some((e) => e.fertig);
  }
  function zeige(was) {
    const einkauf = was === 'einkauf';
    $('vorrat').hidden = einkauf;
    $('einkauf').hidden = !einkauf;
    zeigeLage();
    $('reiterVorrat').setAttribute('aria-pressed', !einkauf);
    $('reiterEinkauf').setAttribute('aria-pressed', einkauf);
    $('meldung').hidden = true;
    scrollTo(0, 0);
  }
  function zeichneAngebote() {
    const ids = aktuelle(), angebote = gueltige(), fehlt = gewaehlte().filter((id) => !ids.includes(id));
    const da = gewaehlte().map((id) => daten?.maerkte?.[id]).filter(Boolean);
    const bis = ids.map((id) => daten.maerkte[id].bis).sort()[0];
    $('angebotStand').textContent = !da.length ? 'Noch keine Angebote abgerufen. Wie du den wöchentlichen Abruf einschaltest, steht in der README.'
      : !ids.length ? `Die letzten Angebote galten bis ${kurz(da.map((m) => m.bis).sort().pop())} Neue sind noch nicht abgerufen.`
      : `${angebote.length} Angebote${ids.length > 1 ? ` aus ${ids.length} Märkten` : ''}, gültig bis ${kurz(bis)}`
        + (fehlt.length ? ` Nicht aktuell: ${fehlt.map((id) => MAERKTE[id].kurz).join(', ')}.` : '');
    $('alleAngebote').hidden = !angebote.length;
    sucheAngebote();
    zeichneEinkauf();
  }
  function sucheAngebote() {
    const q = $('angebotSuche').value.trim().toLowerCase();
    const l = gueltige().filter((a) => !q || `${a.name} ${a.text}`.toLowerCase().includes(q));
    $('angebotListe').replaceChildren(...l.map((a) => {
      const li = el('li', 'angebot'), d = el('div'), b = el('button', '', '+');
      d.append(a.name, el('b', '', Angebote.preisText(a)), el('small', '', [wo(a), a.text].filter(Boolean).join(' · ')));
      b.setAttribute('aria-label', a.name + ' auf die Einkaufsliste');
      b.onclick = async () => { await dazu(a.name); melde(`${a.name} steht auf der Liste`); };
      li.append(d, b);
      return li;
    }));
  }
  async function holeAngebote() {
    const neu = await Angebote.lade();
    if (neu) { daten = neu; await S.setzeWert('angebote', neu); zeichneAngebote(); }
  }
  function setzeMarkt(id) {
    $('markt').value = MAERKTE[id] ? id : '';
    $('angebote').replaceChildren(...gewaehlte().map((m) => {
      const l = el('a', 'knopf', gewaehlte().length > 1 ? MAERKTE[m].kurz : 'Öffnen');
      l.href = MAERKTE[m].url;
      l.target = '_blank';
      l.rel = 'noopener noreferrer';
      return l;
    }));
  }

  $('reiterVorrat').onclick = () => zeige('vorrat');
  $('reiterEinkauf').onclick = () => { zeige('einkauf'); holeAngebote(); };
  $('einkaufForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = $('einkaufName').value;
    $('einkaufName').value = '';
    await dazu(n);
    $('einkaufName').focus();
  });
  $('mindestForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = $('mindestName').value;
    $('mindestName').value = '';
    await setzeMindest(n, (mindest[schluessel(n)]?.min || 0) + 1);
  });
  $('fertigeWeg').onclick = async () => {
    const vorher = liste;
    liste.filter((e) => e.fertig).forEach(merkeRuhe);
    liste = liste.filter((e) => !e.fertig);
    await sichern();
    zeichneEinkauf();
    melde('Erledigtes entfernt', async () => { liste = vorher; await sichern(); zeichneEinkauf(); });
  };
  const leer = el('option', '', 'Alle 3 Märkte');
  leer.value = '';
  $('markt').append(leer, ...Object.entries(MAERKTE).map(([id, m]) => { const o = el('option', '', m.name); o.value = id; return o; }));
  $('markt').onchange = () => { setzeMarkt($('markt').value); S.setzeWert('markt', $('markt').value); zeichneAngebote(); };
  $('angebotSuche').oninput = sucheAngebote;

  const pruefePosten = (e) => (e && typeof e.id === 'string' && typeof e.name === 'string'
    ? { id: e.id, name: e.name.slice(0, 80), anzahl: Math.min(99, Math.max(1, Math.round(Number(e.anzahl)) || 1)), fertig: !!e.fertig, auto: !!e.auto } : null);
  function pruefeMindestwert(m) {
    const min = Math.round(Number(m?.min));
    if (typeof m?.name !== 'string' || !m.name.trim() || !(min > 0)) return null;
    return { schluessel: schluessel(m.name), wert: { name: m.name.slice(0, 80), min: Math.min(99, min), ruhe: Number.isInteger(m.ruhe) ? m.ruhe : null } };
  }
  window.Einkauf = {
    pruefePosten, pruefeMindestwert,
    stand: () => ({ liste, mindest }),
    // Änderungen von GitHub: { schlüssel: neuer Wert oder undefined = gelöscht }
    async uebernimm(posten, werte) {
      for (const [id, p] of Object.entries(posten)) {
        const i = liste.findIndex((e) => e.id === id);
        if (!p) liste = liste.filter((e) => e.id !== id);
        else if (i >= 0) liste[i] = { ...p };
        else liste.push({ ...p });
      }
      for (const [k, m] of Object.entries(werte)) if (m) mindest[k] = { ...m }; else delete mindest[k];
      await S.setzeWert('einkauf', liste, true);
      await S.setzeWert('mindest', mindest, true);
      zeichneEinkauf();
      zeichneMindest();
    },
    dazu,
    pruefe, setzeMindest,
    mindest: (n) => mindest[schluessel(n)]?.min || 0,
    alleMindest: () => Object.values(mindest).map(({ name, min }) => ({ name, min })),
    steht: (n) => !!offener(n),
    liste: () => liste,
    async ersetze(neu, neuMindest) {
      if (Array.isArray(neuMindest)) for (const m of neuMindest) { const g = pruefeMindestwert(m); if (g) mindest[g.schluessel] = { ...g.wert, ruhe: null }; }
      await S.setzeWert('mindest', mindest);
      if (!Array.isArray(neu)) return;
      const ids = new Set(liste.map((e) => e.id));
      liste.push(...neu.map(pruefePosten).filter((e) => e && !ids.has(e.id)));
      await sichern();
      zeichneEinkauf();
    },
  };
  const bereit = (async () => {
    liste = await S.wert('einkauf', []);
    mindest = await S.wert('mindest', {});
    setzeMarkt(await S.wert('markt', ''));
    daten = await S.wert('angebote', null); // letzter Stand, falls gerade kein Netz da ist
    zeichneAngebote();
    holeAngebote();
  })();
  window.Einkauf.bereit = bereit;
})();
