// Texterkennung im Browser. Das Foto verlässt das Gerät nicht.
(function () {
  let arbeiter;
  function worker() {
    if (!arbeiter) {
      const pfad = new URL('ocr', document.baseURI).href;
      arbeiter = (async () => {
        const w = await Tesseract.createWorker('eng', 1, {
          workerPath: pfad + '/worker.min.js', corePath: pfad, langPath: pfad, workerBlobURL: false,
        });
        return w;
      })();
      arbeiter.catch(() => { arbeiter = null; });
    }
    return arbeiter;
  }

  function skaliere(quelle, breite) {
    const c = document.createElement('canvas');
    c.width = Math.round(breite);
    c.height = Math.max(1, Math.round(quelle.height * breite / quelle.width));
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(quelle, 0, 0, c.width, c.height);
    return c;
  }

  // Graustufen mit gespreiztem Kontrast; optional lokale Schwelle oder Umkehrung.
  function bereite(c, { invers = false, lokal = false } = {}) {
    const x = c.getContext('2d', { willReadFrequently: true });
    const bild = x.getImageData(0, 0, c.width, c.height), d = bild.data;
    const b = c.width, h = c.height, g = new Uint8Array(b * h), hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) {
      g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
      hist[g[i]]++;
    }
    let lo = 0, hi = 255;
    for (let s = 0; lo < 255 && (s += hist[lo]) < g.length * 0.01;) lo++;
    for (let s = 0; hi > 0 && (s += hist[hi]) < g.length * 0.01;) hi--;
    const spanne = Math.max(1, hi - lo);
    let summe;
    if (lokal) {
      summe = new Float64Array((b + 1) * (h + 1));
      for (let y = 0; y < h; y++) for (let i = 0, z = 0; i < b; i++) {
        z += g[y * b + i];
        summe[(y + 1) * (b + 1) + i + 1] = summe[y * (b + 1) + i + 1] + z;
      }
    }
    const r = Math.round(b / 30);
    for (let y = 0; y < h; y++) for (let i = 0; i < b; i++) {
      let v = g[y * b + i];
      if (lokal) {
        const x0 = Math.max(0, i - r), x1 = Math.min(b, i + r), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r), w = b + 1;
        const mittel = (summe[y1 * w + x1] - summe[y0 * w + x1] - summe[y1 * w + x0] + summe[y0 * w + x0]) / ((x1 - x0) * (y1 - y0));
        v = v < mittel - spanne * 0.12 ? 0 : 255;
      } else v = Math.max(0, Math.min(255, (v - lo) * 255 / spanne));
      if (invers) v = 255 - v;
      const p = (y * b + i) * 4;
      d[p] = d[p + 1] = d[p + 2] = v;
    }
    x.putImageData(bild, 0, 0);
    return c;
  }

  const aufbereitungen = (canvas, breite) => [
    () => bereite(skaliere(canvas, breite)),
    () => bereite(skaliere(skaliere(canvas, breite * 0.35), breite)), // verbindet Punktdruck
    () => bereite(skaliere(skaliere(canvas, breite * 0.55), breite), { invers: true }),
    () => bereite(skaliere(skaliere(canvas, breite * 0.35), breite), { lokal: true }),
  ];

  // Reicht das Datum bis an den Bildrand, kann eine Ziffer fehlen: aus 25.02. würde unbemerkt 05.02.
  function amRand(data, datum, breite) {
    const zeilen = data.lines || [];
    const zeile = zeilen.find((z) => Datum.findeDaten(z.text).some((f) => f.datum === datum));
    const worte = (zeile ? [zeile] : zeilen).flatMap((z) => z.words).filter((x) => /\d/.test(x.text));
    return worte.some(({ bbox: b }) => {
      const abstand = Math.max(25, (b.y1 - b.y0) * 0.8); // gut eine Ziffer breit
      return b.x0 < abstand || b.x1 > breite - abstand;
    });
  }

  // Ein einzelnes Kamerabild lesen. Jedes Bild bekommt eine andere Aufbereitung, abgestimmt wird über mehrere Bilder.
  async function leseBild(canvas, runde) {
    const w = await worker();
    await w.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '150' });
    const { data } = await w.recognize(aufbereitungen(canvas, 1000)[runde % 4]());
    const funde = Datum.findeDaten(data.text);
    return { funde, angeschnitten: funde.length > 0 && amRand(data, funde[0].datum, 1000) };
  }

  // Mehrere Aufbereitungen lesen; fertig, sobald zwei dasselbe Datum liefern und keine widerspricht.
  async function leseDatum(canvas, ausschnitt) {
    const w = await worker();
    const breite = ausschnitt ? 1000 : Math.min(1800, Math.max(1000, canvas.width));
    const versuche = aufbereitungen(canvas, breite);
    await w.setParameters({ tessedit_pageseg_mode: ausschnitt ? '6' : '11', user_defined_dpi: '150' });
    const stimmen = new Map();
    const start = Date.now();
    for (const v of versuche) {
      const { data } = await w.recognize(v());
      for (const f of Datum.findeDaten(data.text)) {
        const s = stimmen.get(f.datum) || { datum: f.datum, punkte: 0, anzahl: 0, ohneJahr: true };
        if (f.ohneJahr) s.anderes = f.anderes; else s.ohneJahr = false;
        s.punkte += f.punkte; s.anzahl++;
        stimmen.set(f.datum, s);
      }
      const [erster, zweiter] = [...stimmen.values()].sort((a, b) => b.punkte - a.punkte);
      if (erster?.anzahl >= 2 && erster.punkte >= 200 && (!zweiter || erster.anzahl > zweiter.anzahl + 1)) break;
      if (stimmen.size && Date.now() - start > 6000) break; // langsames Gerät: nicht ewig warten
    }
    return [...stimmen.values()].sort((a, b) => b.punkte - a.punkte || b.datum.localeCompare(a.datum));
  }
  window.Ocr = { leseDatum, leseBild, vorladen: () => worker().catch(() => {}), skaliere };
})();
