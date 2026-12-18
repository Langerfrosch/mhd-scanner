// Erinnerungen auch bei geschlossener App: Das private Daten-Repository verschickt sie täglich (automatik/erinnern.yml).
(function () {
  const DATEI = 'push.json';
  const b64url = (puffer) => btoa(String.fromCharCode(...new Uint8Array(puffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const moeglich = () => !!registrierung?.pushManager && 'Notification' in window;
  let schluessel = null;

  // Einmal pro Repository ein Schlüsselpaar anlegen. Es kann nur Nachrichten an die angemeldeten Handys schicken.
  async function vorbereite() {
    if (schluessel || !Sync.verbunden() || !moeglich()) return schluessel;
    const d = await Sync.aendereDatei(DATEI, async (alt) => {
      if (alt?.vapid?.public && alt.vapid.private) return undefined;
      const paar = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const privat = await crypto.subtle.exportKey('jwk', paar.privateKey);
      return { geraete: {}, vapid: { public: b64url(await crypto.subtle.exportKey('raw', paar.publicKey)), private: privat.d } };
    });
    return schluessel = d.vapid.public;
  }
  async function melde(key) {
    let abo = await registrierung.pushManager.getSubscription();
    const altKey = abo?.options?.applicationServerKey;
    if (abo && altKey && b64url(altKey) !== key) { await abo.unsubscribe(); abo = null; } // anderes Repository
    abo ||= await registrierung.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    const id = await S.wert('geraet') || crypto.randomUUID();
    await S.setzeWert('geraet', id);
    const eintrag = { abo: abo.toJSON(), vorlauf };
    await Sync.aendereDatei(DATEI, (alt) => {
      if (alt?.vapid?.public !== key) throw new Error('Schlüssel passt nicht mehr');
      if (Sync.gleich(alt.geraete?.[id], eintrag)) return undefined;
      return { ...alt, geraete: { ...alt.geraete, [id]: eintrag } };
    });
    await S.setzeWert('push', true);
  }
  // Direkt aus dem Tipp heraus aufrufen, sonst lehnt das iPhone ab
  async function schalteEin() {
    const erlaubt = await Notification.requestPermission();
    if (erlaubt !== 'granted' || !Sync.verbunden()) return;
    await melde(schluessel || await vorbereite());
  }
  // Beim Start: Anmeldung auffrischen und nachsehen, ob der tägliche Lauf noch arbeitet
  async function pflege() {
    if (!Sync.verbunden() || !moeglich() || !await S.wert('push')) return;
    try {
      if (Notification.permission === 'granted') await melde(await vorbereite());
      const lauf = await Sync.liesDatei('erinnert.json');
      await S.setzeWert('pushZuletzt', lauf?.zuletzt || null);
    } catch (f) { console.error(f); }
  }
  async function schalteAus() {
    schluessel = null;
    await S.setzeWert('push', false);
    await S.setzeWert('pushZuletzt', null);
  }
  window.Push = { vorbereite, schalteEin, schalteAus, pflege, moeglich };
})();
