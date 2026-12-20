// Tests der Reli-Logik (ohne Browser). Das echte Lied ist geschützt und steht NICHT hier:
// Getestet wird mit einem erfundenen Beispiellied, das genauso aufgebaut ist (Strophen, Refrain mehrmals, Outro aus dem Refrain).
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url);
const R = req("../public/reli-logic.js");
const L = req("../public/logic.js");

let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// erfundenes Lied (eigener Text, nur zum Testen)
const REFRAIN = ["Leuchtturm, Leuchtturm, zeig uns den Weg,", "über das Wasser zum sicheren Steg.", "Wenn es stürmt und die Wellen schlagen,", "wirst du uns durch die Nacht hindurch tragen."];
const SONG = [
  "Strophe 1", "Am Hafen stand ein alter Turm,", "er trotzte jedem Herbststurm,", "die Fischer sahen schon von fern", "sein Licht so hell wie einen Stern.",
  "Refrain:", ...REFRAIN, "",
  "2. Strophe", "Der Wärter stieg die Treppen hoch,", "zweihundert Stufen, immer noch,", "er putzte jeden Abend Glas", "und sang dabei ein Lied zum Spaß.",
  "[Refrain]", ...REFRAIN,
  "Strophe 3", "Heute ist der Wärter weg,", "die Lampe läuft am selben Fleck,", "doch wer sie sieht im Abendrot,", "denkt an den Wärter und sein Boot.",
  "Refrain", ...REFRAIN,
  "Outro (leise)", ...REFRAIN.slice(2),
].join("\n");

// 1) Zerlegen: Überschriften sind kein Text, Refrain und Outro zählen einmal
const m = R.parseSong(SONG);
check(m.sections.map((s) => s.label).join("|") === "Strophe 1|Refrain|Strophe 2|Strophe 3", "Teile erkannt: " + m.sections.map((s) => s.label).join(", "));
check(m.sections[1].kind === "refrain" && m.sections[1].reps === 4, "Refrain einmal gespeichert, kommt 4-mal (mit Outro)");
check(m.lineCount === 16 && m.repeats === 3, "16 eigene Zeilen, 3 Wiederholungen weggelassen");
check(!m.sections.some((s) => s.lines.some((l) => R.HEAD.test(l))), "keine Überschrift als Liedzeile");
check(/Refrain: 4 Zeilen \(kommt 4-mal\)/.test(R.summary(m)), "Zusammenfassung für die Eltern: " + R.summary(m));
for (const h of ["Strophe 1", "Refrain:", "[Chorus]", "Outro (A cappella)", "2. Strophe", "1.", "Bridge", "Refrain (2x)", "Intro:"]) check(R.HEAD.test(h) || /^\d+\.$/.test(h), "Überschrift erkannt: " + h);
for (const l of ["Verse sind schön, sagt der Dichter", "Ende gut, alles gut, wir singen weiter", "Refrains sind leicht zu merken, oder?"]) check(!R.HEAD.test(l), "keine Überschrift: " + l);
// ohne Überschriften, nur Leerzeilen: wiederholter Teil wird zum Refrain
{
  const a = ["eins zwei drei vier", "fünf sechs sieben acht"], rf = ["Hallo hallo wir singen laut", "weil jeder sich das traut"];
  const p = R.parseSong([...a, "", ...rf, "", "neun zehn elf zwölf", "dreizehn vierzehn", "", ...rf].join("\n"));
  check(p.sections.length === 3 && p.sections[1].kind === "refrain" && p.sections[1].label === "Refrain", "ohne Überschriften: Wiederholung wird als Refrain erkannt (" + p.sections.map((s) => s.label).join(", ") + ")");
}
// Windows-Zeilenenden, HTML-Zeichen, zu lange Zeilen
{
  const lines = R.toLines("Strophe 1\r\n<b>Fett</b> und `Code`\r\n\r\n\r\n" + "x".repeat(500));
  check(lines.length === 4 && lines[1] === "bFett/b und Code" && lines[2] === "" && lines[3].length === 200, "Zeilen säubern: \\r\\n, < > ` weg, doppelte Leerzeilen zusammen, Länge begrenzt");
  check(R.toLines(Array.from({ length: 1000 }, (_, i) => "Zeile " + i).join("\n")).length === 300, "höchstens 300 Zeilen");
}

