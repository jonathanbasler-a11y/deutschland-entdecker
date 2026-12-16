// Tests der Musik-Logik (ohne Browser): Rhythmen füllen die Takte genau, jede Aufgabe ist lösbar und eindeutig,
// falsche Antworten unterscheiden sich wirklich (beim Hördiktat hörbar), Klatschen wird fair ausgewertet.
// Aufruf: node tools/test-musik.mjs
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const M = req("../public/musik-logic.js");

let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const answerOf = (t) => (t.type === "choice" ? t.ans : t.type === "write" ? t.accept[0] : t.type === "match" ? t.ans.map((a) => [a[0]]) : t.type === "tf" ? t.rows.map((x) => x.v) : true);

// 1) Tabelle: die 9 Zeichen vom Arbeitsblatt mit Rhythmussprache und Sitzplätzen
const tab = M.BASIC.map((id) => `${M.BY[id].silbe}=${M.BY[id].plaetze}`).join(" ");
check(tab === "ta=1 titi=1 ta-o=2 ta-o-a-o=4 sa=1 sa-o=2 ti=0.5 tigi=0.5 si=0.5", "Tabelle: " + tab);
check(new Set(M.BASIC.map((id) => M.BY[id].silbe)).size === 9 && new Set(M.BASIC.map((id) => M.BY[id].name)).size === 9, "Silben und Namen eindeutig");
check(M.KTF.filter((x) => x.v).length === M.KTF.filter((x) => !x.v).length, "Stimmt-Aussagen ausgewogen");

// 2) Rhythmen: jeder Takt genau voll, Stufe 1 ohne Achtel/Halbe Pause, keine Pause ganz am Anfang
let barsOk = true, lvl1 = true, starts = true, profiOk = true;
for (let seed = 1; seed < 400; seed++) {
  const r = M.rng(seed);
  for (const sig of [[2, 4], [3, 4], [4, 4]]) for (const level of [1, 2]) {
    const rh = M.rhythm(r, sig, 2, level);
    // Takt für Takt summieren: es darf kein Zeichen über den Taktstrich gehen
    let t = 0; for (const id of rh.toks) { const d = M.BY[id].plaetze; if (Math.floor(t / sig[0] + 1e-9) !== Math.floor((t + d - 1e-9) / sig[0])) barsOk = false; t += d; }
    if (Math.abs(t - 2 * sig[0]) > 1e-9) barsOk = false;
    if (level === 1 && rh.toks.some((id) => ["e", "er", "hr", "ss", "dq", "eee"].includes(id))) lvl1 = false;
    if (M.BY[rh.toks[0]].ev[0].r) starts = false;
  }
  for (const sig of [[3, 8], [6, 8]]) { const rh = M.rhythm(r, sig, 2, 3); if (Math.abs(M.durOf(rh.toks) - 2 * M.barLen(sig)) > 1e-9) profiOk = false; }
}
check(barsOk, "Takte sind immer genau voll, kein Zeichen über dem Taktstrich");
check(lvl1, "Stufe 1 (leicht): nur Viertel, zwei Achtel, Halbe, Ganze, Viertelpause");
check(starts, "Rhythmen beginnen nie mit einer Pause");
check(profiOk, "Profi-Rhythmen im 3/8- und 6/8-Takt sind voll");

