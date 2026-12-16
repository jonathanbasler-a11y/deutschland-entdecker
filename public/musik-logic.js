// Musik ohne Oberfläche: Notenwerte, Rhythmussprache (ta, titi, ta-o …), Rhythmus-Zug (Takte füllen),
// Rhythmen sprechen, Hördiktat, Klatschen auswerten. Läuft im Browser und in Node (siehe tools/test-musik.mjs).
// Alle Rhythmen werden hier selbst erzeugt (Zufall mit Startwert); nichts ist von Arbeitsblättern abgeschrieben.
(function (root) {
  "use strict";
  const L = typeof module !== "undefined" && module.exports ? require("./logic.js") : root.DELogic;

  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  /* ================= Notenwerte („Fahrgäste“ im Rhythmus-Zug) ================= */
  // d: Dauer in Vierteln (= Sitzplätze), r: Pause. ev: einzelne Töne/Pausen des Zeichens.
  const N = (id, name, silbe, plaetze, ev, alt, profi) => ({ id, name, silbe, plaetze, ev, alt: alt || [], profi: !!profi });
  const NOTEN = [
    N("q", "Viertelnote", "ta", 1, [{ d: 1 }], ["Viertel-Note", "Viertel", "Viertelnoten"]),
    N("ee", "Zwei Achtelnoten", "titi", 1, [{ d: 0.5 }, { d: 0.5 }], ["Zwei Achtel-Noten", "Achtelnoten", "zwei Achtel", "Achtel"]),
    N("h", "Halbe Note", "ta-o", 2, [{ d: 2 }], ["Halbe-Note", "Halbe", "halbe Noten"]),
    N("w", "Ganze Note", "ta-o-a-o", 4, [{ d: 4 }], ["Ganze-Note", "Ganze"]),
    N("qr", "Viertelpause", "sa", 1, [{ d: 1, r: 1 }], ["Viertel-Pause", "Viertel Pause"]),
    N("hr", "Halbe Pause", "sa-o", 2, [{ d: 2, r: 1 }], ["Halbe-Pause", "Halbepause"]),
    N("e", "Achtelnote", "ti", 0.5, [{ d: 0.5 }], ["Achtel-Note", "eine Achtel"]),
    N("ss", "Zwei Sechzehntelnoten", "tigi", 0.5, [{ d: 0.25 }, { d: 0.25 }], ["Zwei Sechzehntel-Noten", "Sechzehntelnoten", "Sechzehntel"]),
    N("er", "Achtelpause", "si", 0.5, [{ d: 0.5, r: 1 }], ["Achtel-Pause", "Achtel Pause"]),
    // nur für die Profi-Rhythmen (Klatschzettel 4): punktierte Viertel und drei Achtel mit Balken
    N("dq", "Punktierte Viertelnote", "ta-i", 1.5, [{ d: 1.5, dot: 1 }], ["punktierte Viertel"], true),
    N("eee", "Drei Achtelnoten", "ti ti ti", 1.5, [{ d: 0.5 }, { d: 0.5 }, { d: 0.5 }], [], true),
  ];
  const BY = Object.fromEntries(NOTEN.map((x) => [x.id, x]));
  const BASIC = ["q", "ee", "h", "w", "qr", "hr", "e", "ss", "er"]; // die Tabelle „Übersicht der Noten im Rhythmus-Zug“
  const fmt = (v) => (v === 0.5 ? "½" : v === 1.5 ? "1½" : v === 2.5 ? "2½" : v === 3.5 ? "3½" : String(v).replace(".", ","));
  const platzText = (v) => (v === 0.5 ? "einen halben Platz" : v === 1 ? "1 Platz" : fmt(v) + " Plätze");

  /* ================= Rhythmen erzeugen ================= */
  // Ein Rhythmus: { sig: [Zähler, Nenner], toks: ["q", "ee", …] }. Taktlänge in Vierteln: Zähler * 4 / Nenner.
  const barLen = (sig) => (sig[0] * 4) / sig[1];
  const durOf = (toks) => toks.reduce((a, id) => a + BY[id].plaetze, 0);
  // level 1: Viertel, zwei Achtel, Halbe, Ganze, Viertelpause. level 2: + Halbe Pause, Achtel mit Achtelpause.
  function fillBar(r, n, level, opt) {
    const o = opt || {}, out = [];
    let left = n, rests = 0;
    if (n === 4 && !o.noWhole && r() < (level >= 2 ? 0.08 : 0.12)) return ["w"];
    while (left > 0) {
      const c = [["q", 3], ["ee", 3], ["qr", rests < 1 && out.length ? 1 : 0]];
      if (left >= 2) c.push(["h", 2], ["hr", level >= 2 && rests < 1 && out.length ? 0.6 : 0]);
      if (level >= 2) c.push(["pair", 1.2]);
      if (level >= 3 && left >= 2) c.push(["dqe", 1.4]);
      const tot = c.reduce((a, x) => a + x[1], 0);
      let x = r() * tot, k = c[0][0];
      for (const [id, w] of c) { if ((x -= w) < 0) { k = id; break; } }
      if (k === "pair") { const p = r() < 0.5 || !out.length ? ["e", "er"] : ["er", "e"]; out.push(...p); left -= 1; rests++; }
      else if (k === "dqe") { out.push("dq", "e"); left -= 2; }
      else { out.push(k); left -= BY[k].plaetze; if (BY[k].ev[0].r) rests++; }
    }
    return out;
  }
  // Achteltakte (3/8, 6/8): Gruppen zu je drei Achteln
  function fill8(r, groups) {
    const out = [];
    for (let g = 0; g < groups; g++) out.push(...pick(r, [["eee"], ["q", "e"], ["dq"], ["e", "q"], ["eee"], ["er", "e", "e"]]));
    return out;
  }
  function rhythm(r, sig, bars, level) {
    let toks = [];
    for (let b = 0; b < bars; b++) toks = toks.concat(sig[1] === 8 ? fill8(r, sig[0] / 3) : fillBar(r, sig[0], level, { noWhole: bars > 1 && b < bars - 1 && r() < 0.5 }));
    return { sig, toks };
  }
  // alle Ereignisse mit Startzeit (in Vierteln)
  function events(rh) {
    const out = [];
    let t = 0;
    rh.toks.forEach((id, k) => BY[id].ev.forEach((e) => { out.push({ t, d: e.d, r: !!e.r, dot: !!e.dot, tok: k }); t += e.d; }));
    return out;
  }
  const onsets = (rh) => events(rh).filter((e) => !e.r).map((e) => e.t);
  const syllables = (rh) => rh.toks.map((id) => BY[id].silbe);
  const sylText = (rh) => syllables(rh).join("  ");

  /* ================= Zeichnen (eigene SVG, eine Linie wie auf dem Klatschzettel) ================= */
  const INK = "#26211f", PAPER = "#fffdf8", GREY = "#c9c0b6", HI = "#e0364d", SEAT = ["#ffd166", "#8bd3ff", "#b8f2a1", "#ffb3c7", "#d8c4ff"];
  const U = 46, Y = 58, BARPAD = 14;
  const headSvg = (x, y, filled) => `<ellipse cx="${x}" cy="${y}" rx="6.6" ry="4.7" transform="rotate(-20 ${x} ${y})" fill="${filled ? "currentColor" : PAPER}" stroke="currentColor" stroke-width="${filled ? 1 : 2}"/>`;
  const stemSvg = (x, y, len) => `<line x1="${x + 5.9}" y1="${y - 1}" x2="${x + 5.9}" y2="${y - (len || 30)}" stroke="currentColor" stroke-width="1.7"/>`;
  function restSvg(d, x) {
    if (d >= 2) return `<rect x="${x - 7}" y="${Y - 7}" width="14" height="6" fill="currentColor"/>`;
    if (d >= 1) return `<path d="M${x - 3} ${Y - 16} L${x + 4} ${Y - 7} L${x - 2} ${Y} L${x + 4} ${Y + 8} C${x - 3} ${Y + 5} ${x - 6} ${Y + 10} ${x - 1} ${Y + 15}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    return `<circle cx="${x - 3}" cy="${Y - 8}" r="3" fill="currentColor"/><path d="M${x - 3} ${Y - 6} C${x} ${Y - 4} ${x + 4} ${Y - 6} ${x + 6} ${Y - 10} L${x} ${Y + 10}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`;
  }
  function noteSvg(e, x, flag) {
    let s = headSvg(x, Y, e.d < 2) + (e.d < 4 ? stemSvg(x, Y) : "");
    if (e.dot) s += `<circle cx="${x + 12}" cy="${Y - 2}" r="2.2" fill="currentColor"/>`;
    if (flag) {
      s += `<path d="M${x + 5.9} ${Y - 30} C${x + 9} ${Y - 24} ${x + 16} ${Y - 22} ${x + 13} ${Y - 11}" fill="none" stroke="currentColor" stroke-width="2"/>`;
      if (e.d < 0.5) s += `<path d="M${x + 5.9} ${Y - 23} C${x + 9} ${Y - 17} ${x + 16} ${Y - 15} ${x + 13} ${Y - 5}" fill="none" stroke="currentColor" stroke-width="2"/>`;
    }
    return s;
  }
  // o: { sig, count (Zählzeiten), seats (Sitzplätze als Kästchen), gap (Index des Zeichens, das als „?“ fehlt), syl (Silben), hi (Index hervorheben), noEnd, oneBar, label }
  function rhythmSvg(rh, opt) {
    // oneBar: alles als ein einziger Wagen zeichnen (kein Taktstrich in der Mitte), z. B. wenn ein Takt absichtlich zu voll ist
    const o = opt || {}, evs = events(rh), total = durOf(rh.toks), bl = o.oneBar ? Math.max(total, barLen(rh.sig)) : barLen(rh.sig);
    const x0 = o.sig === false ? 18 : 48;
    const nBars = Math.max(1, Math.ceil(total / bl - 1e-9));
    const X = (t) => x0 + t * U + Math.floor(t / bl + 1e-9) * BARPAD;
    const xEnd = x0 + total * U + (nBars - 1) * BARPAD + 6;
    const w = xEnd + 14, h = 96 + (o.seats ? 30 : 0) + (o.syl ? 18 : 0);
    let s = `<rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="${PAPER}"/><line x1="10" y1="${Y}" x2="${w - 10}" y2="${Y}" stroke="${GREY}" stroke-width="1.3"/>`;
    if (o.sig !== false) s += `<text x="26" y="${Y - 5}" text-anchor="middle" font-size="20" font-weight="800" fill="currentColor">${rh.sig[0]}</text><text x="26" y="${Y + 17}" text-anchor="middle" font-size="20" font-weight="800" fill="currentColor">${rh.sig[1]}</text>`;
    // Taktstriche
    for (let b = 1; b < nBars; b++) { const bx = x0 + b * bl * U + (b - 1) * BARPAD + 4; s += `<line x1="${bx}" y1="${Y - 34}" x2="${bx}" y2="${Y + 14}" stroke="currentColor" stroke-width="1.7"/>`; }
    if (!o.noEnd) s += `<line x1="${xEnd - 4}" y1="${Y - 34}" x2="${xEnd - 4}" y2="${Y + 14}" stroke="currentColor" stroke-width="1.7"/><line x1="${xEnd + 1}" y1="${Y - 34}" x2="${xEnd + 1}" y2="${Y + 14}" stroke="currentColor" stroke-width="3.4"/>`;
    // Zeichen für Zeichen (Balken innerhalb eines Zeichens)
    rh.toks.forEach((id, k) => {
      const mine = evs.filter((e) => e.tok === k), t0 = mine[0].t, xt = X(t0) + 10, col = o.hi === k ? HI : INK;
      if (o.gap === k) {
        const gw = BY[id].plaetze * U - 6;
        s += `<g class="mgap"><rect x="${xt - 9}" y="${Y - 36}" width="${gw}" height="52" rx="8" fill="#fff4c2" stroke="${HI}" stroke-width="2" stroke-dasharray="5 4"/><text x="${xt - 9 + gw / 2}" y="${Y + 8}" text-anchor="middle" font-size="26" font-weight="900" fill="${HI}">?</text></g>`;
      } else {
        const notes = mine.filter((e) => !e.r);
        const beam = notes.length >= 2 && notes.length === mine.length && notes.every((e) => e.d < 1);
        let g = "";
        mine.forEach((e) => {
          const x = X(e.t) + 10;
          g += `<g class="ev" data-i="${evs.indexOf(e)}">${e.r ? restSvg(e.d, x) : noteSvg(e, x, !beam && e.d < 1 && !e.dot)}</g>`;
        });
        if (beam) {
          const xa = X(notes[0].t) + 10 + 5.9, xb = X(notes[notes.length - 1].t) + 10 + 5.9;
          g += `<path d="M${xa - 0.8} ${Y - 32} L${xb + 0.8} ${Y - 32} L${xb + 0.8} ${Y - 27} L${xa - 0.8} ${Y - 27} Z" fill="currentColor"/>`;
          if (notes.every((e) => e.d < 0.5)) g += `<path d="M${xa - 0.8} ${Y - 24} L${xb + 0.8} ${Y - 24} L${xb + 0.8} ${Y - 19.5} L${xa - 0.8} ${Y - 19.5} Z" fill="currentColor"/>`;
        }
        s += `<g class="tok" data-k="${k}" style="color:${col}">${g}</g>`;
      }
      if (o.syl) s += `<text class="msyl" data-k="${k}" x="${xt}" y="${Y + 34}" text-anchor="start" font-size="13" font-weight="700" fill="#6b3fa0">${o.gap === k ? "?" : BY[id].silbe}</text>`;
    });
    // Zählzeiten unter den Schlägen
    if (o.count) {
      const step = rh.sig[1] === 8 ? 0.5 : 1, per = rh.sig[0];
      for (let t = 0, i = 0; t < total - 1e-9; t += step, i++) s += `<text x="${X(t) + 10}" y="${Y + (o.syl ? 52 : 34)}" text-anchor="middle" font-size="12" fill="#5b524c">${(i % per) + 1}</text>`;
    }
    // Sitzplätze: ein Kästchen pro Schlag, gefärbt nach Fahrgast
    if (o.seats) {
      const yS = h - 26;
      for (let t = 0; t < total - 1e-9; t += 1) s += `<rect x="${X(t) + 2}" y="${yS}" width="${U - 6}" height="18" rx="4" fill="none" stroke="${GREY}" stroke-width="1.4"/>`;
      rh.toks.forEach((id, k) => {
        const t0 = evs.find((e) => e.tok === k).t, d = BY[id].plaetze;
        if (o.gap === k) return;
        s += `<rect x="${X(t0) + 4}" y="${yS + 2}" width="${d * U - 10}" height="14" rx="3" fill="${SEAT[k % SEAT.length]}"/>`;
      });
    }
    return `<svg class="mrh" viewBox="0 0 ${w} ${h}" width="${w}" style="color:${INK};max-width:100%" role="img" aria-label="${esc(o.label || "Rhythmus im " + rh.sig.join("/") + "-Takt")}">${s}</svg>`;
  }
  // ein einzelnes Zeichen (für die Tabelle und Auswahl-Knöpfe)
  function symbolSvg(id, opt) {
    const o = opt || {}, x = 28, evs = BY[id].ev;
    let s = "";
    if (evs.length === 1) s = evs[0].r ? restSvg(evs[0].d, x) : noteSvg(evs[0], x, evs[0].d < 1);
    else {
      evs.forEach((e, i) => { s += e.r ? restSvg(e.d, x + i * 22) : headSvg(x + i * 22, Y, true) + stemSvg(x + i * 22, Y); });
      const xa = x + 5.9, xb = x + (evs.length - 1) * 22 + 5.9;
      s += `<path d="M${xa - 0.8} ${Y - 32} L${xb + 0.8} ${Y - 32} L${xb + 0.8} ${Y - 27} L${xa - 0.8} ${Y - 27} Z" fill="currentColor"/>`;
      if (evs.every((e) => e.d < 0.5)) s += `<path d="M${xa - 0.8} ${Y - 24} L${xb + 0.8} ${Y - 24} L${xb + 0.8} ${Y - 19.5} L${xa - 0.8} ${Y - 19.5} Z" fill="currentColor"/>`;
    }
    const w = 40 + (evs.length - 1) * 22 + 18;
    return `<svg class="msym" viewBox="0 6 ${w} 74" width="${o.w || w}" style="color:${INK}" role="img" aria-label="${esc(o.label || "Notenzeichen")}"><rect x="0" y="6" width="${w}" height="74" rx="10" fill="${PAPER}"/><line x1="6" y1="${Y}" x2="${w - 6}" y2="${Y}" stroke="${GREY}" stroke-width="1.2"/>${s}</svg>`;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  /* ================= Aufgaben ================= */
  // choice-Aufgaben haben entweder opts (Text) oder svgs (Zeichnungen); fig = Zeichnung über der Frage; play = Rhythmus zum Abspielen
  function choice(r, base, right, wrong, n) {
    const ws = L.shuffle(wrong.filter((x, i) => x !== right && wrong.indexOf(x) === i), r).slice(0, (n || 4) - 1);
    const opts = L.shuffle([right].concat(ws), r);
    return Object.assign(base, { type: "choice", opts, ans: opts.indexOf(right) });
  }
  function svgChoice(r, base, right, wrong) {
    // right/wrong: Rhythmen oder Zeichen-IDs; Antworten als Zeichnungen
    const all = L.shuffle([right].concat(wrong), r);
    const draw = (x) => (typeof x === "string" ? symbolSvg(x, { label: "Antwort" }) : rhythmSvg(x, { label: "Antwort" }));
    return Object.assign(base, { type: "choice", svgs: all.map(draw), opts: all.map((x) => (typeof x === "string" ? BY[x].name : sylText(x))), ans: all.indexOf(right) });
  }
  const KT = (s, v) => ({ s, v });
  const KTF = [
    KT("Eine Halbe Note belegt 2 Sitzplätze.", true), KT("Eine Ganze Note belegt 4 Sitzplätze.", true),
    KT("Zwei Achtelnoten belegen zusammen 1 Sitzplatz.", true), KT("Eine Achtelnote belegt einen halben Sitzplatz.", true),
    KT("Die Viertelpause heißt in der Rhythmussprache „sa“.", true), KT("Die Halbe Note heißt in der Rhythmussprache „ta-o“.", true),
    KT("Im Rhythmus-Zug müssen immer alle Plätze belegt sein.", true), KT("Auch Pausen belegen Sitzplätze im Zug.", true),
    KT("Ein 3/4-Takt hat 3 Sitzplätze.", true), KT("Zwei Achtelnoten spricht man „titi“.", true),
    KT("Eine Halbe Note belegt 4 Sitzplätze.", false), KT("Eine Viertelnote belegt 2 Sitzplätze.", false),
    KT("Zwei Achtelnoten belegen zusammen 2 Sitzplätze.", false), KT("Die Viertelpause heißt in der Rhythmussprache „ta“.", false),
    KT("Die Ganze Note heißt in der Rhythmussprache „titi“.", false), KT("Pausen brauchen im Zug keinen Platz.", false),
    KT("Ein 4/4-Takt hat 3 Sitzplätze.", false), KT("Zwei Sechzehntelnoten belegen 2 Sitzplätze.", false),
    KT("Die Achtelpause heißt in der Rhythmussprache „sa“.", false), KT("Eine Ganze Note belegt 2 Sitzplätze.", false),
  ];
  const TIPS = {
    luecke: "Denk an die Übersicht: ta = Viertel-Note = 1 Platz, titi = zwei Achtel-Noten = 1 Platz, ta-o = Halbe-Note = 2 Plätze, sa = Viertel-Pause.",
    kennen: "Schau auf den Notenkopf (hohl oder ausgemalt), den Hals und das Fähnchen oder den Balken.",
    zug: "Zähle die Sitzplätze: Viertel = 1, zwei Achtel = 1, Halbe = 2, Ganze = 4, Achtel = ½. Pausen zählen mit!",
    sprechen: "Sprich Zeichen für Zeichen: ta, titi, ta-o, sa …",
    hoeren: "Hör noch einmal hin. Wo sind schnelle Töne (titi), wo lange (ta-o), wo ist es still (sa)?",
  };
  // ähnliches Zeichen mit gleicher Dauer, aber anderer Silbe (für falsche Antworten)
  const SWAP = { q: ["ee", "qr"], ee: ["q", "qr"], qr: ["q", "ee"], h: ["hr"], hr: ["h"], e: ["er"], er: ["e"], w: ["h"], dq: ["dq"], eee: ["eee"], ss: ["e"] };
  const sameOnsets = (a, b) => { const x = onsets(a), y = onsets(b); return x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < 1e-9); };
  function variant(r, rh, avoid, audible) {
    for (let k = 0; k < 40; k++) {
      const toks = rh.toks.slice(), i = Math.floor(r() * toks.length), id = toks[i];
      let rep;
      if (id === "w") rep = pick(r, [["h", "h"], ["q", "q", "h"], ["h", "q", "q"]]);
      else if (id === "h") rep = pick(r, audible ? [["q", "q"], ["ee", "q"], ["q", "ee"]] : [["hr"], ["q", "q"], ["q", "qr"]]);
      else rep = [pick(r, SWAP[id] || [id])];
      toks.splice(i, 1, ...rep);
      const v = { sig: rh.sig, toks };
      if (durOf(v.toks) !== durOf(rh.toks)) continue;
      if (avoid.some((a) => (audible ? sameOnsets(a, v) : sylText(a) === sylText(v)))) continue;
      return v;
    }
    return null;
  }
  const sigs = (level) => (level >= 2 ? [[2, 4], [3, 4], [4, 4], [4, 4]] : [[3, 4], [4, 4], [4, 4]]);

  /* ---------- Lückenblatt: die Übersichtstabelle mit Lücken, jedes Mal eine andere Version ---------- */
  const LT_COLS = ["sym", "silbe", "name", "platz"];
  const LT_HEAD = { sym: "Symbol", silbe: "Rhythmussprache", name: "Notensprache", platz: "Sitzplätze im Wagon" };
  // Schreibweise wie auf dem Blatt (Viertel-Note, 0,5)
  const ltVal = (id, c) => (c === "sym" ? id : c === "silbe" ? BY[id].silbe : c === "name" ? BY[id].alt[0] : String(BY[id].plaetze).replace(".", ","));
  function ltTask(spec, r, lvl, base) {
    // Größe: höchstens etwa 12 Lücken, damit ein Blatt kurz bleibt
    const all = lvl >= 2;
    const nRows = spec.v === "eins" ? 4 : spec.v === "mix2" ? 5 : spec.v === "schreib" ? (all ? 6 : 4) : all ? 9 : 5;
    const keep = new Set(L.shuffle(BASIC, r).slice(0, nRows)), rows = BASIC.filter((id) => keep.has(id));
    const blanks = [];
    rows.forEach((id, i) => {
      let cs;
      if (spec.v === "spalte") cs = [spec.c];
      else if (spec.v === "mix") cs = L.shuffle(LT_COLS, r).slice(0, 1);
      else if (spec.v === "mix2") cs = L.shuffle(LT_COLS, r).slice(0, 2);
      else if (spec.v === "eins") { const given = pick(r, ["sym", "silbe", "name"]); cs = LT_COLS.filter((c) => c !== given); }
      else cs = [pick(r, ["silbe", "name"])];
      // nur die Sitzplätze stehen lassen wäre mehrdeutig (1 Platz = ta, titi oder sa)
      if (LT_COLS.filter((c) => !cs.includes(c)).every((c) => c === "platz")) cs = cs.filter((c) => c !== "sym");
      LT_COLS.forEach((c) => { if (cs.includes(c)) blanks.push(i + ":" + c); });
    });
    const ans = {}, accept = {}, others = {};
    blanks.forEach((k) => { const [i, c] = k.split(":"); const id = rows[+i]; ans[k] = ltVal(id, c); });
    const write = spec.v === "schreib";
    if (write) blanks.forEach((k) => {
      const [i, c] = k.split(":"), X = BY[rows[+i]];
      accept[k] = c === "silbe" ? [X.silbe, X.silbe.replace(/-/g, "")] : [X.alt[0], X.name].concat(X.alt.slice(1));
      others[k] = BASIC.filter((y) => y !== X.id).map((y) => (c === "silbe" ? BY[y].silbe : BY[y].name));
    });
    const opts = {};
    LT_COLS.forEach((c) => {
      const need = [...new Set(blanks.filter((k) => k.endsWith(":" + c)).map((k) => ans[k]))];
      if (!need.length) return;
      const pool = [...new Set(BASIC.map((id) => ltVal(id, c)))];
      const extra = L.shuffle(pool.filter((x) => !need.includes(x)), r).slice(0, all ? 9 : 2);
      opts[c] = L.shuffle(need.concat(extra), r);
    });
    const q = write ? "Lückenblatt: Schreib die fehlenden Wörter in die Tabelle." : spec.v === "spalte" ? `Lückenblatt: In der Spalte „${LT_HEAD[spec.c]}“ fehlt alles. Tippe ein Feld an und wähle.` : spec.v === "eins" ? "Lückenblatt für Profis: In jeder Zeile steht nur eins. Füll den Rest aus." : "Lückenblatt: Füll die Lücken in der Übersicht aus. Tippe ein Feld an und wähle.";
    return Object.assign(base, { type: "table", q, rows, cols: LT_COLS, head: LT_HEAD, blanks, ans, opts, write, accept, others, explain: "Merke: Im Zug müssen immer alle Plätze belegt sein!" });
  }
  function specs(area, opt) {
    const o = opt || {}, out = [];
    if (area === "kennen") {
      for (const id of BASIC) {
        out.push({ kind: "kn", id, key: "m:kn:" + id, cat: "name" }, { kind: "ks", id, key: "m:ks:" + id, cat: "silbe" }, { kind: "kp", id, key: "m:kp:" + id, cat: "platz" });
        out.push({ kind: "ky", id, key: "m:ky:" + id, cat: "symbol" }, { kind: "kz", id, key: "m:kz:" + id, cat: "symbol" });
        if (!o.noWrite) out.push({ kind: "kw", id, key: "m:kw:" + id, cat: "write" });
      }
      for (let i = 0; i < 4; i++) out.push({ kind: "kt", i, key: "m:kt" + i, cat: "tf" });
      out.push({ kind: "km", v: "silbe", key: "m:km:s", cat: "match" }, { kind: "km", v: "name", key: "m:km:n", cat: "match" }, { kind: "km", v: "platz", key: "m:km:p", cat: "match" });
    }
    if (area === "luecke") {
      for (const c of LT_COLS) out.push({ kind: "lt", v: "spalte", c, key: "m:lt:" + c, cat: "luecke" });
      out.push({ kind: "lt", v: "mix", key: "m:lt:mix", cat: "luecke" }, { kind: "lt", v: "mix2", key: "m:lt:mix2", cat: "luecke" }, { kind: "lt", v: "eins", key: "m:lt:eins", cat: "luecke" });
      if (!o.noWrite) out.push({ kind: "lt", v: "schreib", key: "m:lt:schreib", cat: "luecke" });
    }
    if (area === "zug") {
      for (const n of [2, 3, 4]) out.push({ kind: "zf", n, key: "m:zf:" + n, cat: "fehlt" });
      for (const n of [3, 4]) out.push({ kind: "zv", n, key: "m:zv:" + n, cat: "voll" });
      out.push({ kind: "zt", key: "m:zt", cat: "takt" }, { kind: "zt2", key: "m:zt2", cat: "takt" }, { kind: "zc", key: "m:zc", cat: "zaehlen" }, { kind: "zc2", key: "m:zc2", cat: "zaehlen" });
    }
    if (area === "sprechen") for (const n of [2, 3, 4]) out.push({ kind: "sp", n, key: "m:sp:" + n, cat: "sprechen" }, { kind: "sr", n, key: "m:sr:" + n, cat: "lesen" });
    if (area === "hoeren") for (const n of [2, 3, 4]) out.push({ kind: "hd", n, key: "m:hd:" + n, cat: "hoeren" });
    if (area === "klatschen") for (const n of [2, 3, 4]) out.push({ kind: "kl", n, key: "m:kl:" + n, cat: "klatschen" });
    if (area === "profi") for (const s of ["3/4", "4/4", "3/8", "6/8", "2/4"]) out.push({ kind: "pk", s, key: "m:pk:" + s, cat: "profi" });
    return out;
  }
  // level je Aufgabe: zuerst leicht, nach zwei richtigen etwas schwerer
  const lvlFor = (stats, key, o) => (o && o.level) || (stats && stats[key] && stats[key].ok >= 2 ? 2 : 1);

  function task(spec, r, stats, opt) {
    const o = opt || {}, lvl = lvlFor(stats, spec.key, o), base = { key: spec.key, area: o.area || areaOf(spec.kind), tip: TIPS[areaOf(spec.kind)] || "" };
    const X = spec.id && BY[spec.id], others = BASIC.filter((y) => y !== spec.id);
    switch (spec.kind) {
      case "kn": return choice(r, Object.assign(base, { q: "Wie heißt dieses Zeichen?", fig: symbolSvg(X.id), explain: `${X.name}, in der Rhythmussprache „${X.silbe}“, ${platzText(X.plaetze)} im Zug.` }), X.name, others.map((y) => BY[y].name));
      case "ks": return choice(r, Object.assign(base, { q: "Wie spricht man dieses Zeichen in der Rhythmussprache?", fig: symbolSvg(X.id), explain: `${X.name}: „${X.silbe}“.` }), X.silbe, others.map((y) => BY[y].silbe));
      case "kp": {
        const vals = [0.5, 1, 2, 4].map(platzText);
        return choice(r, Object.assign(base, { q: "Wie viele Sitzplätze belegt dieses Zeichen im Rhythmus-Zug?", fig: symbolSvg(X.id), explain: `${X.name}: ${platzText(X.plaetze)}.` }), platzText(X.plaetze), vals);
      }
      case "ky": return svgChoice(r, Object.assign(base, { q: `Welches Zeichen ist: ${X.name}?`, explain: `So sieht die ${X.name} aus.` }), X.id, L.shuffle(others, r).slice(0, 2));
      case "kz": return svgChoice(r, Object.assign(base, { q: `Welches Zeichen spricht man „${X.silbe}“?`, explain: `„${X.silbe}“ = ${X.name}.` }), X.id, L.shuffle(others, r).slice(0, 2));
      case "kw": return Object.assign(base, { type: "write", q: "Schreib die Rhythmussprache für dieses Zeichen (z. B. ta).", fig: symbolSvg(X.id), accept: [X.silbe, X.silbe.replace(/-/g, "")], others: others.map((y) => BY[y].silbe), explain: `${X.name}: „${X.silbe}“.` });
      case "kt": {
        const t = L.shuffle(KTF.filter((x) => x.v), r)[0], f = L.shuffle(KTF.filter((x) => !x.v), r)[0];
        const third = L.shuffle(KTF.filter((x) => x !== t && x !== f), r)[0], rows = L.shuffle([t, f, third], r);
        return Object.assign(base, { type: "tf", q: "Stimmt das? Tippe bei jeder Aussage.", rows, tip: "Nicht alle Aussagen sind falsch, und nicht alle sind richtig.", explain: rows.filter((x) => !x.v).map((x) => "„" + x.s + "“ stimmt nicht.").join(" ") });
      }
      case "km": {
        const field = spec.v === "silbe" ? "silbe" : spec.v === "name" ? "name" : "plaetze";
        let pool = L.shuffle(BASIC, r).filter((id, i, a) => a.findIndex((y) => BY[y][field] === BY[id][field]) === i).slice(0, 4);
        const right = L.shuffle(pool, r);
        const lab = (id) => (field === "plaetze" ? platzText(BY[id].plaetze) : BY[id][field]);
        return Object.assign(base, { type: "match", q: spec.v === "silbe" ? "Wie spricht man die Zeichen? Ordne zu." : spec.v === "name" ? "Wie heißen die Zeichen? Ordne zu." : "Wie viele Sitzplätze? Ordne zu.", left: pool.map((id) => BY[id].name), leftSvg: pool.map((id) => symbolSvg(id)), right: right.map(lab), ans: pool.map((id) => [right.indexOf(id)]), explain: pool.map((id) => `${BY[id].name} = ${lab(id)}`).join(" · ") });
      }
      case "zf": {
        // ein Takt, ein Fahrgast fehlt; nur ein Zeichen passt in die Lücke
        let rh, k;
        for (let i = 0; i < 30; i++) {
          rh = rhythm(r, [spec.n, 4], 1, lvl);
          const cand = rh.toks.map((id, j) => j).filter((j) => ["q", "ee", "h", "qr", "w", "hr"].includes(rh.toks[j]) && (lvl >= 2 || rh.toks[j] !== "hr"));
          if (cand.length) { k = pick(r, cand); break; }
        }
        const id = rh.toks[k], d = BY[id].plaetze;
        const wrongPool = ["q", "h", "w", "e"].filter((y) => BY[y].plaetze !== d && BY[y].plaetze <= Math.max(4, d));
        return svgChoice(r, Object.assign(base, { q: `Im ${spec.n}/4-Takt müssen ${spec.n} Plätze belegt sein. Welcher Fahrgast passt in die Lücke?`, fig: rhythmSvg(rh, { gap: k, seats: true }), explain: `Es fehlen ${platzText(d)}: ${BY[id].name} („${BY[id].silbe}“).` }), id, L.shuffle(wrongPool, r).slice(0, 2));
      }
      case "zv": {
        const rh = rhythm(r, [spec.n, 4], 1, lvl), kind = pick(r, ["ok", "short", "long"]);
        const toks = rh.toks.slice();
        if (kind === "short") { const i = toks.findIndex((x) => BY[x].plaetze === 1); if (i >= 0) toks.splice(i, 1); else toks.splice(0, toks.length, ...fillBar(r, spec.n - 1, 1, { noWhole: true })); }
        if (kind === "long") toks.splice(Math.floor(r() * (toks.length + 1)), 0, pick(r, ["q", "ee"]));
        const show = { sig: rh.sig, toks }, sum = durOf(toks);
        const ans = sum === spec.n ? "Ja, alle Plätze sind belegt." : sum < spec.n ? "Nein, es ist noch ein Platz frei." : "Nein, es sind zu viele Fahrgäste.";
        return choice(r, Object.assign(base, { q: `Ist dieser Wagen im ${spec.n}/4-Takt richtig voll? (${spec.n} Plätze)`, fig: rhythmSvg(show, { noEnd: true, oneBar: true, label: "ein Wagen" }), explain: `Zusammen ${fmt(sum)} Plätze, ${spec.n} müssen es sein.` }), ans, ["Ja, alle Plätze sind belegt.", "Nein, es ist noch ein Platz frei.", "Nein, es sind zu viele Fahrgäste."], 3);
      }
      case "zt": case "zt2": {
        const n = pick(r, [2, 3, 4]), rh = rhythm(r, [n, 4], 2, spec.kind === "zt" ? 1 : lvl);
        return choice(r, Object.assign(base, { q: "Welche Taktart passt? Zähle die Plätze in einem Takt.", fig: rhythmSvg(rh, { sig: false, label: "zwei Takte ohne Taktangabe" }), explain: `In jedem Takt sind ${n} Plätze belegt: ${n}/4-Takt.` }), `${n}/4-Takt`, ["2/4-Takt", "3/4-Takt", "4/4-Takt"], 3);
      }
      case "zc": case "zc2": {
        const k = spec.kind === "zc" ? 3 : 4, ids = [];
        const pool = spec.kind === "zc" ? ["q", "ee", "h", "qr"] : ["q", "ee", "h", "qr", "hr", "w", "e"];
        for (let i = 0; i < k; i++) ids.push(pick(r, pool));
        const sum = durOf(ids), wr = [sum - 1, sum + 1, sum + 2, sum - 0.5, sum + 0.5].filter((v) => v > 0).map(fmt);
        return choice(r, Object.assign(base, { q: "Wie viele Sitzplätze belegen diese Fahrgäste zusammen?", fig: `<div class="msyms">${ids.map((id) => symbolSvg(id)).join("<b>+</b>")}</div>`, explain: ids.map((id) => fmt(BY[id].plaetze)).join(" + ") + " = " + fmt(sum) }), fmt(sum), wr);
      }
      case "sp": {
        const rh = rhythm(r, [spec.n, 4], 1, lvl), a = variant(r, rh, [rh], false), b = a && variant(r, rh, [rh, a], false);
        const wrong = [a, b].filter(Boolean).map(sylText);
        return choice(r, Object.assign(base, { q: "Wie spricht man diesen Rhythmus? Tippe ▶ und sprich leise mit.", fig: rhythmSvg(rh, {}), play: rh, explain: "So geht es: " + sylText(rh), mono: true }), sylText(rh), wrong, 3);
      }
      case "sr": {
        const rh = rhythm(r, [spec.n, 4], 1, lvl), a = variant(r, rh, [rh], false), b = a && variant(r, rh, [rh, a], false);
        return svgChoice(r, Object.assign(base, { q: `Welche Noten passen zu: „${sylText(rh)}“?`, explain: "Achte auf jede Silbe: ta = Viertel, titi = zwei Achtel, ta-o = Halbe, sa = Viertelpause." }), rh, [a, b].filter(Boolean));
      }
      case "hd": {
        const rh = rhythm(r, [spec.n, 4], 1, lvl), a = variant(r, rh, [rh], true), b = a && variant(r, rh, [rh, a], true);
        return svgChoice(r, Object.assign(base, { q: "Hör gut zu! Welchen Rhythmus spielt die App? (▶ so oft du willst)", play: rh, autoPlay: true, explain: "Gespielt wurde: " + sylText(rh) }), rh, [a, b].filter(Boolean));
      }
      case "lt": return ltTask(spec, r, lvl, base);
      case "kl": {
        const rh = rhythm(r, [spec.n, 4], lvl >= 2 && spec.n <= 3 ? 2 : 1, lvl);
        return Object.assign(base, { type: "tap", q: "Klatsch-Zettel: Hör dir den Rhythmus an. Dann tippe ihn auf die große Trommel (oder klatsche mit den Händen).", fig: rhythmSvg(rh, { syl: true, count: true }), play: rh, tempo: 66, explain: "Sprich dabei mit: " + sylText(rh) });
      }
      case "pk": {
        const sig = spec.s.split("/").map(Number), rh = rhythm(r, sig, sig[1] === 8 ? 2 : 1, 3);
        return Object.assign(base, { type: "tap", q: `Profi-Klatschen im ${spec.s}-Takt. Hör zu, dann tippe mit.`, fig: rhythmSvg(rh, { syl: sig[1] === 4, count: true }), play: rh, tempo: sig[1] === 8 ? 100 : 66, explain: sig[1] === 8 ? "Im Achteltakt zählt man die Achtel: 1 2 3 (4 5 6)." : "Die punktierte Viertel ist so lang wie eine Viertel und eine Achtel zusammen (1½ Plätze)." });
      }
    }
    return null;
  }
  function areaOf(kind) { return /^k[nspyzwtm]$/.test(kind) ? "kennen" : /^z/.test(kind) ? "zug" : /^s[pr]$/.test(kind) ? "sprechen" : kind === "hd" ? "hoeren" : kind === "kl" ? "klatschen" : kind === "lt" ? "luecke" : "profi"; }

  /* ================= Runden ================= */
  const W = { name: 2, silbe: 2.5, platz: 2, symbol: 1.5, write: 1, tf: 1, match: 1, fehlt: 3, voll: 2, takt: 2, zaehlen: 2, sprechen: 2, lesen: 1.5, hoeren: 1, klatschen: 1, profi: 1, luecke: 1 };
  function weightFn(list, stats, recent) {
    const cnt = {};
    for (const s of list) cnt[s.cat] = (cnt[s.cat] || 0) + 1;
    const rec = new Set(recent || []);
    return (s) => {
      const st = stats && stats[s.key];
      let w = (W[s.cat] || 1) / cnt[s.cat];
      if (!st || !st.n) w *= 2; else if (st.last === 0 || st.ok / st.n < 0.8) w *= 3; else w *= 0.7;
      if (rec.has(s.key)) w *= 0.3;
      return w;
    };
  }
  function build(list, n, stats, recent, r, opt) {
    const chosen = L.sample(list, n * 2, weightFn(list, stats, recent), r), out = [];
    for (const s of chosen) { const t = task(s, r, stats, opt); if (t) out.push(t); if (out.length >= n) break; }
    return out;
  }
  // mode: kennen | zug | sprechen | hoeren | klatschen | profi | mix | probe
  function round(mode, n, stats, recent, seed) {
    const r = rng(seed);
    let out;
    if (mode === "probe") {
      // wie eine Arbeit: ohne Klatschen, keine Schreibaufgaben mit Tippfehler-Frust, mittlere Stufe
      const o = { level: 0 };
      const part = (area, k, oo) => build(specs(area, oo), k, {}, [], r, Object.assign({}, o, { level: r() < 0.7 ? 1 : 2 }));
      // eine Lückentabelle wie auf dem Blatt (ohne Schreiben), dann der Rest
      const lt = build(specs("luecke", { noWrite: true }), 1, {}, [], r, { level: 2 });
      const m = n - lt.length, k = Math.round(m * 0.38), z = Math.round(m * 0.31), s = Math.round(m * 0.19);
      out = lt.concat(L.shuffle(part("kennen", k).concat(part("zug", z), part("sprechen", s), part("hoeren", m - k - z - s)), r));
    } else if (mode === "mix") {
      out = L.shuffle(build(specs("kennen"), Math.ceil(n / 3), stats, recent, r).concat(build(specs("zug"), Math.ceil(n / 3), stats, recent, r), build(specs("sprechen").concat(specs("hoeren")), n - 2 * Math.ceil(n / 3), stats, recent, r)), r);
    } else if (mode === "sprechen") out = build(specs("sprechen").concat(specs("hoeren")), n, stats, recent, r);
    else out = build(specs(mode), n, stats, recent, r);
    const seen = new Set();
    return out.filter((t) => t && !seen.has(t.key) && seen.add(t.key));
  }

  /* ================= Prüfen ================= */
  function check(t, given) {
    switch (t.type) {
      case "choice": return { ok: given === t.ans };
      case "tf": return { ok: Array.isArray(given) && t.rows.every((row, i) => given[i] === row.v) };
      case "match": return { ok: Array.isArray(given) && t.ans.every((a, i) => Array.isArray(given[i]) && given[i].length === 1 && a.includes(given[i][0])) };
      case "write": { const j = L.judge(given, t.accept, t.others); return { ok: j.ok, close: j.ok && j.kind !== "exact" && j.kind !== "case" }; }
      case "tap": return { ok: given === true };
      case "table": {
        const g = given && typeof given === "object" ? given : {};
        const bad = t.blanks.filter((k) => (t.write ? !(typeof g[k] === "string" && L.judge(g[k], t.accept[k], t.others[k]).ok) : g[k] !== t.ans[k]));
        return { ok: bad.length === 0, bad };
      }
    }
    return { ok: false };
  }
  function solution(t) {
    switch (t.type) {
      case "choice": return t.opts[t.ans];
      case "tf": return t.rows.map((x) => `${x.s} ${x.v ? "✓ stimmt" : "✗ stimmt nicht"}`).join(" · ");
      case "match": return t.left.map((l, i) => `${l} = ${t.right[t.ans[i][0]]}`).join(" · ");
      case "write": return t.accept[0];
      case "tap": return t.explain;
      case "table": return [...new Set(t.blanks.map((k) => +k.split(":")[0]))].map((i) => { const X = BY[t.rows[i]]; return `${X.alt[0]} = ${X.silbe} = ${String(X.plaetze).replace(".", ",")} ${X.plaetze > 1 ? "Plätze" : "Platz"}`; }).join(" · ");
    }
    return "";
  }
  // Klatschen auswerten: erwartete Einsätze und Tipps in Millisekunden; tol = erlaubte Abweichung
  function scoreTaps(expected, taps, tol) {
    const used = new Set(), offs = [];
    let hits = 0;
    for (const e of expected) {
      let best = -1, bd = Infinity;
      taps.forEach((t, i) => { const d = Math.abs(t - e); if (!used.has(i) && d < bd) { bd = d; best = i; } });
      if (best >= 0 && bd <= tol) { used.add(best); hits++; offs.push(taps[best] - e); } else offs.push(null);
    }
    const extra = taps.length - used.size, miss = expected.length - hits;
    // ein einzelner zusätzlicher Tipp (z. B. doppelt getroffen) zählt nicht als Fehler, wenn alles andere stimmt
    return { ok: miss === 0 && extra <= 1, hits, miss, extra, offs };
  }

  // Klatschen nach eigenem Tempo bewerten: xs = Einsätze in Schlägen, taps = Zeiten in ms, q = ms je Schlag (Vorzähler).
  // Versatz (Ton- oder Bildschirm-Verzögerung) und Tempo werden aus den Tipps selbst geschätzt (Ausgleichsgerade),
  // bewertet wird nur, ob die Abstände zueinander passen. Ein zusätzlicher Tipper wird verziehen.
  function scoreRhythm(xs, taps, q, opt) {
    const o = Object.assign({ tMin: 0.6, tMax: 1.7, tolMax: 0.3, tolGap: 0.45, bounce: 70 }, opt || {});
    const T = [];
    taps.slice().sort((a, b) => a - b).forEach((t) => { if (!T.length || t - T[T.length - 1] > o.bounce) T.push(t); });
    const n = xs.length, m = T.length;
    let minGap = 1;
    for (let i = 1; i < n; i++) minGap = Math.min(minGap, xs[i] - xs[i - 1]);
    const tol = Math.min(o.tolMax, o.tolGap * minGap);
    const none = { ok: false, hits: 0, miss: n, extra: m, offs: xs.map(() => null), tempo: 1, tol, worst: -1 };
    if (!n || !m) return none;
    // alle Zuordnungen mit bis zu 3 fehlenden oder zusätzlichen Schlägen (Reihenfolge bleibt)
    const combos = (len, k) => { const out = []; const rec = (st, acc) => { if (acc.length === k) { out.push(acc.slice()); return; } for (let i = st; i < len; i++) { acc.push(i); rec(i + 1, acc); acc.pop(); } }; rec(0, []); return out; };
    const cands = [];
    if (m >= n && m - n <= 3) combos(m, m - n).forEach((drop) => { const keep = T.filter((_, i) => !drop.includes(i)); cands.push(xs.map((x, i) => [i, keep[i]])); });
    else if (m < n && n - m <= 3) combos(n, n - m).forEach((skip) => { const idx = xs.map((_, i) => i).filter((i) => !skip.includes(i)); cands.push(idx.map((i, k) => [i, T[k]])); });
    if (!cands.length) return Object.assign(none, { miss: Math.max(0, n - m), extra: Math.max(0, m - n) });
    let best = null;
    for (const pr of cands) {
      let a, b;
      if (pr.length === 1) { b = q; a = pr[0][1] - xs[pr[0][0]] * q; }
      else {
        const k = pr.length, mx = pr.reduce((s, p) => s + xs[p[0]], 0) / k, mt = pr.reduce((s, p) => s + p[1], 0) / k;
        let sxx = 0, sxt = 0;
        pr.forEach((p) => { const dx = xs[p[0]] - mx; sxx += dx * dx; sxt += dx * (p[1] - mt); });
        b = sxx > 0 ? sxt / sxx : q; a = mt - b * mx;
      }
      const tempo = b / q, tempoOk = tempo >= o.tMin && tempo <= o.tMax, bb = b > 0 ? b : q;
      const offs = xs.map(() => null);
      pr.forEach((p) => { offs[p[0]] = (p[1] - (a + bb * xs[p[0]])) / bb; });
      const worst = Math.max(...pr.map((p) => Math.abs(offs[p[0]])));
      const cost = (tempoOk ? 0 : 10) + (n - pr.length) * 3 + worst;
      if (!best || cost < best.cost) best = { cost, tempo, tempoOk, offs, pr };
    }
    let hits = 0, worst = -1, wv = 0;
    best.offs.forEach((v, i) => { if (v != null && Math.abs(v) <= tol) hits++; if (v != null && Math.abs(v) > wv) { wv = Math.abs(v); worst = i; } });
    const extra = m - best.pr.length, miss = n - hits;
    return { ok: best.tempoOk && miss === 0 && extra <= 1, hits, miss, missing: n - best.pr.length, extra, offs: best.offs, tempo: best.tempo, tempoOk: best.tempoOk, tol, worst: wv > tol ? worst : -1 };
  }

  const api = { rng, NOTEN, BY, BASIC, LT_COLS, ltVal, KTF, barLen, durOf, fillBar, rhythm, events, onsets, syllables, sylText, rhythmSvg, symbolSvg, variant, sameOnsets, specs, task, round, check, solution, scoreTaps, scoreRhythm, platzText, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DEMusik = api;
})(typeof self !== "undefined" ? self : this);