// 2) Jede Liedaufgabe ist lösbar und eindeutig
const specs = R.liedSpecs(m), kinds = {};
let bad = 0;
for (const sp of specs) {
  kinds[sp.kind] = (kinds[sp.kind] || 0) + 1;
  for (let sd = 1; sd <= 5; sd++) {
    const t = R.liedTask(m, sp, R.rng(sd * 97 + sp.key.length));
    if (!t) { bad++; console.log("  keine Aufgabe", sp.key); continue; }
    assert.ok(t.q && t.key === sp.key && t.area === "lied");
    if (t.type === "choice") {
      assert.equal(t.opts.length, 4, "4 Antworten " + t.key);
      assert.equal(new Set(t.opts.map(L.norm)).size, 4, "Antworten verschieden " + t.key);
      assert.ok(R.check(t, t.ans).ok && t.opts.every((_, i) => i === t.ans || !R.check(t, i).ok), "nur eine richtig " + t.key);
      if (sp.kind === "next") {
        // keine falsche Antwort darf an anderer Stelle im Lied auf dieselbe Zeile folgen
        const ctx = L.norm(t.quote[t.quote.length - 2]);
        for (const s of m.sections) s.lines.forEach((l, i) => { if (L.norm(l) === ctx && i + 1 < s.lines.length) assert.ok(L.norm(s.lines[i + 1]) === L.norm(t.opts[t.ans]) || !t.opts.some((o, j) => j !== t.ans && L.norm(o) === L.norm(s.lines[i + 1])), "eindeutig " + t.key); });
      }
    }
    if (t.type === "write") {
      assert.ok(R.check(t, t.accept[0]).ok, "Lösung richtig " + t.key);
      assert.ok(t.quote.some((q) => q.includes("＿＿＿")), "Lücke sichtbar " + t.key);
      assert.ok(!t.quote.join(" ").includes(" " + t.accept[0] + " ") || t.quote.length > 1, "Lösungswort nicht in der Lückenzeile " + t.key);
      assert.ok(!R.check(t, "Banane").ok, "falsches Wort falsch " + t.key);
    }
    if (t.type === "order") { assert.ok(R.check(t, t.items.slice()).ok && !R.check(t, t.items.slice().reverse()).ok && t.items.length >= 3); assert.equal(t.pool.slice().sort().join("|"), t.items.slice().sort().join("|")); }
    if (t.type === "line") assert.ok(R.check(t, t.ans).ok);
    if (t.type === "self") assert.ok(t.model && R.check(t, true).ok && !R.check(t, false).ok);
  }
}
check(bad === 0, "jeder Bauplan ergibt eine Aufgabe");
check(["first", "next", "gap", "line", "where", "order", "recite", "rhyme", "rgap"].every((k) => kinds[k] > 0), "alle Arten von Liedaufgaben: " + JSON.stringify(kinds));

