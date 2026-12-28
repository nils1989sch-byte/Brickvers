# Webseite Erkan Ates AZAV Consult

Statische Seite: HTML, Tailwind CSS v4, Vanilla JS. Zum Veröffentlichen diese Dateien auf den Webserver laden:
`index.html`, `impressum.html`, `datenschutz.html`, `robots.txt`, `sitemap.xml` und den Ordner `assets/`.

## Bearbeiten

- Texte stehen direkt in den HTML-Dateien.
- Farben, Schrift und Effekte stehen in `src/styles.css`. Nach Änderungen an CSS oder Tailwind-Klassen: `npm install`, dann `npm run build`.
- Lokal ansehen: `python3 -m http.server`, dann <http://localhost:8000>.

## Vor dem Livegang

- [ ] Porträtfoto einsetzen (in `index.html` nach `FOTO EINSETZEN` suchen)
- [ ] Drei echte Kundenstimmen eintragen oder den Abschnitt löschen (nach `Platzhalter` suchen)
- [ ] `CONFIG.formEndpoint` in `assets/app.js` setzen. Bis dahin öffnet das Formular das E-Mail-Programm des Besuchers.
- [ ] `CONFIG.bookingUrl` in `assets/app.js` setzen. Der Kalender lädt erst nach Klick.
- [ ] Angaben in eckigen Klammern in `impressum.html` und `datenschutz.html` ergänzen, Rechtstexte prüfen lassen. Formular-Dienst und Kalender-Anbieter gehören dann ebenfalls in die Datenschutzerklärung.
- [ ] Weiterleitungen (301) einrichten: `/kontakt` → `/#kontakt`, `/uber-uns` → `/#ueber-mich`, `/impressum` → `/impressum.html`, `/datenschutzerklarung` → `/datenschutz.html`

## Herkunft

Effekte nach Magic UI (MIT, gelistet auf 21st.dev), als Vanilla JS/CSS neu umgesetzt. Hero-Bilder: eigene 3D-Renderings. Icons: Lucide (ISC). Schrift: Plus Jakarta Sans (OFL), lokal eingebunden.
