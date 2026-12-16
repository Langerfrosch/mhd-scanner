// Strichcode lesen und den Artikelnamen dazu finden.
(function () {
  let bereit;
  function vorladen() {
    if (!bereit) {
      ZXingWASM.setZXingModuleOverrides({ locateFile: (d, p) => (d.endsWith('.wasm') ? new URL('barcode/zxing_reader.wasm', document.baseURI).href : p + d) });
      bereit = true;
    }
  }
  async function lese(canvas) {
    vorladen();
    const bild = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
    const funde = await ZXingWASM.readBarcodes(bild, { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'], tryHarder: true, maxNumberOfSymbols: 1 });
    const code = funde.find((f) => f.isValid !== false && /^\d{8,14}$/.test(f.text))?.text;
    return code || null;
  }

  async function hole(code) {
    const basis = `https://world.openfoodfacts.org/api/v3/product/${code}?fields=product_name,product_name_de,brands,quantity`;
    const frage = (url) => fetch(url, { signal: AbortSignal.timeout(7000) });
    // "all" findet auch Kosmetik und Tierfutter, leitet dafür aber auf eine andere Seite um.
    const r = await frage(basis + '&product_type=all').catch(() => frage(basis));
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Open Food Facts: ' + r.status);
    const p = (await r.json()).product;
    const name = (p?.product_name_de || p?.product_name || '').trim();
    if (!name) return null;
    const marke = String(p.brands || '').split(',')[0].trim();
    const teile = [marke && !name.toLowerCase().includes(marke.toLowerCase()) ? marke : '', name];
    return teile.filter(Boolean).join(' ').slice(0, 80);
  }

  // Selbst eingegebene Namen haben Vorrang vor der Datenbank.
  async function name(code) {
    const eigener = await Speicher.wert('ean:' + code);
    return eigener || hole(code);
  }
  window.Barcode = { lese, name, vorladen, merke: (code, n) => Speicher.setzeWert('ean:' + code, n) };
})();
