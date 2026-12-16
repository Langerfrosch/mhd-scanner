// Vorsichtige Richtwerte: Tage im Kühlschrank nach dem Öffnen. null = Datum der Packung gilt weiter.
// Zum Anpassen einfach die Zahlen ändern.
(function () {
  const ARTEN = [
    ['Frische Milch, Sahne', 3, /frischmilch|frische .*milch|(?<!h-|haltbare |kokos)milch$|sahne/],
    ['H-Milch', 5, /h-milch|haltbare .*milch/],
    ['Pflanzendrink', 4, /drink|(hafer|soja|mandel)milch/],
    ['Joghurt, Skyr, Kefir', 5, /jog(h)?urt|skyr|kefir/],
    ['Quark, Frischkäse', 5, /quark|frischk/],
    ['Weichkäse, Mozzarella, Feta', 5, /camembert|brie\b|feta|mozzarella|weichk/],
    ['Hartkäse am Stück', 14, /parmesan|grana|hartk/],
    ['Käse in Scheiben', 7, /käse|gouda|emmentaler|edamer/],
    ['Salami, Rohschinken', 5, /salami|prosciutto|serrano/],
    ['Wurst, Aufschnitt, Kochschinken', 3, /wurst|schinken|aufschnitt|mortadella/],
    ['Räucherfisch', 2, /lachs|forelle|makrele/],
    ['Saft', 3, /saft$|smoothie/],
    ['Pesto, Soße, Brotaufstrich', 5, /pesto|so(ß|ss)e|sauce|aufstrich|hummus/],
    ['Konserve, umgefüllt', 3, /dose|konserve|mais$|bohnen|tomaten/],
    ['Trockenes (Nudeln, Reis, Mehl)', null, /nudel|\breis\b|mehl|zucker|müsli|pasta|spaghetti|haferflocken|kaffee|\btee\b/],
    ['Etwas anderes', 3, /$^/],
  ];
  const tage = (art) => ARTEN.find((a) => a[0] === art)?.[1];
  window.Offen = {
    ARTEN: ARTEN.map((a) => a[0]),
    rate: (name) => (ARTEN.find((a) => a[2].test(name.toLowerCase().trim())) || ARTEN.at(-1))[0],
    // Öffnen verlängert nie: Es gilt das frühere der beiden Daten.
    bis(art, mhd) {
      const t = tage(art);
      if (t == null) return mhd;
      const neu = new Date((Datum.zahl(Datum.heuteIso()) + t) * 864e5).toISOString().slice(0, 10);
      return neu < mhd ? neu : mhd;
    },
  };
})();
