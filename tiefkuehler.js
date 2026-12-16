// Richtwerte für selbst Eingefrorenes bei -18 °C, in Monaten. Zum Anpassen einfach die Zahlen ändern.
(function () {
  const ARTEN = {
    'Brot und Gebäck': 3, 'Fisch, fett (z. B. Lachs)': 2, 'Fisch, mager': 6, 'Geflügel': 8, 'Gekochtes und Reste': 2, 'Gemüse': 9,
    'Hackfleisch, gemischt oder fett': 1, 'Hackfleisch, mager': 3, 'Käse': 2, 'Kräuter': 3, 'Obst': 10,
    'Rind und Kalb': 9, 'Schwein, fett': 4, 'Schwein, mager': 6, 'Wurst': 2,
  };
  const PACKUNG = 'packung';
  function plusMonate(iso, n) {
    const [j, m, t] = iso.split('-').map(Number);
    const letzter = new Date(Date.UTC(j, m - 1 + n + 1, 0)).getUTCDate();
    return new Date(Date.UTC(j, m - 1 + n, Math.min(t, letzter))).toISOString().slice(0, 10);
  }
  // Beim Einfrieren vorauswählen; im Zweifel die kurze Frist
  const HINWEISE = [
    ['Hackfleisch, gemischt oder fett', /hack|mett/], ['Geflügel', /hähnchen|huhn|hühn|pute|geflügel|ente\b/], ['Fisch, fett (z. B. Lachs)', /lachs|makrele|hering|forelle/],
    ['Fisch, mager', /fisch|kabeljau|dorsch|garnele/], ['Wurst', /wurst|würst|schinken|salami/], ['Käse', /käse|gouda|mozzarella/],
    ['Brot und Gebäck', /brot|brötchen|toast|kuchen|gebäck|croissant/], ['Kräuter', /kräuter|petersilie|schnittlauch|basilikum|dill/],
    ['Rind und Kalb', /rind|kalb|steak/], ['Schwein, fett', /schwein|kotelett|bauch|nacken/],
    ['Gemüse', /gemüse|erbsen|bohnen|spinat|brokkoli/], ['Obst', /beeren|obst/],
  ];
  const rate = (name) => (HINWEISE.find((h) => h[1].test(name.toLowerCase())) || ['Gekochtes und Reste'])[0];
  window.Tk = { rate, ARTEN, PACKUNG, schaetze: (art, seit) => plusMonate(seit, ARTEN[art]) };
})();