// 2b) Reime
{
  const same = [["Kaiser", "leiser"], ["Tod", "droht"], ["Thesen", "lesen"], ["Bibel", "Fibel"], ["abgewogen", "Theologen"], ["verstecken", "entdecken"], ["wiederentdeckt", "steckt"], ["Turm", "Herbststurm"], ["Weg", "Steg"], ["Glas", "Spaß"]];
  const diff = [["Mönch", "guter"], ["formuliert", "Kirche"], ["Weg", "Wellen"], ["tragen", "Turm"], ["Stern", "Steg"]];
  check(same.every(([a, b]) => R.rhymeKey(a) === R.rhymeKey(b)), "Reime erkannt: " + same.map((x) => x.join("/")).join(", "));
  check(diff.every(([a, b]) => R.rhymeKey(a) !== R.rhymeKey(b)), "keine falschen Reime: " + diff.map((x) => x.join("/")).join(", "));
  const pairs = R.rhymes(m).map((x) => x.a + "/" + x.b);
  check(["Turm/Herbststurm", "fern/Stern", "Weg/Steg", "schlagen/tragen", "hoch/noch", "Glas/Spaß", "weg/Fleck", "Abendrot/Boot"].every((x) => pairs.includes(x)), "Reimpaare im Beispiellied: " + pairs.join(", "));
  const t = R.liedTask(m, R.liedSpecs(m).find((x) => x.kind === "rhyme"), R.rng(4));
  check(t.opts.filter((o) => R.rhymeKey(o) === R.rhymeKey(t.q.match(/„(.+)“/)[1])).length === 1, "Reimfrage: genau eine Antwort reimt sich");
  const g = R.liedTask(m, R.liedSpecs(m).find((x) => x.kind === "rgap"), R.rng(4));
  check(g.quote[g.quote.length - 1].includes("＿＿＿") && R.check(g, g.accept[0]).ok && !g.quote.join(" ").endsWith(g.accept[0]), "Reimwort-Lücke: letztes Wort fehlt, Lösung richtig");
}
check(specs.filter((s) => s.kind === "gap").length >= 14, "Lückentext für fast jede Zeile");

// 3) Tolerant schreiben: Groß/klein, Satzzeichen, kleine Tippfehler zählen nicht
{
  const t = { type: "line", ans: "über das Wasser zum sicheren Steg." };
  check(R.check(t, "uber das wasser zum sicheren steg").ok, "ganze Zeile: ohne Umlaut, klein, ohne Punkt");
  check(R.check(t, "über das Wasser zum sicheren Stg").ok && R.check(t, "über das Wasser zum sichern Steg.").close, "ganze Zeile: kleiner Tippfehler zählt, wird aber gezeigt");
  check(!R.check(t, "über das Meer zum Hafen").ok && !R.check(t, "").ok, "ganze Zeile: andere Wörter sind falsch");
  const w = { type: "write", accept: ["Leuchtturm"], others: [] };
  check(R.check(w, "leuchtturm").ok && R.check(w, "Leuchturm").ok && !R.check(w, "Wellen").ok, "Lückenwort: klein und mit Tippfehler richtig, anderes Wort falsch");
  const lat = R.inhaltTask({ kind: "w", id: "w_fide", key: "c:w_fide" }, R.rng(1));
  check(R.check(lat, "fide").ok && R.check(lat, "Fide").ok && !R.check(lat, "gratia").ok, "sola ＿＿＿: „gratia“ zählt nicht als Tippfehler von „fide“");
  const jj = R.inhaltTask({ kind: "w", id: "w_joerg", key: "c:w_joerg" }, R.rng(1));
  check(R.check(jj, "Jörg").ok && R.check(jj, "jorg").ok && R.check(jj, "Junker Jörg").ok, "Junker Jörg: mit und ohne Umlaut");
}

