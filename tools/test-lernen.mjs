// Prüft die Lern-Logik: Wiederholen in Abständen, Einschätzung, Wochenansicht, kaputte Eingaben.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const L = createRequire(import.meta.url)("../public/lernen.js");

// Tage addieren, auch über Monats- und Jahresgrenzen und Zeitumstellung
assert.equal(L.addDays("2026-11-30", 1), "2026-12-01");
assert.equal(L.addDays("2026-12-31", 1), "2027-01-01");
assert.equal(L.addDays("2026-03-28", 2), "2026-03-30"); // Zeitumstellung
assert.equal(L.addDays("2026-10-24", 2), "2026-10-26");
assert.equal(L.addDays("2026-11-10", -10), "2026-10-31");
assert.equal(L.addDays("kaputt", 1), "kaputt");

// Wiederholen: neu richtig -> morgen, dann nach 3, 7, 14 Tagen
let e = L.update(null, true, "2026-11-01");
assert.deepEqual(e, { b: 1, due: "2026-11-02" });
assert.ok(!L.isDue(e, "2026-11-01") && L.isDue(e, "2026-11-02") && L.isDue(e, "2026-11-20"));
// Am selben Tag nochmal richtig: nichts ändert sich (nicht fällig)
assert.deepEqual(L.update(e, true, "2026-11-01"), e);
// Fällig und richtig: eine Stufe weiter
e = L.update(e, true, "2026-11-02");
assert.deepEqual(e, { b: 2, due: "2026-11-05" });
e = L.update(e, true, "2026-11-05");
assert.deepEqual(e, { b: 3, due: "2026-11-12" });
e = L.update(e, true, "2026-11-12");
assert.deepEqual(e, { b: 4, due: "2026-11-26" });
e = L.update(e, true, "2026-11-26"); // bleibt bei 14 Tagen
assert.deepEqual(e, { b: 4, due: "2026-12-10" });
// Falsch: zurück auf 0, morgen wieder (auch wenn nicht fällig)
assert.deepEqual(L.update(e, false, "2026-12-01"), { b: 0, due: "2026-12-02" });
assert.deepEqual(L.update(null, false, "2026-12-01"), { b: 0, due: "2026-12-02" });
// Zu spät wiederholt: trotzdem eine Stufe weiter, Abstand zählt ab heute
assert.deepEqual(L.update({ b: 1, due: "2026-11-02" }, true, "2026-11-20"), { b: 2, due: "2026-11-23" });
// Kaputte Einträge
for (const bad of [undefined, null, 5, "x", [], {}, { b: "a" }, { due: 7 }]) {
  const r = L.update(bad, true, "2026-11-01");
  assert.ok(typeof r.b === "number" && /^\d{4}-\d{2}-\d{2}$/.test(r.due), JSON.stringify(bad));
  assert.equal(L.isDue(bad, "2026-11-01"), false);
}
assert.equal(L.dueCount([{ due: "2026-11-01" }, { due: "2026-11-05" }, null, {}], "2026-11-02"), 1);
assert.equal(L.dueCount(undefined, "2026-11-02"), 0);
assert.equal(L.strength({ b: 9 }), 4);
assert.equal(L.strength({ b: -3 }), 0);
assert.equal(L.strength(null), 0);

// Einschätzung gegen Ergebnis
assert.equal(L.calib(3, 95).kind, "fit");
assert.equal(L.calib(2, 70).kind, "fit");
assert.equal(L.calib(1, 90).kind, "more");
assert.equal(L.calib(3, 40).kind, "less");
assert.equal(L.calib(2, 100).kind, "more");
assert.equal(L.calib(0, 50), null);
assert.equal(L.calib(2, NaN), null);
assert.equal(L.calib(undefined, 50), null);
for (const c of [1, 2, 3]) for (let p = 0; p <= 100; p += 10) assert.ok(L.calib(c, p).text.length > 10);

// Ziele und Tipps
assert.equal(L.goalById("selbst").id, "selbst");
assert.equal(L.goalById("gibtsnicht"), null);
assert.ok(L.HELPS.every((h) => L.goalById(h.id)), "jede Hilfe führt zu einem Ziel");
for (let i = -3; i < 40; i++) assert.ok(L.tip(i).length > 10);
assert.ok(L.tip("x").length > 10);

// Wochenansicht: Montag bis Sonntag, fällt nicht auf 0 nach einem freien Tag
const days = { "2026-11-09": 4, "2026-11-10": 2, "2026-11-12": 1 }; // Mo, Di, Do
let w = L.weekDays(days, "2026-11-12"); // Donnerstag
assert.equal(w.monday, "2026-11-09");
assert.equal(w.week.length, 7);
assert.equal(w.n, 3);
assert.deepEqual(w.week.map((d) => d.on), [true, true, false, true, false, false, false]);
assert.equal(w.week.filter((d) => d.today).length, 1);
w = L.weekDays(days, "2026-11-13"); // Freitag, heute noch nichts: bleibt bei 3
assert.equal(w.n, 3);
w = L.weekDays(days, "2026-11-15"); // Sonntag
assert.equal(w.monday, "2026-11-09");
w = L.weekDays(days, "2026-11-16"); // neue Woche
assert.equal(w.monday, "2026-11-16");
assert.equal(w.n, 0);
assert.equal(L.weekDays(null, "2026-11-12").n, 0);
assert.equal(L.weekDays({}, "kaputt").n, 0);
assert.equal(L.practiceDays({ a: 1, b: 0, c: 5 }), 2);
assert.equal(L.practiceDays(null), 0);

// Verlauf bleibt begrenzt
let meta = [];
for (let i = 0; i < 100; i++) meta = L.pushMeta(meta, { i }, 60);
assert.equal(meta.length, 60);
assert.equal(meta[0].i, 40);
assert.deepEqual(L.pushMeta("kaputt", { i: 1 }), [{ i: 1 }]);
assert.deepEqual(L.pushMeta([null, 3, { i: 2 }], { i: 1 }).map((m) => m.i), [2, 1]);

console.log("lernen ok");
