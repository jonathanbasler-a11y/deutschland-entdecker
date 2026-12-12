"use strict";
// Bereich Fokus: nur, was laut Forschung bei Konzentration hilft.
// - Bewegungs-Aufwärmen mit Bild und Ton (Bewegung direkt vor dem Lernen verbessert kurzfristig Impulskontrolle und Umschalten)
// - Lernuhr mit Selbst-Check (kurze Lernblöcke, sich selbst beobachten)
// - Tageskarte zu Hause (2–3 klare Ziele, tägliche Rückmeldung, sofortige Belohnung)
// - Atem-Pause (kleiner Effekt, freiwillig zum Runterkommen)
// Keine reinen „Konzentrationsspiele“: die verbessern laut Studien nur das Spiel selbst, nicht den Alltag.
// Meldet sich bei app.js an (siehe "Fächer" dort). Ansichten und Aktionen beginnen mit "f-".
(window.DE_FAECHER = window.DE_FAECHER || []).push(function (core) {
  const { $, esc, tone, say, confetti, toast, dayKey, save, go, TEST } = core;
  const app = core.app;

  /* ================= Speicher (S.focus) ================= */
  const GOAL_IDEAS = ["Hausaufgaben ohne Erinnerung angefangen", "Lernblock bis zum Ende geschafft", "Schulranzen für morgen gepackt", "Im Unterricht gemeldet statt reingerufen", "Zimmer aufgeräumt"];
  const fdefaults = () => ({
    v: 1, xp: 0, warmOn: true, offered: "", blockMin: 8, warmMin: 2,
    goals: GOAL_IDEAS.slice(0, 3),
    days: {}, // Tag -> { warm: Minuten, blocks: Anzahl, self: [2,1,0,...], breath: Anzahl, card: [2|1|0|null, ...] }
    timer: null, // laufende Lernuhr { end, min }
  });
  let merged = null;
  function F() {
    const S = core.S;
    if (!S.focus || typeof S.focus !== "object" || Array.isArray(S.focus)) S.focus = fdefaults();
    if (merged !== S.focus) {
      const base = fdefaults(), f = Object.assign(fdefaults(), S.focus);
      const kind = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
      for (const k of Object.keys(base)) if (k !== "timer" && kind(f[k]) !== kind(base[k])) f[k] = base[k];
      f.goals = f.goals.filter((g) => typeof g === "string").slice(0, 3);
      if (![5, 8, 10].includes(f.blockMin)) f.blockMin = 8;
      if (![2, 5, 10].includes(f.warmMin)) f.warmMin = 2;
      if (f.timer && !(f.timer.end > 0)) f.timer = null;
      if (!Number.isFinite(f.xp) || f.xp < 0) f.xp = 0;
      for (const [k, d] of Object.entries(f.days)) {
        if (!/^\d{4}-\d\d-\d\d$/.test(k) || !d || typeof d !== "object" || Array.isArray(d)) { delete f.days[k]; continue; }
        for (const n of ["warm", "blocks", "breath"]) if (!Number.isFinite(d[n])) d[n] = 0;
        for (const n of ["self", "card"]) if (!Array.isArray(d[n])) d[n] = [];
      }
      S.focus = f; merged = f;
    }
    return S.focus;
  }
  const today = () => { const f = F(), k = dayKey(); return f.days[k] || (f.days[k] = { warm: 0, blocks: 0, self: [], breath: 0, card: [] }); };
  const addXp = (n) => { F().xp += n; save(); core.checkBadges(); };
  const calm = () => !!core.S.calm || matchMedia("(prefers-reduced-motion: reduce)").matches;
  // die letzten 7 Tage bis heute, älteste zuerst
  function week() {
    const out = [], d = new Date();
    for (let i = 6; i >= 0; i--) { const x = new Date(d); x.setDate(d.getDate() - i); out.push(dayKey(x)); }
    return out;
  }
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const wd = (k) => WD[new Date(k + "T12:00:00").getDay()];

  const RANKS = [
    { xp: 0, name: "Startklar" }, { xp: 100, name: "Bewegungsfan" }, { xp: 300, name: "Fokus-Fuchs" },
    { xp: 700, name: "Dranbleiber" }, { xp: 1200, name: "Konzentrations-Profi" }, { xp: 2000, name: "Fokus-Meister" },
  ];

  /* ================= Bewegungs-Aufwärmen ================= */
  // Jede Bewegung 30 Sekunden: Name, Bild, Ansage, Takt (Schläge pro Minute; 0 = ohne Takt)
  const MOVES = [
    { id: "hampel", icon: "🤸", name: "Hampelmann", say: "Hampelmann! Arme und Beine auf und zu.", bpm: 100 },
    { id: "laufen", icon: "🏃", name: "Auf der Stelle laufen", say: "Lauf auf der Stelle. Knie schön hoch!", bpm: 140 },
    { id: "kniebeuge", icon: "🏋️", name: "Kniebeugen", say: "Kniebeugen. Langsam runter, langsam hoch.", bpm: 40 },
    { id: "hampelkreuz", icon: "✖️", name: "Über Kreuz", say: "Rechte Hand zum linken Knie, dann linke Hand zum rechten Knie.", bpm: 80 },
    { id: "hasen", icon: "🐰", name: "Hasenhüpfer", say: "Hüpfe wie ein Hase, mit beiden Beinen zusammen.", bpm: 90 },
    { id: "storch", icon: "🦩", name: "Storch", say: "Steh wie ein Storch auf einem Bein. Danach das andere Bein.", bpm: 0 },
    { id: "boxen", icon: "🥊", name: "Luftboxen", say: "Boxe in die Luft, schnell abwechselnd links und rechts.", bpm: 120 },
    { id: "baer", icon: "🐻", name: "Bärengang", say: "Geh auf Händen und Füßen wie ein Bär.", bpm: 60 },
    { id: "ski", icon: "⛷️", name: "Skispringer", say: "Spring von einer Seite zur anderen wie ein Skifahrer.", bpm: 90 },
    { id: "strecken", icon: "🙆", name: "Groß und klein", say: "Streck dich ganz groß, dann mach dich ganz klein.", bpm: 30 },
  ];
  const MOVE_SEC = 30;
  let W = null; // laufendes Aufwärmen
  let warmAfter = null; // was nach dem Aufwärmen kommt (aus dem Vorschlag vor einer Mission)
  function planMoves(min) {
    const n = Math.max(2, Math.round((min * 60) / MOVE_SEC)), start = Math.floor(Math.random() * MOVES.length), out = [];
    for (let i = 0; i < n; i++) out.push(MOVES[(start + i) % MOVES.length]);
    // immer mit etwas Ruhigem aufhören
    out[out.length - 1] = MOVES.find((m) => m.id === "strecken");
    return out;
  }
  function startWarm(min, after) {
    warmAfter = after || null;
    const moves = planMoves(min), secs = TEST.warmSec || MOVE_SEC;
    W = { min, moves, secs, i: 0, t0: Date.now(), tok: Math.random(), paused: false };
    go("f-warm");
  }
  function drawWarm() {
    if (!W) return go("f-home");
    const m = W.moves[W.i], next = W.moves[W.i + 1];
    app.innerHTML = `<div class="results fwarm ${calm() ? "still" : ""}"><div class="card hero">
      <div class="fsteps" aria-label="Bewegung ${W.i + 1} von ${W.moves.length}">${W.moves.map((_, i) => `<i class="${i < W.i ? "done" : i === W.i ? "now" : ""}"></i>`).join("")}</div>
      <div class="fmove" style="--bpm:${m.bpm || 60}"><span class="fico" aria-hidden="true">${m.icon}</span></div>
      <h1 id="fmname">${esc(m.name)}</h1><p class="move">${esc(m.say)}</p>
      <div class="ring-timer"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="track"/><circle cx="60" cy="60" r="52" class="bar" id="fwbar"/></svg><b id="fwsec">${W.secs}</b></div>
      <p class="muted">${next ? `Danach: ${next.icon} ${esc(next.name)}` : "Das ist die letzte Bewegung!"}</p>
      <div class="row"><button class="btn ghost" data-act="f-warmskip">Nächste Bewegung</button><button class="btn ghost" data-act="f-warmstop">Aufhören</button></div></div></div>`;
    say(m.say);
    const tok = (W.tok = Math.random()), end = Date.now() + W.secs * 1000, beatMs = m.bpm ? 60000 / m.bpm : 0;
    let nextBeat = Date.now() + 1500;
    const tick = () => {
      if (!W || W.tok !== tok || core.view !== "f-warm") return;
      const now = Date.now(), left = Math.max(0, end - now);
      const bar = $("#fwbar"), s = $("#fwsec");
      if (bar) bar.style.strokeDashoffset = String(327 * (1 - left / (W.secs * 1000)));
      if (s) s.textContent = Math.ceil(left / 1000);
      if (beatMs && !calm() && now >= nextBeat && left > 300) { tone("beat"); nextBeat = now + beatMs; }
      if (left <= 0) { nextMove(); return; }
      setTimeout(tick, Math.min(200, beatMs || 200));
    };
    tick();
  }
  function nextMove() {
    if (!W) return;
    W.i++;
    if (W.i >= W.moves.length) return finishWarm(true);
    tone("ok");
    drawWarm();
  }
  function finishWarm(full) {
    const w = W; W = null;
    if (!w) return go("f-home");
    const mins = Math.round(((Date.now() - w.t0) / 60000) * 10) / 10;
    const done = full ? w.min : Math.min(w.min, Math.floor(mins));
    if (done > 0) { today().warm += done; addXp(done * 10); }
    if (full) { tone("win"); confetti(60); core.petReact && core.petReact("hop"); }
    const after = warmAfter; warmAfter = null;
    app.innerHTML = `<div class="results fwarm"><div class="card hero"><h1>${full ? "Super gemacht! 💪" : "Gut, dass du dich bewegt hast!"}</h1>
      <p class="move">${full ? "Dein Kopf ist jetzt wach. Jetzt geht das Lernen leichter." : "Jede Minute Bewegung hilft."}</p>
      ${done > 0 ? `<p class="fcoin">+${done * 10} Punkte für dein Tier</p>` : ""}
      <div class="row">${after ? `<button class="btn" data-act="f-after">Weiter zum Lernen</button>` : `<button class="btn" data-act="f-timer" data-v="${F().blockMin}">Lernuhr starten (${F().blockMin} Min.)</button><button class="btn ghost" data-act="home">Zurück</button>`}</div></div></div>`;
    pendingAfter = after;
    if (full) say("Super gemacht! Jetzt bist du bereit.");
  }
  let pendingAfter = null;

  /* ================= Vorschlag vor der ersten Etappe des Tages ================= */
  // Wird von app.js vor dem Ziel-Fenster aufgerufen (core.warmup). Einmal pro Tag, immer überspringbar.
  core.warmup = function (next) {
    const f = F();
    if ((window.__DE_TEST && !TEST.warmup) || !f.warmOn || f.offered === dayKey()) return next();
    f.offered = dayKey(); save();
    core.closeModal();
    const el = document.createElement("div");
    el.id = "fwarmask"; el.className = "modal";
    el.innerHTML = `<div class="card"><h1>Erst kurz bewegen? 🤸</h1><p>2 Minuten Bewegung vor dem Lernen helfen dem Kopf, danach besser bei der Sache zu bleiben.</p>
      <div class="row"><button class="btn" id="fwyes">Ja, 2 Minuten</button><button class="btn ghost" id="fwno">Lieber gleich los</button></div></div>`;
    document.body.appendChild(el);
    $("#fwyes").onclick = () => { el.remove(); startWarm(2, next); };
    $("#fwno").onclick = () => { el.remove(); next(); };
  };

  /* ================= Lernuhr mit Selbst-Check ================= */
  let timerTok = 0;
  function startTimer(min) {
    const f = F();
    f.timer = { end: Date.now() + (TEST.blockMs || min * 60000), min };
    save();
    toast(`⏱️ Lernuhr läuft: ${min} Minuten. Los geht's!`);
    runTimer();
    go("home");
  }
  // kleine Uhr unten links, bleibt über alle Ansichten sichtbar
  function runTimer() {
    const f = F(), tok = ++timerTok;
    let el = document.getElementById("luhr");
    if (!f.timer) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("button"); el.id = "luhr"; el.type = "button";
      el.onclick = () => { if (confirm("Lernuhr anhalten?")) { F().timer = null; save(); runTimer(); } };
      document.body.appendChild(el);
    }
    const tick = () => {
      if (tok !== timerTok) return;
      const t = F().timer;
      if (!t) { el.remove(); return; }
      const left = Math.max(0, t.end - Date.now());
      const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
      el.textContent = `⏱️ ${mm}:${String(ss).padStart(2, "0")}`;
      el.setAttribute("aria-label", `Lernuhr: noch ${mm} Minuten ${ss} Sekunden. Antippen zum Anhalten.`);
      if (left <= 0) { el.remove(); timerDone(); return; }
      setTimeout(tick, 500);
    };
    tick();
  }
  function timerDone() {
    const f = F(), t = f.timer;
    f.timer = null; save();
    if (!t) return;
    tone("pass");
    core.closeModal();
    const el = document.createElement("div");
    el.id = "fcheck"; el.className = "modal";
    el.innerHTML = `<div class="card"><h1>Lernblock geschafft! ⏱️</h1><p><b>War ich bei der Sache?</b> Sei ehrlich, das hilft dir selbst.</p>
      <div class="fself"><button class="fs" data-v="2">😀<small>Ja, fast immer</small></button><button class="fs" data-v="1">🙂<small>Meistens</small></button><button class="fs" data-v="0">😕<small>Oft abgelenkt</small></button></div></div>`;
    document.body.appendChild(el);
    say("Lernblock geschafft! Warst du bei der Sache?");
    el.querySelectorAll(".fs").forEach((b) => (b.onclick = () => {
      const v = +b.dataset.v, d = today();
      d.blocks++; d.self.push(v);
      addXp(t.min * 5 + (v === 2 ? 10 : 5)); // ehrlich sein lohnt sich immer; dabeibleiben etwas mehr
      el.remove();
      const msg = v === 2 ? "Stark! Du warst richtig bei der Sache." : v === 1 ? "Gut! Beim nächsten Mal noch ein bisschen mehr." : "Danke für deine Ehrlichkeit! Tipp: Lege alles weg, was ablenkt.";
      toast(`${msg} +${t.min * 5 + (v === 2 ? 10 : 5)} Punkte`);
      // nach zwei Blöcken: Pause vorschlagen
      if (d.blocks % 2 === 0) setTimeout(() => core.startPause(null), 400);
    }));
  }

  /* ================= Atem-Pause ================= */
  let breathTok = 0;
  function drawBreath() {
    const ms = TEST.breathMs || 60000, half = 5000, tok = ++breathTok, end = Date.now() + ms;
    app.innerHTML = `<div class="results fbreath"><div class="card hero"><h1>Atem-Pause 🌬️</h1>
      <div class="fball ${calm() ? "still" : ""}" id="fball"><span id="fbtext">Einatmen …</span></div>
      <p class="muted">Atme durch die Nase ein, wenn der Kreis wächst, und langsam aus, wenn er kleiner wird.</p>
      <div class="row"><button class="btn ghost" data-act="f-breathstop">Fertig</button></div></div></div>`;
    let phase = -1;
    const tick = () => {
      if (tok !== breathTok || core.view !== "f-atem") return;
      const now = Date.now(), left = end - now;
      if (left <= 0) return breathDone(true);
      const p = Math.floor((ms - left) / half) % 2;
      if (p !== phase) {
        phase = p;
        const b = $("#fball"), t = $("#fbtext");
        if (b) b.classList.toggle("out", p === 1);
        if (t) t.textContent = p === 0 ? "Einatmen …" : "Ausatmen …";
      }
      setTimeout(tick, 200);
    };
    tick();
  }
  function breathDone(full) {
    breathTok++;
    if (full) { today().breath++; addXp(10); toast("🌬️ Schön ruhig geatmet! +10 Punkte"); }
    go("f-home");
  }

  /* ================= Startseite Fokus ================= */
  const CARD = [["2", "✅", "geschafft"], ["1", "🌓", "teilweise"], ["0", "⬜", "noch nicht"]];
  function home() {
    const f = F(), d = today(), wk = week();
    const goals = f.goals.filter((g) => g.trim());
    const cardRow = (g, i) => `<div class="fgoal"><span class="fgt">${esc(g)}</span><span class="fgb">${CARD.map(([v, ic, nm]) => `<button class="fcb" data-act="f-card" data-v="${i}:${v}" aria-pressed="${d.card[i] === +v}" aria-label="${esc(g)}: ${nm}">${ic}<small>${nm}</small></button>`).join("")}</span></div>`;
    const weekBars = wk.map((k) => {
      const x = f.days[k] || {}, c = (x.card || []).reduce((a, v) => a + (v === 2 ? 1 : v === 1 ? 0.5 : 0), 0), max = Math.max(1, goals.length);
      return `<div class="fwd ${k === dayKey() ? "now" : ""}"><div class="fwb"><i style="height:${Math.round((c / max) * 100)}%"></i></div><small>${wd(k)}</small>${x.warm ? "<b title='Aufwärmen'>🤸</b>" : ""}</div>`;
    }).join("");
    const wkCard = wk.reduce((a, k) => a + ((f.days[k] && f.days[k].card) || []).filter((v) => v === 2).length, 0);
    const selfAll = wk.flatMap((k) => (f.days[k] && f.days[k].self) || []);
    const good = selfAll.filter((v) => v >= 1).length;
    app.innerHTML = `${core.header({ title: "Fokus", ranks: RANKS, xp: f.xp, chips: `<div class="chips"><div class="chip" title="Übungstage diese Woche"><small>Diese Woche</small><b>📅 ${core.weekN()}/7</b></div></div>` })}
      <div class="home fhome">
        <section class="card fhero"><span class="fhico" aria-hidden="true">🎯</span><div><b>Heute: ${d.warm || 0} Min. bewegt · ${d.blocks || 0} ${d.blocks === 1 ? "Lernblock" : "Lernblöcke"}</b><span>Erst bewegen, dann lernen, dann Pause. So bleibt dein Kopf wach! 💪</span></div></section>
        <section class="card fcardw"><h2>🤸 Bewegen vor dem Lernen</h2>
          <p class="muted">Bewegung macht den Kopf wach. Mach einfach mit: Bild und Stimme sagen dir, was dran ist.</p>
          <div class="modes three">${[2, 5, 10].map((m) => `<button class="mode" data-act="f-warm" data-v="${m}"><span class="ico">${m === 2 ? "⚡" : m === 5 ? "🔥" : "🏆"}</span><b>${m} Minuten</b><span>${(m * 60) / MOVE_SEC} Bewegungen</span></button>`).join("")}</div>
          ${d.warm ? `<p class="done-msg"><b>Heute schon ${d.warm} Min. bewegt 💪</b></p>` : ""}
          <div class="modes two">
            <button class="mode" data-act="f-atem"><span class="ico">🌬️</span><b>Atem-Pause</b><span>1 Minute ruhig atmen.</span></button>
            <button class="mode" data-act="f-pause"><span class="ico">🐕</span><b>Bewegungspause</b><span>20 Sekunden, schnell zwischendurch.</span></button>
          </div></section>
        <div class="right">
          <section class="card"><h2>⏱️ Lernuhr</h2><p class="muted">Kurze Lernblöcke, dann Pause. Am Ende fragst du dich: War ich bei der Sache?</p>
            ${f.timer ? `<p class="done-msg"><b>Die Lernuhr läuft gerade.</b><span>Du siehst sie unten links.</span></p>` : `<div class="modes three">${[5, 8, 10].map((m) => `<button class="mode ${m === f.blockMin ? "pick" : ""}" data-act="f-timer" data-v="${m}"><span class="ico">⏱️</span><b>${m} Minuten</b></button>`).join("")}</div>`}
            ${selfAll.length ? `<p class="muted">Diese Woche: ${selfAll.length} Lernblöcke, davon ${good} mit 😀 oder 🙂.</p>` : ""}</section>
          <section class="card"><h2>📋 Meine Tageskarte</h2>
            ${goals.length ? `<p class="muted">Abends mit Mama oder Papa abhaken.</p>${f.goals.map((g, i) => (g.trim() ? cardRow(g, i) : "")).join("")}<div class="fweek" aria-label="Woche">${weekBars}</div><p class="muted">${wkCard ? `Diese Woche ${wkCard}-mal ✅ geschafft. Weiter so!` : "Jeder Haken bringt Punkte für dein Tier."}</p>` : `<p class="muted">Mama oder Papa können in der Eltern-Übersicht (Reiter „Fokus“) bis zu 3 Ziele eintragen.</p>`}</section>
        </div>
      </div>`;
  }

  /* ================= Eltern-Übersicht ================= */
  function parents() {
    const f = F(), wk = week();
    const sm = (a) => (a && a.length ? a.map((v) => ["😕", "🙂", "😀"][v]).join("") : "–");
    const rows = wk.map((k) => {
      const x = f.days[k] || {};
      const card = (x.card || []).map((v) => (v === 2 ? "✅" : v === 1 ? "🌓" : v === 0 ? "⬜" : "")).join("") || "–";
      return `<tr><td>${wd(k)} ${k.slice(8)}.${k.slice(5, 7)}.</td><td>${x.warm ? x.warm + " Min." : "–"}</td><td>${x.blocks || "–"}</td><td>${sm(x.self)}</td><td>${card}</td><td>${x.breath || "–"}</td></tr>`;
    }).join("");
    return `<section class="card"><h2>Tageskarte: Ziele</h2>
        <p class="muted">Bis zu 3 klare, kleine Ziele, die man jeden Abend gemeinsam abhaken kann. Gut sind Ziele, die Ihr Kind meistens schon schaffen kann. Abhaken geht auf der Seite „Fokus“; jeder Haken bringt Punkte, es gibt nie Abzug.</p>
        <div class="fgoalset">${[0, 1, 2].map((i) => `<label for="f-goal${i}">Ziel ${i + 1}</label><input type="text" id="f-goal${i}" value="${esc(f.goals[i] || "")}" maxlength="60" placeholder="${esc(GOAL_IDEAS[i])}">`).join("")}</div>
        <p class="muted">Ideen: ${GOAL_IDEAS.map(esc).join(" · ")}</p></section>
      <section class="card"><h2>Einstellungen</h2>
        <div class="setgrid"><label for="f-warmon">Vor der ersten Etappe des Tages „2 Minuten bewegen?“ vorschlagen</label><input type="checkbox" id="f-warmon" ${f.warmOn ? "checked" : ""}>
        <label for="f-block">Länge eines Lernblocks</label><select id="f-block">${[5, 8, 10].map((m) => `<option value="${m}" ${m === f.blockMin ? "selected" : ""}>${m} Minuten</option>`).join("")}</select></div></section>
      <section class="card"><h2>Die letzten 7 Tage</h2><div class="tblwrap"><table class="tbl"><thead><tr><th>Tag</th><th>Bewegt</th><th>Lernblöcke</th><th>Selbst-Check</th><th>Tageskarte</th><th>Atmen</th></tr></thead><tbody>${rows}</tbody></table></div></section>
      <section class="card finfo"><h2>Was hilft bei Konzentration wirklich?</h2>
        <ul>
          <li><b>Bewegung direkt vor oder zwischen dem Lernen</b> verbessert kurzfristig das Bremsen von Impulsen und das Umschalten. Deshalb das Aufwärmen.</li>
          <li><b>Klare Ziele mit täglicher Rückmeldung und Belohnung</b> (Tageskarte) haben die beste Forschungslage für Konzentration und Verhalten.</li>
          <li><b>Kurze Lernblöcke mit Selbst-Check</b> (sich selbst beobachten) und Pausen.</li>
          <li><b>Reine Konzentrations- oder Gedächtnisspiele</b> am Bildschirm machen im Spiel besser, aber nicht im Alltag. Deshalb sind sie hier nicht eingebaut.</li>
          <li><b>Atemübungen</b> haben einen kleinen Effekt, eher zum Runterkommen.</li>
          <li>Die App ergänzt die Behandlung (Elterntraining, Absprachen mit der Schule, gegebenenfalls Medikamente), ersetzt sie aber nicht. Bei Fragen: Kinderarzt oder Kinder- und Jugendpsychiater.</li>
        </ul>
        <p class="muted">Quellen: Westwood et al. 2023 (Molecular Psychiatry); Cortese et al. 2015; Kollins et al. 2020 (Lancet Digital Health); Meta-Analysen zu Bewegung und exekutiven Funktionen bei ADHS 2022 und 2023; Meta-Analyse Tageskarten 2017 (Journal of Attention Disorders); Moore et al. 2018 (Review of Education); Meta-Analyse Achtsamkeit 2022.</p></section>`;
  }
  function bindParents() {
    const f = F();
    [0, 1, 2].forEach((i) => {
      const el = $("#f-goal" + i);
      if (el) el.onchange = () => { const g = f.goals.slice(); while (g.length < 3) g.push(""); g[i] = el.value.trim().slice(0, 60); f.goals = g; save(); };
    });
    const w = $("#f-warmon"); if (w) w.onchange = () => { f.warmOn = w.checked; save(); };
    const bl = $("#f-block"); if (bl) bl.onchange = () => { f.blockMin = +bl.value; save(); };
  }

  /* ================= Aktionen ================= */
  function act(a, v) {
    switch (a) {
      case "f-warm": startWarm(+v || 2, null); break;
      case "f-warmskip": if (W) { W.tok = -1; nextMove(); } break;
      case "f-warmstop": if (W) { W.tok = -1; finishWarm(false); } break;
      case "f-after": { const n = pendingAfter; pendingAfter = null; if (n) n(); else go("home"); break; }
      case "f-timer": startTimer(+v || F().blockMin); break;
      case "f-atem": go("f-atem"); break;
      case "f-breathstop": breathDone(false); break;
      case "f-pause": core.startPause(null); break;
      case "f-card": {
        const [i, val] = String(v).split(":").map(Number), d = today(), before = d.card[i];
        d.card[i] = val;
        const pts = (x) => (x === 2 ? 20 : x === 1 ? 10 : 0);
        const gain = pts(val) - pts(before);
        if (gain > 0) { addXp(gain); toast(`${val === 2 ? "✅ Geschafft!" : "🌓 Teilweise, gut!"} +${gain} Punkte`); if (val === 2) { tone("ok"); core.petReact && core.petReact("hop"); } }
        else if (gain < 0) { F().xp = Math.max(0, F().xp + gain); save(); }
        else save();
        home();
        break;
      }
    }
  }

  // Lernuhr nach dem Neuladen weiterlaufen lassen
  setTimeout(() => { if (F().timer) runTimer(); }, 0);

  const badges = [
    { id: "f_warm1", icon: "🤸", name: "Aufgewärmt", desc: "Das erste Bewegungs-Aufwärmen", ok: () => Object.values(F().days).some((d) => d.warm > 0) },
    { id: "f_block5", icon: "⏱️", name: "Lernuhr-Profi", desc: "5 Lernblöcke mit Selbst-Check", ok: () => Object.values(F().days).reduce((a, d) => a + (d.blocks || 0), 0) >= 5 },
    { id: "f_card5", icon: "📋", name: "Ziele-Jäger", desc: "5-mal ein Ziel der Tageskarte geschafft", ok: () => Object.values(F().days).reduce((a, d) => a + (d.card || []).filter((x) => x === 2).length, 0) >= 5 },
  ];

  window.__DE_F = { F, get W() { return W; }, MOVES };

  return {
    id: "focus", prefix: "f-", name: "Fokus", icon: "🎯",
    home, act, badges, parents, bindParents,
    xp: () => (core.S.focus && core.S.focus.xp) || 0,
    render(view) { if (view === "f-warm") return drawWarm(); if (view === "f-atem") return drawBreath(); if (view === "f-home") return go("home"); go("home"); },
    activeOn: (k) => { const d = core.S.focus && core.S.focus.days && core.S.focus.days[k]; return !!(d && (d.warm || d.blocks || d.breath)); },
  };
});