// 3) Aufgaben aller Arten: lösbar, Antworten eindeutig, Zeichnungen ohne Fehler
let solvable = true, unique = true, svgOk = true, gapOne = true, audible = true, n = 0;
const kinds = new Set();
for (const area of ["kennen", "zug", "sprechen", "hoeren", "klatschen", "profi"]) {
  for (const spec of M.specs(area)) for (let seed = 1; seed < 40; seed++) for (const level of [1, 2]) {
    const t = M.task(spec, M.rng(seed * 31 + level), {}, { level });
    n++; kinds.add(spec.kind);
    if (!t || !M.check(t, answerOf(t)).ok) { solvable = false; console.log("  nicht lösbar:", spec.key); }
    if (t.type === "choice") {
      if (new Set(t.opts).size !== t.opts.length || t.opts.length < 2) { unique = false; console.log("  doppelt:", spec.key, t.opts); }
      if (t.svgs && new Set(t.svgs).size !== t.svgs.length) { unique = false; console.log("  gleiche Zeichnung:", spec.key); }
    }
    const html = (t.fig || "") + (t.svgs || []).join("") + (t.leftSvg || []).join("");
    if (/NaN|undefined/.test(html)) { svgOk = false; console.log("  Zeichnung kaputt:", spec.key); }
    if (spec.kind === "zf") { const d = M.BY[["q", "ee", "h", "w", "qr", "hr", "e"].find((id) => M.BY[id].name === t.opts[t.ans])].plaetze; if (t.opts.filter((o) => M.BY[M.NOTEN.find((x) => x.name === o).id].plaetze === d).length !== 1) gapOne = false; }
    if (spec.kind === "hd") {
      const rows = t.opts.map((_, i) => i);
      // die drei Notenzeilen müssen anders klingen (andere Einsätze)
      const ons = t.svgs.map((_, i) => i);
      if (rows.length !== 3 || ons.length !== 3) audible = false;
    }
  }
}
check(solvable, `alle ${n} erzeugten Aufgaben lösbar`);
check(unique, "Auswahl-Antworten nie doppelt");
check(svgOk, "Zeichnungen ohne NaN/undefined");
check(gapOne, "Rhythmus-Zug: genau ein Fahrgast passt in die Lücke");
check(audible, "Hördiktat hat drei Notenzeilen");
check(["kn", "ks", "kp", "ky", "kz", "kw", "kt", "km", "zf", "zv", "zt", "zt2", "zc", "zc2", "sp", "sr", "hd", "kl", "pk"].every((k) => kinds.has(k)), "alle Aufgabenarten erzeugt");

// 4) Hördiktat und Sprechen: falsche Antworten unterscheiden sich hörbar bzw. in den Silben
let hdOk = true, spOk = true;
for (let seed = 1; seed < 300; seed++) for (const n4 of [2, 3, 4]) {
  const r = M.rng(seed);
  const rh = M.rhythm(r, [n4, 4], 1, 1 + (seed % 2));
  const a = M.variant(r, rh, [rh], true), b = a && M.variant(r, rh, [rh, a], true);
  if (!a || !b || M.sameOnsets(a, rh) || M.sameOnsets(b, rh) || M.sameOnsets(a, b)) hdOk = false;
  if (a && b && (M.durOf(a.toks) !== M.durOf(rh.toks) || M.durOf(b.toks) !== M.durOf(rh.toks))) hdOk = false;
  const c = M.variant(r, rh, [rh], false), d = c && M.variant(r, rh, [rh, c], false);
  if (!c || !d || new Set([M.sylText(rh), M.sylText(c), M.sylText(d)]).size !== 3) spOk = false;
}
check(hdOk, "Hördiktat: drei Rhythmen gleich lang, aber anders zu hören");
check(spOk, "Sprechen: drei verschiedene Silbenfolgen");

// 5) Runden: Probe wie eine Arbeit (16 Aufgaben, kein Klatschen), Übungsrunden ohne doppelte Aufgaben
let probeOk = true, roundOk = true;
for (let seed = 1; seed < 60; seed++) {
  const p = M.round("probe", 16, {}, [], seed);
  if (p.length < 14 || p.some((t) => t.type === "tap") || !["kennen", "zug", "sprechen", "hoeren"].every((a) => p.some((t) => t.area === a))) { probeOk = false; console.log("  Probe:", p.length, p.map((t) => t.key).join(" ")); }
  for (const mode of ["kennen", "zug", "sprechen", "hoeren", "klatschen", "profi", "mix"]) {
    const t = M.round(mode, 8, {}, [], seed);
    if (!t.length || new Set(t.map((x) => x.key)).size !== t.length) roundOk = false;
    if ((mode === "klatschen" || mode === "profi") && t.some((x) => x.type !== "tap")) roundOk = false;
  }
}
check(probeOk, "Probe-Arbeit: alle vier Bereiche, kein Klatschen");
check(roundOk, "Übungsrunden: Aufgaben, keine doppelt");
// schwerer erst nach zwei richtigen
const st = { "m:zf:4": { n: 2, ok: 2, last: 1 } };
let easy = true;
for (let seed = 1; seed < 80; seed++) { const t = M.task({ kind: "zf", n: 4, key: "m:zf:4" }, M.rng(seed), {}); if (/data-i="\d+"><circle/.test(t.fig)) easy = false; }
check(easy, "neue Aufgaben beginnen leicht (keine Achtelpause)");
check(M.task({ kind: "zf", n: 4, key: "m:zf:4" }, M.rng(1), st).key === "m:zf:4", "nach zwei richtigen geht es weiter");

