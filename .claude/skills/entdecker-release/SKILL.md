---
name: entdecker-release
description: Änderungen an der Lern-App Deutschland-Entdecker (Kompass, Kopfrechnen, LZK, Tier) liefern, testen und veröffentlichen. Nutzen bei jeder Änderung an public/ oder tools/ in diesem Repository, bei rotem CI, beim Anheben der Versionsnummer und vor jedem Merge. Gilt nur für dieses Repository, nicht für andere Apps.
---

# Deutschland-Entdecker liefern

Die App ist eine Vanilla-JS-PWA ohne Build (Ordner `public/`), veröffentlicht über GitHub Pages. Der Vater hat erlaubt: **nach grünem CI selbst mergen.**

Offene Wünsche des Vaters stehen in `BACKLOG.md` im Repo-Stamm. Neue Wünsche, die nicht sofort gebaut werden, dort eintragen; Erledigtes abhaken.

## Ablauf
1. **Neuer Branch von `main`** (`claude/<thema>`). Nach einem Squash-Merge nie auf dem alten Branch weiterarbeiten.
2. **Ändern. Dann Version und Cache gemeinsam erhöhen:** `public/version.js` (`n`) und `CACHE = "de-entdecker-v<n>"` in `public/sw.js` müssen gleich sein. Neue Dateien in `public/index.html` **und** in `FILES` in `sw.js` eintragen (`tools/test-version.mjs` erzwingt beides).
3. **Lokal prüfen**, nur was zum Änderungsbereich passt:
   - Kompass-Logik/Inhalte: `node tools/test-kompass.mjs` (schnell), dann `node tools/e2e-kompass.mjs` (ca. 4 Minuten, im Hintergrund laufen lassen, nie doppelt starten).
   - Tier/Speicher/Version: `tools/e2e-begleiter.mjs`, `tools/test-progress-update.mjs`, `tools/test-migration.mjs`.
   - Kopfrechnen: `tools/test-rechnen.mjs`, `tools/e2e-rechnen.mjs`.
   - Immer: `tools/test-offline.mjs`, `tools/test-version.mjs`, `tools/test-sicherheit.mjs`.
   - Größere Änderung (neues Fach, Speicher, `app.js`): alle Suiten aus `.github/workflows/pages.yml` nacheinander im Hintergrund laufen lassen und je Suite den Exit-Code melden.
4. **Commit** mit den Attributionszeilen aus der Sitzung, **Push** (`git -c push.negotiate=true push -u origin <branch>`), **Draft-PR** gegen `main` per `gh api repos/jonathanbasler-a11y/deutschland-entdecker/pulls -f title=… -f head=… -f base=main -F draft=true -F body=@datei`. Danach PR-Aktivität abonnieren.
5. **CI abwarten** (ca. 16 bis 18 Minuten, alle Suiten). Bei grün: `gh api -X POST …/pulls/<n>/ccr/ready_for_review`, dann **squash-mergen** mit `gh api -X PUT …/pulls/<n>/merge -f merge_method=squash -f sha=$(git rev-parse HEAD)`. Ein geratener SHA führt zu 409.
6. **Veröffentlichung prüfen:** Der Workflow „Veröffentlichen“ läuft auf dem Merge-Commit neu, mit **allen Tests am heutigen Datum**. `gh api "…/actions/runs?head_sha=<merge-sha>"`, dann `…/actions/runs/<id>/jobs`: `test` und `deploy` müssen grün sein. Die Pages-Seite ist aus der Sitzung gesperrt (Proxy 403). Der Vater prüft oben rechts in der App die Versionsnummer.

## Rotes CI
- Zuerst das Log lesen: `gh api …/actions/jobs/<job_id>/logs | grep FAIL`. Die Job-IDs liefert `…/actions/runs/<run_id>/jobs`. Die GitHub-MCP-Werkzeuge (`get_job_logs` usw.) gibt es nicht mehr, nur `gh api` (REST).
- **Einmal** wiederholen, um ein Zufallsproblem zu bestätigen. Ein zweiter Fehlschlag ist echt.
- **Nur `deploy` rot, `test` grün:** Meldet `deploy-pages` „No artifacts named github-pages“ oder „Multiple artifacts named github-pages“, hat GitHub das Paket zu spät gemeldet (Vorfall in der Schwester-App, Dezember 2026). Dann **nicht** `rerun-failed-jobs` nutzen: Der Neustart lädt ein zweites Paket mit gleichem Namen hoch und scheitert an „Multiple artifacts“. Stattdessen einen frischen Lauf starten mit `gh api -X POST repos/jonathanbasler-a11y/deutschland-entdecker/actions/workflows/pages.yml/dispatches -f ref=main`, dann `test` und `deploy` dieses Laufs prüfen.
- Zufallsabhängige Tests wurden hier mehrfach zur Falle. Ursache suchen, nie den Test abschalten:
  - Aufgaben mit Faktor 1 oder 11 haben keine 1×1-Aufgabe dahinter (Eltern-Tabelle Kopfrechnen).
  - Lange Aufgaben mit `white-space: nowrap` schoben auf dem Handy die Seite seitlich (Rechenblatt).
  - Tippen bis zum Rundenende (Blitz in `e2e-devices`): Die Ergebnisseite erscheint unter dem Finger. Auf iPad hoch liegt die Ostsee über „Zur Startseite“, ein später Tipp führte weg. Vor dem Ende aufhören (Zeitbalken `#tm` prüfen).
