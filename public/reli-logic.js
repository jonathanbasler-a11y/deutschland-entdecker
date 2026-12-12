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
    C("bann", "Was bedeutet Kirchenbann?", "Man wird aus der Kirche ausgeschlossen.", ["Man wird zum Papst gewählt.", "Man darf eine neue Kirche bauen.", "Man muss jeden Tag in die Kirche gehen."], "Wer im Kirchenbann war, gehörte nicht mehr zur Kirche."),
    C("studiert", "Was tat Luther, bevor er sich entschied?", "Er studierte, dachte lange nach und stritt mit bekannten Theologen.", ["Er fragte nur seinen besten Freund.", "Er warf eine Münze.", "Er gab sofort nach."], "Er hat alles gründlich durchdacht."),
    C("theologe", "Was ist ein Theologe?", "Jemand, der viel über Gott und die Bibel weiß und darüber forscht", ["Ein Soldat des Kaisers", "Ein Baumeister für Kirchen", "Ein Händler auf dem Markt"], "Theologie ist die Wissenschaft von Gott und dem Glauben."),
    C("stehe", "Luther sollte seine Meinung zurücknehmen. Was rief er?", "„Dazu stehe ich, Gott helfe mir!“", ["„Ich nehme alles zurück!“", "„Der Papst hat recht!“", "„Ich gehe zurück ins Kloster!“"], "Er nahm nichts zurück. Oft hört man den Satz auch so: „Hier stehe ich …“"),
    C("joerg", "Wie nannte sich Luther in seinem Versteck?", "Junker Jörg", ["Bruder Martin", "Ritter Kunz", "Kaiser Karl"], "Als Junker Jörg erkannte ihn niemand."),
    C("wartburg", "Wo versteckte sich Luther?", "Auf der Wartburg", ["In Rom", "In seinem Kloster", "In einer Höhle"], "Die Wartburg ist eine Burg. Dort war er sicher."),
    C("uebersetzt", "Was machte Luther auf der Wartburg?", "Er übersetzte die Bibel ins Deutsche.", ["Er schrieb neue Thesen für den Papst.", "Er baute eine Kirche.", "Er lernte Latein."], "Nach und nach übersetzte er die ganze Bibel."),
    C("warum_dt", "Warum war die Bibel auf Deutsch so wichtig?", "Jetzt konnten die Menschen die Bibel in ihrer eigenen Sprache lesen.", ["Weil Deutsch die Sprache des Papstes war.", "Weil sie dann bunte Bilder hatte.", "Weil sie dann nur noch Mönche lesen durften."], "Vorher gab es die Bibel fast nur auf Latein. Das verstanden die meisten nicht."),
    C("maul", "„Luther hat dem Volk aufs Maul geschaut.“ Was heißt das?", "Er schrieb so, wie die Leute wirklich sprechen.", ["Er passte auf, ob die Leute die Wahrheit sagen.", "Er verbot den Leuten das Reden.", "Er schrieb nur für gelehrte Leute."], "Deshalb konnten alle seine Bibel gut verstehen."),
    C("fibel", "Für die deutsche Sprache wurde Luthers Bibel wie eine Fibel. Was ist eine Fibel?", "Ein Buch, mit dem man lesen lernt", ["Ein Gebet", "Ein Kirchenlied", "Eine Landkarte"], "Viele lernten mit Luthers Bibel Deutsch lesen, und sie prägte unsere Sprache."),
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
  const LIED_W = { first: 1, next: 3, gap: 3, line: 1, where: 1, order: 1.5, recite: 0 };
  const INH_W = { choice: 3, tf: 1.5, write: 2, order: 1, match: 1, self: 0.6 };
  function build(specs, make, n, stats, recent, rnd, typeW) {
    specs = specs.filter((s) => !typeW || typeW[s.cat || s.kind] !== 0);
    const chosen = L.sample(specs, n * 2, weightFn(specs, stats, recent, typeW), rnd), out = [];
    for (const s of chosen) { const t = make(s); if (t) out.push(t); if (out.length >= n) break; }
    return out;
  }
  // mode: "lied" | "inhalt" | "mix" | "probe"; song: Zeilen oder Modell (darf leer sein)
  function round(mode, song, n, stats, recent, seed, opt) {
    const r = rng(seed), o = opt || {};
    const m = song && song.sections ? song : parseSong(song || []);
    const hasSong = m.lineCount >= 4;
    const lied = (k, w) => build(liedSpecs(m), (s) => liedTask(m, s, r), k, stats, recent, r, w || LIED_W);
    const inh = (k, oo, w) => build(inhaltSpecs(oo), (s) => inhaltTask(s, r), k, stats, recent, r, w || INH_W);
    let out;
    if (mode === "probe") {
      const noZ = { noZ: true, noSelf: true };
      if (!hasSong) out = inh(n - 1, noZ).concat(inhaltTask({ kind: "s", id: "s_wieder", key: "c:s_wieder" }, r));
      else {
        const k = Math.round(n * 0.45);
        out = L.shuffle(lied(k, Object.assign({}, LIED_W, { where: 0.5 })).concat(inh(n - k - 1, noZ)), r).concat(inhaltTask({ kind: "s", id: "s_wieder", key: "c:s_wieder" }, r));
      }
    } else if (mode === "lied" && hasSong) out = lied(n);
    else if (mode === "mix" && hasSong) {
      const k = Math.ceil((n - 1) / 2);
      out = L.shuffle(lied(k).concat(inh(n - 1 - k, { noSelf: true })), r);
      if (!o.noRecite) { const secs = m.sections.map((_, i) => i), si = pick(r, m.sections.map((s, i) => (s.kind === "refrain" ? i : -1)).filter((i) => i >= 0).concat(secs)); out.push(liedTask(m, { kind: "recite", si, key: `l:s:${si}` }, r)); }
      else out = out.concat(inh(1, { noSelf: true }));
    } else out = inh(n);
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

  const api = { rng, parseSong, toLines, summary, gapWords, liedSpecs, liedTask, inhaltSpecs, inhaltTask, round, check, solution, lineOk, SOLI, CHOICE, TF, WRITE, LIFE, SELF, HEAD };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DEReli = api;
})(typeof self !== "undefined" ? self : this);
