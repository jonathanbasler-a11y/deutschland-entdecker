---
name: konzentration-evidenz
description: Forschungsstand zu Konzentration und Aufmerksamkeit bei Kindern (auch ADHS) und wie er in der Lern-App umgesetzt ist (Bereich „Fokus“). Nutzen, wenn Eltern oder Lehrkräfte Konzentrationsprobleme, Sprunghaftigkeit, Unruhe oder Ablenkbarkeit nennen, wenn „Konzentrationsspiele“, „Gehirntraining“, Aufmerksamkeitsübungen, Belohnungssysteme oder Achtsamkeit gewünscht werden, oder bevor ein neues Feature gebaut wird, das Konzentration verbessern soll. Spart die Recherche, die schon gemacht ist.
---

# Konzentration: was hilft, was nicht

Grundregel des Vaters: **Nur einbauen, was belegt ist.** („Wenn sie nichts bringen, warum sollten sie drin sein?“)

## Stand der Forschung (recherchiert Ende 2026)
| Maßnahme | Wirkung | In der App |
|---|---|---|
| **Bewegung direkt vor/zwischen dem Lernen** (mittlere Intensität, auch als Bewegungsspiel mit Bild und Ton) | kurzfristig bessere Impulskontrolle und Umschalten (Meta-Analysen 2022/2023; RCT Exergaming 15 Min., Sci Rep 2018) | Bewegungs-Aufwärmen, Vorschlag vor der ersten Etappe, Bewegungspause |
| **Tageskarte**: 2–3 klare Ziele, tägliche Rückmeldung, Belohnung | beste Lage im Alltag (Meta-Analyse Tageskarten 2017, g ≈ 1 bei Beobachtung; Moore et al. 2018) | Tageskarte zu Hause, Ziele in der Eltern-Übersicht, nie Abzug |
| **Kurze Lernblöcke + Selbstbeobachtung + Pausen** | gut belegt als Teil schulischer Maßnahmen | Lernuhr mit „War ich bei der Sache?“ |
| **Achtsamkeit/Atmen** | kleiner Effekt, vor allem im Urteil der Lehrkräfte; gegen aktive Kontrollgruppen kaum (Meta-Analyse 2022) | nur kurze, freiwillige Atem-Pause |
| **Reine Konzentrations-/Gedächtnisspiele** (kognitives Training am Bildschirm) | Kinder werden im Spiel besser, aber verblindet bewertet **keine Wirkung im Alltag** (Westwood et al., Mol Psychiatry 2023; Cortese et al. 2015). EndeavorRx: Aufmerksamkeitstest besser, Urteil von Eltern und Ärzten nicht (Kollins et al., Lancet Digital Health 2020) | **bewusst nicht eingebaut** |

Wichtig für jede Antwort an die Eltern: Die App **ergänzt** die Behandlung, sie ersetzt sie nicht. Am besten wirkt multimodale Behandlung nach S3-Leitlinie: Elterntraining, Absprachen mit der Schule, gegebenenfalls Medikamente. Bei Fragen Kinderarzt oder Kinder- und Jugendpsychiater. Keine Diagnosen stellen, keine Medikamente bewerten.

## So vorgehen
1. Den Wunsch gegen die Tabelle prüfen. Ist er belegt, an das Bestehende anknüpfen, statt etwas Neues zu bauen.
2. Ist er nicht belegt (z. B. Reaktionsspiele, „Gehirnjogging“, Merkspiele zum Training), dem Vater kurz sagen, warum nicht, und eine belegte Alternative vorschlagen. Nur bauen, wenn er es danach trotzdem ausdrücklich will.
3. Neue Forschung nur nachsehen, wenn etwas wirklich Neues gefragt ist (z. B. Neurofeedback, Ernährung). Dann Quellen nennen und die Tabelle hier ergänzen.
4. Gestaltung für ein Kind mit Aufmerksamkeitsschwierigkeiten: ein klarer nächster Schritt, kurze Etappen, sofortige freundliche Rückmeldung, **Belohnung statt Abzug**, ruhiger Modus (`S.calm`, ohne Animation), nichts, das blinkt oder drängt.

## Wo es im Code liegt
- `public/fach-fokus.js`: Fach „Fokus“ (Präfix `f-`, Speicher `S.focus`, Reparatur in `F()`), Eltern-Info mit Quellen in `parents()`, Ideen für Ziele in `GOAL_IDEAS`.
- `public/app.js`: Hook `core.warmup(next)` in `withPlan`, einmal am Tag vor der ersten Etappe, in der Eltern-Übersicht abschaltbar.
- Test: `tools/e2e-fokus.mjs`. Ausliefern wie im Skill `entdecker-release`.
- Die Tageskarte ist bewusst **nur zu Hause** (Entscheidung des Vaters): kein Lehrer-Login, keine Daten außerhalb des Geräts.
