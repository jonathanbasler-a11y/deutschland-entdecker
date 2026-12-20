"use strict";
// Fach Reli: Lied über Martin Luther lernen (Text und Inhalt) für die Reli-Arbeit.
// Der Liedtext ist geschützt und steht nicht im Code: Mama oder Papa fügen ihn in der Eltern-Übersicht ein (nur auf diesem Gerät, auch in der Sicherung).
// Meldet sich bei app.js an (siehe "Fächer" dort). Ansichten und Aktionen beginnen mit "r-".
(window.DE_FAECHER = window.DE_FAECHER || []).push(function (core) {
  const RL = window.DEReli;
  const { $, esc, tone, confetti, dayKey, save, go, TEST } = core;
  const app = core.app;
  const TEST_DATE = "2026-12-21", NEU_DATE = TEST_DATE;

  /* ================= Speicher (S.reli) ================= */
  const rdefaults = () => ({ xp: 0, song: { title: "", lines: [], at: "" }, date: TEST_DATE, mission: { day: "", step: 0 }, missionsDone: 0, done: {}, total: 0, days: {}, stats: {}, probes: [], bestCombo: 0, recent: [], rounds: 0, dateMoved: false });
  let merged = null;
  function RS() {
    const S = core.S;
    if (!S.reli || typeof S.reli !== "object" || Array.isArray(S.reli)) S.reli = rdefaults();
    if (merged !== S.reli) {
      const base = rdefaults(), m = Object.assign(rdefaults(), S.reli);
      const kind = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
      for (const k of Object.keys(base)) if (kind(m[k]) !== kind(base[k])) m[k] = base[k];
      m.song = Object.assign(rdefaults().song, m.song);
      if (!Array.isArray(m.song.lines)) m.song.lines = [];
      m.song.lines = m.song.lines.filter((l) => typeof l === "string").slice(0, 300);
      if (typeof m.song.title !== "string") m.song.title = "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date)) m.date = TEST_DATE;
      if (!m.dateMoved) { if (m.date === "2026-12-16") m.date = NEU_DATE; m.dateMoved = true; } // einmalig: Arbeit verschoben, alter Standardtermin wird 21.12.
      for (const n of ["xp", "missionsDone", "total", "bestCombo", "rounds"]) if (!Number.isFinite(m[n]) || m[n] < 0) m[n] = 0;
      if (typeof m.mission.day !== "string" || !Number.isFinite(m.mission.step)) m.mission = { day: "", step: 0 };
      m.recent = m.recent.filter((k) => typeof k === "string").slice(-40);
      m.probes = m.probes.filter((p) => p && typeof p === "object" && Number.isFinite(p.n) && Number.isFinite(p.ok)).slice(-30);
      for (const [k, v] of Object.entries(m.stats)) if (!v || typeof v !== "object" || !Number.isFinite(v.n) || !Number.isFinite(v.ok)) delete m.stats[k];
      S.reli = m; merged = m;
    }
    return S.reli;
  }
  // Lied-Modell aus den gespeicherten Zeilen (zwischengespeichert)
  let modelFor = null, model = null;
  function song() {
    const s = RS().song;
    if (modelFor !== s.lines) { model = RL.parseSong(s.lines); modelFor = s.lines; }
    return model;
  }
  const hasSong = () => song().lineCount >= 4;
  const songTitle = () => RS().song.title || "Das Luther-Lied";
  function daysUntil(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
    return Math.round((new Date(s + "T00:00:00") - new Date(dayKey() + "T00:00:00")) / 864e5);
  }
  const RANKS = [
    { xp: 0, name: "Neugierig" }, { xp: 100, name: "Thesen-Leser" }, { xp: 300, name: "Kirchentür-Kenner" },
    { xp: 600, name: "Wartburg-Wächter" }, { xp: 1000, name: "Bibel-Übersetzer" }, { xp: 1600, name: "Luther-Profi" },
  ];
  /* ================= Bilder (alle gemeinfrei, Quelle: Wikimedia Commons) ================= */
  const PICS = {
    luther: { src: "img/luther.jpg", t: "Martin Luther", by: "Lucas Cranach der Ältere, 1528", text: "So sah Luther aus, als er etwa 45 Jahre alt war. Sein Freund, der Maler Lucas Cranach, hat ihn oft gemalt." },
    moench: { src: "img/moench.jpg", t: "Luther als Mönch", by: "Lucas Cranach der Ältere, Kupferstich 1520", text: "Luther lebte als Mönch im Kloster. Man erkennt es an der Kutte und am kahl geschorenen Kopf mit dem Haarkranz." },
    thesen: { src: "img/thesen.jpg", t: "Die 95 Thesen", by: "Ferdinand Pauwels, 1872", text: "Luther schlägt seine Thesen an die Kirchentür. Alle sollen lesen können, was er herausgefunden hat. Der Maler hat sich die Szene später so vorgestellt." },
    worms: { src: "img/worms.jpg", t: "Dazu stehe ich", by: "Anton von Werner, 1877", text: "Luther steht vor dem Kaiser und vielen mächtigen Männern. Er soll alles zurücknehmen. Aber er bleibt bei seiner Meinung." },
    joerg: { src: "img/joerg.jpg", t: "Junker Jörg", by: "Lucas Cranach der Ältere, um 1521", text: "Im Versteck ließ Luther sich Haare und Bart wachsen und nannte sich Junker Jörg. So erkannte ihn niemand." },
    wartburg: { src: "img/wartburg.jpg", t: "Die Wartburg", by: "Foto um 1895", text: "Auf dieser Burg in Thüringen versteckte sich Luther. Hier übersetzte er die Bibel ins Deutsche." },
    damals: { src: "img/kinderspiele.jpg", t: "Kinder damals", by: "Pieter Bruegel der Ältere, 1560", text: "So spielten Kinder vor fast 500 Jahren, ungefähr zur Zeit Luthers: mit Reifen, Kreiseln, Stelzen und Fangen. Viele mussten aber auch schon arbeiten." },
  };
  const GALLERY = ["moench", "thesen", "worms", "joerg", "wartburg", "damals"];
  const TOP_PIC = { leben: "moench", thesen: "thesen", lehre: "luther", streit: "worms", versteck: "joerg", bibel: "wartburg" };
  function picFor(t) {
    if (t.area === "damals") return "damals";
    if (t.area === "bedeutung") return TOP_PIC[t.top] || null;
    if (t.area === "lied" || t.type === "self") return null;
    const txt = t.q + " " + (t.quote || []).join(" ");
    if (/These|Kirchentür/.test(txt)) return "thesen";
    if (/Jörg|Versteck|versteckte/.test(txt)) return "joerg";
    if (/Wartburg|übersetz|Bibel/.test(txt)) return "wartburg";
    if (/Kaiser|stehe ich|zurücknehmen|Kirchenbann|Prozess/.test(txt)) return "worms";
    if (/Mönch|Kloster/.test(txt)) return "moench";
    return null;
  }
  const picImg = (id, cls) => { const P = PICS[id]; return P ? `<img class="${cls}" src="${P.src}" alt="${esc(P.t)}" loading="lazy" decoding="async">` : ""; };
  let picView = "luther";
  function renderBild() {
    const P = PICS[picView] || PICS.luther, i = GALLERY.indexOf(picView);
    const nav = (d) => GALLERY[(i + d + GALLERY.length) % GALLERY.length];
    app.innerHTML = `<div class="results rbild"><div class="gbar"><button class="icon-btn" data-act="home" aria-label="Zurück">←</button><h1 style="flex:1">${esc(P.t)}</h1></div>
      <section class="card"><figure class="rfig">${picImg(picView, "rbig")}<figcaption>${esc(P.by)} · gemeinfrei (Wikimedia Commons)</figcaption></figure>
        <p class="rbtext">${esc(P.text)} <button class="icon-btn rsay" data-act="r-saybild" aria-label="Vorlesen">🔊</button></p>
        ${i >= 0 ? `<div class="row"><button class="btn ghost" data-act="r-bild" data-v="${nav(-1)}">← Bild davor</button><span class="muted">${i + 1} von ${GALLERY.length}</span><button class="btn" data-act="r-bild" data-v="${nav(1)}">Nächstes Bild →</button></div>` : ""}</section></div>`;
  }

  const STEPS = [{ mode: "begriffe", name: "Wörter", icon: "📖" }, { mode: "lied", name: "Lied", icon: "🎵" }, { mode: "bedeutung", name: "Bedeutung", icon: "💡" }, { mode: "damals", name: "Damals", icon: "🏘️" }];
  const MODES = { lied: "🎵 Lied üben", bedeutung: "💡 Was bedeutet das?", begriffe: "📖 Wichtige Wörter", inhalt: "⛪ Luther-Wissen", damals: "🏘️ Leben damals", neu: "📜 Bibel und Reformation" };
  const hasBed = () => hasSong() && RL.bedSpecs(song()).length > 0;
  // ohne Liedtext: Lied und Bedeutung gehen nicht, dann Luther-Wissen
  const modeFor = (m) => (!MODES[m] ? "inhalt" : (m === "lied" && !hasSong()) || (m === "bedeutung" && !hasBed()) ? "inhalt" : m);
  const mstep = () => (RS().mission.day === dayKey() ? RS().mission.step : 0);
  const seed = () => (TEST.rSeed != null ? TEST.rSeed++ : Math.floor(Math.random() * 1e9));
  function record(t, ok) {
    const s = RS(), st = s.stats[t.key] || (s.stats[t.key] = { n: 0, ok: 0, last: 0 });
    st.n++; if (ok) st.ok++; st.last = ok ? 1 : 0;
    s.total++;
    s.days[dayKey()] = (s.days[dayKey()] || 0) + 1;
    s.recent.push(t.key); if (s.recent.length > 40) s.recent.shift();
  }

  /* ================= Startseite ================= */
  function chips() {
    const d = daysUntil(RS().date);
    const t = d > 0 ? `<div class="chip lzk"><small>Reli-Arbeit in</small><b>${d} ${d === 1 ? "Tag" : "Tagen"}</b></div>` : d === 0 ? `<div class="chip lzk"><small>Heute</small><b>Reli-Arbeit! 🍀</b></div>` : `<div class="chip lzk"><small>Reli-Arbeit</small><b>bald 📅</b></div>`; // Datum vorbei, neues noch nicht eingetragen (Arbeit verschoben)
    return `<div class="chips">${t}<div class="chip" title="Übungstage diese Woche"><small>Diese Woche</small><b>📅 ${core.weekN()}/7</b></div></div>`;
  }
  function pathHtml(step) {
    return `<ol class="path">${STEPS.map((m, i) => `<li class="${i < step ? "done" : i === step ? "now" : ""}"><span class="dot">${i < step ? "✓" : m.icon}</span><span>${m.name}</span></li>`).join("")}<li class="${step >= STEPS.length ? "done" : ""}"><span class="dot">🏆</span><span>Geschafft</span></li></ol>`;
  }
  function home() {
    const s = RS(), done = !!s.done[dayKey()], step = mstep();
    const noSong = !hasSong() ? `<section class="card rnosong"><h2>🎵 Liedtext fehlt noch</h2><p>Papa oder Mama tragen den Liedtext in der <b>Eltern-Übersicht</b> ein (Reiter „Reli“). Bis dahin übst du die Fragen zum Inhalt.</p></section>` : "";
    const btn = done
      ? `<div class="done-msg"><b>Heute geschafft! 🏆</b><span>Super! Wenn du magst: Mach die Probe-Arbeit oder übe noch eine Runde.</span></div>`
      : `<button class="mode big" data-act="r-mission"><span class="ico">${STEPS[Math.min(step, STEPS.length - 1)].icon}</span><div><b>${step === 0 ? "Los geht's" : "Weiter"}: Etappe ${Math.min(step, STEPS.length - 1) + 1} von ${STEPS.length} · ${STEPS[Math.min(step, STEPS.length - 1)].name}</b><br><span>${STEPS.length} kurze Etappen mit je 5 Aufgaben.</span></div></button>`;
    const last = s.probes.slice(-1)[0];
    app.innerHTML = `${core.header({ title: "Reli", ranks: RANKS, xp: s.xp, chips: chips() })}
      <div class="home rhome">
        <div class="rleft">
        <button class="card rhero" data-act="r-bild" data-v="luther">${picImg("luther", "rhimg")}<span class="rhtxt"><small>Gemalt von Lucas Cranach, 1528</small><b>Martin Luther</b><span>1483–1546 · Mönch, Professor, Bibel-Übersetzer</span></span></button>
        <section class="card mission"><h2>Heute: ${esc(songTitle())}</h2>${done ? "" : pathHtml(step)}${btn}</section>
        <section class="card rgal"><h2>🖼️ Luthers Leben in Bildern</h2><div class="rstrip">${GALLERY.map((id, i) => `<button class="rthumb" data-act="r-bild" data-v="${id}">${picImg(id, "")}<span><i>${i + 1}</i>${esc(PICS[id].t)}</span></button>`).join("")}</div><p class="muted">Tippe auf ein Bild. Alle Bilder sind alte Gemälde oder Fotos ohne Urheberrecht.</p></section>
        ${noSong}</div>
        <div class="right">
          ${hasSong() ? `<button class="mode big rc1" data-act="r-text"><span class="ico">📜</span><div><b>Liedtext ansehen</b><br><span>Lesen, vorlesen lassen, mit Anfangsbuchstaben üben</span></div></button>
          <button class="mode big rc2" data-act="r-play" data-v="lied"><span class="ico">🎵</span><div><b>Lied üben</b><br><span>Zeilen, Lückenwörter und Reime</span></div></button>` : ""}
          ${hasBed() ? `<button class="mode big rc3" data-act="r-play" data-v="bedeutung"><span class="ico">💡</span><div><b>Was bedeutet das?</b><br><span>Was will das Lied mit dieser Zeile sagen?</span></div></button>` : ""}
          <button class="mode big rc4" data-act="r-woerter"><span class="ico">📖</span><div><b>Wichtige Wörter</b><br><span>Was ist ein Mönch, ein Papst, eine These …?</span></div></button>
          <button class="mode big rc5" data-act="r-play" data-v="inhalt">${picImg("thesen", "rmimg")}<div><b>Luther-Wissen</b><br><span>Luther, die 95 Thesen, der Ablass, die Wartburg, die vier „sola“</span></div></button>
          <button class="mode big rc8" data-act="r-play" data-v="neu">${picImg("wartburg", "rmimg")}<div><b>Bibel und Reformation <small class="rnew">neu</small></b><br><span>Lückentext „Martin und die Reformation“, Kirche, Wittenberg, Wartburg</span></div></button>
          <button class="mode big rc6" data-act="r-play" data-v="damals">${picImg("damals", "rmimg")}<div><b>Leben damals</b><br><span>Wie lebten Kinder und Erwachsene zur Zeit Luthers?</span></div></button>
          <button class="mode big rc7" data-act="r-probe"><span class="ico">📝</span><div><b>Probe-Arbeit</b><br><span>${hasSong() ? "Lied und Inhalt" : "Inhalt"} gemischt, ohne Hilfe, mit Note zur Orientierung${last ? ` · zuletzt ${last.ok} von ${last.n}` : ""}</span></div></button>
        </div>
      </div>`;
  }

  /* ================= Liedtext ansehen ================= */
  let textMode = "ganz";
  const initials = (line) => line.split(" ").map((w) => w.replace(/^([„“"'(]*)([^„“"'(])[^\s,.;:!?“”"')]*(.*)$/u, "$1$2$3")).join(" ");
  function renderText() {
    if (!hasSong()) return go("home");
    const m = song();
    const line = (l, si, i) => textMode === "zu" ? `<button class="rline hid" data-act="r-reveal" data-v="${si}:${i}">${esc(initials(l))}</button>` : `<p class="rline">${esc(textMode === "abc" ? initials(l) : l)}</p>`;
    app.innerHTML = `<div class="results rtext"><div class="gbar"><button class="icon-btn" data-act="home" aria-label="Zurück">←</button><h1 style="flex:1">${esc(songTitle())}</h1></div>
      <section class="card"><div class="seg" role="group" aria-label="Ansicht">${[["ganz", "Ganzer Text"], ["abc", "Anfangsbuchstaben"], ["zu", "Zudecken"]].map(([v, n]) => `<button class="segbtn" data-act="r-tmode" data-v="${v}" aria-pressed="${textMode === v}">${n}</button>`).join("")}</div>
        <p class="muted">${textMode === "abc" ? "Nur die ersten Buchstaben stehen da. Kannst du den Text trotzdem sagen?" : textMode === "zu" ? "Sag die Zeile auf, dann tippe darauf und schau, ob es stimmt." : "Lies den Text in Ruhe. Mit 🔊 liest die App vor."}</p></section>
      ${m.sections.map((s, si) => `<section class="card rsec ${s.kind}"><h2>${esc(s.label)}${s.reps > 1 ? ` <small class="muted">(kommt ${s.reps}-mal)</small>` : ""} <button class="icon-btn rsay" data-act="r-say" data-v="${si}" aria-label="${esc(s.label)} vorlesen">🔊</button></h2>${s.lines.map((l, i) => line(l, si, i)).join("")}</section>`).join("")}
      <div class="row"><button class="btn" data-act="r-play" data-v="lied">🎵 Jetzt üben</button></div></div>`;
  }

  /* ================= Wichtige Wörter ================= */
  function renderWoerter() {
    const list = RL.BEGRIFFE.filter((b) => !b.raus);
    app.innerHTML = `<div class="results woerter rwoerter"><div class="gbar"><button class="icon-btn" data-act="home" aria-label="Zurück">←</button><h1 style="flex:1">Wichtige Wörter</h1></div>
      <section class="card"><p>Diese Wörter kommen im Lied und in der Reli-Arbeit vor. Lies sie in Ruhe, dann übe sie. 🌱</p><div class="row"><button class="btn" data-act="r-play" data-v="begriffe">📖 Wörter üben</button></div></section>
      <section class="card">${list.filter((b) => !b.z).map((b) => `<div class="wterm"><b>${esc(b.t)}</b> <button class="icon-btn rsay" data-act="r-sayw" data-v="${RL.BEGRIFFE.indexOf(b)}" aria-label="${esc(b.t)} vorlesen">🔊</button><p>${esc(b.d)}</p></div>`).join("")}</section>
      <section class="card"><h2>⭐ Zusatzwissen</h2>${list.filter((b) => b.z).map((b) => `<div class="wterm"><b>${esc(b.t)}</b><p>${esc(b.d)}</p></div>`).join("")}</section></div>`;
  }

  /* ================= Runden ================= */
  let RR = null;
  function newRound(mode, tasks, extra) {
    RR = Object.assign({ tok: Math.random(), mode, q: tasks.map((t) => ({ t })), i: 0, results: [], xp: 0, combo: 0, t0: Date.now() }, extra || {});
    go("r-game");
  }
  const roundLen = (n) => TEST.rRoundLen || n;
  function startPlay(mode) {
    const m = modeFor(mode);
    newRound("practice", RL.round(m, song(), roundLen(8), RS().stats, RS().recent, seed()), { area: m, label: MODES[m] });
  }
  function startMission() {
    const step = mstep();
    if (step >= STEPS.length || RS().done[dayKey()]) return go("home");
    const st = STEPS[step], m = modeFor(st.mode);
    newRound("mission", RL.round(m, song(), roundLen(5), RS().stats, RS().recent, seed()), { mstep: step, label: `Etappe ${step + 1} · ${m === st.mode ? st.name : "Luther-Wissen"}` });
  }
  function startProbe() {
    newRound("probe", RL.round("probe", song(), roundLen(16), {}, [], seed()), { given: {}, label: "📝 Probe-Arbeit" });
  }

  /* ================= Spielbildschirm ================= */
  function drawGame() {
    const r = RR;
    if (!r) return go("home");
    app.innerHTML = `<div class="game kgame rgame">
      <div class="gbar"><button class="icon-btn" data-act="r-quit" aria-label="Beenden">✕</button>
        <div class="progress"><i id="pg"></i></div>${core.gdog()}
        <span class="count" id="cnt"></span><span class="combo" id="combo"></span><span class="xp" id="xpv"></span></div>
      <div class="kstage"><div class="mcard kcard" id="kcard">
        <small class="mlabel">${esc(r.label || "")}</small>
        <div class="kq" id="kq"></div>
        <div class="kans" id="kans"></div>
        <div id="fb" class="mfb" aria-live="polite"></div>
        <div class="kact" id="kact"></div>
      </div></div></div>`;
    showTask();
  }
  const praise = ["Richtig!", "Super!", "Genau!", "Stark!", "Klasse!"];
  const pr = () => praise[Math.floor(Math.random() * praise.length)];
  const later = (fn, ms) => { const r = RR, tok = r.tok; setTimeout(() => { if (RR === r && r.tok === tok && !r.done && core.view === "r-game") fn(); }, ms); };
  const fb = (cls, html) => { const f = $("#fb"); if (f) f.innerHTML = html ? `<div class="feedback ${cls}">${html}</div>` : ""; };
  const multi = (s) => esc(s).replace(/\n/g, "<br>");
  function updateBar() {
    const r = RR;
    const pg = $("#pg"); if (pg) pg.style.width = (r.i / r.q.length) * 100 + "%";
    const c = $("#cnt"); if (c) c.textContent = Math.min(r.i + 1, r.q.length) + " / " + r.q.length;
    const x = $("#xpv"); if (x) x.textContent = r.mode === "probe" ? "" : "+" + r.xp;
    const cb = $("#combo"); if (cb) { cb.textContent = r.combo >= 2 ? "🔥 " + r.combo : ""; cb.classList.toggle("hot", r.combo >= 5); }
  }
  function showTask() {
    const r = RR;
    if (r.i >= r.q.length) return r.mode === "probe" ? finishProbe() : finish();
    const it = r.q[r.i], t = it.t;
    r.cur = t; r.attempt = 0; r.lock = false; r.wait = false; r.sel = t.type === "match" ? t.left.map(() => []) : []; r.order = []; r.selfStage = 0; r.selfText = "";
    $("#kcard").classList.remove("good", "badc");
    const pic = picFor(t);
    $("#kq").innerHTML = `${pic ? picImg(pic, "rqimg") : ""}<p class="kqt">${esc(t.q)}</p>${t.quote ? `<blockquote class="rquote">${t.quote.map((l) => `<span>${esc(l)}</span>`).join("")}</blockquote>` : ""}${t.z ? `<p class="muted">Steht nicht im Lied, ist aber gut zu wissen.</p>` : ""}`;
    if (it.repeat) fb("hint", "Die kennst du schon von eben. Jetzt klappt's!"); else fb();
    drawAnswer();
    updateBar();
    if (core.S.autoRead) core.say(t.q + (t.quote ? " " + t.quote.join(" ").replace(/＿+/g, "Lücke") : ""));
  }
  function drawAnswer() {
    const r = RR, t = r.cur, a = $("#kans"), act = $("#kact");
    act.innerHTML = "";
    if (t.type === "choice") {
      a.innerHTML = `<div class="opts kopts${t.opts.some((o) => o.length > 28) ? " long" : ""}">${t.opts.map((o, i) => `<button class="opt" data-act="r-opt" data-v="${i}">${esc(o)}</button>`).join("")}</div>`;
      return;
    }
    if (t.type === "order") {
      a.innerHTML = `<div class="korder rorder" id="korder">${r.order.map((x, i) => `<button class="kchip set" data-act="r-unorder" data-v="${i}">${esc(x)}</button>`).join("") || '<span class="muted">Tippe die Zeilen der Reihe nach an.</span>'}</div>
        <div class="kpool rpool">${t.pool.map((x, i) => `<button class="kchip" data-act="r-ord" data-v="${i}" ${r.order.includes(x) ? "disabled" : ""}>${esc(x)}</button>`).join("")}</div>`;
      act.innerHTML = `<button class="btn" data-act="r-check" id="kgo" ${r.order.length === t.items.length ? "" : "disabled"}>Prüfen</button>`;
      return;
    }
    if (t.type === "write" || t.type === "line") {
      a.innerHTML = `<form class="write${t.type === "line" ? " rlinew" : ""}" id="kwf" autocomplete="off"><input id="kwi" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Antwort" placeholder="${t.type === "line" ? "Ganze Zeile eintippen" : "Wort eintippen"}"><button class="btn" type="submit" id="kws">${r.mode === "probe" ? "Speichern" : "Prüfen"}</button></form>`;
      $("#kwf").onsubmit = (e) => { e.preventDefault(); if (r.lock) { if (r.wait) next(); return; } const v = $("#kwi").value; if (v.trim()) submit(v); };
      setTimeout(() => { const i = $("#kwi"); if (i) try { i.focus({ preventScroll: true }); } catch (e) { /* */ } }, 60);
      return;
    }
    if (t.type === "tf") {
      a.innerHTML = `<table class="ktf">${t.rows.map((row, i) => `<tr><td>${esc(row.s)}</td><td><button class="segbtn" data-act="r-tf" data-v="${i}:1" aria-pressed="${r.sel[i] === true}">stimmt</button><button class="segbtn" data-act="r-tf" data-v="${i}:0" aria-pressed="${r.sel[i] === false}">stimmt nicht</button></td></tr>`).join("")}</table>`;
      act.innerHTML = `<button class="btn" data-act="r-check" id="kgo" ${t.rows.every((_, i) => typeof r.sel[i] === "boolean") ? "" : "disabled"}>Prüfen</button>`;
      return;
    }
    if (t.type === "match") {
      a.innerHTML = `<div class="kmatch">${t.left.map((l, i) => `<div class="kmrow"><span class="kml">${esc(l)}</span><div class="kmopts">${t.right.map((o, j) => `<button class="kmo" data-act="r-mat" data-v="${i}:${j}" aria-pressed="${(r.sel[i] || []).includes(j)}">${esc(o)}</button>`).join("")}</div></div>`).join("")}</div>`;
      act.innerHTML = `<button class="btn" data-act="r-check" id="kgo" ${r.sel.every((x) => x.length) ? "" : "disabled"}>Prüfen</button>`;
      return;
    }
    if (t.type === "self") {
      if (!r.selfStage) {
        a.innerHTML = t.say ? `<p class="rsaybox">🗣️ Sag es jetzt auf. Du musst nichts schreiben.</p>` : `<textarea id="kst" class="kself" rows="3" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Deine Antwort" placeholder="Schreibe deine Antwort in ganzen Sätzen">${esc(r.selfText || "")}</textarea>`;
        act.innerHTML = `<button class="btn" data-act="r-self-go" id="kgo">${r.mode === "probe" ? "Speichern" : t.say ? "Fertig, Text zeigen" : "Fertig, Lösung zeigen"}</button>`;
      } else {
        a.innerHTML = `<div class="kselfbox">${t.say ? "" : `<p class="muted">Du hast geschrieben:</p><p class="kmine">${esc(r.selfText) || "(nichts)"}</p>`}<p class="muted">${t.say ? "So geht der Text:" : "So kann die Antwort aussehen:"}</p><p class="kmodel">${multi(t.model)}</p><p>${t.say ? "Konntest du es?" : "Hast du dasselbe gemeint?"}</p></div>`;
        act.innerHTML = `<button class="btn" data-act="r-self" data-v="1" id="kgo">${t.say ? "Ja, fast alles ✅" : "Ja, stimmt ungefähr ✅"}</button><button class="btn ghost" data-act="r-self" data-v="0">Da fehlt noch etwas</button>`;
      }
    }
  }
  const next = () => { if (!RR) return; RR.i++; showTask(); };
  function submit(given) {
    const r = RR, t = r.cur;
    if (r.lock) return;
    // Probe: nur speichern, nichts zeigen (wie in der Arbeit)
    if (r.mode === "probe") { r.given[r.i] = given; r.lock = true; fb("hint", "Gespeichert ✓"); updateBar(); later(next, 350); return; }
    const res = RL.check(t, given);
    if (res.ok) right(res); else wrong(res);
  }
  function right(res) {
    const r = RR, t = r.cur, s = RS(), it = r.q[r.i], first = r.attempt === 0;
    r.lock = true;
    if (first && !it.repeat) record(t, true);
    let gain = first ? 10 : 5;
    if (first) { r.combo++; if (r.combo > s.bestCombo) s.bestCombo = r.combo; if (r.combo >= 3) gain += Math.min(5, r.combo - 2); }
    s.xp += gain; r.xp += gain;
    if (!it.repeat) r.results.push({ t, ok: first });
    $("#kcard").classList.add("good");
    markSolution(true);
    const fix = res && res.close ? `<small>Richtig geschrieben: <b>${esc(RL.solution(t))}</b></small>` : "";
    fb("ok", `${pr()}${fix}${r.combo >= 3 ? `<small>🔥 ${r.combo} richtig hintereinander</small>` : ""}`);
    tone("ok", r.combo);
    core.petReact(r.combo && r.combo % 5 === 0 ? "flip" : "hop");
    core.fx.plus($("#fb"), $("#xpv"), "+" + gain);
    if (r.combo > 0 && r.combo % 5 === 0) confetti(40);
    save(); updateBar();
    later(next, fix ? 1800 : 1000);
  }
  function shake() {
    if (core.S.calm) return;
    const c = $("#kcard"); c.classList.remove("shake"); void c.offsetWidth; c.classList.add("shake");
  }
  function wrong() {
    const r = RR, t = r.cur, it = r.q[r.i];
    r.attempt++;
    shake();
    if (r.attempt === 1) { r.combo = 0; if (!it.repeat) record(t, false); }
    core.petReact("tilt");
    tone("bad");
    if (r.attempt === 1 && t.type !== "self") {
      fb("hint", `Nicht ganz. 💡 ${esc(t.tip || "Schau noch einmal genau hin.")}`);
      if (t.type === "choice") { const b = document.querySelector(`.kopts .opt[data-v="${r.lastOpt}"]`); if (b) { b.classList.add("bad"); b.disabled = true; } }
      if (t.type === "order") { r.order = []; drawAnswer(); }
      if (t.type === "write" || t.type === "line") { const i = $("#kwi"); if (i) { i.select(); } }
      save(); updateBar();
      return;
    }
    r.lock = true; r.wait = true;
    if (!it.repeat) { r.results.push({ t, ok: false }); r.q.splice(Math.min(r.i + 4, r.q.length), 0, { t, repeat: true }); }
    $("#kcard").classList.add("badc");
    markSolution(false);
    fb(t.type === "self" ? "hint" : "bad", `${t.type === "self" ? "Gut, dass du ehrlich bist! Lies es dir noch einmal durch." : `Lösung: <b>${multi(RL.solution(t))}</b>`}${t.explain && t.type !== "line" ? `<small>${esc(t.explain)}</small>` : ""}<small>${it.repeat ? "" : "Die Aufgabe kommt gleich noch einmal."}</small>`);
    if (t.type === "write" || t.type === "line") { const s = $("#kws"); if (s) { s.textContent = "Weiter"; s.id = "knx"; } }
    else $("#kact").innerHTML = `<button class="btn" data-act="r-next" id="knx">Weiter</button>`;
    save(); updateBar();
  }
  function markSolution(ok) {
    const r = RR, t = r.cur;
    if (t.type === "choice") document.querySelectorAll(".kopts .opt").forEach((b) => { b.disabled = true; if (+b.dataset.v === t.ans) b.classList.add("ok"); });
    if (t.type === "order" && !ok) { const o = $("#korder"); if (o) o.innerHTML = t.items.map((x) => `<span class="kchip ok">${esc(x)}</span>`).join(""); }
    if (t.type === "order") document.querySelectorAll(".kpool .kchip").forEach((b) => { b.disabled = true; });
    if (t.type === "write" || t.type === "line") { const i = $("#kwi"); if (i) { i.classList.add(ok ? "ok" : "bad"); if (!ok) i.value = RL.solution(t); i.readOnly = true; } }
    if (t.type === "tf") document.querySelectorAll(".ktf tr").forEach((tr, i) => { tr.querySelectorAll(".segbtn").forEach((b) => { b.disabled = true; const v = b.dataset.v.endsWith(":1"); if (v === t.rows[i].v) b.classList.add("ok"); else if (r.sel[i] === v) b.classList.add("bad"); }); });
    if (t.type === "match") document.querySelectorAll(".kmo").forEach((b) => { b.disabled = true; const [i, j] = b.dataset.v.split(":").map(Number); if (t.ans[i].includes(j)) b.classList.add("ok"); else if ((r.sel[i] || []).includes(j)) b.classList.add("bad"); });
    const g = $("#kgo"); if (g) g.remove();
  }

  /* ================= Ende der Runde ================= */
  function finish() {
    const r = RR;
    if (!r || r.done) return;
    r.done = true; r.tok = -1;
    const s = RS(), ok = r.results.filter((x) => x.ok).length, n = r.results.length;
    r.ok = ok; r.n = n; r.pct = n ? Math.round((ok / n) * 100) : 0;
    core.addTime(r);
    s.rounds++;
    if (r.mode === "mission") {
      const step = r.mstep + 1;
      s.mission = { day: dayKey(), step };
      if (step >= STEPS.length) { s.done[dayKey()] = true; s.missionsDone++; s.xp += 50; r.xp += 50; }
      r.newStep = step;
      core.endMeta(r);
    }
    r.loot = n ? core.giveBlocks(r.mode === "mission" ? 2 : 1) : null;
    save(); core.checkBadges();
    go("r-results");
    if (r.pct >= 80 || (r.mode === "mission" && r.newStep >= STEPS.length)) { confetti(120); tone("win"); }
  }
  function finishProbe() {
    const r = RR;
    if (!r || r.done) return;
    r.done = true; r.tok = -1;
    const s = RS();
    r.results = []; r.selfOpen = [];
    r.q.forEach((it, i) => {
      const t = it.t, g = r.given[i];
      if (t.type === "self") { r.selfOpen.push({ t, text: g && g.self }); return; }
      const ok = g !== undefined && RL.check(t, g).ok;
      record(t, ok); r.results.push({ t, ok, g });
    });
    const ok = r.results.filter((x) => x.ok).length, n = r.results.length;
    r.ok = ok; r.n = n; r.pct = n ? Math.round((ok / n) * 100) : 0; r.grade = core.gradeFor(r.pct);
    r.xp = ok * 5 + 30; s.xp += r.xp;
    s.probes.push({ date: dayKey(), n, ok, song: hasSong() });
    core.addTime(r);
    r.loot = core.giveBlocks(2);
    save(); core.checkBadges();
    go("r-results");
    if (r.pct >= 70) { confetti(120); tone("win"); }
  }
  const showGiven = (t, g) => {
    if (g === undefined) return "(leer)";
    if (t.type === "choice") return t.opts[g];
    if (t.type === "order") return g.join(" / ");
    if (t.type === "tf") return t.rows.map((x, i) => `${x.s} ${g[i] ? "stimmt" : "stimmt nicht"}`).join(" · ");
    if (t.type === "match") return t.left.map((l, i) => `${l} = ${t.right[g[i][0]]}`).join(" · ");
    return String(g);
  };
  function renderResults() {
    const r = RR;
    if (!r) return go("home");
    const home = `<button class="btn ghost" data-act="home">Zur Startseite</button>`;
    if (r.mode === "probe") {
      const wrongs = r.results.filter((x) => !x.ok).map((x) => `<details class="pwrong"><summary>✗ ${esc(x.t.q)}${x.t.quote ? ` <i>${esc(x.t.quote.slice(-1)[0])}</i>` : ""}</summary><p><b>Deine Antwort:</b> ${esc(showGiven(x.t, x.g))}</p><p><b>Lösung:</b> ${multi(RL.solution(x.t))}</p>${x.t.explain && x.t.type !== "line" ? `<p class="muted">${esc(x.t.explain)}</p>` : ""}</details>`).join("");
      const selfs = r.selfOpen.map((x) => `<details class="pwrong" open><summary>✎ ${esc(x.t.q)}</summary><p><b>Deine Antwort:</b> ${esc(x.text || "") || "(leer)"}</p><p><b>So kann es aussehen:</b> ${multi(x.t.model)}</p></details>`).join("");
      app.innerHTML = `<div class="results kresults"><div class="card hero"><h1>Probe-Arbeit geschafft! 🏆</h1><div class="score">${r.ok} / ${r.n}</div>
        <p class="muted">Das wäre ungefähr eine <b>${r.grade}</b> (nur zur Orientierung). +${r.xp} Punkte.</p>${r.loot ? `<div class="gains"><div>${r.loot.text}</div></div>` : ""}</div>
        ${wrongs ? `<div class="card"><h2>Das schauen wir uns an</h2>${wrongs}</div>` : `<div class="card"><h2>Alles richtig! 🎉</h2></div>`}
        ${selfs ? `<div class="card"><h2>Deine eigenen Sätze</h2>${selfs}</div>` : ""}
        <div class="row"><button class="btn" data-act="r-play" data-v="${hasSong() ? "lied" : "inhalt"}">Weiter üben</button>${home}</div></div>`;
      return;
    }
    let head, sub = `+${r.xp} Punkte`, extra = "", buttons = `<button class="btn" data-act="r-again">Noch eine Runde</button>${home}`;
    if (r.mode === "mission") {
      const step = r.newStep, all = step >= STEPS.length;
      head = all ? "Für heute geschafft! 🏆" : `Etappe ${step} geschafft!`;
      sub = all ? `+${r.xp} Punkte (mit 50 Bonuspunkten). Super gemacht!` : `+${r.xp} Punkte. Noch ${STEPS.length - step} ${STEPS.length - step === 1 ? "Etappe" : "Etappen"}.`;
      extra = `<div class="mission">${pathHtml(step)}</div>` + core.reflectHTML(r);
      buttons = all ? `<button class="btn" data-act="r-probe">📝 Probe-Arbeit machen</button><button class="btn ghost" data-act="home">Fertig für heute</button>`
        : `<button class="btn" data-act="r-mission">Weiter zu Etappe ${step + 1}</button><button class="btn ghost" data-act="r-pause">Erst Bewegungspause (20 s)</button><button class="btn ghost" data-act="home">Für heute aufhören</button>`;
    } else head = r.pct === 100 ? "Alles richtig! 🎉" : r.pct >= 80 ? "Stark gemacht!" : r.pct >= 50 ? "Gut gemacht!" : "Weiter üben, du schaffst das!";
    const cheer = r.pct >= 80 ? "Wow! Du kannst das schon richtig gut." : r.pct >= 50 ? "Jede Runde macht dich sicherer." : "Mutig durchgezogen! Beim nächsten Mal klappt mehr.";
    const badList = r.results.filter((x) => !x.ok).slice(0, 6).map((x) => `<li>${esc(x.t.quote ? x.t.quote.slice(-1)[0] : x.t.q)}<br><small class="muted">→ ${multi(RL.solution(x.t))}</small></li>`).join("");
    let hint = "";
    if (r.mode !== "mission" && core.pauseHint()) hint = `<div class="card pausehint"><b>Du übst schon eine Weile, super!</b><span>Zeit für eine kurze Pause?</span><button class="btn ghost" data-act="r-pausehome">Bewegungspause (20 s)</button></div>`;
    app.innerHTML = `<div class="results kresults"><div class="card hero"><h1>${head}</h1><div class="score">${r.ok} / ${r.n}</div><p class="muted">${sub} ${cheer}</p>
      ${r.loot ? `<div class="gains"><div>${r.loot.text}</div></div>` : ""}${extra}</div>
      ${hint}${badList ? `<div class="card"><h2>Das üben wir noch</h2><ul class="rbad">${badList}</ul></div>` : ""}
      <div class="row">${buttons}</div></div>`;
  }

  /* ================= Abzeichen ================= */
  const okBy = (pre) => Object.entries(RS().stats).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => a + v.ok, 0);
  const badges = [
    { id: "r_first", icon: "⛪", name: "Luther-Start", desc: "Die erste Reli-Runde geschafft", ok: () => RS().rounds >= 1 },
    { id: "r_mission", icon: "🏰", name: "Wartburg-Tag", desc: "Alle Reli-Etappen an einem Tag", ok: () => RS().missionsDone >= 1 },
    { id: "r_probe", icon: "📝", name: "Probe-Arbeit", desc: "Eine Reli-Probe-Arbeit geschafft", ok: () => RS().probes.length >= 1 },
    { id: "r_lied", icon: "🎵", name: "Liedkenner", desc: "30 Liedaufgaben richtig", ok: () => okBy("l:") >= 30 },
    { id: "r_soli", icon: "📜", name: "Vier mal sola", desc: "Die vier Grundsätze richtig zugeordnet", ok: () => okBy("c:soli") >= 1 },
    { id: "r_woerter", icon: "📖", name: "Wörterkenner", desc: "20 wichtige Wörter richtig erklärt", ok: () => okBy("w:") >= 20 },
  ];

  /* ================= Eltern-Übersicht ================= */
  function parents() {
    const s = RS(), m = song();
    const probeRows = s.probes.slice(-10).reverse().map((p) => `<tr><td>${esc(p.date)}</td><td>${p.ok} / ${p.n}</td><td>${core.gradeFor(p.n ? Math.round((p.ok / p.n) * 100) : 0)}</td></tr>`).join("");
    const weak = Object.entries(s.stats).filter(([, v]) => v.n >= 2 && v.ok / v.n < 0.6).length;
    return `<section class="card"><h2>Liedtext für die Reli-Arbeit</h2>
        <p class="muted">Der Liedtext ist urheberrechtlich geschützt und steht deshalb nicht in der App. Fügen Sie ihn hier ein, genau so wie vom Liedblatt (mit „Strophe 1“, „Refrain“ usw.). Er wird nur auf diesem Gerät gespeichert und ist in der Sicherungsdatei enthalten. Wiederholte Refrains zählen automatisch nur einmal.</p>
        <div class="setgrid"><label for="r-title">Titel des Liedes (freiwillig)</label><input type="text" id="r-title" maxlength="60" value="${esc(s.song.title)}" placeholder="z. B. Das Luther-Lied"></div>
        <textarea id="r-lyrics" class="rlyrics" rows="12" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Liedtext" placeholder="Strophe 1&#10;…&#10;Refrain&#10;…">${esc(s.song.lines.join("\n"))}</textarea>
        <div class="row"><button class="btn" data-act="r-savesong" id="r-save">Liedtext speichern</button></div>
        <p class="muted" id="r-sum">${hasSong() ? `Erkannt: ${esc(RL.summary(m))}` : "Noch kein Liedtext gespeichert."}</p>
        ${s.song.lines.length ? `<button class="linkbtn" data-act="r-delsong">Liedtext löschen</button>` : ""}</section>
      <section class="card"><h2>Reli: Stand</h2><p class="muted">${s.total} Aufgaben · ${s.rounds} Runden · ${s.missionsDone} Trainingstage · ${weak} Aufgaben brauchen noch Übung.</p>
        ${probeRows ? `<table class="tbl"><thead><tr><th>Probe vom</th><th>Richtig</th><th>Note (Orientierung)</th></tr></thead><tbody>${probeRows}</tbody></table>` : `<p class="muted">Noch keine Probe-Arbeit.</p>`}</section>
      <section class="card"><h2>Einstellungen Reli</h2><div class="setgrid"><label for="r-date">Datum der Reli-Arbeit</label><input type="date" id="r-date" value="${esc(s.date)}"></div>
        <p class="muted">Die Tagesmission hat 4 Etappen: wichtige Wörter (Mönch, Kloster, Papst, These, Kirchenbann, Ablassprediger, Pest …), das Lied (Zeilen, Lückenwörter, Reime), die Bedeutung einzelner Liedzeilen und das Leben damals (Zeit Luthers: Brunnen, kein Strom, Kinderarbeit, Schulgeld, Angst vor Gott als Richter; Leben in der Stadt im Mittelalter). Die Erklärungen und Fragen sind selbst formuliert (Mönch, 95 Thesen, Papst und Kaiser, Wartburg, Bibel auf Deutsch, die vier „sola“, „Wer sagt das?“: Luther oder der Ablassprediger, Lückentext „Martin und die Reformation“ mit Angst, Kirche, Wittenberg, Wartburg, Namen, Reformation). Für „Was bedeutet das?“ sucht die App die passenden Stellen im eingefügten Liedtext. Fragen mit ⭐ sind Zusatzwissen, das nicht im Lied steht; sie kommen seltener und nie in der Probe-Arbeit.</p></section>`;
  }
  function bindParents() {
    const s = RS();
    const d = $("#r-date"); if (d) d.onchange = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(d.value)) { s.date = d.value; save(); } };
    const t = $("#r-title"); if (t) t.onchange = () => { s.song.title = t.value.replace(/[<>`]/g, "").trim().slice(0, 60); save(); };
  }
  function saveSong() {
    const s = RS(), ta = $("#r-lyrics"), ti = $("#r-title");
    if (!ta) return;
    const lines = RL.toLines(ta.value), changed = lines.join("\n") !== s.song.lines.join("\n");
    if (ti) s.song.title = ti.value.replace(/[<>`]/g, "").trim().slice(0, 60);
    s.song.lines = lines; s.song.at = dayKey();
    // alte Liedaufgaben passen nicht mehr zum neuen Text
    if (changed) { for (const k of Object.keys(s.stats)) if (k.startsWith("l:")) delete s.stats[k]; s.recent = s.recent.filter((k) => !k.startsWith("l:")); }
    save();
    const m = song(), sum = $("#r-sum");
    if (sum) sum.textContent = lines.length ? (hasSong() ? "Gespeichert ✓ Erkannt: " + RL.summary(m) : "Gespeichert, aber das ist sehr wenig Text. Bitte das ganze Lied einfügen.") : "Liedtext gelöscht.";
    core.toast(hasSong() ? "🎵 Liedtext gespeichert. Denken Sie an eine Sicherung!" : "Gespeichert.");
  }

  /* ================= Aktionen ================= */
  function act(a, v, b) {
    const r = RR;
    switch (a) {
      case "r-mission": if (mstep() === 0) core.withPlan(startMission); else startMission(); break;
      case "r-play": startPlay(v); break;
      case "r-probe": startProbe(); break;
      case "r-text": go("r-text"); break;
      case "r-woerter": go("r-woerter"); break;
      case "r-bild": if (PICS[v]) { picView = v; go("r-bild"); window.scrollTo(0, 0); } break;
      case "r-saybild": { const P = PICS[picView]; if (P) core.say(P.t + ". " + P.text); break; }
      case "r-sayw": { const w = RL.BEGRIFFE[+v]; if (w) core.say(w.t + ". " + w.d); break; }
      case "r-tmode": textMode = ["ganz", "abc", "zu"].includes(v) ? v : "ganz"; renderText(); break;
      case "r-reveal": { const [si, i] = String(v).split(":").map(Number), sec = song().sections[si]; if (sec && sec.lines[i] != null && b) { const p = document.createElement("p"); p.className = "rline shown"; p.textContent = sec.lines[i]; b.replaceWith(p); } break; }
      case "r-say": { const sec = song().sections[+v]; if (sec) core.say(sec.lines.join(" ")); break; }
      case "r-opt": if (r && !r.lock && r.cur.type === "choice") { r.lastOpt = +v; submit(+v); } break;
      case "r-ord": if (r && !r.lock && r.cur.type === "order") { const x = r.cur.pool[+v]; if (x != null && !r.order.includes(x)) { r.order.push(x); drawAnswer(); } } break;
      case "r-unorder": if (r && !r.lock) { r.order.splice(+v, 1); drawAnswer(); } break;
      case "r-tf": if (r && !r.lock && r.cur.type === "tf") { const [i, val] = String(v).split(":"); r.sel[+i] = val === "1"; drawAnswer(); } break;
      case "r-mat": if (r && !r.lock && r.cur.type === "match") { const [i, j] = String(v).split(":").map(Number); r.sel[i] = (r.sel[i] || []).includes(j) ? [] : [j]; drawAnswer(); } break;
      case "r-check": if (r && !r.lock) submit(r.cur.type === "order" ? r.order.slice() : r.cur.type === "match" ? r.sel.map((x) => x.slice()) : r.sel.slice()); break;
      case "r-self-go": if (r && !r.lock && r.cur.type === "self") { const ta = $("#kst"); r.selfText = ta ? ta.value.trim().slice(0, 1000) : ""; if (r.mode === "probe") { submit({ self: r.selfText }); break; } r.selfStage = 1; drawAnswer(); } break;
      case "r-self": if (r && !r.lock && r.selfStage) submit(v === "1"); break;
      case "r-next": if (r && r.wait) next(); break;
      case "r-quit": if (r && !r.done) { r.tok = -1; r.done = true; core.addTime(r); save(); } go("home"); break;
      case "r-again": if (r && r.mode === "practice") startPlay(r.area); else go("home"); break;
      case "r-pause": core.startPause(() => startMission()); break;
      case "r-pausehome": core.startPause(null); break;
      case "r-savesong": saveSong(); break;
      case "r-delsong":
        if (b.dataset.sure) { RS().song = { title: RS().song.title, lines: [], at: "" }; save(); core.toast("Liedtext gelöscht."); go("parents"); }
        else { b.dataset.sure = "1"; b.textContent = "Wirklich löschen? Noch einmal tippen."; b.classList.add("danger"); }
        break;
    }
  }

  window.__DE_R = { get R() { return RR; }, RS, RL, song, go };

  return {
    id: "reli", prefix: "r-", name: "Reli", icon: "⛪",
    home, act, badges, parents, bindParents,
    xp: () => (core.S.reli && core.S.reli.xp) || 0,
    render(view) { if (view === "r-game") return drawGame(); if (view === "r-results") return renderResults(); if (view === "r-text") return renderText(); if (view === "r-woerter") return renderWoerter(); if (view === "r-bild") return renderBild(); go("home"); },
    activeOn: (k) => !!(core.S.reli && core.S.reli.days && core.S.reli.days[k]),
  };
});
