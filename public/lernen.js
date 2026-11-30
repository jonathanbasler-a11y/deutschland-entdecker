// „Lernen lernen“: Wiederholen in Abständen, Einschätzung gegen Ergebnis, Mini-Ziele, Lern-Tipps, Wochenansicht.
// Reine Logik ohne Oberfläche. Läuft im Browser und in Node (tools/test-lernen.mjs).
// Datumsangaben sind Tagesschlüssel "JJJJ-MM-TT" in der Ortszeit des Geräts.
(function (root) {
  "use strict";

  const INTERVALS = [1, 3, 7, 14]; // Tage bis zur nächsten Wiederholung
  const MAXBOX = INTERVALS.length;

  function parse(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
  }
  function fmt(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function addDays(key, n) {
    const d = parse(key);
    if (!d) return key;
    d.setDate(d.getDate() + n);
    return fmt(d);
  }

  // ---------- Wiederholen mit Abständen ----------
  // Eintrag: { b: 0..4 (Stufe), due: Tag der nächsten Wiederholung }.
  // Richtig: eine Stufe weiter, aber nur, wenn die Wiederholung auch fällig war (nicht beim Üben am selben Tag).
  // Falsch: zurück auf Stufe 0, morgen wieder. Kein Strafen-Gefühl, die Aufgabe kommt nur wieder.
  function update(entry, ok, today) {
    const e = entry && typeof entry === "object" ? entry : null;
    if (!ok) return { b: 0, due: addDays(today, 1) };
    if (!e || !e.due) return { b: 1, due: addDays(today, INTERVALS[0]) };
    if (e.due > today) return { b: e.b || 0, due: e.due };
    const b = Math.min(MAXBOX, (e.b || 0) + 1);
    return { b, due: addDays(today, INTERVALS[Math.min(b, MAXBOX) - 1]) };
  }
  const isDue = (e, today) => !!(e && typeof e.due === "string" && e.due <= today);
  const dueCount = (entries, today) => (entries || []).filter((e) => isDue(e, today)).length;
  // Stufe 0 bis 4 als Anzeige: wie fest sitzt es?
  const strength = (e) => (e && typeof e.b === "number" ? Math.max(0, Math.min(MAXBOX, e.b)) : 0);

  // ---------- Einschätzung gegen Ergebnis ----------
  // conf: 1 unsicher, 2 geht so, 3 sicher. pct: Ergebnis in Prozent (ohne Hilfe richtig).
  const EXPECT = { 1: 40, 2: 70, 3: 90 };
  function calib(conf, pct) {
    if (!EXPECT[conf] || typeof pct !== "number" || !isFinite(pct)) return null;
    const diff = pct - EXPECT[conf];
    if (diff > 15) return { kind: "more", text: "Du kannst mehr, als du dachtest. Das darfst du dir ruhig zutrauen!" };
    if (diff < -15) return { kind: "less", text: "Das war schwerer, als es sich anfühlte. Gut, dass du es jetzt weißt: Das üben wir noch." };
    return { kind: "fit", text: "Deine Einschätzung passt genau. Du merkst, wie sicher du bist." };
  }

  // ---------- Mini-Ziele, Hilfen, Tipps ----------
  const GOALS = [
    { id: "selbst", text: "Erst selbst überlegen, dann den Tipp lesen" },
    { id: "langsam", text: "Langsam und genau lesen" },
    { id: "pruefen", text: "Am Ende kurz nachprüfen" },
  ];
  const goalById = (id) => GOALS.find((g) => g.id === id) || null;
  // Was hilft beim nächsten Mal? Die Wahl wird das vorgeschlagene Ziel der nächsten Runde.
  const HELPS = [
    { id: "selbst", text: "Erst selbst probieren" },
    { id: "langsam", text: "Langsamer lesen" },
    { id: "pruefen", text: "Mehr nachprüfen" },
  ];
  const TIPS = [
    "Erst selbst überlegen, dann nachschauen: So bleibt mehr hängen.",
    "Fehler zeigen dir, was du noch üben kannst. Sie sind Wegweiser.",
    "Morgen noch einmal fragen: Dann bleibt es viel länger im Kopf.",
    "Kurz üben und oft üben ist besser als einmal ganz lange.",
    "Erkläre dir die Aufgabe selbst in eigenen Worten.",
    "Ein Beispiel hilft: Schau dir erst an, wie es geht, dann probiere es allein.",
    "Mischen hilft: Wenn alles durcheinander drankommt, lernst du, die Aufgaben zu unterscheiden.",
    "Ein Bild im Kopf hilft beim Merken. Mal dir die Sache auf.",
    "Eine kleine Pause macht den Kopf frei.",
  ];
  const tip = (seed) => TIPS[Math.abs(Math.floor(+seed || 0)) % TIPS.length];

  // ---------- Wochenansicht statt Serie ----------
  // days: { "JJJJ-MM-TT": Anzahl }. Woche von Montag bis Sonntag. Fällt nie auf 0 zurück, solange diese Woche geübt wurde.
  function weekDays(days, today) {
    const t = parse(today);
    if (!t) return { n: 0, week: [], monday: "" };
    const back = (t.getDay() + 6) % 7; // Montag = 0
    const monday = addDays(today, -back), week = [];
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const k = addDays(monday, i), on = !!(days && days[k]);
      week.push({ key: k, on, today: k === today });
      if (on) n++;
    }
    return { n, week, monday };
  }
  const practiceDays = (days) => Object.keys(days || {}).filter((k) => days[k]).length;

  // ---------- Verlauf ----------
  function pushMeta(meta, entry, max) {
    const l = Array.isArray(meta) ? meta.filter((m) => m && typeof m === "object") : [];
    l.push(entry);
    return l.slice(-(max || 60));
  }

  const api = { INTERVALS, addDays, update, isDue, dueCount, strength, calib, GOALS, goalById, HELPS, TIPS, tip, weekDays, practiceDays, pushMeta };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Lernen = api;
})(typeof self !== "undefined" ? self : this);