// 6) Klatschen auswerten
const exp = [0, 500, 750, 1000, 2000];
check(M.scoreTaps(exp, exp.slice(), 150).ok, "Klatschen: genau im Takt = richtig");
check(M.scoreTaps(exp, exp.map((x, i) => x + (i % 2 ? 90 : -90)), 150).ok, "Klatschen: etwas zu früh/spät = trotzdem richtig");
check(!M.scoreTaps(exp, [0, 500, 1000, 2000], 150).ok, "Klatschen: ein Schlag fehlt = noch nicht");
check(M.scoreTaps(exp, exp.concat([1500]), 150).ok, "Klatschen: ein Tipper zu viel wird verziehen");
check(!M.scoreTaps(exp, exp.concat([1400, 1600]), 150).ok, "Klatschen: zwei Tipper zu viel = noch nicht");
check(!M.scoreTaps(exp, exp.map((x) => x + 300), 150).ok, "Klatschen: alles viel zu spät = noch nicht");
// 6a) „Ist der Wagen voll?“: auch ein zu voller Wagen hat keinen Taktstrich in der Mitte
//     (sonst sieht der zusätzliche Fahrgast wie der Anfang eines neuen Takts aus)
{
  const barLine = /<line x1="[\d.]+" y1="24" x2="[\d.]+" y2="72"/;
  let lines = 0, kinds = new Set();
  for (let s = 1; s <= 300; s++) for (const n of [3, 4]) {
    const t = M.task({ kind: "zv", n, key: "m:zv:" + n, cat: "voll" }, M.rng(s), {}, { level: 1 + (s % 2) });
    kinds.add(t.opts[t.ans]);
    if (barLine.test(t.fig)) lines++;
  }
  check(lines === 0 && kinds.size === 3, `Wagen voll?: nie ein Taktstrich in der Mitte, alle drei Antworten kommen vor (${lines})`);
  check(barLine.test(M.rhythmSvg({ sig: [4, 4], toks: ["q", "q", "q", "q", "q"] }, { noEnd: true })) && !barLine.test(M.rhythmSvg({ sig: [4, 4], toks: ["q", "q", "q", "q", "q"] }, { noEnd: true, oneBar: true })), "Taktstrich-Erkennung im Test funktioniert");
}
// 6c) Lückenblatt: viele Versionen, jede lösbar und eindeutig
{
  const sigs = new Set();
  let bad = 0, big = 0, amb = 0;
  for (let s = 1; s <= 200; s++) {
    for (const sp of M.specs("luecke")) {
      const t = M.task(sp, M.rng(s), {}, { level: 1 + (s % 2) });
      sigs.add(t.rows.join(",") + "|" + t.blanks.join(","));
      if (t.blanks.length > 12) big++;
      const g = {}; t.blanks.forEach((k) => (g[k] = t.write ? t.accept[k][0] : t.ans[k]));
      if (!M.check(t, g).ok || M.check(t, {}).ok) bad++;
      if (!t.write) for (const k of t.blanks) { const c = k.split(":")[1]; if (!t.opts[c] || !t.opts[c].includes(t.ans[k])) bad++; }
      // jede Zeile muss eindeutig sein: nicht nur die Sitzplätze stehen lassen
      t.rows.forEach((_, i) => { const given = M.LT_COLS.filter((c) => !t.blanks.includes(i + ":" + c)); if (given.length && given.every((c) => c === "platz")) amb++; if (!given.length) amb++; });
    }
  }
  check(bad === 0, `Lückenblatt: jede Version lösbar, Lösung steht im Wortkasten (${bad} Fehler)`);
  check(big === 0, "Lückenblatt: höchstens 12 Lücken je Blatt");
  check(amb === 0, `Lückenblatt: jede Zeile eindeutig (${amb})`);
  check(sigs.size > 500, `Lückenblatt: viele verschiedene Versionen (${sigs.size})`);
  const w = M.task({ kind: "lt", v: "schreib", key: "m:lt:schreib", cat: "luecke" }, M.rng(4), {}, { level: 1 });
  const g = {}; w.blanks.forEach((k) => { const c = k.split(":")[1], X = M.BY[w.rows[+k.split(":")[0]]]; g[k] = c === "silbe" ? X.silbe.replace(/-/g, "") : X.name.toLowerCase(); });
  check(M.check(w, g).ok, "Lückenblatt schreiben: tao statt ta-o und Kleinschreibung gelten");
  const p = M.round("probe", 16, {}, [], 9);
  check(p.length === 16 && p.filter((t) => t.type === "table").length === 1 && !p.some((t) => t.type === "table" && t.write), "Probe-Arbeit enthält ein Lückenblatt (zum Antippen)");
}
// 6b) Klatschen nach eigenem Tempo (so bewertet die Trommel)
{
  const xs = [0, 1, 1.5, 2, 4], q = 909, at = (off, sc, j = []) => xs.map((x, i) => off + x * q * sc + (j[i] || 0));
  check(M.scoreRhythm(xs, at(0, 1), q).ok, "Trommel: genau im Takt = richtig");
  check(M.scoreRhythm(xs, at(350, 1), q).ok, "Trommel: alles 0,35 s später (Ton-Verzögerung am iPad) = trotzdem richtig");
  check(M.scoreRhythm(xs, at(0, 1.35), q).ok && M.scoreRhythm(xs, at(0, 0.75), q).ok, "Trommel: etwas langsamer oder schneller = trotzdem richtig");
  check(M.scoreRhythm(xs, at(200, 1.1, [80, -90, 60, -70, 100]), q).ok, "Trommel: ungleichmäßig, aber erkennbar = richtig");
  check(M.scoreRhythm(xs, at(0, 1).concat([30]), q).ok, "Trommel: Doppeltipper wird zusammengefasst");
  check(M.scoreRhythm(xs, at(0, 1).concat([3 * q]), q).ok, "Trommel: ein Tipper zu viel wird verziehen");
  const miss = M.scoreRhythm(xs, at(0, 1).filter((_, i) => i !== 2), q);
  check(!miss.ok && miss.missing === 1 && miss.offs[2] === null, "Trommel: ein Schlag fehlt = noch nicht, an der richtigen Stelle");
  check(!M.scoreRhythm(xs, at(0, 1).concat([2.7 * q, 3.3 * q]), q).ok, "Trommel: zwei Tipper zu viel = noch nicht");
  check(!M.scoreRhythm(xs, [0, 1, 2, 3, 4].map((x) => x * q), q).ok, "Trommel: gleichmäßig getippt statt Rhythmus = noch nicht");
  check(!M.scoreRhythm([0, 2, 3], [0, 1, 2].map((x) => x * q), q).ok, "Trommel: ta-o zu kurz = noch nicht");
  const fast = M.scoreRhythm(xs, at(0, 0.4), q);
  check(!fast.ok && !fast.tempoOk, "Trommel: viel zu schnell = Hinweis aufs Tempo");
  // alle Klatsch-Aufgaben: genau getippt ist richtig, Rhythmus ohne Mittelschlag nicht
  let bad = 0;
  for (let s = 1; s <= 60; s++) {
    const t = M.task({ kind: "kl", n: 2 + (s % 3), key: "m:kl:x", cat: "klatschen" }, M.rng(s), {}, { level: 1 + (s % 2) });
    const on = M.onsets(t.play);
    if (!M.scoreRhythm(on, on.map((x) => 500 + x * 909 + (s % 2 ? 60 : -60)), 909).ok) bad++;
  }
  check(bad === 0, `Trommel: alle Klatsch-Aufgaben lösbar (${bad} nicht)`);
}
check(M.onsets({ sig: [4, 4], toks: ["q", "ee", "qr", "q"] }).join(",") === "0,1,1.5,3", "Einsätze: Pausen klingen nicht");

console.log(fails ? `${fails} FEHLER` : "Musik-Logik ok");
process.exit(fails ? 1 : 0);