// 4) Fragen zum Inhalt: alle lösbar, eindeutig, Wahr/Falsch ausgewogen
{
  check(R.CHOICE.length >= 30, `mindestens 30 Auswahlfragen (${R.CHOICE.length})`);
  check(new Set(R.CHOICE.map((c) => c.id)).size === R.CHOICE.length && new Set(R.CHOICE.map((c) => c.q)).size === R.CHOICE.length, "Auswahlfragen ohne doppelte Frage");
  check(R.CHOICE.every((c) => c.wrong.length === 3 && new Set([c.ans, ...c.wrong].map(L.norm)).size === 4), "jede Auswahlfrage hat 3 verschiedene falsche Antworten");
  const tv = R.TF.filter((x) => x.v).length, tf = R.TF.length - tv;
  check(Math.abs(tv - tf) <= 1 && R.TF.length >= 16, `Wahr/Falsch ausgewogen (${tv} stimmt, ${tf} stimmt nicht)`);
  check(R.WRITE.every((w) => w.accept.length && !w.others.some((o) => w.accept.includes(o))), "Schreibfragen: Lösung nie unter den anderen Wörtern");
  check(R.SOLI.length === 4 && R.SOLI.map((x) => x.la).join(",") === "sola gratia,solus Christus,sola scriptura,sola fide", "die vier Grundsätze");
  const sp = R.inhaltSpecs();
  let ok = true;
  for (const s of sp) for (let sd = 1; sd <= 8; sd++) {
    const t = R.inhaltTask(s, R.rng(sd));
    if (!t || !t.q) { ok = false; console.log("  fehlt", s.key); continue; }
    if (t.type === "choice" && !(R.check(t, t.ans).ok && t.opts.filter((_, i) => R.check(t, i).ok).length === 1)) ok = false;
    if (t.type === "write" && !R.check(t, t.accept[0]).ok) ok = false;
    if (t.type === "tf" && !(R.check(t, t.rows.map((x) => x.v)).ok && t.rows.some((x) => x.v) && t.rows.some((x) => !x.v) && new Set(t.rows).size === 3)) ok = false;
    if (t.type === "order" && !R.check(t, t.items).ok) ok = false;
    if (t.type === "match" && !(R.check(t, t.ans.map((a) => a.slice())).ok && !R.check(t, t.ans.map((a) => [(a[0] + 1) % 4])).ok)) ok = false;
    if (!R.solution(t)) ok = false;
  }
  check(ok, "jede Inhaltsfrage lösbar und eindeutig (mit 8 Zufallszahlen)");
  { const zKeys = new Set(R.CHOICE.filter((c) => c.z).map((c) => "c:" + c.id).concat(R.WRITE.filter((w) => w.z).map((w) => "c:" + w.id)));
    check(zKeys.size >= 1 && R.inhaltSpecs({ noZ: true, noSelf: true }).every((s) => !zKeys.has(s.key) && s.cat !== "self"), "Probe ohne Zusatzwissen und ohne eigene Sätze in der Mitte"); }
}

// 4a) Zwei Kirchenmänner (Wer sagt das?) und Leben damals
{
  check(R.WER.filter((x) => x.w === "L" && x.m).length >= 3 && R.WER.filter((x) => x.w === "A" && x.m).length >= 3, "Sprechblasen vom Arbeitsblatt: je 3 von Luther und vom Ablassprediger");
  let ok = true;
  for (const s of R.inhaltSpecs().filter((x) => x.kind === "wer" || x.kind === "wsort")) for (let sd = 1; sd <= 8; sd++) {
    const t = R.inhaltTask(s, R.rng(sd));
    if (t.type === "match") { if (!(t.left.length === 4 && R.check(t, t.ans.map((a) => a.slice())).ok && !R.check(t, t.ans.map((a) => [1 - a[0]])).ok && t.ans.filter((a) => a[0] === 0).length === 2)) ok = false; }
    else if (!(t.opts.length === 2 && R.check(t, t.ans).ok && !R.check(t, 1 - t.ans).ok && t.quote)) ok = false;
  }
  check(ok, "Wer sagt das? Auswahl und Zuordnen eindeutig");
  check(R.DCHOICE.length >= 20 && new Set(R.DCHOICE.map((c) => c.id)).size === R.DCHOICE.length && new Set(R.DCHOICE.map((c) => c.q)).size === R.DCHOICE.length, `Leben damals: ${R.DCHOICE.length} verschiedene Auswahlfragen`);
  check(R.DCHOICE.every((c) => c.wrong.length === 3 && new Set([c.ans, ...c.wrong].map(L.norm)).size === 4), "Leben damals: jede Auswahlfrage hat 3 verschiedene falsche Antworten");
  const tv = R.DTF.filter((x) => x.v).length, tf = R.DTF.length - tv;
  check(Math.abs(tv - tf) <= 1 && R.DTF.length >= 16, `Leben damals: Wahr/Falsch ausgewogen (${tv} stimmt, ${tf} stimmt nicht)`);
  check(R.DMATCH.every((x) => x.pairs.length === 4 && new Set(x.pairs.map((p) => p[1])).size === 4), "Leben damals: Zuordnungen mit 4 verschiedenen Paaren");
  ok = true;
  for (const s of R.damalsSpecs()) for (let sd = 1; sd <= 8; sd++) {
    const t = R.damalsTask(s, R.rng(sd));
    if (!t || !t.q || t.area !== "damals") { ok = false; console.log("  fehlt", s.key); continue; }
    if (t.type === "choice" && !(R.check(t, t.ans).ok && t.opts.filter((_, i) => R.check(t, i).ok).length === 1)) ok = false;
    if (t.type === "write" && !R.check(t, t.accept[0]).ok) ok = false;
    if (t.type === "tf" && !(R.check(t, t.rows.map((x) => x.v)).ok && t.rows.some((x) => x.v) && t.rows.some((x) => !x.v))) ok = false;
    if (t.type === "match" && !(R.check(t, t.ans.map((a) => a.slice())).ok && !R.check(t, t.ans.map((a) => [(a[0] + 1) % 4])).ok)) ok = false;
    if (t.type === "self" && !t.model) ok = false;
    if (!R.solution(t)) ok = false;
  }
  check(ok, "Leben damals: jede Aufgabe lösbar und eindeutig (mit 8 Zufallszahlen)");
  const h = R.damalsTask({ kind: "w", id: "d_hoelle", key: "d:d_hoelle" }, R.rng(1));
  check(R.check(h, "Hölle").ok && R.check(h, "holle").ok && !R.check(h, "Himmel").ok, "Hölle: ohne Umlaut richtig, Himmel falsch");
}

