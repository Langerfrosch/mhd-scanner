// Speichert den Vorrat in einem privaten GitHub-Repository (Datei vorrat.json) und gleicht mehrere Geräte ab.
// Die App arbeitet weiter mit dem Speicher auf dem Gerät, deshalb geht sie auch ohne Internet.
(function () {
  const DATEI = 'vorrat.json', API = 'https://api.github.com/repos/';
  const BEREICHE = ['artikel', 'einkauf', 'mindest', 'namen'];
  const leer = () => Object.fromEntries(BEREICHE.map((b) => [b, {}]));
  let zugang = null, laeuft = null, nochmal = false, uhr, stand = { art: 'aus', text: '' };

  // Vergleich unabhängig von der Reihenfolge der Felder; leere Felder zählen nicht
  const stabil = (x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? '{' + Object.keys(x).sort().filter((k) => x[k] != null && x[k] !== false).map((k) => JSON.stringify(k) + ':' + stabil(x[k])).join(',') + '}'
    : JSON.stringify(x) ?? 'null');
  const gleich = (a, b) => stabil(a) === stabil(b);

  /* Dreiwege-Abgleich: basis = letzter gemeinsamer Stand.
     Hat sich nur eine Seite geändert, gilt diese. Bei beiden gewinnt dieses Gerät, aber Geändertes geht vor Gelöschtem. */
  function fuehreZusammen(basis, hier, dort) {
    const neu = leer();
    for (const b of BEREICHE) {
      for (const k of new Set([...Object.keys(hier[b]), ...Object.keys(dort[b])])) {
        const a = basis?.[b][k], h = hier[b][k], d = dort[b][k];
        const wert = gleich(h, a) ? d : gleich(d, a) ? h : h ?? d;
        if (wert !== undefined) neu[b][k] = wert;
      }
    }
    return neu;
  }

  class Fehler extends Error { constructor(art, text) { super(text); this.art = art; } }
  async function frage(pfad, opt = {}, wer = zugang) {
    let r;
    try {
      r = await fetch(API + wer.repo + pfad, { ...opt, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + wer.token } });
    } catch { throw new Fehler('offline', 'Keine Verbindung zu GitHub. Änderungen werden nachgeholt.'); }
    if (r.status === 401) throw new Fehler('token', 'Der Token ist ungültig oder abgelaufen. Erstelle einen neuen.');
    if (r.status === 403 || r.status === 429) {
      throw r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429
        ? new Fehler('offline', 'GitHub macht kurz Pause. Änderungen werden nachgeholt.')
        : new Fehler('token', 'Dem Token fehlt das Recht „Contents: Read and write“.');
    }
    if (r.status >= 500) throw new Fehler('offline', 'GitHub antwortet gerade nicht. Änderungen werden nachgeholt.');
    return r;
  }
  const zuText = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  function zuB64(text) {
    let s = '';
    const bytes = new TextEncoder().encode(text);
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s);
  }

  async function holeRoh(datei) {
    const r = await frage(`/contents/${datei}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Fehler('fehler', `GitHub meldet Fehler ${r.status}.`);
    const d = await r.json();
    if (d.encoding !== 'base64' || !d.content) throw new Fehler('fehler', `Die Datei ${datei} ist zu groß oder leer.`);
    try { return { sha: d.sha, inhalt: JSON.parse(zuText(d.content)) }; } catch { throw new Fehler('fehler', `Die Datei ${datei} auf GitHub ist beschädigt.`); }
  }
  const schreibe = (datei, text, sha, message) => frage(`/contents/${datei}`, { method: 'PUT', body: JSON.stringify({ message, content: zuB64(text), ...(sha ? { sha } : {}) }) });
  async function hole() {
    const d = await holeRoh(DATEI);
    return d && { sha: d.sha, daten: saeubere(d.inhalt) };
  }
  // Andere Dateien (Erinnerungen). fn bekommt den Stand und gibt den neuen zurück, oder undefined für "passt schon".
  async function aendereDatei(datei, fn) {
    for (let i = 0; i < 6; i++) {
      if (i) await new Promise((f) => setTimeout(f, 500 * i));
      const alt = await holeRoh(datei), neu = await fn(alt?.inhalt || null);
      if (neu === undefined) return alt.inhalt;
      const r = await schreibe(datei, JSON.stringify(neu, null, 1), alt?.sha, 'Erinnerungen eingerichtet');
      if (r.ok) return neu;
      if (r.status !== 409 && r.status !== 422) throw new Fehler('fehler', `GitHub meldet Fehler ${r.status}.`);
    }
    throw new Fehler('offline', 'GitHub hat die Änderung nicht angenommen.');
  }
  // Nur geprüfte Daten übernehmen
  function saeubere(x) {
    const neu = leer();
    for (const a of Object.values(x?.artikel || {})) { const g = pruefeArtikel(a); if (g) neu.artikel[g.id] = ohneGeraet(g); }
    for (const e of Object.values(x?.einkauf || {})) { const g = Einkauf.pruefePosten(e); if (g) neu.einkauf[g.id] = g; }
    for (const m of Object.values(x?.mindest || {})) { const g = Einkauf.pruefeMindestwert(m); if (g) neu.mindest[g.schluessel] = g.wert; }
    for (const [c, n] of Object.entries(x?.namen || {})) if (/^\d{8,14}$/.test(c) && typeof n === 'string') neu.namen[c] = n.slice(0, 80);
    return neu;
  }
  // Fotos und der Stand der Benachrichtigungen bleiben auf dem Gerät
  const ohneGeraet = ({ foto, gemeldet, reifGemeldet, ...rest }) => rest;
  async function lokal() {
    const n = leer(), e = Einkauf.stand();
    for (const a of await S.alle()) n.artikel[a.id] = ohneGeraet(a);
    for (const p of e.liste) n.einkauf[p.id] = p;
    n.mindest = e.mindest;
    n.namen = await S.alleNamen();
    return JSON.parse(JSON.stringify(n));
  }

  async function uebernimm(ziel, vorher) {
    const jetzt = await lokal();
    let geaendert = false;
    // Wurde etwas währenddessen hier geändert, bleibt es stehen und geht beim nächsten Abgleich mit.
    const neue = (b) => [...new Set([...Object.keys(ziel[b]), ...Object.keys(vorher[b])])]
      .filter((k) => !gleich(ziel[b][k], vorher[b][k]) && gleich(jetzt[b][k], vorher[b][k]));
    for (const k of neue('artikel')) {
      geaendert = true;
      if (!ziel.artikel[k]) { await S.loeschen(k, true); continue; }
      const alt = (await S.alle()).find((a) => a.id === k), mhdGleich = alt?.mhd === ziel.artikel[k].mhd;
      await S.sichern({ ...ziel.artikel[k], foto: alt?.foto || null, gemeldet: mhdGleich ? alt.gemeldet || 0 : 0, reifGemeldet: mhdGleich && !!alt.reifGemeldet }, true);
    }
    const ein = neue('einkauf'), min = neue('mindest');
    if (ein.length || min.length) {
      geaendert = true;
      await Einkauf.uebernimm(Object.fromEntries(ein.map((k) => [k, ziel.einkauf[k]])), Object.fromEntries(min.map((k) => [k, ziel.mindest[k]])));
    }
    for (const k of neue('namen')) if (ziel.namen[k]) await S.setzeWert('ean:' + k, ziel.namen[k], true);
    return geaendert;
  }

  async function einDurchgang() {
    const merk = await S.wert('syncStand', null); // { basis, sha, alte }
    const hier = await lokal();
    let dort = await hole(), sha = dort?.sha;
    // GitHub liefert kurz nach dem Speichern manchmal noch den vorigen Stand. Der ist keine Änderung.
    if (dort && merk?.alte?.includes(sha)) { sha = merk.sha; dort = { sha, daten: merk.basis }; }
    const ziel = fuehreZusammen(merk?.basis, hier, dort ? dort.daten : merk?.basis || leer());
    let alte = merk?.alte || [];
    if (!dort || !gleich(ziel, dort.daten)) {
      // "stand" macht jede Fassung einmalig, damit sich alte Fassungen sicher erkennen lassen
      const text = JSON.stringify({ stand: new Date().toISOString() + '-' + Math.random().toString(36).slice(2, 8), ...ziel }, null, 1);
      const r = await schreibe(DATEI, text, sha, 'Vorrat aktualisiert');
      if (r.status === 409 || r.status === 422) return false; // ein anderes Gerät war schneller
      if (r.status === 404) throw new Fehler('token', 'Das Repository wurde nicht gefunden, oder der Token darf nicht darauf zugreifen.');
      if (!r.ok) throw new Fehler('fehler', `GitHub meldet Fehler ${r.status}.`);
      if (sha) alte = [...alte, sha].slice(-10);
      sha = (await r.json()).content.sha;
    } else if (merk?.sha && merk.sha !== sha) alte = [...alte, merk.sha].slice(-10);
    const geaendert = await uebernimm(ziel, hier);
    await S.setzeWert('syncStand', { basis: ziel, sha, alte }, true);
    if (geaendert) await aktualisiere();
    return true;
  }

  function melden(art, text) {
    stand = { art, text };
    zeigeSync();
  }
  // Nie zwei Abgleiche gleichzeitig; kommt währenddessen etwas dazu, folgt ein weiterer.
  function starte() {
    clearTimeout(uhr);
    if (!zugang) return Promise.resolve();
    if (laeuft) { nochmal = true; return laeuft; }
    laeuft = (async () => {
      try {
        do {
          nochmal = false;
          let ok = false;
          for (let i = 0; i < 4 && !ok; i++) {
            if (i) await new Promise((f) => setTimeout(f, 400 * i + Math.random() * 400));
            ok = await einDurchgang();
          }
          if (!ok) throw new Fehler('offline', 'Der Abgleich hat nicht geklappt. Die App versucht es wieder.');
        } while (nochmal);
        melden('ok', 'Gespeichert auf GitHub, zuletzt um ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.');
      } catch (f) {
        if (!(f instanceof Fehler)) console.error(f);
        melden(f.art || 'fehler', f instanceof Fehler ? f.message : 'Der Abgleich hat nicht geklappt.');
      } finally { laeuft = null; }
    })();
    return laeuft;
  }
  function bald() {
    if (!zugang) return;
    if (laeuft) { nochmal = true; return; }
    clearTimeout(uhr);
    uhr = setTimeout(starte, 2500);
  }

  function zeigeSync() {
    $('syncStand').textContent = zugang ? stand.text || 'Wird abgeglichen …' : 'Aus. Deine Daten liegen nur auf diesem Gerät.';
    $('syncAus').hidden = !!zugang;
    $('syncAn').hidden = !zugang;
    $('syncRepoName').textContent = zugang?.repo || '';
    $('sicherungText').textContent = zugang ? 'Eine zusätzliche Datei für den Notfall. Nur sie enthält auch die Fotos.' : 'Deine Liste liegt nur auf diesem Gerät.';
    const problem = zugang && (stand.art === 'token' || stand.art === 'fehler');
    $('syncHinweis').hidden = !problem;
    if (problem) $('syncHinweis').textContent = 'Nicht auf GitHub gespeichert: ' + stand.text;
  }
  async function verbinde(repo, token) {
    const wer = { repo, token }, r = await frage('', {}, wer);
    if (r.status === 404) throw new Fehler('token', 'Repository nicht gefunden. Prüfe den Namen und ob der Token darauf zugreifen darf.');
    if (!r.ok) throw new Fehler('fehler', `GitHub meldet Fehler ${r.status}.`);
    if (!(await r.json()).private) throw new Fehler('fehler', 'Dieses Repository ist öffentlich, jeder könnte deinen Vorrat sehen. Nimm ein privates.');
    await S.setzeWert('syncStand', null, true);
    await S.setzeWert('sync', wer, true);
    zugang = wer;
    stand = { art: 'ok', text: '' };
    zeigeSync();
    await starte();
    zeigeMeldeStand();
  }

  $('syncForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const repo = $('syncRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), token = $('syncToken').value.trim();
    const sag = (t) => { $('syncStand').textContent = t; };
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return sag('Schreib das Repository so: DEIN-NAME/mhd-daten');
    if (!token) return sag('Füge den Token ein.');
    $('syncVerbinden').disabled = true;
    sag('Verbindung wird geprüft …');
    try { await verbinde(repo, token); $('syncToken').value = ''; }
    catch (f) { if (!(f instanceof Fehler)) console.error(f); sag(f instanceof Fehler ? f.message : 'Das hat nicht geklappt.'); }
    $('syncVerbinden').disabled = false;
  });
  $('syncJetzt').onclick = () => { melden('ok', 'Wird abgeglichen …'); starte(); };
  $('syncTrennen').onclick = async () => {
    await laeuft;
    clearTimeout(uhr);
    zugang = null;
    await S.setzeWert('sync', null, true);
    await S.setzeWert('syncStand', null, true);
    await Push.schalteAus();
    zeigeSync();
    zeigeMeldeStand();
  };
  $('syncHinweis').onclick = () => $('einstellungenAuf').click();
  addEventListener('online', starte);
  document.addEventListener('visibilitychange', starte); // beim Öffnen holen, beim Verlassen noch schnell sichern

  window.Sync = { starte, fuehreZusammen, gleich, aendereDatei, verbunden: () => !!zugang, liesDatei: async (d) => (await holeRoh(d))?.inhalt || null };
  (async () => {
    if (location.hostname.endsWith('.github.io')) $('syncRepo').value = location.hostname.split('.')[0] + '/mhd-daten';
    zugang = await S.wert('sync', null);
    await Einkauf.bereit;
    S.beiAenderung = bald;
    zeigeSync();
    await starte();
    await navigator.serviceWorker?.ready;
    setTimeout(Push.pflege, 300);
  })();
})();
