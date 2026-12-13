"use strict";
// Fach Musik: Notenwerte und Rhythmussprache (ta, titi, ta-o …), Rhythmus-Zug (Takte füllen), Rhythmen sprechen,
// Hördiktat und Klatschen (auf die Trommel tippen) für die Musikarbeit. Alle Rhythmen erzeugt musik-logic.js selbst.
// Meldet sich bei app.js an (siehe "Fächer" dort). Ansichten und Aktionen beginnen mit "mu-".
(window.DE_FAECHER = window.DE_FAECHER || []).push(function (core) {
  const M = window.DEMusik;
  const { $, esc, tone, confetti, dayKey, save, go, TEST } = core;
  const app = core.app;
  const TEST_DATE = "2026-12-14";

  /* ================= Speicher (S.musik) ================= */
  const mdefaults = () => ({ xp: 0, date: TEST_DATE, mission: { day: "", step: 0 }, missionsDone: 0, done: {}, total: 0, days: {}, stats: {}, probes: [], bestCombo: 0, recent: [], rounds: 0, claps: 0 });
  let merged = null;
  function MS() {
    const S = core.S;
    if (!S.musik || typeof S.musik !== "object" || Array.isArray(S.musik)) S.musik = mdefaults();
    if (merged !== S.musik) {
      const base = mdefaults(), m = Object.assign(mdefaults(), S.musik);
      const kind = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
      for (const k of Object.keys(base)) if (kind(m[k]) !== kind(base[k])) m[k] = base[k];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date)) m.date = TEST_DATE;
      for (const n of ["xp", "missionsDone", "total", "bestCombo", "rounds", "claps"]) if (!Number.isFinite(m[n]) || m[n] < 0) m[n] = 0;
      if (typeof m.mission.day !== "string" || !Number.isFinite(m.mission.step)) m.mission = { day: "", step: 0 };
      m.recent = m.recent.filter((k) => typeof k === "string").slice(-40);
      m.probes = m.probes.filter((p) => p && typeof p === "object" && Number.isFinite(p.n) && Number.isFinite(p.ok)).slice(-30);
      for (const [k, v] of Object.entries(m.stats)) if (!v || typeof v !== "object" || !Number.isFinite(v.n) || !Number.isFinite(v.ok)) delete m.stats[k];
      S.musik = m; merged = m;
    }
    return S.musik;
  }
  function daysUntil(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
    return Math.round((new Date(s + "T00:00:00") - new Date(dayKey() + "T00:00:00")) / 864e5);
  }
  const RANKS = [
    { xp: 0, name: "Zuhörer" }, { xp: 100, name: "Taktklopfer" }, { xp: 300, name: "Rhythmus-Schaffner" },
    { xp: 600, name: "Zugführer" }, { xp: 1000, name: "Trommel-Held" }, { xp: 1600, name: "Rhythmus-Profi" },
  ];
  const STEPS = [{ mode: "kennen", name: "Noten", icon: "🎵", n: 4 }, { mode: "luecke", name: "Lückenblatt", icon: "📋", n: 2 }, { mode: "zug", name: "Zug", icon: "🚂", n: 4 }, { mode: "sprechen", name: "Sprechen", icon: "👂", n: 4 }, { mode: "klatschen", name: "Klatschen", icon: "👏", n: 3 }];
  const MODES = { kennen: "🎵 Noten kennen", luecke: "📋 Lückenblatt", zug: "🚂 Rhythmus-Zug", sprechen: "🗣️ Sprechen und Hören", hoeren: "👂 Hördiktat", klatschen: "👏 Klatschen", profi: "⭐ Profi-Klatschen", mix: "🎶 Gemischt" };
  const mstep = () => (MS().mission.day === dayKey() ? MS().mission.step : 0);
  const seed = () => (TEST.mSeed != null ? TEST.mSeed++ : Math.floor(Math.random() * 1e9));
  function record(t, ok) {
    const s = MS(), st = s.stats[t.key] || (s.stats[t.key] = { n: 0, ok: 0, last: 0 });
    st.n++; if (ok) st.ok++; st.last = ok ? 1 : 0;
    s.total++;
    s.days[dayKey()] = (s.days[dayKey()] || 0) + 1;
    s.recent.push(t.key); if (s.recent.length > 40) s.recent.shift();
  }

  /* ================= Klang (eigener AudioContext; ▶ wird immer abgespielt, auch wenn Töne aus sind) ================= */
  let ac = null, playing = [];
  function audio() {
    try {
      // iPhone/iPad: auch bei Stummschalter hörbar (Safari 17+)
      if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback";
      if (ac && ac.state === "closed") ac = null;
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      // iPad: nach Bildschirm-Dimmen, Mitteilungen oder automatischem Abspielen ohne Tippen steht der Ton oft auf
      // "suspended" oder "interrupted". Dann bei jedem Tippen wieder anwerfen.
      if (ac.state !== "running" && ac.resume) ac.resume().catch(() => {});
    } catch (e) { ac = null; }
    return ac;
  }
  // Im Tippen selbst einen stillen Ton abspielen: so gibt iOS den Ton sicher frei
  function unlockAudio() {
    const a = audio();
    if (!a || a.state === "running" && unlocked) return;
    try { const b = a.createBuffer(1, 1, 22050), src = a.createBufferSource(); src.buffer = b; src.connect(a.destination); src.start(0); unlocked = a.state === "running"; } catch (e) { /* */ }
  }
  let unlocked = false;
  document.addEventListener("pointerdown", () => { if (ac || (RR && !RR.done)) unlockAudio(); }, true);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && ac && ac.state !== "running") { unlocked = false; ac.resume().catch(() => {}); } });
  function blip(at, dur, kind) {
    const a = ac;
    if (!a) return;
    try {
      const o = a.createOscillator(), g = a.createGain(), vol = core.S.calm ? 0.12 : 0.22;
      if (kind === "click" || kind === "click1") { o.type = "square"; o.frequency.setValueAtTime(kind === "click1" ? 1760 : 1320, at); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol * 0.35, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05); o.start(at); o.stop(at + 0.06); }
      else {
        // Trommel-Ton: kurzer Anschlag, Länge hörbar (ta-o klingt länger als ta)
        o.type = "triangle"; o.frequency.setValueAtTime(kind === "low" ? 330 : 440, at);
        const end = at + Math.max(0.12, dur * 0.85);
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(vol * 0.5, at + 0.08); g.gain.setValueAtTime(vol * 0.5, end - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, end);
        o.start(at); o.stop(end + 0.02);
      }
      o.connect(g); g.connect(a.destination);
    } catch (e) { /* kein Ton */ }
  }
  const stopAll = () => { playing.forEach(clearTimeout); playing = []; document.querySelectorAll(".mrh .on").forEach((x) => x.classList.remove("on")); };
  const pulseOf = (rh) => (rh.sig[1] === 8 ? 0.5 : 1);
  // spielt einen Rhythmus; countIn: Vorzähler (ein Takt Klicks); hi: Noten im Bild mitleuchten lassen; done(startMs)
  function playRhythm(rh, tempo, o) {
    o = o || {};
    stopAll();
    audio();
    const q = 60 / (tempo || 72), pulse = pulseOf(rh), lead = 0.15;
    const count = o.countIn ? Math.round(M.barLen(rh.sig) / pulse) : 0, startS = lead + count * pulse * q;
    const t0a = ac ? ac.currentTime : 0, t0 = performance.now();
    for (let i = 0; i < count; i++) blip(t0a + lead + i * pulse * q, 0.05, i === 0 ? "click1" : "click");
    const evs = M.events(rh), total = M.durOf(rh.toks);
    if (!o.silent) evs.forEach((e) => { if (!e.r) blip(t0a + startS + e.t * q, e.d * q, "note"); });
    if (o.metronome) for (let t = 0; t < total - 1e-9; t += pulse) blip(t0a + startS + t * q, 0.04, Math.abs(t % M.barLen(rh.sig)) < 1e-9 ? "click1" : "click");
    if (o.hi) evs.forEach((e, i) => {
      playing.push(setTimeout(() => { const g = document.querySelector(`.mrh .ev[data-i="${i}"]`); if (g) { g.classList.add("on"); playing.push(setTimeout(() => g.classList.remove("on"), Math.max(120, e.d * q * 1000 - 40))); } }, (startS + e.t * q) * 1000));
    });
    if (o.countIn) { const c = $("#mcount"); for (let i = 0; i < count; i++) playing.push(setTimeout(() => { const cc = $("#mcount"); if (cc) cc.textContent = String(i + 1); }, (lead + i * pulse * q) * 1000)); playing.push(setTimeout(() => { const cc = $("#mcount"); if (cc) cc.textContent = "Los!"; }, startS * 1000)); if (c) c.textContent = ""; }
    const endMs = (startS + total * q) * 1000;
    if (o.done) playing.push(setTimeout(() => o.done(t0 + startS * 1000, q * 1000), endMs + (o.tail || 0)));
    return { start: t0 + startS * 1000, q: q * 1000, endMs };
  }

  /* ================= Startseite ================= */
  function chips() {
    const d = daysUntil(MS().date);
    const t = d > 0 ? `<div class="chip lzk"><small>Musikarbeit in</small><b>${d} ${d === 1 ? "Tag" : "Tagen"}</b></div>` : d === 0 ? `<div class="chip lzk"><small>Heute</small><b>Musikarbeit! 🍀</b></div>` : "";
    return `<div class="chips">${t}<div class="chip" title="Übungstage diese Woche"><small>Diese Woche</small><b>📅 ${core.weekN()}/7</b></div></div>`;
  }
  function pathHtml(step) {
    return `<ol class="path">${STEPS.map((m, i) => `<li class="${i < step ? "done" : i === step ? "now" : ""}"><span class="dot">${i < step ? "✓" : m.icon}</span><span>${m.name}</span></li>`).join("")}<li class="${step >= STEPS.length ? "done" : ""}"><span class="dot">🏆</span><span>Geschafft</span></li></ol>`;
  }
  function home() {
    const s = MS(), done = !!s.done[dayKey()], step = mstep(), st = STEPS[Math.min(step, STEPS.length - 1)];
    const btn = done
      ? `<div class="done-msg"><b>Heute geschafft! 🏆</b><span>Super! Wenn du magst: Mach die Probe-Arbeit oder klatsch noch ein paar Rhythmen.</span></div>`
      : `<button class="mode big" data-act="mu-mission"><span class="ico">${st.icon}</span><div><b>${step === 0 ? "Los geht's" : "Weiter"}: Etappe ${Math.min(step, STEPS.length - 1) + 1} von ${STEPS.length} · ${st.name}</b><br><span>4 kurze Etappen: Noten, Zug, Sprechen und Hören, Klatschen.</span></div></button>`;
    const last = s.probes.slice(-1)[0];
    const demo = { sig: [4, 4], toks: ["q", "ee", "h"] };
    app.innerHTML = `${core.header({ title: "Musik", ranks: RANKS, xp: s.xp, chips: chips() })}
      <div class="home rhome muhome">
        <div class="rleft">
        <button class="card mhero" data-act="mu-tabelle"><span class="mtrain" aria-hidden="true">🚂🚃🚃🚃</span><span class="rhtxt"><b>Der Rhythmus-Zug</b><span>Im Zug müssen immer alle Plätze belegt sein! Tippe hier für die Übersicht: ta, titi, ta-o …</span></span></button>
        <section class="card mission"><h2>Heute: Musik</h2>${done ? "" : pathHtml(step)}${btn}</section>
        <section class="card mdemo"><h2>🥁 Hör mal: ta – titi – ta-o</h2><div class="mfigw" id="mdemo">${M.rhythmSvg(demo, { syl: true, count: true, seats: true })}</div><div class="row"><button class="btn" data-act="mu-demo">▶ Anhören</button></div></section>
        </div>
        <div class="right">
          <button class="mode big rc1" data-act="mu-tabelle"><span class="ico">📋</span><div><b>Übersicht der Noten</b><br><span>Zeichen, Rhythmussprache, Name, Sitzplätze. Mit Anhören.</span></div></button>
          <button class="mode big rc8" data-act="mu-play" data-v="luecke"><span class="ico">✏️</span><div><b>Lückenblatt</b><br><span>Die Übersicht mit Lücken, wie in der Arbeit. Jedes Mal eine andere Version.</span></div></button>
          <button class="mode big rc2" data-act="mu-play" data-v="kennen"><span class="ico">🎵</span><div><b>Noten kennen</b><br><span>Wie heißt das Zeichen? Wie spricht man es? Wie viele Plätze?</span></div></button>
          <button class="mode big rc3" data-act="mu-play" data-v="zug"><span class="ico">🚂</span><div><b>Rhythmus-Zug</b><br><span>Fehlender Fahrgast, ist der Zug voll?, welche Taktart?</span></div></button>
          <button class="mode big rc4" data-act="mu-play" data-v="sprechen"><span class="ico">🗣️</span><div><b>Sprechen und Hören</b><br><span>Rhythmen in ta-titi-Sprache lesen und anhören</span></div></button>
          <button class="mode big rc5" data-act="mu-play" data-v="hoeren"><span class="ico">👂</span><div><b>Hördiktat</b><br><span>Die App spielt, du findest die passenden Noten</span></div></button>
          <button class="mode big rc6" data-act="mu-play" data-v="klatschen"><span class="ico">👏</span><div><b>Klatschen</b><br><span>Anhören, dann auf die Trommel tippen</span></div></button>
          <button class="mode big rc7" data-act="mu-probe"><span class="ico">📝</span><div><b>Probe-Arbeit</b><br><span>Gemischt, ohne Hilfe, mit Note zur Orientierung${last ? ` · zuletzt ${last.ok} von ${last.n}` : ""}</span></div></button>
          <button class="mode mprofi" data-act="mu-play" data-v="profi"><b>⭐ Extra für Profis</b><span>Nicht für die Arbeit: punktierte Viertel, 3/8 und 6/8</span></button>
        </div>
      </div>`;
  }

  /* ================= Übersicht der Noten (wie die Tabelle im Heft, selbst gezeichnet) ================= */
  function renderTabelle() {
    const merke = { sig: [4, 4], toks: ["q", "q", "q", "q", "h", "h", "w"] }, merke3 = { sig: [3, 4], toks: ["q", "q", "q", "h", "q"] };
    app.innerHTML = `<div class="results mtab"><div class="gbar"><button class="icon-btn" data-act="home" aria-label="Zurück">←</button><h1 style="flex:1">Noten im Rhythmus-Zug</h1></div>
      <section class="card"><p>Jede Note ist ein Fahrgast. Sie braucht so viele Sitzplätze, wie sie lang ist. Tippe auf ▶, dann hörst du sie.</p>
      <div class="mtablew"><table class="tbl mtable"><thead><tr><th>Zeichen</th><th>Rhythmus­sprache</th><th>Name</th><th>Sitz­plätze</th><th></th></tr></thead><tbody>
      ${M.BASIC.map((id) => { const x = M.BY[id]; return `<tr><td>${M.symbolSvg(id, { label: x.name })}</td><td class="msil">${esc(x.silbe)}</td><td>${esc(x.name)}</td><td class="mpl">${M.fmt(x.plaetze)}</td><td><button class="icon-btn" data-act="mu-hear" data-v="${id}" aria-label="${esc(x.name)} anhören">▶</button></td></tr>`; }).join("")}
      </tbody></table></div></section>
      <section class="card"><h2>Merke: Im Zug müssen immer alle Plätze belegt sein!</h2><p class="muted">Im 4/4-Takt hat jeder Wagen 4 Plätze, im 3/4-Takt 3 Plätze. Auch Pausen sitzen im Zug.</p>
        <div class="mfigw">${M.rhythmSvg(merke, { count: true, seats: true, syl: true })}</div><div class="mfigw">${M.rhythmSvg(merke3, { count: true, seats: true, syl: true })}</div>
        <div class="row"><button class="btn" data-act="mu-play" data-v="kennen">🎵 Jetzt üben</button><button class="btn" data-act="mu-play" data-v="luecke">✏️ Als Lückenblatt üben</button></div></section></div>`;
  }

  /* ================= Runden ================= */
  let RR = null;
  function newRound(mode, tasks, extra) {
    stopAll();
    unlockAudio();
    RR = Object.assign({ tok: Math.random(), mode, q: tasks.map((t) => ({ t })), i: 0, results: [], xp: 0, combo: 0, t0: Date.now() }, extra || {});
    go("mu-game");
  }
  const roundLen = (n) => TEST.mRoundLen || n;
  function startPlay(mode) {
    const m = MODES[mode] ? mode : "kennen";
    newRound("practice", M.round(m, roundLen(m === "klatschen" || m === "profi" ? 5 : m === "luecke" ? 3 : 8), MS().stats, MS().recent, seed()), { area: m, label: MODES[m] });
  }
  function startMission() {
    const step = mstep();
    if (step >= STEPS.length || MS().done[dayKey()]) return go("home");
    const st = STEPS[step];
    newRound("mission", M.round(st.mode, roundLen(st.n), MS().stats, MS().recent, seed()), { mstep: step, label: `Etappe ${step + 1} · ${st.name}` });
  }
  function startProbe() {
    newRound("probe", M.round("probe", roundLen(16), {}, [], seed()), { given: {}, label: "📝 Probe-Arbeit Musik" });
  }

  /* ================= Spielbildschirm ================= */
  function drawGame() {
    const r = RR;
    if (!r) return go("home");
    app.innerHTML = `<div class="game kgame mugame">
      <div class="gbar"><button class="icon-btn" data-act="mu-quit" aria-label="Beenden">✕</button>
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
  const later = (fn, ms) => { const r = RR, tok = r.tok; setTimeout(() => { if (RR === r && r.tok === tok && !r.done && core.view === "mu-game") fn(); }, ms); };
  const fb = (cls, html) => { const f = $("#fb"); if (f) f.innerHTML = html ? `<div class="feedback ${cls}">${html}</div>` : ""; };
  function updateBar() {
    const r = RR;
    const pg = $("#pg"); if (pg) pg.style.width = (r.i / r.q.length) * 100 + "%";
    const c = $("#cnt"); if (c) c.textContent = Math.min(r.i + 1, r.q.length) + " / " + r.q.length;
    const x = $("#xpv"); if (x) x.textContent = r.mode === "probe" ? "" : "+" + r.xp;
    const cb = $("#combo"); if (cb) { cb.textContent = r.combo >= 2 ? "🔥 " + r.combo : ""; cb.classList.toggle("hot", r.combo >= 5); }
  }
  function showTask() {
    const r = RR;
    stopAll();
    if (r.i >= r.q.length) return r.mode === "probe" ? finishProbe() : finish();
    const it = r.q[r.i], t = it.t;
    r.cur = t; r.attempt = 0; r.lock = false; r.wait = false; r.sel = t.type === "match" ? t.left.map(() => []) : []; r.tapStage = 0; r.taps = null;
    r.lfill = {}; r.lbad = []; r.lshow = false; r.lsel = t.type === "table" && !t.write ? t.blanks[0] : null;
    $("#kcard").classList.remove("good", "badc");
    const playBtn = t.play && t.type !== "tap" ? `<div class="row mplayrow"><button class="btn mplay" data-act="mu-listen">▶ ${t.autoPlay ? "Noch einmal hören" : "Anhören"}</button></div>` : "";
    $("#kq").innerHTML = `<p class="kqt">${esc(t.q)}</p>${t.fig ? `<div class="mfigw" id="mfig">${t.fig}</div>` : ""}${playBtn}`;
    if (it.repeat) fb("hint", "Die kennst du schon von eben. Jetzt klappt's!"); else fb();
    drawAnswer();
    updateBar();
    if (core.S.autoRead) core.say(t.q.replace(/▶/g, ""));
    if (t.autoPlay) later(() => listen(), 500);
  }
  const listen = () => { const t = RR && RR.cur; if (t && t.play) playRhythm(t.play, t.tempo || 72, { hi: !!t.fig, countIn: t.autoPlay || t.type === "tap" }); };
  function drawAnswer() {
    const r = RR, t = r.cur, a = $("#kans"), act = $("#kact");
    act.innerHTML = "";
    if (t.type === "choice") {
      if (t.svgs) a.innerHTML = `<div class="opts kopts msvgopts">${t.svgs.map((sv, i) => `<button class="opt figopt" data-act="mu-opt" data-v="${i}" aria-label="${esc(t.opts[i])}">${sv}</button>`).join("")}</div>`;
      else a.innerHTML = `<div class="opts kopts${t.opts.some((o) => o.length > 28) || t.mono ? " long" : ""}${t.mono ? " msylopts" : ""}">${t.opts.map((o, i) => `<button class="opt" data-act="mu-opt" data-v="${i}">${esc(o)}</button>`).join("")}</div>`;
      return;
    }
    if (t.type === "write") {
      a.innerHTML = `<form class="write" id="kwf" autocomplete="off"><input id="kwi" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Antwort" placeholder="z. B. ta"><button class="btn" type="submit" id="kws">${r.mode === "probe" ? "Speichern" : "Prüfen"}</button></form>`;
      $("#kwf").onsubmit = (e) => { e.preventDefault(); if (r.lock) { if (r.wait) next(); return; } const v = $("#kwi").value; if (v.trim()) submit(v); };
      setTimeout(() => { const i = $("#kwi"); if (i) try { i.focus({ preventScroll: true }); } catch (e) { /* */ } }, 60);
      return;
    }
    if (t.type === "tf") {
      a.innerHTML = `<table class="ktf">${t.rows.map((row, i) => `<tr><td>${esc(row.s)}</td><td><button class="segbtn" data-act="mu-tf" data-v="${i}:1" aria-pressed="${r.sel[i] === true}">stimmt</button><button class="segbtn" data-act="mu-tf" data-v="${i}:0" aria-pressed="${r.sel[i] === false}">stimmt nicht</button></td></tr>`).join("")}</table>`;
      act.innerHTML = `<button class="btn" data-act="mu-check" id="kgo" ${t.rows.every((_, i) => typeof r.sel[i] === "boolean") ? "" : "disabled"}>Prüfen</button>`;
      return;
    }
    if (t.type === "match") {
      a.innerHTML = `<div class="kmatch">${t.left.map((l, i) => `<div class="kmrow"><span class="kml">${t.leftSvg ? t.leftSvg[i] : esc(l)}</span><div class="kmopts">${t.right.map((o, j) => `<button class="kmo" data-act="mu-mat" data-v="${i}:${j}" aria-pressed="${(r.sel[i] || []).includes(j)}">${esc(o)}</button>`).join("")}</div></div>`).join("")}</div>`;
      act.innerHTML = `<button class="btn" data-act="mu-check" id="kgo" ${r.sel.every((x) => x.length) ? "" : "disabled"}>Prüfen</button>`;
      return;
    }
    if (t.type === "tap") drawTap();
    if (t.type === "table") drawTable();
  }
  /* ---------- Lückenblatt ---------- */
  const ltShow = (c, v) => (c === "sym" ? M.symbolSvg(v, { label: M.BY[v].name }) : esc(v));
  function drawTable() {
    const r = RR, t = r.cur, a = $("#kans"), act = $("#kact");
    const cell = (i, c) => {
      const k = i + ":" + c, id = t.rows[i];
      if (!t.blanks.includes(k)) return `<td class="${c === "silbe" ? "msil" : c === "platz" ? "mpl" : ""}">${ltShow(c, M.ltVal(id, c))}</td>`;
      const v = r.lfill[k], bad = r.lbad.includes(k), ok = r.lshow && !bad;
      const cls = `${bad ? " bad" : ""}${ok ? " ok" : ""}`;
      if (r.lshow && bad) return `<td class="mlc bad"><s>${v != null && v !== "" ? (t.write ? esc(v) : ltShow(c, v)) : "–"}</s> ${ltShow(c, t.ans[k])}</td>`;
      if (t.write) return `<td><input class="mlin${cls}" data-k="${k}" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="${esc(t.head[c])} für Zeile ${i + 1}" value="${esc(v || "")}" ${r.lock ? "readonly" : ""}></td>`;
      return `<td><button class="mlc${cls}${r.lsel === k ? " sel" : ""}${v == null ? " empty" : ""}" data-act="mu-lc" data-v="${k}" aria-label="Lücke: ${esc(t.head[c])}" ${r.lock ? "disabled" : ""}>${v == null ? "?" : ltShow(c, v)}</button></td>`;
    };
    const col = r.lsel ? r.lsel.split(":")[1] : null;
    const bank = !t.write && !r.lock && col && t.opts[col] ? `<div class="mlbank"><p class="muted">Wähle für das markierte Feld (${esc(t.head[col])}):</p><div class="mlopts">${t.opts[col].map((o, j) => `<button class="mlo${col === "sym" ? " sym" : ""}" data-act="mu-lo" data-v="${j}">${ltShow(col, o)}</button>`).join("")}</div></div>` : "";
    a.innerHTML = `<div class="mtablew"><table class="tbl mtable mlt"><thead><tr>${t.cols.map((c) => `<th>${c === "platz" ? `Sitz­plätze<span class="mlong"> im Wagon</span>` : c === "silbe" ? "Rhythmus­sprache" : c === "name" ? "Noten­sprache" : esc(t.head[c])}</th>`).join("")}</tr></thead><tbody>${t.rows.map((_, i) => `<tr>${t.cols.map((c) => cell(i, c)).join("")}</tr>`).join("")}</tbody></table></div>${bank}`;
    const full = t.blanks.every((k) => r.lfill[k] != null && String(r.lfill[k]).trim() !== "");
    act.innerHTML = r.lock ? act.innerHTML : `<button class="btn" data-act="mu-check" id="kgo" ${full ? "" : "disabled"}>${r.mode === "probe" ? "Speichern" : "Prüfen"}</button>`;
    a.querySelectorAll(".mlin").forEach((inp) => inp.addEventListener("input", () => {
      r.lfill[inp.dataset.k] = inp.value; inp.classList.remove("bad");
      const g = $("#kgo"); if (g) g.disabled = !t.blanks.every((k) => r.lfill[k] != null && String(r.lfill[k]).trim() !== "");
    }));
  }
  function ltPick(j) {
    const r = RR, t = r && r.cur;
    if (!t || t.type !== "table" || r.lock || !r.lsel) return;
    const col = r.lsel.split(":")[1];
    r.lfill[r.lsel] = t.opts[col][j];
    r.lbad = r.lbad.filter((k) => k !== r.lsel);
    // weiter zur nächsten leeren Lücke
    const i0 = t.blanks.indexOf(r.lsel), order = t.blanks.slice(i0 + 1).concat(t.blanks.slice(0, i0 + 1));
    r.lsel = order.find((k) => r.lfill[k] == null || r.lbad.includes(k)) || r.lsel;
    drawTable();
  }
  /* ---------- Klatschen: anhören, dann auf die Trommel tippen ---------- */
  function drawTap() {
    const r = RR, a = $("#kans"), act = $("#kact");
    if (r.tapStage === 2) {
      a.innerHTML = `<p class="rsaybox">👏 Klatsch den Rhythmus laut mit den Händen und sprich mit: <b>${esc(M.sylText(r.cur.play))}</b></p>`;
      act.innerHTML = `<button class="btn" data-act="mu-selfok" id="kgo">Hat geklappt ✅</button><button class="btn ghost" data-act="mu-listen">▶ Noch einmal anhören</button>`;
      return;
    }
    a.innerHTML = `<div class="mtapw"><div class="mcount" id="mcount" aria-live="polite">${r.tapStage === 1 ? "" : "Erst anhören, dann tippst du auf die Trommel. Dein Tempo darf etwas anders sein."}</div>
      <button class="mpad" id="mpad" type="button" aria-label="Trommel: hier tippen" ${r.tapStage === 1 ? "" : "disabled"}>🥁</button><div class="mdots" id="mdots"></div></div>`;
    act.innerHTML = r.tapStage === 1 ? "" : `<button class="btn ghost" data-act="mu-listen">▶ Anhören</button><button class="btn" data-act="mu-tapgo" id="kgo">👏 Jetzt du!</button><button class="btn ghost" data-act="mu-hands">Mit Händen klatschen</button>`;
    const pad = $("#mpad");
    if (pad) pad.addEventListener("pointerdown", (e) => { e.preventDefault(); tapNow(); });
  }
  function tapNow() {
    const r = RR;
    if (!r || r.tapStage !== 1 || !r.taps) return;
    r.taps.push(performance.now() - (TEST.mTapShift || 0));
    blip(ac ? ac.currentTime : 0, 0.08, "low");
    const p = $("#mpad"); if (p) { p.classList.remove("hit"); void p.offsetWidth; p.classList.add("hit"); }
  }
  function tapGo() {
    const r = RR, t = r.cur;
    if (!r || r.lock || r.tapStage === 1) return;
    r.tapStage = 1; r.taps = [];
    drawTap();
    const run = playRhythm(t.play, t.tempo || 66, { countIn: true, silent: true, metronome: true, hi: true });
    r.tapRun = run;
    // Ausgewertet wird, wenn das Kind fertig ist: alle Schläge getippt und kurz Ruhe, sonst nach dem Ende etwas später.
    const xs = M.onsets(t.play), n = xs.length, total = M.durOf(t.play.toks) * run.q, att = r.i + ":" + r.attempt;
    const poll = () => {
      if (RR !== r || r.tapStage !== 1 || r.i + ":" + r.attempt !== att) return;
      const now = performance.now(), taps = r.taps.filter((x) => x >= run.start - 0.6 * run.q), last = taps.length ? taps[taps.length - 1] : 0;
      const quiet = now - last;
      if ((taps.length >= n && quiet > Math.max(700, 0.9 * run.q) && now > run.start + xs[n - 1] * run.q * 0.6) || (now > run.start + total + 1.5 * run.q && quiet > 800) || now > run.start + 2 * total + 3000) { evalTaps(run.start, run.q); return; }
      playing.push(setTimeout(poll, 120));
    };
    playing.push(setTimeout(poll, run.endMs * 0.5));
  }
  function evalTaps(start, q) {
    const r = RR, t = r && r.cur;
    if (!r || r.tapStage !== 1 || r.evaluated === r.i + ":" + r.attempt) return;
    r.evaluated = r.i + ":" + r.attempt;
    stopAll();
    const xs = M.onsets(t.play);
    // Tipps ab einem halben Schlag vor „Los!“ zählen; Tempo und Verzögerung schätzt die Bewertung selbst
    const taps = r.taps.filter((x) => x >= start - 0.6 * q);
    const res = M.scoreRhythm(xs, taps, q);
    MS().claps++;
    r.tapStage = 0;
    const dots = res.offs.map((o) => `<i class="${o == null || Math.abs(o) > res.tol ? "miss" : Math.abs(o) <= res.tol * 0.6 ? "hit" : "near"}" title="${o == null ? "verpasst" : Math.abs(o) <= res.tol * 0.6 ? "gut" : o < 0 ? "etwas früh" : "etwas spät"}"></i>`).join("");
    drawTap();
    const d = $("#mdots"); if (d) d.innerHTML = dots;
    if (res.ok) { submit(true, { tap: res }); return; }
    const w = res.worst >= 0 ? res.offs[res.worst] : 0;
    r.tapMsg = res.missing ? `${res.missing} ${res.missing === 1 ? "Schlag fehlt" : "Schläge fehlen"}`
      : res.extra > 1 ? `${res.extra} Tipper zu viel`
      : !res.tempoOk ? (res.tempo < 1 ? "Etwas zu schnell, bleib beim Tempo vom Vorzählen" : "Etwas zu langsam, bleib beim Tempo vom Vorzählen")
      : res.worst >= 0 ? `Die ${res.worst + 1}. Note kam ${w < 0 ? "zu früh" : "zu spät"}, achte auf die langen Noten`
      : "Noch nicht ganz";
    submit(false, { tap: res });
  }
  const next = () => { if (!RR) return; RR.i++; showTask(); };
  function submit(given, info) {
    const r = RR, t = r.cur;
    if (r.lock) return;
    if (r.mode === "probe") { r.given[r.i] = given; r.lock = true; fb("hint", "Gespeichert ✓"); updateBar(); later(next, 350); return; }
    const res = M.check(t, given);
    if (res.ok) right(res, info); else wrong(info);
  }
  function right(res, info) {
    const r = RR, t = r.cur, s = MS(), it = r.q[r.i], first = r.attempt === 0;
    r.lock = true;
    stopAll();
    if (first && !it.repeat) record(t, true);
    let gain = first ? 10 : 5;
    if (t.type === "tap") gain += 5;
    if (first) { r.combo++; if (r.combo > s.bestCombo) s.bestCombo = r.combo; if (r.combo >= 3) gain += Math.min(5, r.combo - 2); }
    s.xp += gain; r.xp += gain;
    if (!it.repeat) r.results.push({ t, ok: first });
    $("#kcard").classList.add("good");
    markSolution(true);
    const fix = res && res.close ? `<small>Richtig geschrieben: <b>${esc(M.solution(t))}</b></small>` : "";
    fb("ok", `${t.type === "tap" ? "Im Takt! 🥁 " : ""}${pr()}${fix}${r.combo >= 3 ? `<small>🔥 ${r.combo} richtig hintereinander</small>` : ""}`);
    tone("ok", r.combo);
    core.petReact(r.combo && r.combo % 5 === 0 ? "flip" : "hop");
    core.fx.plus($("#fb"), $("#xpv"), "+" + gain);
    if (r.combo > 0 && r.combo % 5 === 0) confetti(40);
    save(); updateBar();
    later(next, fix ? 1800 : t.type === "tap" ? 1400 : 1000);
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
    // Klatschen: bis zu drei Versuche, ganz ohne Druck
    if (t.type === "tap" && r.attempt < 3) {
      fb("hint", `Fast! ${esc(r.tapMsg || "")}. 💡 Hör noch einmal zu und sprich leise mit: <b>${esc(M.sylText(t.play))}</b>`);
      save(); updateBar();
      return;
    }
    if (r.attempt === 1 && t.type !== "tap") {
      fb("hint", `Nicht ganz. 💡 ${esc(t.tip || "Schau noch einmal genau hin.")}`);
      if (t.type === "choice") { const b = document.querySelector(`.kopts .opt[data-v="${r.lastOpt}"]`); if (b) { b.classList.add("bad"); b.disabled = true; } }
      if (t.type === "write") { const i = $("#kwi"); if (i) i.select(); }
      if (t.type === "table") {
        r.lbad = M.check(t, r.lfill).bad;
        r.lsel = t.write ? null : r.lbad[0];
        fb("hint", `Fast! ${r.lbad.length} ${r.lbad.length === 1 ? "Feld stimmt" : "Felder stimmen"} noch nicht (rot). 💡 ${esc(t.tip || "")}`);
        drawTable();
      }
      save(); updateBar();
      return;
    }
    r.lock = true; r.wait = true;
    stopAll();
    if (!it.repeat) { r.results.push({ t, ok: false }); r.q.splice(Math.min(r.i + 4, r.q.length), 0, { t, repeat: true }); }
    $("#kcard").classList.add("badc");
    markSolution(false);
    fb(t.type === "tap" ? "hint" : "bad", `${t.type === "tap" ? "Das war schwer! So geht er:" : "Lösung:"} <b>${esc(t.type === "tap" ? M.sylText(t.play) : M.solution(t))}</b>${t.explain && t.type !== "tap" ? `<small>${esc(t.explain)}</small>` : ""}<small>${it.repeat ? "" : "Die Aufgabe kommt gleich noch einmal."}</small>`);
    if (t.type === "write") { const s = $("#kws"); if (s) { s.textContent = "Weiter"; s.id = "knx"; } }
    else $("#kact").innerHTML = `<button class="btn" data-act="mu-next" id="knx">Weiter</button>`;
    save(); updateBar();
  }
  function markSolution(ok) {
    const r = RR, t = r.cur;
    if (t.type === "choice") document.querySelectorAll(".kopts .opt").forEach((b) => { b.disabled = true; if (+b.dataset.v === t.ans) b.classList.add("ok"); });
    if (t.type === "write") { const i = $("#kwi"); if (i) { i.classList.add(ok ? "ok" : "bad"); if (!ok) i.value = M.solution(t); i.readOnly = true; } }
    if (t.type === "tf") document.querySelectorAll(".ktf tr").forEach((tr, i) => { tr.querySelectorAll(".segbtn").forEach((b) => { b.disabled = true; const v = b.dataset.v.endsWith(":1"); if (v === t.rows[i].v) b.classList.add("ok"); else if (r.sel[i] === v) b.classList.add("bad"); }); });
    if (t.type === "match") document.querySelectorAll(".kmo").forEach((b) => { b.disabled = true; const [i, j] = b.dataset.v.split(":").map(Number); if (t.ans[i].includes(j)) b.classList.add("ok"); else if ((r.sel[i] || []).includes(j)) b.classList.add("bad"); });
    if (t.type === "tap") { const p = $("#mpad"); if (p) p.disabled = true; }
    if (t.type === "table") { r.lbad = ok ? [] : M.check(t, r.lfill).bad; r.lshow = true; r.lsel = null; drawTable(); }
    const g = $("#kgo"); if (g) g.remove();
    if (t.type === "tap") $("#kact").innerHTML = "";
  }

  /* ================= Ende der Runde ================= */
  function finish() {
    const r = RR;
    if (!r || r.done) return;
    r.done = true; r.tok = -1;
    stopAll();
    const s = MS(), ok = r.results.filter((x) => x.ok).length, n = r.results.length;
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
    go("mu-results");
    if (r.pct >= 80 || (r.mode === "mission" && r.newStep >= STEPS.length)) { confetti(120); tone("win"); }
  }
  function finishProbe() {
    const r = RR;
    if (!r || r.done) return;
    r.done = true; r.tok = -1;
    stopAll();
    const s = MS();
    r.results = [];
    r.q.forEach((it, i) => {
      const t = it.t, g = r.given[i];
      const ok = g !== undefined && M.check(t, g).ok;
      record(t, ok); r.results.push({ t, ok, g });
    });
    const ok = r.results.filter((x) => x.ok).length, n = r.results.length;
    r.ok = ok; r.n = n; r.pct = n ? Math.round((ok / n) * 100) : 0; r.grade = core.gradeFor(r.pct);
    r.xp = ok * 5 + 30; s.xp += r.xp;
    s.probes.push({ date: dayKey(), n, ok });
    core.addTime(r);
    r.loot = core.giveBlocks(2);
    save(); core.checkBadges();
    go("mu-results");
    if (r.pct >= 70) { confetti(120); tone("win"); }
  }
  const showGiven = (t, g) => {
    if (g === undefined) return "(leer)";
    if (t.type === "choice") return t.opts[g];
    if (t.type === "tf") return t.rows.map((x, i) => `${x.s} ${g[i] ? "stimmt" : "stimmt nicht"}`).join(" · ");
    if (t.type === "match") return t.left.map((l, i) => `${l} = ${t.right[g[i][0]]}`).join(" · ");
    if (t.type === "table") { const bad = M.check(t, g).bad.length; return `${t.blanks.length - bad} von ${t.blanks.length} Lücken richtig`; }
    return String(g);
  };
  function renderResults() {
    const r = RR;
    if (!r) return go("home");
    const home = `<button class="btn ghost" data-act="home">Zur Startseite</button>`;
    if (r.mode === "probe") {
      const wrongs = r.results.filter((x) => !x.ok).map((x) => `<details class="pwrong"><summary>✗ ${esc(x.t.q)}</summary>${x.t.fig ? `<div class="mfigw">${x.t.fig}</div>` : ""}<p><b>Deine Antwort:</b> ${esc(showGiven(x.t, x.g))}</p><p><b>Lösung:</b> ${esc(M.solution(x.t))}</p>${x.t.explain ? `<p class="muted">${esc(x.t.explain)}</p>` : ""}</details>`).join("");
      app.innerHTML = `<div class="results kresults"><div class="card hero"><h1>Probe-Arbeit geschafft! 🏆</h1><div class="score">${r.ok} / ${r.n}</div>
        <p class="muted">Das wäre ungefähr eine <b>${r.grade}</b> (nur zur Orientierung). +${r.xp} Punkte.</p>${r.loot ? `<div class="gains"><div>${r.loot.text}</div></div>` : ""}</div>
        ${wrongs ? `<div class="card"><h2>Das schauen wir uns an</h2>${wrongs}</div>` : `<div class="card"><h2>Alles richtig! 🎉</h2></div>`}
        <div class="row"><button class="btn" data-act="mu-play" data-v="mix">Weiter üben</button>${home}</div></div>`;
      return;
    }
    let head, sub = `+${r.xp} Punkte`, extra = "", buttons = `<button class="btn" data-act="mu-again">Noch eine Runde</button>${home}`;
    if (r.mode === "mission") {
      const step = r.newStep, all = step >= STEPS.length;
      head = all ? "Für heute geschafft! 🏆" : `Etappe ${step} geschafft!`;
      sub = all ? `+${r.xp} Punkte (mit 50 Bonuspunkten). Super gemacht!` : `+${r.xp} Punkte. Noch ${STEPS.length - step} ${STEPS.length - step === 1 ? "Etappe" : "Etappen"}.`;
      extra = `<div class="mission">${pathHtml(step)}</div>` + core.reflectHTML(r);
      buttons = all ? `<button class="btn" data-act="mu-probe">📝 Probe-Arbeit machen</button><button class="btn ghost" data-act="home">Fertig für heute</button>`
        : `<button class="btn" data-act="mu-mission">Weiter zu Etappe ${step + 1}</button><button class="btn ghost" data-act="mu-pause">Erst Bewegungspause (20 s)</button><button class="btn ghost" data-act="home">Für heute aufhören</button>`;
    } else head = r.pct === 100 ? "Alles richtig! 🎉" : r.pct >= 80 ? "Stark gemacht!" : r.pct >= 50 ? "Gut gemacht!" : "Weiter üben, du schaffst das!";
    const cheer = r.pct >= 80 ? "Wow! Du hast richtig Rhythmus." : r.pct >= 50 ? "Jede Runde macht dich sicherer." : "Mutig durchgezogen! Beim nächsten Mal klappt mehr.";
    const badList = r.results.filter((x) => !x.ok).slice(0, 6).map((x) => `<li>${esc(x.t.q)}<br><small class="muted">→ ${esc(x.t.type === "tap" ? M.sylText(x.t.play) : M.solution(x.t))}</small></li>`).join("");
    let hint = "";
    if (r.mode !== "mission" && core.pauseHint()) hint = `<div class="card pausehint"><b>Du übst schon eine Weile, super!</b><span>Zeit für eine kurze Pause?</span><button class="btn ghost" data-act="mu-pausehome">Bewegungspause (20 s)</button></div>`;
    app.innerHTML = `<div class="results kresults"><div class="card hero"><h1>${head}</h1><div class="score">${r.ok} / ${r.n}</div><p class="muted">${sub} ${cheer}</p>
      ${r.loot ? `<div class="gains"><div>${r.loot.text}</div></div>` : ""}${extra}</div>
      ${hint}${badList ? `<div class="card"><h2>Das üben wir noch</h2><ul class="rbad">${badList}</ul></div>` : ""}
      <div class="row">${buttons}</div></div>`;
  }

  /* ================= Abzeichen ================= */
  const okBy = (pre) => Object.entries(MS().stats).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => a + v.ok, 0);
  const badges = [
    { id: "m_first", icon: "🎵", name: "Erster Ton", desc: "Die erste Musik-Runde geschafft", ok: () => MS().rounds >= 1 },
    { id: "m_mission", icon: "🚂", name: "Zugführer", desc: "Alle Musik-Etappen an einem Tag", ok: () => MS().missionsDone >= 1 },
    { id: "m_probe", icon: "📝", name: "Musik-Probe", desc: "Eine Musik-Probe-Arbeit geschafft", ok: () => MS().probes.length >= 1 },
    { id: "m_silben", icon: "🗣️", name: "ta-titi-Profi", desc: "20 Aufgaben zur Rhythmussprache richtig", ok: () => okBy("m:ks:") + okBy("m:kz:") + okBy("m:kw:") + okBy("m:sp:") + okBy("m:sr:") >= 20 },
    { id: "m_trommel", icon: "🥁", name: "Trommler", desc: "10 Rhythmen im Takt getippt", ok: () => okBy("m:kl:") + okBy("m:pk:") >= 10 },
    { id: "m_ohr", icon: "👂", name: "Gutes Ohr", desc: "10 Hördiktate richtig", ok: () => okBy("m:hd:") >= 10 },
  ];

  /* ================= Eltern-Übersicht ================= */
  function parents() {
    const s = MS();
    const probeRows = s.probes.slice(-10).reverse().map((p) => `<tr><td>${esc(p.date)}</td><td>${p.ok} / ${p.n}</td><td>${core.gradeFor(p.n ? Math.round((p.ok / p.n) * 100) : 0)}</td></tr>`).join("");
    const weak = Object.entries(s.stats).filter(([, v]) => v.n >= 2 && v.ok / v.n < 0.6).length;
    return `<section class="card"><h2>Musik: Stand</h2><p class="muted">${s.total} Aufgaben · ${s.rounds} Runden · ${s.missionsDone} Trainingstage · ${s.claps} Mal geklatscht · ${weak} Aufgaben brauchen noch Übung.</p>
        ${probeRows ? `<table class="tbl"><thead><tr><th>Probe vom</th><th>Richtig</th><th>Note (Orientierung)</th></tr></thead><tbody>${probeRows}</tbody></table>` : `<p class="muted">Noch keine Probe-Arbeit.</p>`}</section>
      <section class="card"><h2>Einstellungen Musik</h2><div class="setgrid"><label for="mu-date">Datum der Musikarbeit</label><input type="date" id="mu-date" value="${esc(s.date)}"></div>
        <p class="muted">Stoff: die Noten im „Rhythmus-Zug“ (Viertel ta, zwei Achtel titi, Halbe ta-o, Ganze ta-o-a-o, Viertelpause sa, Halbe Pause sa-o, Achtel ti, zwei Sechzehntel tigi, Achtelpause si) mit Sitzplätzen (= Schlägen), Takte füllen („im Zug müssen immer alle Plätze belegt sein“), 2/4-, 3/4- und 4/4-Takt, Rhythmen sprechen, Hördiktat und Klatschen. Die Rhythmen erzeugt die App selbst; sie beginnen leicht und werden nach zwei richtigen Antworten etwas schwerer. Punktierte Viertel, 3/8 und 6/8 gibt es nur beim freiwilligen Profi-Klatschen, nicht in der Probe-Arbeit.</p>
        <p class="muted">Beim Klatschen tippt das Kind nach einem Vorzähler auf die Trommel; die App prüft, ob die Schläge ungefähr im Takt sind. Alternativ „Mit Händen klatschen“ und selbst einschätzen. Bitte das iPad laut stellen.</p></section>`;
  }
  function bindParents() {
    const s = MS();
    const d = $("#mu-date"); if (d) d.onchange = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(d.value)) { s.date = d.value; save(); } };
  }

  /* ================= Aktionen ================= */
  function act(a, v) {
    const r = RR;
    switch (a) {
      case "mu-mission": if (mstep() === 0) core.withPlan(startMission); else startMission(); break;
      case "mu-play": startPlay(v); break;
      case "mu-probe": startProbe(); break;
      case "mu-tabelle": stopAll(); go("mu-tabelle"); window.scrollTo(0, 0); break;
      case "mu-demo": playRhythm({ sig: [4, 4], toks: ["q", "ee", "h"] }, 72, { hi: true }); break;
      case "mu-hear": { const x = M.BY[v]; if (x) playRhythm({ sig: [4, 4], toks: [v] }, 72, {}); break; }
      case "mu-listen": if (r && r.cur && r.tapStage !== 1) listen(); break;
      case "mu-tapgo": if (r && r.cur && r.cur.type === "tap") tapGo(); break;
      case "mu-hands": if (r && r.cur && r.cur.type === "tap" && !r.lock) { r.tapStage = 2; drawTap(); playRhythm(r.cur.play, r.cur.tempo || 66, { countIn: true, hi: true }); } break;
      case "mu-selfok": if (r && r.cur && r.cur.type === "tap" && !r.lock) { MS().claps++; submit(true); } break;
      case "mu-opt": if (r && !r.lock && r.cur.type === "choice") { r.lastOpt = +v; submit(+v); } break;
      case "mu-tf": if (r && !r.lock && r.cur.type === "tf") { const [i, val] = String(v).split(":"); r.sel[+i] = val === "1"; drawAnswer(); } break;
      case "mu-mat": if (r && !r.lock && r.cur.type === "match") { const [i, j] = String(v).split(":").map(Number); r.sel[i] = (r.sel[i] || []).includes(j) ? [] : [j]; drawAnswer(); } break;
      case "mu-check": if (r && !r.lock) submit(r.cur.type === "match" ? r.sel.map((x) => x.slice()) : r.cur.type === "table" ? Object.assign({}, r.lfill) : r.sel.slice()); break;
      case "mu-lc": if (r && !r.lock && r.cur.type === "table") { r.lsel = v; drawTable(); } break;
      case "mu-lo": ltPick(+v); break;
      case "mu-next": if (r && r.wait) next(); break;
      case "mu-quit": stopAll(); if (r && !r.done) { r.tok = -1; r.done = true; core.addTime(r); save(); } go("home"); break;
      case "mu-again": if (r && r.mode === "practice") startPlay(r.area); else go("home"); break;
      case "mu-pause": core.startPause(() => startMission()); break;
      case "mu-pausehome": core.startPause(null); break;
    }
  }
  // Leertaste/Enter als Trommel (Tastatur am iPad)
  document.addEventListener("keydown", (e) => { if (RR && RR.tapStage === 1 && (e.key === " " || e.key === "Enter")) { e.preventDefault(); tapNow(); } });

  window.__DE_MU = { get R() { return RR; }, MS, M, go, tap: tapNow, evalNow: () => RR && RR.tapRun && evalTaps(RR.tapRun.start, RR.tapRun.q) };

  return {
    id: "musik", prefix: "mu-", name: "Musik", icon: "🎵",
    home, act, badges, parents, bindParents,
    xp: () => (core.S.musik && core.S.musik.xp) || 0,
    render(view) { if (view !== "mu-game") stopAll(); if (view === "mu-game") return drawGame(); if (view === "mu-results") return renderResults(); if (view === "mu-tabelle") return renderTabelle(); go("home"); },
    activeOn: (k) => !!(core.S.musik && core.S.musik.days && core.S.musik.days[k]),
  };
});