// 4b) Wichtige Wörter: jeder Begriff mit Erklärung, alle Aufgaben eindeutig
{
  check(R.BEGRIFFE.length >= 20 && ["Mönch", "Kloster", "Papst", "Kaiser", "These", "Kirchenbann", "Theologe", "Junker", "Bibel", "Gnade", "Glaube", "Ablassprediger", "Pest", "Fürst", "Brunnen"].every((w) => R.BEGRIFFE.some((b) => b.t === w)), `Grundbegriffe vorhanden (${R.BEGRIFFE.length})`);
  check(new Set(R.BEGRIFFE.map((b) => b.t)).size === R.BEGRIFFE.length && new Set(R.BEGRIFFE.map((b) => b.d)).size === R.BEGRIFFE.length, "Begriffe und Erklärungen ohne Doppelte");
  let ok = true;
  for (const sp of R.begriffSpecs()) for (let sd = 1; sd <= 6; sd++) {
    const t = R.begriffTask(sp, R.rng(sd));
    if (t.type === "choice" && !(new Set(t.opts).size === 4 && t.opts.filter((_, i) => R.check(t, i).ok).length === 1)) ok = false;
    if (t.type === "write" && !(R.check(t, t.accept[0]).ok && t.accept.every((a) => R.check(t, a).ok))) ok = false;
    if (t.type === "write" && R.BEGRIFFE.some((b) => b.t !== t.accept[0] && !t.accept.includes(b.t) && R.check(t, b.t).ok)) { ok = false; console.log("  anderes Wort zählt:", t.accept[0]); }
  }
  check(ok, "jede Wörter-Aufgabe lösbar und eindeutig, kein anderer Begriff gilt als Tippfehler");
  const w = R.begriffTask(R.begriffSpecs().find((x) => x.kind === "bwrite" && R.BEGRIFFE[x.i].t === "Mönch"), R.rng(1));
  check(R.check(w, "Monch").ok && R.check(w, "mönch").ok && !R.check(w, "Papst").ok, "„Mönch“ auch ohne Umlaut und klein richtig");
}

