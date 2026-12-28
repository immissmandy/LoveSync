# Manuelle Testanleitung für reale iPhones (Safari & PWA)

Da WebKit auf Desktop-Systemen nicht alle iOS-Safari-Besonderheiten (Tastatur-Overlay, Safe Areas, Standalone-Speicher) abbildet, führe vor dem dauerhaften Einsatz folgende Tests auf einem echten iPhone durch:

1. **Installation auf dem Home-Bildschirm**
   - URL in Safari über **HTTPS** öffnen.
   - Teilen-Symbol → „Zum Home-Bildschirm“ → „Hinzufügen“.
   - Prüfen: Icon sieht sauber aus, Start erfolgt im Standalone-Modus ohne Safari-Adressleiste.
2. **Safe Areas & Dynamic Viewport**
   - Prüfen auf iPhone mit Notch / Dynamic Island: obere Inhalte kollidieren nicht mit der Statusleiste; untere Navigation liegt sauber oberhalb des Home-Indicators.
3. **Bildschirmtastatur & Eingabefelder**
   - In `Chat`, `Tagesfrage`, `Onboarding` in Textfelder tippen.
   - Prüfen: kein automatisches Heranzoomen (`font-size >= 16px`), Composer bleibt oberhalb der Tastatur sichtbar.
4. **Persistenz nach App-Neustart**
   - App vollständig aus dem App-Switcher schließen und erneut öffnen.
   - Prüfen: Raum lädt automatisch ohne erneute Code-Eingabe (HttpOnly-Cookie bleibt erhalten).
5. **Echtzeit-Tests zu zweit**
   - Live Touch: beide Finger auf dieselbe Stelle → Wellen sichtbar, 5s-Countdown läuft flüssig, Herzanimation & Stern erscheinen. Loslassen setzt Countdown sofort zurück.
   - Live Touch nach kurzem App-Wechsel (Screen Lock): alter Berührungspunkt wird entfernt, kein falscher Erfolg.
   - Gemeinsames Malen & Rubbelkarte: Touch-Zeichnen scrollt die Seite nicht (`touch-action: none`).
   - Chat: Bild-Upload aus der Fotomediathek funktioniert; offline Nachricht senden → Flugzeugmodus beenden → Nachricht wird automatisch gesendet.
6. **Themes & Reduzierte Bewegung**
   - Hell, Dunkel und System prüfen (kein weißes Blitzen beim Öffnen im Dark Mode).
   - iOS „Bewegung reduzieren“ testen.
