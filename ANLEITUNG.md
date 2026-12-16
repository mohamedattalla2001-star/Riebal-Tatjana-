# 💕 Riebal & Tatjana – Einrichtung (ca. 10 Minuten, einmalig)

## Schritt 1: Firebase (gemeinsamer Kalender, kostenlos)
1. Öffne **console.firebase.google.com** und melde dich mit einem Google-Konto an.
2. **Projekt erstellen** → Name z.B. `unsere-dates` → Google Analytics **ausschalten** → Erstellen.
3. Links **Build (bzw. Entwickeln) → Firestore Database** → **Datenbank erstellen**
   → Standort **europe-west3 (Frankfurt)** → **Produktionsmodus** → Erstellen.
4. Oben auf den Tab **Regeln** → alles löschen → den Inhalt der Datei `firestore.rules` einfügen → **Veröffentlichen**.
5. Zahnrad oben links → **Projekteinstellungen** → ganz unten bei „Meine Apps“ auf das Symbol **</>** (Web).
   → Name `Dates` → **App registrieren** (Firebase Hosting **nicht** anhaken).
6. Du siehst jetzt `const firebaseConfig = { apiKey: "...", ... }`.
   Diese Werte kommen in die Datei `config.js` (oder schick sie Claude, dann trägt Claude sie ein).
   Die Werte sind nicht geheim – eure Dates schützt euer Liebescode.

## Schritt 2: Online stellen (GitHub Pages, kostenlos)
1. Im Repository auf GitHub: **Settings → Pages**.
2. Bei „Branch“ **main** und **/ (root)** wählen → **Save**.
3. Nach ca. 1 Minute steht oben euer Link, z.B. `https://DEINNAME.github.io/unsere-dates/`.

## Schritt 3: Aufs iPhone (beide)
1. Den Link in **Safari** öffnen.
2. Teilen-Knopf (□↑) → **Zum Home-Bildschirm** → Hinzufügen.
3. App vom Home-Bildschirm öffnen → Namen antippen → **denselben geheimen Code** eingeben wie dein Schatz.

## Schritt 4: Mitteilungen (beide)
1. App **ntfy** aus dem App Store laden.
2. In der Date-App auf **Herzchen** → Thema **kopieren**.
3. In ntfy auf **+** → Thema einfügen → **Subscribe**. Mitteilungen erlauben.
4. In der Date-App „Test-Mitteilung an mich“ drücken – es sollte gleich klingeln 🔔

Tipp: Wählt einen Code, den niemand errät (mind. 8 Zeichen), und schreibt ihn nirgends öffentlich hin.