// 4c) Bedeutung von Liedzeilen: Stelle wird im eingefügten Text gefunden, Erklärung eindeutig
// (Testtext aus den Stichwörtern gebaut, nicht das echte Lied)
const BEDTXT = "Strophe 9\n" + R.BEDEUTUNG.map((d, i) => `kurz ${i}\nZeile ${i} mit ${d.m.join(" und ")} darin\nnoch eine Zeile Nummer ${i}.`).join("\n");
{
  const bm = R.parseSong(BEDTXT), specs = R.bedSpecs(bm);
  check(specs.length === R.BEDEUTUNG.length, `jede Stelle im Testtext gefunden (${specs.length} von ${R.BEDEUTUNG.length})`);
  const q = R.findQuote(bm, R.BEDEUTUNG[0]);
  check(q.length === 2 && q[0] === "kurz 0", "kurze Zeile davor (Satzanfang) wird mit gezeigt");
  let ok = true;
  for (const sp of specs) for (let sd = 1; sd <= 6; sd++) {
    const t = R.bedTask(bm, sp, R.rng(sd));
    if (!t || new Set(t.opts).size !== 4 || t.opts.filter((_, i) => R.check(t, i).ok).length !== 1 || !t.quote.length) ok = false;
  }
  check(ok, "jede Bedeutungsfrage hat 4 verschiedene Antworten, genau eine richtig");
  check(R.BEDEUTUNG.every((d) => d.w !== d.a) && new Set(R.BEDEUTUNG.map((d) => d.a)).size === R.BEDEUTUNG.length, "Erklärungen verschieden, Missverständnis nie gleich der Erklärung");
  check(R.bedSpecs(m).length === 0, "Lied ohne passende Stellen: keine Bedeutungsfragen");
}

// 5) Runden: richtige Länge, keine Wiederholung, gemischt, Probe mit Lied und Inhalt
{
  const lines = R.toLines(SONG);
  const lines2 = R.toLines(SONG + "\n" + BEDTXT);
  for (const mode of ["lied", "inhalt", "bedeutung", "begriffe", "damals", "probe"]) {
    const n = mode === "probe" ? 16 : 8;
    for (let sd = 1; sd <= 40; sd++) {
      const r = R.round(mode, mode === "bedeutung" || mode === "probe" ? lines2 : lines, n, {}, [], sd);
      assert.equal(r.length, n, `${mode} hat ${n} Aufgaben (Zufall ${sd}): ${r.length}`);
      assert.equal(new Set(r.map((t) => t.key)).size, n, "keine doppelte Aufgabe");
      if (mode === "lied") assert.ok(r.every((t) => t.area === "lied" && t.type !== "self"));
      if (mode === "inhalt") assert.ok(r.every((t) => t.area === "inhalt"));
      if (mode === "begriffe") assert.ok(r.every((t) => t.area === "begriffe"));
      if (mode === "damals") assert.ok(r.every((t) => t.area === "damals"));
      if (mode === "probe") { assert.ok(["lied", "inhalt", "bedeutung", "begriffe", "damals"].every((a) => r.some((t) => t.area === a)), "Probe mischt alles: " + r.map((t) => t.area).join(",")); assert.ok(r.filter((t) => t.type === "self").length === 1 && r[n - 1].type === "self"); assert.ok(!r.some((t) => t.z)); }
      if (mode === "bedeutung") assert.ok(r.filter((t) => t.area === "bedeutung").length >= 4 && r.slice(0, -1).every((t) => t.area === "bedeutung" || t.area === "inhalt") && r[n - 1].type === "self" && r[n - 1].say);
    }
  }
  check(true, "Runden: Länge, ohne Doppelte, richtige Bereiche, Probe mischt Lied, Bedeutung, Wörter, Inhalt und Leben damals (je 40 Zufallszahlen)");
  // Abwechslung: über 10 Lied-Runden viele verschiedene Aufgaben und Arten
  const keys = new Set(), types = new Set();
  for (let sd = 1; sd <= 10; sd++) for (const t of R.round("lied", lines, 8, {}, [], sd)) { keys.add(t.key); types.add(t.type); }
  check(keys.size >= 35 && types.size >= 4, `Abwechslung im Lied: ${keys.size} verschiedene Aufgaben, Arten: ${[...types].join(", ")}`);
  // ohne Liedtext: nur Inhalt, auch in der Probe
  for (const mode of ["lied", "bedeutung", "mix", "probe"]) { const r = R.round(mode, [], 8, {}, [], 3); check(r.length === 8 && r.every((t) => t.area === "inhalt" || (mode === "probe" && (t.area === "begriffe" || t.area === "damals"))), `ohne Liedtext: ${mode} übt nur Inhalt${mode === "probe" ? ", Wörter und Leben damals" : ""}`); }
  // oft falsch kommt öfter, eben gesehen seltener
  const wrongKey = "c:moench", stats = { [wrongKey]: { n: 3, ok: 0, last: 0 } };
  let withW = 0, recentW = 0;
  for (let sd = 1; sd <= 300; sd++) { if (R.round("inhalt", [], 8, stats, [], sd).some((t) => t.key === wrongKey)) withW++; if (R.round("inhalt", [], 8, {}, [wrongKey], sd).some((t) => t.key === wrongKey)) recentW++; }
  check(withW > recentW * 3, `falsch beantwortete Fragen kommen öfter (${withW}) als eben gesehene (${recentW})`);
}