- Countdown-Prüfungen nie gegen ein festes Datum: Liegt das Datum der Arbeit in der Vergangenheit, ist der Countdown zu Recht weg (Vorfall: Musik-Test fiel am 16.12. durch, weil die Arbeit am 14.12. war). Mit dem heutigen Datum vergleichen (`new Date().toLocaleDateString("sv")`).
- Tests mit Zeit: Playwright setzt die Uhr fest (`p.clock.setFixedTime`), echte Timer laufen weiter. Achtung: Mit fester Uhr steht auch `Date.now()` still, Countdowns mit `Date.now()` laufen dann nie ab. Testschalter in `window.__DE_TEST` nutzen (`kSeed`, `kRoundLen`, `kProbeMs`, `kText`, `pauseMs`, `gift`; Fokus: `warmup`, `warmSec`, `blockMs`, `breathMs`; Reli: `rSeed`, `rRoundLen`; Musik: `mSeed`, `mRoundLen`, `mTapShift`).
- **Feste Daten in Tests laufen ab.** Version 30 blieb einen Tag hängen, weil `e2e-rechnen` den 1.12. als Testtermin eintrug. Ab dem 2.12. lag der Termin in der Vergangenheit, und der Countdown fehlte zu Recht. Termine im Test relativ setzen (heute + 21 Tage) oder die Uhr festsetzen. Kein Datum eintragen, das in absehbarer Zeit vorbei ist.

## Spielstand nie verlieren
- `KEY` bleibt unverändert. Neue Felder immer mit Standardwert und Migration (`KS()`-Merge, `defaults()`).
- Jede Änderung am Speichern braucht Tests in `test-progress-update.mjs` und `test-migration.mjs`.
- Sicherung ist mehrfach: zweite Kopie, IndexedDB-Spiegel, Sicherungsdatei (Version antippen oder Eltern-Übersicht). Das Geschenk (`gift2`) wird nur einmal vergeben und läuft in Tests nur mit `__DE_TEST.gift`.

## Neues Fach
- Ein Fach ist eine Fabrik in `window.DE_FAECHER` (Vorbilder: `public/fach-rechnen.js`, `public/fach-fokus.js`, für Quiz mit Mission und Probe `public/fach-reli.js`) und gibt `{ id, prefix, name, icon, home, act, badges, xp, render, activeOn, parents, bindParents }` zurück. Ansichten und `data-act` beginnen mit dem Präfix, Punkte über das eigene `xp()` (zählt für Münzen). Der Speicher bekommt einen eigenen Teil mit Reparatur kaputter Werte (Muster `M()` oder `F()`).
- Feste Zählungen in Tests mit anpassen: `e2e-rechnen.mjs` zählt Fach-Reiter (`.subj`) und Abzeichen-Gruppen (`.bgroup`).
- Ab 4 Reitern bricht das Handy die Reiter 2×2 um (`.subj` in `style.css`, `max-width: 500px`). Bildschirmfotos auf iPad quer/hoch und Handy ansehen.
- Vorschläge vor der Mission („Erst kurz bewegen?“, Hook `core.warmup` in `withPlan`) erscheinen nur ohne `__DE_TEST` oder mit `__DE_TEST.warmup`. Deshalb klickt `test-migration.mjs` (ohne `__DE_TEST`) `#fwno` weg.

