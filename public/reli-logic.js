// Reli ohne Oberfläche: Liedtext zerlegen, Aufgaben zum Lied und zum Inhalt (Martin Luther), prüfen.
// Läuft im Browser und in Node (siehe tools/test-reli.mjs).
// Der Liedtext selbst steht NICHT hier: Er ist geschützt und wird in der Eltern-Übersicht eingefügt (nur auf dem Gerät gespeichert).
// Hier stehen nur eigene Fragen zum Inhalt; Fakten über Luther sind frei, Zitate höchstens ganz kurz.
(function (root) {
  "use strict";
  const L = typeof module !== "undefined" && module.exports ? require("./logic.js") : root.DELogic;

  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const nl = (s) => L.norm(s);

  /* ================= Liedtext zerlegen ================= */
  const MAX_LINES = 300, MAX_LEN = 200;
  // Überschriften wie „Strophe 1“, „Refrain:“, „[Chorus]“, „Outro (A cappella)“, „2. Strophe“ oder nur „1.“ sind kein Liedtext
  const HEAD = /^[[(]?\s*(?:\d+\s*[.)]?\s*)?(strophe|refrain|chorus|kehrvers|bridge|outro|intro|vers|verse|pre-?chorus|zwischenteil|interlude|hook|schluss|ende|coda)\b\s*\d*\s*[.:)\]]*\s*(?:\([^)]{0,40}\))?\s*:?\s*$/i;
  const NUM = /^[[(]?\s*\d{1,2}\s*[.):\]]?\s*$/;
  const cleanLine = (s) => String(s).replace(/[<>`]/g, "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
  // Text (oder Zeilen) aus dem Eingabefeld in gespeicherte Zeilen umwandeln (leere Zeilen bleiben als Trenner)
  function toLines(text) {
    const raw = Array.isArray(text) ? text : String(text || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    for (const l of raw) { if (typeof l !== "string") continue; const c = cleanLine(l); if (c || (out.length && out[out.length - 1])) out.push(c); if (out.length >= MAX_LINES) break; }
    while (out.length && !out[out.length - 1]) out.pop();
    return out;
  }
  const kindOf = (label) => (/^[[(]?\s*(refrain|chorus|kehrvers|hook)/i.test(label) ? "refrain" : /^[[(]?\s*(outro|schluss|ende|coda)/i.test(label) ? "outro" : "strophe");
  const prettyLabel = (h) => h.replace(/^[[(]\s*|\s*[\])]\s*$/g, "").replace(/\s*:\s*$/, "").replace(/^(\d+)\s*[.)]?\s*$/, "Strophe $1").replace(/^(\d+)\s*[.)]\s*(strophe|vers|verse)\b/i, "Strophe $1").replace(/^./, (c) => c.toUpperCase()).slice(0, 40);
  // { sections: [{ label, kind, lines, reps }], repeats, lineCount }. Wiederholte Teile (Refrain, Outro aus Refrain-Zeilen) zählen einmal.
  function parseSong(text) {
    const lines = toLines(text), secs = [];
    let cur = null;
    const open = (label) => { cur = { label, kind: label ? kindOf(label) : "strophe", lines: [] }; secs.push(cur); };
    for (const l of lines) {
      if (!l) { if (cur && cur.lines.length) cur = null; continue; }
      if (HEAD.test(l) || NUM.test(l)) { if (cur && !cur.lines.length) cur.label = prettyLabel(l), cur.kind = kindOf(l); else open(prettyLabel(l)); continue; }
      if (!cur) open("");
      cur.lines.push(l);
    }
    const out = [];
    let repeats = 0;
    for (const s of secs) {
      if (!s.lines.length) continue;
      const n = s.lines.map(nl);
      // steht der ganze Teil schon (am Stück) in einem früheren Teil? Dann ist er eine Wiederholung
      const prev = out.find((o) => { const on = o.lines.map(nl); for (let i = 0; i + n.length <= on.length; i++) if (n.every((x, j) => on[i + j] === x)) return true; return false; });
      if (prev) { prev.reps++; repeats++; if (!prev.label && s.label) { prev.label = s.label; prev.kind = s.kind; } if (!s.label || s.kind === "refrain") { if (prev.kind !== "refrain" && prev.lines.length === n.length) prev.kind = "refrain"; } continue; }
      out.push({ label: s.label, kind: s.kind, lines: s.lines.slice(), reps: 1 });
    }
    let t = 0;
    for (const s of out) if (!s.label) s.label = s.kind === "refrain" ? "Refrain" : "Teil " + ++t;
    // gleiche Namen unterscheidbar machen (z. B. zweimal „Strophe“)
    const seen = {};
    for (const s of out) { const k = s.label.toLowerCase(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) s.label += " (" + seen[k] + ")"; }
    return { sections: out, repeats, lineCount: out.reduce((a, s) => a + s.lines.length, 0) };
  }
  function summary(model) {
    if (!model.sections.length) return "Kein Liedtext erkannt.";
    return model.sections.map((s) => `${s.label}: ${s.lines.length} Zeilen${s.reps > 1 ? ` (kommt ${s.reps}-mal)` : ""}`).join(" · ");
  }

  /* ================= Aufgaben zum Liedtext ================= */
  const STOP = new Set("dass doch denn auch eine einer einem einen eines dann sich nicht wird wurde werden sogar ganz schon lange dafür während nach noch alle alles oder aber wenn weil über unter durch diese dieser dieses jeder jede jedes hier immer sein seine seiner seinem seinen ihre ihren ihrem ihr euch uns wir mir dich mich dir heißt sind waren hatte haben kann konnte könnt muss musste sollte soll will wollte etwas nichts viel sehr mehr beim vom zum zur dem den der die das und ist was wie als wer mit von für aus auf bei ein sie ihm ihn ihnen man mal nur gibt geht ging kommt also selbst wieder zwar bist habe hast macht machen".split(" "));
  const strip = (w) => w.replace(/^[„“"'‚‘»«(\[¿¡,.;:!?–-]+|[„“"'‚‘»«)\],.;:!?–-]+$/g, "");
  const words = (line) => line.split(" ").map(strip).filter(Boolean);
  // mögliche Lückenwörter einer Zeile mit Gewicht (Namen und Zahlen zuerst)
  function gapWords(line) {
    const ws = words(line), out = [];
    ws.forEach((w, i) => {
      if (/^\d{1,4}$/.test(w)) return out.push({ w, g: 3 });
      if (!/^[A-Za-zÄÖÜäöüß]{4,}$/.test(w) || STOP.has(w.toLowerCase())) return;
      out.push({ w, g: /^[A-ZÄÖÜ]/.test(w) && i > 0 ? 2 : 1 });
    });
    // dasselbe Wort zweimal in der Zeile wäre nicht eindeutig
    return out.filter((x) => ws.filter((y) => y.toLowerCase() === x.w.toLowerCase()).length === 1);
  }
  const allLines = (m) => m.sections.flatMap((s, si) => s.lines.map((l, i) => ({ l, si, i })));
  const short = (s, n = 70) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  // Reime: Wortende ab dem letzten betonten Selbstlaut, nach Klang („Kaiser“ = „leiser“, „Tod“ = „droht“)
  const lastWord = (line) => { const w = words(line); return w.length ? w[w.length - 1] : ""; };
  function rhymeKey(word) {
    const s = L.sound(word), gs = [...s.matchAll(/[aeiou]+/g)];
    if (!gs.length) return s;
    let g = gs[gs.length - 1];
    if (gs.length > 1 && g[0] === "e" && /^e[nrlmst]{0,2}$/.test(s.slice(g.index))) g = gs[gs.length - 2];
    return s.slice(g.index);
  }
  // Reimpaare im selben Teil: Zeile i reimt sich auf Zeile j (bis zu 3 Zeilen weiter)
  function rhymes(m) {
    const out = [];
    m.sections.forEach((s, si) => s.lines.forEach((a, i) => {
      const wa = lastWord(a);
      if (!/^[A-Za-zÄÖÜäöüß]{2,}$/.test(wa)) return;
      for (let j = i + 1; j <= i + 3 && j < s.lines.length; j++) {
        const wb = lastWord(s.lines[j]);
        if (/^[A-Za-zÄÖÜäöüß]{2,}$/.test(wb) && nl(wa) !== nl(wb) && rhymeKey(wa).length >= 2 && rhymeKey(wa) === rhymeKey(wb)) { out.push({ si, i, j, a: wa, b: wb }); break; }
      }
    }));
    return out;
  }
  // Liste aller möglichen Liedaufgaben (nur Bauplan), jede mit festem Schlüssel
  function liedSpecs(m) {
    const specs = [], all = allLines(m);
    const secOfLine = {};
    for (const x of all) (secOfLine[nl(x.l)] = secOfLine[nl(x.l)] || new Set()).add(x.si);
    m.sections.forEach((s, si) => {
      const ref = s.kind === "refrain" ? 2 : 1;
      if (m.sections.length > 1) specs.push({ kind: "first", si, key: `l:f:${si}`, g: ref });
      s.lines.forEach((l, i) => {
        if (i < s.lines.length - 1) specs.push({ kind: "next", si, i, key: `l:n:${si}:${i}`, g: ref });
        if (gapWords(l).length) specs.push({ kind: "gap", si, i, key: `l:g:${si}:${i}`, g: ref * (gapWords(l).some((x) => x.g > 1) ? 1.5 : 1) });
        if (i < s.lines.length - 1 && words(s.lines[i + 1]).length >= 3 && s.lines[i + 1].length <= 70) specs.push({ kind: "line", si, i, key: `l:w:${si}:${i}`, g: ref });
        if (m.sections.length > 1 && secOfLine[nl(l)].size === 1) specs.push({ kind: "where", si, i, key: `l:o:${si}:${i}`, g: 1 });
      });
      for (let i = 0; i + 3 <= s.lines.length; i += 2) {
        const len = Math.min(4, s.lines.length - i), part = s.lines.slice(i, i + len);
        if (new Set(part.map(nl)).size === part.length) specs.push({ kind: "order", si, i, len, key: `l:r:${si}:${i}`, g: ref });
      }
      specs.push({ kind: "recite", si, key: `l:s:${si}`, g: ref });
    });
    for (const x of rhymes(m)) {
      specs.push({ kind: "rhyme", si: x.si, i: x.i, j: x.j, key: `l:rh:${x.si}:${x.i}`, g: 1 });
      specs.push({ kind: "rgap", si: x.si, i: x.i, j: x.j, key: `l:rg:${x.si}:${x.i}`, g: 1 });
    }
    return specs;
  }
  // Zeilen, die nach einer Zeile kommen können (falls dieselbe Zeile mehrmals im Lied steht)
  function followers(m, line) {
    const n = nl(line), out = new Set();
    for (const s of m.sections) s.lines.forEach((l, i) => { if (nl(l) === n && i < s.lines.length - 1) out.add(nl(s.lines[i + 1])); });
    return out;
  }
  function distractors(r, m, ansLine, bad, n, prefer) {
    const seen = new Set([nl(ansLine), ...bad]), out = [];
    const pools = [prefer || [], L.shuffle(allLines(m).map((x) => x.l), r)];
    for (const pool of pools) for (const l of L.shuffle(pool, r)) { const k = nl(l); if (!k || seen.has(k)) continue; seen.add(k); out.push(l); if (out.length >= n) return out; }
    return out;
  }
  function choice(r, base, ans, wrong) {
    const opts = L.shuffle([ans].concat(wrong), r);
    return Object.assign(base, { type: "choice", opts, ans: opts.indexOf(ans) });
  }
  function liedTask(m, spec, r) {
    const s = m.sections[spec.si], L0 = s.lines;
    const base = { key: spec.key, area: "lied", sec: s.label };
    if (spec.kind === "first") {
      const firsts = m.sections.filter((x, i) => i !== spec.si).map((x) => x.lines[0]);
      const wrong = distractors(r, m, L0[0], [], 3, firsts);
      if (wrong.length < 3) return null;
      return choice(r, Object.assign(base, { q: `Wie fängt „${s.label}“ an?`, tip: `Denk an den Anfang: „${words(L0[0]).slice(0, 2).join(" ")} …“`, explain: `So fängt ${s.label} an.` }), L0[0], wrong);
    }
    if (spec.kind === "next") {
      const ctx = L0[spec.i], ans = L0[spec.i + 1];
      const wrong = distractors(r, m, ans, [...followers(m, ctx), nl(ctx)], 3, s.lines.filter((_, j) => j !== spec.i + 1 && j !== spec.i));
      if (wrong.length < 3) return null;
      return choice(r, Object.assign(base, { q: "Wie geht es weiter?", quote: (spec.i > 0 ? [L0[spec.i - 1]] : []).concat(ctx, "…"), tip: `Die Zeile fängt mit „${words(ans)[0]}“ an.`, explain: `Aus ${s.label}.` }), ans, wrong);
    }
    if (spec.kind === "gap") {
      const line = L0[spec.i], cands = gapWords(line);
      if (!cands.length) return null;
      const w = L.sample(cands, 1, (x) => x.g, r)[0].w, ws = line.split(" ");
      let done = false;
      const shown = ws.map((x) => { if (!done && strip(x) === w) { done = true; return x.replace(w, "＿＿＿"); } return x; }).join(" ");
      return Object.assign(base, { type: "write", q: "Welches Wort fehlt?", quote: (spec.i > 0 ? [L0[spec.i - 1]] : []).concat(shown), accept: [w], others: cands.map((x) => x.w).filter((x) => x !== w), tip: `Es fängt mit „${w[0]}“ an und hat ${w.length} ${/^\d+$/.test(w) ? "Ziffern" : "Buchstaben"}.`, explain: line });
    }
    if (spec.kind === "line") {
      const ans = L0[spec.i + 1];
      return Object.assign(base, { type: "line", q: "Schreibe die nächste Zeile.", quote: [L0[spec.i]], ans, tip: `Sie fängt so an: „${words(ans).slice(0, 2).join(" ")} …“`, explain: `Kleine Tippfehler, Satzzeichen und Groß- und Kleinschreibung zählen nicht.` });
    }
    if (spec.kind === "where") {
      const others = m.sections.map((x) => x.label).filter((x) => x !== s.label);
      const wrong = L.shuffle(others, r).slice(0, 3);
      return choice(r, Object.assign(base, { q: "Aus welchem Teil des Liedes ist diese Zeile?", quote: [L0[spec.i]], tip: "Sag dir das Lied leise vor, bis die Zeile kommt.", explain: `Die Zeile steht in ${s.label}.` }), s.label, wrong);
    }
    if (spec.kind === "order") {
      const items = L0.slice(spec.i, spec.i + spec.len);
      return Object.assign(base, { type: "order", q: `Bring die Zeilen aus ${s.label} in die richtige Reihenfolge.`, items, pool: L.shuffle(items, r), tip: `Die erste Zeile fängt mit „${words(items[0])[0]}“ an.`, explain: items.join(" / ") });
    }
    if (spec.kind === "rhyme") {
      const a = lastWord(L0[spec.i]), b = lastWord(L0[spec.j]), key = rhymeKey(a), seen = new Set([nl(a), nl(b)]), wrong = [];
      for (const x of L.shuffle(allLines(m), r)) { const w = lastWord(x.l); if (!/^[A-Za-zÄÖÜäöüß]{3,}$/.test(w) || seen.has(nl(w)) || rhymeKey(w) === key) continue; seen.add(nl(w)); wrong.push(w); if (wrong.length >= 3) break; }
      if (wrong.length < 3) return null;
      return choice(r, Object.assign(base, { q: `Welches Wort reimt sich im Lied auf „${a}“?`, quote: [L0[spec.i]], tip: `Sprich „${a}“ laut und hör auf das Ende.`, explain: `„${a}“ reimt sich auf „${b}“.` }), b, wrong);
    }
    if (spec.kind === "rgap") {
      const a = lastWord(L0[spec.i]), b = lastWord(L0[spec.j]), lb = L0[spec.j], k = lb.lastIndexOf(b);
      const mid = L0.slice(spec.i, spec.j);
      return Object.assign(base, { type: "write", q: "Welches Reimwort fehlt am Ende?", quote: mid.concat(lb.slice(0, k) + "＿＿＿" + lb.slice(k + b.length)), accept: [b], others: [a], tip: `Es reimt sich auf „${a}“.`, explain: `„${a}“ reimt sich auf „${b}“.` });
    }
    if (spec.kind === "recite") {
      return Object.assign(base, { type: "self", say: true, q: `Sag „${s.label}“ auswendig auf, laut oder leise. Dann schau nach, ob alles stimmt.`, model: L0.join("\n"), tip: "Fang einfach an. Wenn du hängst, schau kurz nach.", explain: "" });
    }
    return null;
  }

  /* ================= Fragen zum Inhalt (eigene Worte) ================= */
  // z: Zusatzwissen (steht nicht im Lied), kommt seltener und nicht in der Probe
  const SOLI = [
    { la: "sola gratia", de: "allein aus Gnade", mean: "Gott liebt uns, ohne dass wir etwas dafür leisten müssen." },
    { la: "solus Christus", de: "allein Christus", mean: "Nur durch Jesus ist der Weg zu Gott frei." },
    { la: "sola scriptura", de: "allein die Schrift", mean: "Die Bibel zeigt uns den Weg zu Gott." },
    { la: "sola fide", de: "allein durch den Glauben", mean: "Wer an Gott glaubt, gehört zu Gottes Reich." },
  ];
  const C = (id, q, ans, wrong, explain, z) => ({ id, type: "choice", q, ans, wrong, explain, z: !!z });
  const CHOICE = [
    C("moench", "Was war Luther, bevor er berühmt wurde?", "Ein Mönch", ["Ein Kaiser", "Ein Papst", "Ein Ritter"], "Luther lebte als Mönch im Kloster und gab sich sehr viel Mühe."),
    C("schafft", "Was merkte Luther, obwohl er ein sehr guter Mönch war?", "Aus eigener Kraft kann er nicht so leben, dass Gott zufrieden ist.", ["Er ist besser als alle anderen Mönche.", "Er möchte lieber Kaiser werden.", "Das Leben im Kloster ist ihm zu langweilig."], "Egal, wie sehr er sich anstrengte: Er merkte, dass er es allein nicht schafft."),
    C("thesen", "Wie viele Thesen schrieb Luther auf?", "95", ["59", "12", "100"], "Es waren 95 Thesen. Eine These ist eine Behauptung, über die man reden will."),
    C("tuer", "Wo machte Luther seine Thesen bekannt?", "An der Kirchentür", ["Auf dem Marktplatz in Rom", "In einem geheimen Brief", "Auf der Wartburg"], "Er schlug das Papier mit den Thesen an die Kirchentür."),
    C("lesen", "Warum schlug Luther die Thesen an die Kirchentür?", "Damit jeder sie lesen kann", ["Damit sie niemand findet", "Weil der Papst es befohlen hat", "Weil er die Tür schmücken wollte"], "Alle sollten lesen, was er herausgefunden hatte."),
    C("himmel", "Was wollte Luther mit seinen Thesen sagen?", "Man kommt nicht durch die Kirche in den Himmel.", ["Wer der Kirche viel Geld gibt, kommt in den Himmel.", "Nur Mönche kommen in den Himmel.", "Die Bibel ist nicht so wichtig."], "In den Himmel bringt uns nicht die Kirche, sondern Gottes Liebe."),
    C("stress", "Mit wem bekam Luther großen Ärger?", "Mit dem Papst und dem Kaiser", ["Mit seinen Eltern", "Mit dem König von Frankreich", "Mit den anderen Mönchen im Kloster"], "Der Papst (Chef der Kirche) und der Kaiser waren gegen ihn."),
    C("droht", "Was drohte Luther?", "Der Ausschluss aus der Kirche und sogar der Tod", ["Eine kleine Geldstrafe", "Ein Jahr Hausarrest", "Gar nichts"], "Das war sehr gefährlich für ihn."),
    C("studiert", "Was tat Luther, bevor er sich entschied?", "Er studierte, dachte lange nach und stritt mit bekannten Theologen.", ["Er fragte nur seinen besten Freund.", "Er warf eine Münze.", "Er gab sofort nach."], "Er hat alles gründlich durchdacht."),
    C("stehe", "Luther sollte seine Meinung zurücknehmen. Was rief er?", "„Dazu stehe ich, Gott helfe mir!“", ["„Ich nehme alles zurück!“", "„Der Papst hat recht!“", "„Ich gehe zurück ins Kloster!“"], "Er nahm nichts zurück. Oft hört man den Satz auch so: „Hier stehe ich …“"),
    C("joerg", "Wie nannte sich Luther in seinem Versteck?", "Junker Jörg", ["Bruder Martin", "Ritter Kunz", "Kaiser Karl"], "Als Junker Jörg erkannte ihn niemand."),
    C("wartburg", "Wo versteckte sich Luther?", "Auf der Wartburg", ["In Rom", "In seinem Kloster", "In einer Höhle"], "Die Wartburg ist eine Burg. Dort war er sicher."),
    C("uebersetzt", "Was machte Luther auf der Wartburg?", "Er übersetzte die Bibel ins Deutsche.", ["Er schrieb neue Thesen für den Papst.", "Er baute eine Kirche.", "Er lernte Latein."], "Nach und nach übersetzte er die ganze Bibel."),
    C("warum_dt", "Warum war die Bibel auf Deutsch so wichtig?", "Jetzt konnten die Menschen die Bibel in ihrer eigenen Sprache lesen.", ["Weil Deutsch die Sprache des Papstes war.", "Weil sie dann bunte Bilder hatte.", "Weil sie dann nur noch Mönche lesen durften."], "Vorher gab es die Bibel fast nur auf Latein. Das verstanden die meisten nicht."),
    C("maul", "„Luther hat dem Volk aufs Maul geschaut.“ Was heißt das?", "Er schrieb so, wie die Leute wirklich sprechen.", ["Er passte auf, ob die Leute die Wahrheit sagen.", "Er verbot den Leuten das Reden.", "Er schrieb nur für gelehrte Leute."], "Deshalb konnten alle seine Bibel gut verstehen."),
    C("latein", "In welcher Sprache schrieb Luther die vier Grundsätze (sola …)?", "Latein", ["Deutsch", "Englisch", "Griechisch"], "Latein war damals die Sprache der Gelehrten und der Kirche."),
    C("wieder", "Was hat Luther „wiederentdeckt“?", "Etwas, das schon immer in der Bibel stand", ["Einen alten Schatz", "Ein verlorenes Kloster", "Eine neue Sprache"], "Es stand schon immer in der Bibel, aber viele hatten es vergessen."),
    C("anzahl", "Wie viele Grundsätze mit „sola“ oder „solus“ gibt es im Lied?", "4", ["3", "5", "95"], "sola gratia, solus Christus, sola scriptura, sola fide."),
    C("z_jahr", "⭐ Zusatzwissen: In welchem Jahr veröffentlichte Luther die 95 Thesen?", "1517", ["1417", "1617", "1715"], "1517. Daran erinnert der Reformationstag.", true),
    C("z_stadt", "⭐ Zusatzwissen: In welcher Stadt war die Kirchentür mit den Thesen?", "Wittenberg", ["Rom", "Eisenach", "Berlin"], "In Wittenberg, an der Schlosskirche.", true),
    C("z_tag", "⭐ Zusatzwissen: An welchem Tag ist der Reformationstag?", "31. Oktober", ["24. Dezember", "1. Mai", "6. Januar"], "Am 31. Oktober erinnern evangelische Christen an Luthers Thesen.", true),
    C("z_ablass", "⭐ Zusatzwissen: Was war ein Ablassbrief?", "Ein Zettel, den man kaufen konnte, damit einem Strafen für Sünden erlassen werden", ["Ein Brief des Kaisers an Luther", "Eine Seite aus der Bibel", "Eine Eintrittskarte für die Kirche"], "Luther fand: Gottes Liebe kann man nicht kaufen.", true),
  ];
  // die vier Grundsätze: Bedeutung erkennen und umgekehrt
  SOLI.forEach((x, i) => {
    CHOICE.push(C("sm_" + i, `Was bedeutet „${x.la}“?`, `${x.de}: ${x.mean}`, SOLI.filter((y) => y !== x).map((y) => `${y.de}: ${y.mean}`), `${x.la} = ${x.de}.`));
    CHOICE.push(C("sl_" + i, `Welcher Grundsatz bedeutet: ${x.mean}`, x.la, SOLI.filter((y) => y !== x).map((y) => y.la), `${x.la} = ${x.de}.`));
  });
  const T = (s, v) => ({ s, v });
  const TF = [
    T("Luther war ein Mönch.", true),
    T("Luther schrieb 95 Thesen.", true),
    T("Luther wollte, dass jeder seine Thesen lesen kann.", true),
    T("Luther bekam Ärger mit dem Papst und dem Kaiser.", true),
    T("Luther stritt mit bekannten Theologen über die Bibel.", true),
    T("Luther versteckte sich als Junker Jörg.", true),
    T("Auf der Wartburg übersetzte Luther die Bibel ins Deutsche.", true),
    T("„Sola fide“ heißt: allein durch den Glauben.", true),
    T("Die vier Grundsätze hat Luther auf Latein formuliert.", true),
    T("Luther fand, dass er als guter Mönch alles aus eigener Kraft schafft.", false),
    T("Luther schrieb 59 Thesen.", false),
    T("Luther hängte seine Thesen heimlich auf, damit sie niemand liest.", false),
    T("Der Papst lobte Luther für seine Thesen.", false),
    T("Luther versteckte sich in Rom.", false),
    T("Luther übersetzte die Bibel ins Lateinische.", false),
    T("„Sola scriptura“ heißt: Man muss der Kirche Geld geben.", false),
    T("Luther sagte: Mit Geld kann man sich den Himmel kaufen.", false),
    T("Luther nahm alles zurück, als er Ärger bekam.", false),
  ];
  const W = (id, q, accept, tip, explain, z, others) => ({ id, type: "write", q, accept, tip, explain, z: !!z, others: others || [] });
  const LAT = ["gratia", "Christus", "scriptura", "fide"];
  const WRITE = [
    W("w_95", "Wie viele Thesen schrieb Luther? (Zahl)", ["95"], "Eine Zahl zwischen 90 und 100.", "95 Thesen."),
    W("w_joerg", "Wie nannte sich Luther im Versteck? Junker …", ["Jörg", "Junker Jörg", "Jorg", "Georg"], "Ein kurzer Name mit J.", "Junker Jörg."),
    W("w_wart", "Auf welcher Burg versteckte sich Luther?", ["Wartburg", "die Wartburg", "auf der Wartburg"], "Die Burg fängt mit W an.", "Auf der Wartburg."),
    W("w_dt", "In welche Sprache übersetzte Luther die Bibel?", ["Deutsch", "Deutsche", "ins Deutsche", "auf Deutsch"], "Die Sprache, die wir sprechen.", "Ins Deutsche."),
    W("w_lat", "In welcher Sprache formulierte Luther die vier Grundsätze?", ["Latein", "Lateinisch", "auf Latein"], "Die alte Sprache der Kirche.", "Auf Latein."),
    W("w_papst", "Mit dem Kaiser und mit dem … bekam Luther Stress. (Chef der Kirche)", ["Papst", "dem Papst"], "Er wohnt in Rom.", "Mit dem Papst."),
    W("w_bibel", "Welches Buch übersetzte Luther?", ["Bibel", "die Bibel"], "Das heilige Buch der Christen.", "Die Bibel."),
    W("w_moench", "Was war Luther im Kloster?", ["Mönch", "ein Mönch"], "So nennt man einen Mann, der im Kloster lebt.", "Ein Mönch."),
    W("w_tuer", "Wo schlug Luther die Thesen an? An die …", ["Kirchentür", "Kirchentüre", "Tür", "Kirchentur"], "Ein Teil einer Kirche, durch den man hineingeht.", "An die Kirchentür."),
    W("w_bann", "Wie heißt es, wenn jemand aus der Kirche ausgeschlossen wird? Kirchen…", ["bann", "Kirchenbann"], "Ein kurzes Wort mit b.", "Der Kirchenbann."),
    W("w_fide", "Sola ＿＿＿ heißt: allein durch den Glauben.", ["fide"], "Ein kurzes Wort mit f.", "sola fide.", false, LAT.filter((x) => x !== "fide")),
    W("w_gratia", "Sola ＿＿＿ heißt: allein aus Gnade.", ["gratia"], "Es fängt mit g an.", "sola gratia.", false, LAT.filter((x) => x !== "gratia")),
    W("w_scrip", "Sola ＿＿＿ heißt: allein die Schrift (die Bibel).", ["scriptura", "skriptura"], "Es fängt mit s an, wie „Schrift“.", "sola scriptura.", false, LAT.filter((x) => x !== "scriptura")),
    W("w_christ", "Solus ＿＿＿ heißt: allein Christus.", ["Christus"], "Ein anderer Name für Jesus.", "solus Christus.", false, LAT.filter((x) => x !== "Christus")),
    W("z_w_jahr", "⭐ Zusatzwissen: In welchem Jahr kamen die 95 Thesen? (Zahl)", ["1517"], "15…", "1517.", true),
    W("z_w_stadt", "⭐ Zusatzwissen: In welcher Stadt hängte Luther die Thesen auf?", ["Wittenberg", "Lutherstadt Wittenberg"], "Sie fängt mit W an.", "In Wittenberg.", true),
  ];
  const LIFE = ["Luther lebt als Mönch im Kloster.", "Er schlägt 95 Thesen an die Kirchentür.", "Er bekommt Ärger mit dem Papst und dem Kaiser.", "Er versteckt sich als Junker Jörg auf der Wartburg.", "Er übersetzt die Bibel ins Deutsche."];
  const SELF = [
    { id: "s_wieder", q: "Was hat Luther wiederentdeckt? Erkläre mit eigenen Worten.", model: "Etwas, das schon immer in der Bibel stand: Gott liebt uns aus Gnade. Durch Jesus und durch den Glauben kommen wir zu Gott, nicht durch die Kirche oder durch Geld. Die Bibel zeigt uns den Weg." },
    { id: "s_story", q: "Erzähle Luthers Geschichte in 3 bis 4 Sätzen.", model: "Luther war ein Mönch. Er schlug 95 Thesen an die Kirchentür. Er bekam Ärger mit dem Papst und dem Kaiser, nahm aber nichts zurück. Er versteckte sich als Junker Jörg auf der Wartburg und übersetzte die Bibel ins Deutsche." },
    { id: "s_mut", q: "Warum war es mutig, dass Luther rief: „Dazu stehe ich“?", model: "Ihm drohten der Kirchenbann und sogar der Tod. Trotzdem nahm er seine Meinung nicht zurück." },
    { id: "s_dt", q: "Warum übersetzte Luther die Bibel ins Deutsche?", model: "Damit alle Menschen die Bibel selbst lesen und verstehen können, nicht nur Gelehrte, die Latein können." },
    { id: "s_soli", q: "Nenne die vier Grundsätze auf Latein und sag, was sie bedeuten.", model: SOLI.map((x) => `${x.la}: ${x.de}`).join(", ") + "." },
  ];
  /* ================= Wichtige Wörter (Grundbegriffe) ================= */
  // t: Begriff, d: Erklärung für Kinder, alt: weitere richtige Schreibweisen, z: Zusatzwissen
  const B = (t, d, alt, z) => ({ t, d, alt: alt || [], z: !!z });
  const BEGRIFFE = [
    B("Mönch", "Ein Mann, der im Kloster lebt und sein Leben ganz Gott schenkt. Er betet viel und arbeitet."),
    B("Kloster", "Ein Haus, in dem Mönche oder Nonnen zusammen leben, beten und arbeiten."),
    B("Papst", "Der Chef der katholischen Kirche. Er wohnt in Rom."),
    B("Kaiser", "Der mächtigste Herrscher. Damals regierte er über Deutschland und andere Länder."),
    B("Kirche", "Die Gemeinschaft der Christen. So heißt auch das Gebäude, in dem Gottesdienst gefeiert wird."),
    B("These", "Eine Behauptung, über die man reden und streiten will.", ["Thesen"]),
    B("Kirchenbann", "Eine Strafe der Kirche: Man wird aus der Kirche ausgeschlossen.", ["Bann"]),
    B("Prozess", "Eine Verhandlung wie vor Gericht. Dort wird entschieden, ob jemand Unrecht getan hat."),
    B("Theologe", "Jemand, der viel über Gott, den Glauben und die Bibel gelernt hat und darüber forscht.", ["Theologen"]),
    B("Junker", "Ein junger Adliger, so ähnlich wie ein Ritter."),
    B("Wartburg", "Eine Burg in Thüringen. Dort versteckte sich Luther und übersetzte die Bibel.", ["Burg"]),
    B("Bibel", "Das heilige Buch der Christen. Darin stehen Geschichten von Gott und von Jesus."),
    B("übersetzen", "Einen Text in eine andere Sprache bringen, zum Beispiel von Latein in Deutsch.", ["übersetzt", "Übersetzung"]),
    B("Latein", "Eine sehr alte Sprache. Damals schrieben die Kirche und die Gelehrten auf Latein.", ["Lateinisch"]),
    B("Fibel", "Ein Buch, mit dem Kinder lesen lernen."),
    B("Gnade", "Ein Geschenk, das man sich nicht verdienen muss: Gott liebt uns einfach so."),
    B("Glaube", "Gott vertrauen, auch wenn man ihn nicht sehen kann.", ["Glauben"]),
    B("Volk", "Die vielen einfachen Menschen in einem Land."),
    B("Gottes Reich", "Da, wo Gott bestimmt und die Menschen zu ihm gehören.", ["Reich Gottes", "Gottesreich"]),
    B("Jesus Christus", "Der Sohn Gottes. „Christus“ heißt: der von Gott Gesandte.", ["Jesus", "Christus"]),
    B("Sünde", "Etwas tun, das gegen Gottes Willen ist und anderen oder Gott wehtut.", ["Sünden"]),
    B("Reformation", "Die Erneuerung der Kirche, die mit Luther anfing. Daraus entstand die evangelische Kirche.", [], true),
    B("Ablassbrief", "Ein Zettel, den man damals kaufen konnte, damit einem Strafen für Sünden erlassen werden.", ["Ablass"], true),
  ];
  function begriffSpecs(opt) {
    const o = opt || {}, out = [];
    BEGRIFFE.forEach((b, i) => {
      if (o.noZ && b.z) return;
      const g = b.z ? 0.4 : 1;
      out.push({ kind: "bdef", i, key: "w:d:" + i, g, cat: "bdef" }, { kind: "bterm", i, key: "w:t:" + i, g, cat: "bterm" }, { kind: "bwrite", i, key: "w:w:" + i, g, cat: "bwrite" });
    });
    return out;
  }
  function begriffTask(spec, r) {
    const b = BEGRIFFE[spec.i], others = BEGRIFFE.filter((x) => x !== b && !x.z);
    const base = { key: spec.key, area: "begriffe", z: b.z };
    if (spec.kind === "bdef") return choice(r, Object.assign(base, { q: `Was bedeutet „${b.t}“?`, tip: "Lies jede Erklärung genau. Welche passt zu dem Wort?", explain: `${b.t}: ${b.d}` }), b.d, L.shuffle(others, r).slice(0, 3).map((x) => x.d));
    if (spec.kind === "bterm") return choice(r, Object.assign(base, { q: `Welches Wort passt? ${b.d}`, tip: "Lies den Satz noch einmal langsam.", explain: `${b.t}: ${b.d}` }), b.t, L.shuffle(others, r).slice(0, 3).map((x) => x.t));
    if (spec.kind === "bwrite") return Object.assign(base, { type: "write", q: `Welches Wort ist gemeint? ${b.d}`, accept: [b.t].concat(b.alt), others: others.map((x) => x.t), tip: `Es fängt mit „${b.t[0]}“ an.`, explain: `${b.t}: ${b.d}` });
    return null;
  }

  /* ================= Was bedeutet diese Stelle im Lied? ================= */
  // Die Zeile kommt aus dem eingefügten Liedtext (Suche nach Stichwörtern m), die Erklärungen sind eigene Worte.
  // n: so viele Zeilen ab der gefundenen; eine kurze Zeile davor (Satzanfang) wird mit gezeigt.
  // top: Thema; falsche Antworten kommen aus anderen Themen (plus w, ein typisches Missverständnis).
  const D = (id, top, m, n, a, w) => ({ id, top, m, n, a, w });
  const BEDEUTUNG = [
    D("moench", "leben", ["mönch"], 1, "Luther lebte im Kloster und gab sich als Mönch ganz besonders viel Mühe.", "Luther war ein Mönch, der sich keine Mühe gab."),
    D("gefaellt", "leben", ["gefällt"], 1, "Egal wie sehr er sich anstrengte: Aus eigener Kraft konnte er nicht so leben, dass Gott zufrieden ist.", "Luther war Gott egal, deshalb gab er sich keine Mühe."),
    D("thesen", "thesen", ["thesen"], 2, "Er hängte seine Thesen öffentlich an die Kirchentür, damit alle sie lesen und darüber reden.", "Er versteckte seine Thesen, damit der Papst sie nicht findet."),
    D("himmel", "lehre", ["himmel"], 1, "Man kommt nicht in den Himmel, weil man der Kirche gehorcht oder ihr Geld gibt.", "Nur wer der Kirche viel Geld gibt, kommt in den Himmel."),
    D("wieder", "lehre", ["wiederentdeckt"], 2, "Was Luther lehrte, war nicht neu. Es stand schon immer in der Bibel, war aber vergessen worden.", "Luther hat eine ganz neue Bibel erfunden."),
    D("latein", "lehre", ["latein"], 2, "Er schrieb in kurzen lateinischen Sätzen auf, wie Menschen zu Gott finden.", "Er verbot den Menschen, Latein zu sprechen."),
    D("gratia", "lehre", ["gratia"], 2, "Gott liebt uns einfach so, wie ein Geschenk. Diese Liebe müssen wir uns nicht verdienen.", "Gott liebt nur die Menschen, die viel Gutes tun."),
    D("christus", "lehre", ["solus"], 2, "Durch Jesus ist der Weg zu Gott offen.", "Nur der Papst kann den Weg zu Gott öffnen."),
    D("scriptura", "lehre", ["scriptura"], 2, "In der Bibel steht, wie wir zu Gott finden.", "Die Bibel ist unwichtig, man muss nur tun, was der Papst sagt."),
    D("fide", "lehre", ["fide"], 2, "Wer Gott vertraut, gehört zu ihm. Dafür muss man nichts kaufen und nichts leisten.", "Nur wer am meisten betet, gehört zu Gottes Reich."),
    D("stress", "streit", ["papst", "kaiser"], 1, "Der Chef der Kirche und der mächtigste Herrscher waren gegen Luther.", "Der Papst und der Kaiser lobten Luther für seine Thesen."),
    D("prozess", "streit", ["prozess"], 1, "Bei der Verhandlung gegen ihn wurde Luther vorsichtiger, weil es gefährlich für ihn war.", "Luther gewann die Verhandlung sofort und feierte."),
    D("bann", "streit", ["kirchenbann"], 1, "Erst sollte er aus der Kirche ausgeschlossen werden, danach drohte ihm sogar die Todesstrafe.", "Er sollte eine Kirche bauen und danach Papst werden."),
    D("studiert", "streit", ["abgewogen"], 2, "Er dachte gründlich nach, prüfte alles genau und stritt mit Gelehrten über die Bibel.", "Er entschied ganz schnell, ohne nachzudenken."),
    D("stehe", "streit", ["stehe ich"], 1, "Er nahm seine Meinung nicht zurück, obwohl es gefährlich war, und vertraute auf Gott.", "Er gab auf und nahm alles zurück."),
    D("fliehen", "versteck", ["fliehen"], 1, "Luther kam davon, war aber noch in Gefahr und musste sich verstecken.", "Luther war jetzt sicher und konnte wieder überall hingehen."),
    D("joerg", "versteck", ["junker"], 1, "Er gab sich als Ritter mit einem anderen Namen aus, damit ihn niemand erkennt.", "Junker Jörg war ein Freund, der Luther überall gesucht hat."),
    D("wartburg", "versteck", ["wartburg"], 1, "In seinem Versteck auf der Wartburg fing er eine große Arbeit an: die Bibel zu übersetzen.", "Auf der Wartburg ruhte er sich aus und arbeitete nichts."),
    D("uebersetzt", "bibel", ["übersetzt"], 1, "Stück für Stück übertrug er die ganze Bibel ins Deutsche.", "Er schrieb die Bibel an einem Tag auf Latein ab."),
    D("fibel", "bibel", ["fibel"], 1, "Mit seiner Bibel lernten viele Menschen Deutsch lesen. Sie hat unsere Sprache geprägt.", "Die Bibel wurde zu einem Buch nur für kleine Kinder."),
    D("maul", "bibel", ["maul"], 1, "Er schrieb so, wie die einfachen Leute wirklich redeten, damit alle es verstehen.", "Er schaute den Leuten auf den Mund, ob sie die Wahrheit sagen."),
  ];
  // Stelle im Liedtext finden (oder null, wenn der Text sie nicht enthält)
  function findQuote(m, d) {
    for (const s of m.sections) for (let i = 0; i < s.lines.length; i++) {
      const low = s.lines[i].toLowerCase();
      if (!d.m.every((k) => low.includes(k))) continue;
      const prev = i > 0 && s.lines[i - 1].length <= 20 && !/[.!?]$/.test(s.lines[i - 1]) ? i - 1 : i;
      return s.lines.slice(prev, i + d.n);
    }
    return null;
  }
  function bedSpecs(m) { return BEDEUTUNG.filter((d) => findQuote(m, d)).map((d) => ({ kind: "bed", id: d.id, key: "b:" + d.id, g: 1, cat: "bed" })); }
  function bedTask(m, spec, r) {
    const d = BEDEUTUNG.find((x) => x.id === spec.id), quote = d && findQuote(m, d);
    if (!quote) return null;
    const wrong = [d.w].concat(L.shuffle(BEDEUTUNG.filter((x) => x.top !== d.top), r).slice(0, 2).map((x) => x.a));
    return choice(r, { key: spec.key, area: "bedeutung", q: "Was bedeutet diese Stelle im Lied?", quote, tip: "Lies die Zeile langsam. Was will das Lied über Luther sagen?", explain: d.a }, d.a, wrong);
  }

  function inhaltSpecs(opt) {
    const o = opt || {}, specs = [];
    for (const c of CHOICE) if (!(o.noZ && c.z)) specs.push({ kind: "c", id: c.id, key: "c:" + c.id, g: c.z ? 0.4 : 1, cat: "choice" });
    for (let i = 0; i < 6; i++) specs.push({ kind: "tf", i, key: "c:tf" + i, g: 1, cat: "tf" });
    for (const w of WRITE) if (!(o.noZ && w.z)) specs.push({ kind: "w", id: w.id, key: "c:" + w.id, g: w.z ? 0.4 : 1, cat: "write" });
    specs.push({ kind: "life", v: 0, key: "c:life0", g: 1, cat: "order" }, { kind: "life", v: 1, key: "c:life1", g: 1, cat: "order" }, { kind: "life", v: 2, key: "c:life2", g: 1, cat: "order" });
    specs.push({ kind: "soli", v: 0, key: "c:soli0", g: 1, cat: "match" }, { kind: "soli", v: 1, key: "c:soli1", g: 1, cat: "match" });
    if (!o.noSelf) for (const s of SELF) specs.push({ kind: "s", id: s.id, key: "c:" + s.id, g: 1, cat: "self" });
    return specs;
  }
  function inhaltTask(spec, r) {
    const base = { key: spec.key, area: "inhalt" };
    if (spec.kind === "c") {
      const c = CHOICE.find((x) => x.id === spec.id);
      return choice(r, Object.assign(base, { q: c.q, tip: "Lies alle Antworten genau. Denk an das Lied.", explain: c.explain, z: c.z }), c.ans, c.wrong.slice());
    }
    if (spec.kind === "w") {
      const w = WRITE.find((x) => x.id === spec.id);
      return Object.assign(base, { type: "write", q: w.q, accept: w.accept, others: w.others, tip: w.tip, explain: w.explain, z: w.z });
    }
    if (spec.kind === "tf") {
      // 3 Aussagen, mindestens eine stimmt und eine stimmt nicht
      const t = L.shuffle(TF.filter((x) => x.v), r)[0], f = L.shuffle(TF.filter((x) => !x.v), r)[0];
      const third = L.shuffle(TF.filter((x) => x !== t && x !== f), r)[0];
      const rows = L.shuffle([t, f, third], r);
      return Object.assign(base, { type: "tf", q: "Stimmt das? Tippe bei jeder Aussage.", rows, tip: "Nicht alle Aussagen sind falsch, und nicht alle sind richtig.", explain: rows.filter((x) => !x.v).map((x) => "„" + x.s + "“ stimmt nicht.").join(" ") });
    }
    if (spec.kind === "life") {
      const items = spec.v === 0 ? LIFE.slice() : spec.v === 1 ? LIFE.slice(0, 4) : LIFE.slice(1);
      return Object.assign(base, { type: "order", q: "Was passierte zuerst? Bring Luthers Leben in die richtige Reihenfolge.", items, pool: L.shuffle(items, r), tip: "Denk an die Reihenfolge der Strophen im Lied.", explain: items.join(" → ") });
    }
    if (spec.kind === "soli") {
      const left = L.shuffle(SOLI, r), right = L.shuffle(SOLI, r);
      const field = spec.v === 0 ? "de" : "mean";
      return Object.assign(base, { type: "match", q: spec.v === 0 ? "Was heißt das auf Deutsch? Ordne zu." : "Was bedeutet das? Ordne zu.", left: left.map((x) => x.la), right: right.map((x) => x[field]), ans: left.map((x) => [right.indexOf(x)]), tip: "„fide“ klingt wie „Vertrauen“, „scriptura“ wie „Schrift“, „gratia“ wie „gratis“: geschenkt.", explain: SOLI.map((x) => `${x.la} = ${x.de}`).join(" · ") });
    }
    if (spec.kind === "s") {
      const s = SELF.find((x) => x.id === spec.id);
      return Object.assign(base, { type: "self", q: s.q, model: s.model, tip: "", explain: "" });
    }
    return null;
  }

  /* ================= Runden zusammenstellen ================= */
  // Unbekannte und oft falsche Aufgaben kommen öfter, eben gesehene seltener. Jede Aufgabenart etwa gleich oft.
  function weightFn(specs, stats, recent, typeW) {
    const cnt = {};
    for (const s of specs) { const c = s.cat || s.kind; cnt[c] = (cnt[c] || 0) + 1; }
    const rec = new Set(recent || []);
    return (s) => {
      const c = s.cat || s.kind, st = stats && stats[s.key];
      let w = (s.g || 1) * ((typeW && typeW[c] != null ? typeW[c] : 1) / cnt[c]);
      if (!st || !st.n) w *= 2; else if (st.last === 0 || st.ok / st.n < 0.8) w *= 3; else w *= 0.7;
      if (rec.has(s.key)) w *= 0.15;
      return w;
    };
  }
  const LIED_W = { first: 1, next: 3, gap: 3, line: 1, where: 1, order: 1.5, recite: 0, rhyme: 1.5, rgap: 1.5 };
  const BEG_W = { bdef: 2, bterm: 1.5, bwrite: 1 };
  const INH_W = { choice: 3, tf: 1.5, write: 2, order: 1, match: 1, self: 0.6 };
  function build(specs, make, n, stats, recent, rnd, typeW) {
    specs = specs.filter((s) => !typeW || typeW[s.cat || s.kind] !== 0);
    const chosen = L.sample(specs, n * 2, weightFn(specs, stats, recent, typeW), rnd), out = [];
    for (const s of chosen) { const t = make(s); if (t) out.push(t); if (out.length >= n) break; }
    return out;
  }
  // mode: "lied" | "inhalt" | "mix" | "probe"; song: Zeilen oder Modell (darf leer sein)
  // mode: "lied" | "bedeutung" | "begriffe" | "inhalt" | "probe" ("mix" = alter Name für "bedeutung"); song: Zeilen oder Modell (darf leer sein)
  function round(mode, song, n, stats, recent, seed, opt) {
    const r = rng(seed), o = opt || {};
    const m = song && song.sections ? song : parseSong(song || []);
    const hasSong = m.lineCount >= 4;
    const lied = (k, w) => (k > 0 ? build(liedSpecs(m), (s) => liedTask(m, s, r), k, stats, recent, r, w || LIED_W) : []);
    const inh = (k, oo, w) => (k > 0 ? build(inhaltSpecs(oo), (s) => inhaltTask(s, r), k, stats, recent, r, w || INH_W) : []);
    const beg = (k, oo) => (k > 0 ? build(begriffSpecs(oo), (s) => begriffTask(s, r), k, stats, recent, r, BEG_W) : []);
    const bed = (k) => (k > 0 ? build(bedSpecs(m), (s) => bedTask(m, s, r), k, stats, recent, r, null) : []);
    const recite = () => { const ref = m.sections.map((s, i) => (s.kind === "refrain" ? i : -1)).filter((i) => i >= 0), si = pick(r, ref.concat(m.sections.map((_, i) => i))); return liedTask(m, { kind: "recite", si, key: `l:s:${si}` }, r); };
    const wieder = () => inhaltTask({ kind: "s", id: "s_wieder", key: "c:s_wieder" }, r);
    if (mode === "mix") mode = "bedeutung";
    let out;
    if (mode === "probe") {
      const noZ = { noZ: true, noSelf: true };
      if (!hasSong) { const b = Math.round(n * 0.25); out = L.shuffle(beg(b, noZ).concat(inh(n - 1 - b, noZ)), r); }
      else {
        const nb = bedSpecs(m).length, k = Math.round(n * 0.35), d = Math.min(nb, Math.round(n * 0.25)), b = Math.round(n * 0.15);
        out = L.shuffle(lied(k, Object.assign({}, LIED_W, { where: 0.5 })).concat(bed(d), beg(b, noZ)), r);
        out = out.concat(L.shuffle(inh(n - 1 - out.length, noZ), r));
        out = L.shuffle(out, r);
      }
      out.push(wieder());
    } else if (mode === "lied" && hasSong) out = lied(n);
    else if (mode === "bedeutung" && hasSong) {
      const d = Math.min(bedSpecs(m).length, Math.ceil((n - 1) * 0.6));
      out = L.shuffle(bed(d).concat(inh(n - 1 - d, { noSelf: true })), r);
      out.push(o.noRecite ? inh(1, { noSelf: true })[0] : recite());
    } else if (mode === "begriffe") out = beg(n);
    else out = inh(n);
    // keine Aufgabe doppelt
    const seen = new Set();
    return out.filter((t) => t && !seen.has(t.key) && seen.add(t.key));
  }

  /* ================= Prüfen ================= */
  function lineOk(given, ans) {
    const g = nl(given), a = nl(ans);
    if (!g) return { ok: false };
    const d = L.lev(g, a), tol = Math.max(1, Math.floor(a.length / 8));
    return { ok: d <= tol, exact: String(given).trim() === ans, close: d > 0 && d <= tol };
  }
  function check(t, given) {
    switch (t.type) {
      case "choice": return { ok: given === t.ans };
      case "tf": return { ok: Array.isArray(given) && t.rows.every((row, i) => given[i] === row.v) };
      case "order": return { ok: Array.isArray(given) && given.length === t.items.length && given.every((x, i) => x === t.items[i]) };
      case "match": return { ok: Array.isArray(given) && t.ans.every((a, i) => Array.isArray(given[i]) && given[i].length === 1 && a.includes(given[i][0])) };
      case "write": { const j = L.judge(given, t.accept, t.others); return { ok: j.ok, close: j.ok && j.kind !== "exact" && j.kind !== "case" }; }
      case "line": return lineOk(given, t.ans);
      case "self": return { ok: given === true };
    }
    return { ok: false };
  }
  function solution(t) {
    switch (t.type) {
      case "choice": return t.opts[t.ans];
      case "tf": return t.rows.map((x) => `${x.s} ${x.v ? "✓ stimmt" : "✗ stimmt nicht"}`).join(" · ");
      case "order": return t.items.join(" / ");
      case "match": return t.left.map((l, i) => `${l} = ${t.right[t.ans[i][0]]}`).join(" · ");
      case "write": return t.accept[0];
      case "line": return t.ans;
      case "self": return t.model;
    }
    return "";
  }

  const api = { rng, parseSong, toLines, summary, gapWords, rhymeKey, rhymes, liedSpecs, liedTask, begriffSpecs, begriffTask, bedSpecs, bedTask, findQuote, BEGRIFFE, BEDEUTUNG, inhaltSpecs, inhaltTask, round, check, solution, lineOk, SOLI, CHOICE, TF, WRITE, LIFE, SELF, HEAD };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DEReli = api;
})(typeof self !== "undefined" ? self : this);
