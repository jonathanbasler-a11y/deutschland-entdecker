# Backlog

Offene Punkte, die noch nicht gebaut sind. Neueste oben. Erledigtes mit Version und PR abhaken oder entfernen.

## Versionsnummer nicht überall sichtbar (gemeldet 12.12.2026)

**Problem:** Die Versionsnummer (Knopf `#ver`, oben rechts) ist nicht auf jeder Seite zu sehen. Eltern können so nicht sicher prüfen, ob die neue Version schon geladen ist.

**Vermutete Ursachen:**
- `public/style.css` (`#ver`): `top: 4px` ohne `env(safe-area-inset-top)`. Auf dem iPad als Home-Bildschirm-App liegt der Knopf unter der Statusleiste.
- `z-index: 30`: Dialoge (`.modal`, 40), Konfetti (50) und Toasts (60) liegen darüber. Er kann auch Bedienelemente oben rechts verdecken oder von ihnen verdeckt werden.
- Die Schrift ist sehr klein (`.72rem`).

**Ziel:** Die Versionsnummer ist auf jeder Hauptseite (Start, jedes Fach, Tier, Runde, Ergebnis, Eltern-Übersicht) lesbar, ohne etwas zu verdecken. Zusätzlich steht sie fest in der Eltern-Übersicht neben der Sicherung.

**Umsetzungsidee:**
- `top: max(4px, env(safe-area-inset-top))`, z-index prüfen.
- In `backupCard()` (`public/app.js`) „Version N“ anzeigen.

**Test:** In einem e2e-Test für jede Hauptansicht auf iPad (820×1180) und Handy (375×740) prüfen, dass `#ver` sichtbar ist und `document.elementFromPoint` auf seine Mitte den Knopf selbst trifft.