## Fallen
- Der Sicherheits-Check der Umgebung blockiert gelegentlich Befehle mit Heredoc oder Skript als Fehlalarm. Dann die Edit-Werkzeuge benutzen, nichts umgehen.
- **Fach „Musik“** (`public/fach-musik.js`, `public/musik-logic.js`): Präfix `mu-` und CSS-Klassen `.muhome`/`.mugame`, weil `m-`, `.mhome`, `.mgame` schon zu Kopfrechnen gehören (sonst landen Klicks im falschen Fach). Rhythmen werden selbst erzeugt und als SVG gezeichnet, nie Rhythmen aus Arbeitsblättern (Klatschzettel sind geschützt) abschreiben. Ton über eigenen AudioContext mit `navigator.audioSession.type = "playback"`, damit das iPad auch bei Stummschalter spielt. Klatschen auf der Trommel wird mit `scoreRhythm` nach eigenem Tempo bewertet (Versatz und Tempo werden aus den Tipps geschätzt), nie fest gegen die Uhr: Auf dem iPad startet der Ton mit Verzögerung (`ac.resume()` ist asynchron, Bluetooth-Lautsprecher), feste Fenster von 0,2 s waren zu streng. Für die 4. Klasse einfach halten: Probe und Mission ohne Sechzehntel, Punktierung oder 3/8 und 6/8; das gibt es nur im freiwilligen Profi-Teil.
- **Lückentexte und Tabellen immer gemischt:** Reihenfolge der Zeilen, Sätze und Lücken bei jeder Aufgabe neu mischen, nie die Reihenfolge vom Arbeitsblatt übernehmen. Sonst verrät die Position die Antwort (Wunsch des Vaters). Ein Test prüft, dass die Reihenfolge wechselt. Offen: Das Musik-Lückenblatt (`ltTask` in `public/musik-logic.js`) hält die Zeilen noch in der Reihenfolge des Notenblatts.
- **Grammatik darf die Lösung nicht verraten:** Bei Auswahl und Lückentext passen alle falschen Antworten grammatisch genauso in die Lücke wie die richtige: gleicher Artikel (der/die/das, ein/eine), gleiche Zahl (Einzahl/Mehrzahl), gleiche Wortart (Nomen, Adjektiv, Verb). Nie ein einzelnes Adjektiv zwischen Nomen oder ein einziges weibliches Wort neben männlichen. Mindestens eine weitere grammatisch passende, aber fachlich falsche Antwort muss dabei sein. Ein Test prüft Wortart, Geschlecht und Zahl.
- **Geschützte Texte (Liedtexte, Lesetexte aus Büchern) nie ins Repository**, auch nicht in Tests, Commits oder PR-Texte. Die Seite ist öffentlich, ein Hinweis auf Urheberrecht kann die ganze App sperren lassen. Muster Fach „Reli“ (`public/fach-reli.js`): Die Eltern fügen den Text in der Eltern-Übersicht ein, er liegt nur im Spielstand (als Zeilen-Array, weil `clean()` jeden Text auf 2000 Zeichen kürzt) und in der Sicherung. Die Aufgaben entstehen daraus (`public/reli-logic.js`). Tests nehmen ein erfundenes Lied mit demselben Aufbau. Eigene Fragen zum Inhalt und Fakten dürfen ins Repository. Den echten Text höchstens lokal im Scratchpad prüfen. Arbeitsblätter der Lehrkraft (Fotos) werden in eigenen Worten nachgebaut, nie abgeschrieben; Antworten des Kindes auf den Blättern bleiben draußen. Neuer Stoff zu einem bestehenden Fach kommt als eigener Bereich (`area`) mit eigener Schlüssel-Vorsilbe (Reli: `d:` für „Leben damals“), damit alte Statistik-Schlüssel gültig bleiben; Testzählungen (Etappen, Probe-Länge) dann mit anpassen. Stoff, der laut Lehrkraft doch nicht drankommt, wird herausgenommen, ohne Schlüssel zu verschieben: Aufgaben mit eigener `id` einfach löschen, Einträge in Listen mit Positionsschlüsseln (Reli `BEGRIFFE`, Schlüssel `w:*:<i>`) bleiben stehen und bekommen `raus: true` (Beispiel: Griechisch und Lukas 2,7 in Version 40). Ein Test prüft, dass nichts davon noch abgefragt wird. Bilder nur gemeinfrei (z. B. Gemälde von vor 1900 auf Wikimedia Commons, Lizenz im API-Feld `LicenseShortName` = „Public domain“ prüfen), verkleinert (≤ 640 px, JPEG ~70 %) nach `public/img/`, in `sw.js` `FILES` eintragen und in der App mit Maler, Jahr und „gemeinfrei“ beschriften. Wikimedia drosselt schnell (HTTP 429): Thumbnails über `upload.wikimedia.org/.../thumb/...` laden, zwischen Abrufen einige Sekunden warten.
- Fach-Reiter (Startseite, Eltern-Übersicht, Abzeichen) stehen in `subjOrder()` in `public/app.js`: das neueste Fach zuerst, Deutschland ganz rechts. Die Sicherung (`backupCard()`) steht in jedem Reiter der Eltern-Übersicht.
- Repository und Pages-Seite sind **öffentlich**. Keine Namen des Kindes, keine Noten, keine Schule oder Klasse, keine Fotos von Arbeiten ins Repository. Das gilt auch für **Commit-Nachrichten, PR-Titel und PR-Texte**: „das Kind“ statt eines Namens.

## Sicherheit
- `tools/test-sicherheit.mjs` muss grün bleiben. Es prüft die Content-Security-Policy, fremde Adressen, einen vergifteten Spielstand (Durchklicken wie `monkey.mjs`) und eine fremde Sicherungsdatei.
- Nichts von fremden Adressen laden (Skripte, Schriften, Bilder, Daten), kein `eval`, keine `on…=`-Attribute in HTML. Die CSP in `public/index.html` nicht lockern.
- Werte aus dem Spielstand in HTML immer mit `esc()` ausgeben, besonders in Attributen (`value="${esc(…)}"`). Eigene Texte des Kindes (Name, Tiername, Eselsbrücken, Ziele) behalten Anführungszeichen. `clean()` in `app.js` entfernt nur `<`, `>` und Backtick.
- Workflow: Aktionen bleiben per Commit-SHA festgelegt (Versions-Tag als Kommentar). Neue SHA mit `git ls-remote https://github.com/actions/<name> refs/tags/<tag>` prüfen. Schreibrechte nur im Job `deploy`.