// Laut Lehrkraft kommen keine griechischen Übersetzungen dran: keine Aufgabe darf Griechisch oder die Lukas-Übersetzung abfragen
{
  const lines = R.toLines(SONG);
  const GRIECH = /griech|[\u0370-\u03ff\u1f00-\u1fff]|lukas|weihnacht|krippe/i;
  let bad = [];
  for (const mode of ["lied", "inhalt", "bedeutung", "begriffe", "damals", "probe", "neu"]) for (let sd = 1; sd <= 60; sd++) {
    for (const t of R.round(mode, lines, mode === "probe" ? 16 : 8, {}, [], sd)) {
      const shown = [t.q, t.explain, t.tip, t.ans, ...(t.opts || []), ...(t.left || []), ...(t.right || []), ...(t.items || []), ...(t.accept || [])].filter((x) => typeof x === "string").join(" ");
      if (GRIECH.test(shown) && !/Sprache schrieb Luther die vier/.test(t.q || "")) bad.push(t.key);
    }
  }
  check(bad.length === 0, "keine griechischen Übersetzungen mehr in Reli" + (bad.length ? ": " + [...new Set(bad)].join(", ") : ""));
  check(!R.inhaltSpecs().some((x) => /^c:(gr|lukas|griech|z_urtext|w_krippe|w_griech)/.test(x.key)) && !R.begriffSpecs().some((x) => R.BEGRIFFE[x.i].raus), "griechische Aufgaben und Begriffe nicht mehr in der Auswahl");
}

// Die Form verrät die Lösung nicht: Beginnt die Antwort mit Ja/Nein/Weil/Damit/Zum …, beginnt mindestens eine falsche Antwort genauso
{
  const MARK = new Set("ja nein weil damit zum zur aus als für mit".split(" "));
  const f = (x) => x.replace(/^[„"]/, "").split(/[ ,.:]/)[0].toLowerCase();
  const bad = [...R.CHOICE, ...R.DCHOICE].filter((c) => MARK.has(f(c.ans)) && !c.wrong.some((w) => f(w) === f(c.ans))).map((c) => c.id);
  check(bad.length === 0, "Auswahl: Satzanfang der Lösung kommt auch bei einer falschen Antwort vor" + (bad.length ? ": " + bad.join(", ") : ""));
  const lists = new Set(); for (let sd = 1; sd <= 30; sd++) lists.add(R.inhaltTask({ kind: "rl", i: 0, key: "c:rl0" }, R.rng(sd)).q);
  check(lists.size > 5, `Lückentext Reformation: Wortkasten gemischt (${lists.size} Reihenfolgen)`);
}

console.log(fails ? `\n${fails} FEHLER` : "\nAlle Reli-Tests bestanden.");
process.exit(fails ? 1 : 0);
