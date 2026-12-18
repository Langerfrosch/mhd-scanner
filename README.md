# MHD-Scanner

Barcode scannen, Haltbarkeitsdatum fotografieren, fertig: Name und Datum werden erkannt und gespeichert, und du wirst erinnert, bevor etwas abläuft.
Kein eigener Server, keine Kosten. Fotos und Liste bleiben auf deinem Gerät, oder du speicherst die Liste in deinem privaten GitHub-Repository. Nur die Barcode-Nummer geht an [Open Food Facts](https://world.openfoodfacts.org), um den Namen zu finden.

## Auf GitHub veröffentlichen

1. Auf GitHub ein neues **öffentliches** Repository anlegen, z. B. `mhd-scanner`.
2. **Add file → Upload files** wählen und den *Inhalt* dieses Ordners hineinziehen, also auch die Ordner `ocr` und `barcode`. Dann **Commit changes**.
3. **Settings → Pages** öffnen, bei *Branch* `main` und `/ (root)` wählen, **Save**.
4. Nach ein paar Minuten läuft die App unter `https://DEIN-NAME.github.io/mhd-scanner/`.

## Aufs Handy holen

- **Android (Chrome):** Adresse öffnen, Menü → *Zum Startbildschirm hinzufügen* → *Installieren*.
- **iPhone (Safari):** Adresse öffnen, Teilen → *Zum Home-Bildschirm*.

Danach in der App unter **Einstellungen** die Erinnerungen einschalten.

## Erinnerungen einrichten

Erinnerungen kommen nur von der App. Damit sie auch ankommen, wenn die App geschlossen ist, verschickt sie dein privates Daten-Repository einmal am Tag gegen 7 Uhr (Sommerzeit 8 Uhr). Auf dem iPhone brauchst du iOS 16.4 oder neuer, und die App muss auf dem Home-Bildschirm liegen.

1. Richte zuerst „Daten auf GitHub speichern“ ein (siehe unten).
2. Öffne die App, dann **Einstellungen → Erinnerungen einschalten** und erlaube die Mitteilungen.
3. Lege im Repository `mhd-daten` über **Add file → Create new file** die Datei `.github/workflows/erinnern.yml` an und füge den Inhalt von `automatik/erinnern.yml` ein.
4. **Actions → Erinnerungen senden → Run workflow**. Kurz darauf sollte eine Nachricht auf dem Handy erscheinen.

Ohne GitHub erinnert die App nur, wenn du sie öffnest. Die Datei `push.json` enthält die Adresse deines Handys für Nachrichten und den Schlüssel dazu, deshalb muss das Daten-Repository privat bleiben.

## Barcode

Die Namen kommen aus Open Food Facts, einer freien Datenbank (Lizenz ODbL), in die Freiwillige Produkte eintragen. Fehlt ein Artikel dort, gibst du den Namen einmal ein. Die App merkt ihn sich auf deinem Gerät und nimmt beim nächsten Scan deinen Namen.

## Mehrere gleiche Artikel

Im Formular stellst du mit + und − die Stückzahl ein. In der Liste zieht der runde Haken ein Stück ab. Hat das zweite Stück ein anderes Datum, tippe den Artikel an und wähle „Gleicher Artikel, anderes Datum“.

## Obst und Gemüse

Über „Obst & Gemüse“ tippst du die ersten Buchstaben, z. B. „to“ für Tomate, und wählst aus den Vorschlägen. Was nicht in der Liste steht, trägst du mit eigenem Namen ein. Dann wählst du Reife und Lagerort, und die App schätzt, wie lange die Ware gut bleibt. Bei Unreifem rechnet sie die Reifezeit dazu. Ist etwas früher reif, tippe den Artikel an und wähle „Ist jetzt reif“. Die Schätzwerte stehen in `frisch.js` und lassen sich dort ändern.

## Tiefkühler

Über „Tiefkühler“ trägst du ein, was darin liegt. Bei gekaufter Tiefkühlware zählt das MHD der Packung, bei selbst Eingefrorenem schätzt die App aus Art und Einfrierdatum. Jeden anderen Artikel tippst du an und wählst „Einfrieren“ oder später „Auftauen“. Die Richtwerte stehen in `tiefkuehler.js`.

## Einkaufsliste und REWE-Angebote

Unter „Einkauf“ führst du deine Einkaufsliste. Bei jedem Artikel steht, ob in einem der drei REWE-Märkte in Buxtehude etwas Passendes im Angebot ist und in welchem. Auf Wunsch schränkst du die Suche auf einen Markt ein.

### Wöchentlichen Abruf einschalten (einmalig)

1. Im Repository **Add file → Create new file** wählen.
2. Als Dateinamen genau `.github/workflows/angebote.yml` eintippen.
3. Den Inhalt von `automatik/workflow-kopie.yml` hineinkopieren und **Commit changes** wählen. (Hast du den versteckten Ordner `.github` schon mit hochgeladen, gibt es die Datei bereits.)
4. **Actions → REWE-Angebote holen → Run workflow** wählen. Nach einigen Minuten sollte ein grüner Haken erscheinen und die Datei `angebote.json` im Repository liegen.

Danach läuft der Abruf jeden Montag und Donnerstag von selbst.

**Wenn ein rotes Kreuz erscheint:** Dann hat REWE den Abruf abgelehnt oder die Seite umgebaut. Der Grund steht im Protokoll des Laufs. Das Skript umgeht keine Sperren, und die App zeigt abgelaufene Angebote nicht mehr an. Die Knöpfe unter „Auf rewe.de ansehen“ gehen weiterhin.

Das Repository ist öffentlich, also auch `angebote.json`. Deine Einkaufsliste bleibt auf deinem Gerät. Es gibt keine offizielle Schnittstelle von REWE, und die Angaben sind ohne Gewähr.

## Geöffnet, Mindestbestand, Einräumen und Suche

- **Geöffnet:** Tippe den Artikel an und wähle „Geöffnet“. Die App schätzt, wie lange der Artikel noch gut ist. Die Richtwerte stehen in `geoeffnet.js`.
- **Mindestbestand:** Lege im Formular oder unter „Einkauf“ fest, wie viel immer da sein soll. Fehlt etwas, steht es von selbst auf der Einkaufsliste. Der Name muss im Vorrat gleich geschrieben sein.
- **Einräumen:** Abgehaktes bringst du mit „In den Vorrat“ in die Liste.
- **Suche:** Das Suchfeld steht über dem Vorrat.

## Bedienung

Unten wechselst du zwischen Vorrat und Einkauf, in der Mitte startest du das Scannen. Der runde Haken heißt „verbraucht“. Ein Tipp auf einen Artikel öffnet alles Weitere: geöffnet, einfrieren, bearbeiten, löschen.

## Daten auf GitHub speichern

1. Lege ein zweites Repository an, z. B. `mhd-daten`. Es muss **privat** sein.
2. Erstelle unter *Settings → Developer settings → Personal access tokens → Fine-grained tokens* einen Token: *Only select repositories* → `mhd-daten`, Berechtigung *Contents: Read and write*, sonst nichts.
3. Trage beides in der App unter *Einstellungen → Auf GitHub speichern* ein.

Gespeichert werden Vorrat, Einkaufsliste, Mindestbestände und gelernte Barcode-Namen in der Datei `vorrat.json`. Fotos bleiben auf dem Gerät. Der Token liegt nur im Speicher der App. Trage ihn niemals in eine Datei dieses öffentlichen Repositorys ein.

## Schnell scannen

1. Unten in der Mitte auf den **Scan-Knopf** tippen. Barcode in den Rahmen halten, dann das Datum. Beides wird von selbst erkannt und mit einem Ton bestätigt.
2. Ist beides erkannt, wird der Bildschirm eine Sekunde grün: „Nächstes Produkt“. Dann geht es von selbst weiter. Oben steht das letzte Produkt mit „Datum neu“, falls es falsch gelesen wurde.
3. Ist ein Datum nicht lesbar, „Datum später“ antippen. Das Foto bleibt erhalten.
4. **Fertig** antippen, Kühlschrank zu, die Daten prüfen, bei jedem Produkt die Menge einstellen und alles zusammen speichern.

Das Plus oben ist für alles ohne Scannen: Obst und Gemüse, Tiefkühler und Eintippen.

## Datum ohne Jahr

Steht nur Tag und Monat auf der Packung, ergänzt die App das Jahr: Es gilt das nächste Mal, dass dieser Tag kommt. Am 27.11.2026 wird aus 02.05. also der 02.05.2027. War der Tag erst in den letzten 31 Tagen, hält die App den Artikel für abgelaufen und bietet das nächste Jahr zum Antippen an.

## Dateien

- `datum.js` findet das Datum im erkannten Text
- `ocr.js` bereitet das Foto auf und startet die Texterkennung
- `barcode.js` liest den Barcode und sucht den Namen
- `stapel.js` Scannen am Stück und gemeinsames Prüfen
- `speicher.js` Datenbank und Benachrichtigungen
- `app.js`, `index.html`, `stil.css` Oberfläche
- `angebote.js`, `einkauf.js` Einkaufsliste und Abgleich mit Angeboten
- `automatik/angebote.mjs` holt die Angebote auf GitHub
- `icon*.png`, `icon.svg` App-Symbol, `badge-96.png` Symbol in der Statusleiste
- `schrift/` [Rubik](https://github.com/googlefonts/rubik) und [Doto](https://github.com/oliverlalan/Doto) (OFL)
- `push.js` meldet das Handy für Erinnerungen an, `automatik/erinnern.yml` verschickt sie
- `sync.js` speichert die Daten auf GitHub
- `sw.js` Offline-Betrieb und Prüfung im Hintergrund
- `ocr/` [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0)
- `barcode/` [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT)

Lokal testen: `python3 -m http.server`, dann `http://localhost:8000` öffnen.
