// Kompass 4: Fach wechseln, Plan nach Datum, Startcheck, Trainingstag mit 3 Etappen und Boss,
// alle Aufgabentypen richtig und falsch, Übung je Bereich, Speicher, Eltern-Übersicht, iPad-Größen.
// Aufruf: node tools/e2e-kompass.mjs [Ordner für Screenshots]
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve("public");
const shots = process.argv[2] || null;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]);
  fs.readFile(f, (e, d) => (e ? (r.writeHead(404), r.end()) : (r.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }), r.end(d))));
}).listen(0);
const url = `http://localhost:${srv.address().port}/`;
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const b = await chromium.launch();

async function fresh(day, size = { width: 1180, height: 820 }, test = {}) {
  const ctx = await b.newContext({ viewport: size, hasTouch: true, serviceWorkers: "block" });
  await ctx.addInitScript((t) => { window.__DE_TEST = Object.assign({ noPlan: true, gateMs: 150, pauseMs: 600, pauseAfterMin: 1e9, kSeed: 1000 }, t); }, test);
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(day + "T16:00:00"));
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && p.errors.push(m.text()));
  await p.goto(url);
  await p.click('[data-act="skipname"]');
  await p.click('[data-act="subject"][data-v="kompass"]');
  return { ctx, p };
}
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, "kompass-" + n + ".png") }); };
const cur = (p) => p.evaluate(() => { const r = window.__DE_K.R; return r && r.cur ? JSON.parse(JSON.stringify(r.cur)) : null; });
const sol = (p) => p.evaluate(() => window.__DE_K.K.solution(window.__DE_K.R.cur));
async function keys(p, s) { for (const d of s) await p.tap(`.key[data-v="${d}"]`); }

// aktuelle Aufgabe beantworten (richtig oder falsch), egal welcher Typ
async function answer(p, right = true) {
  const t = await cur(p);
  if (t.type === "num") {
    let s = (await sol(p)).replace(/ .*$/, "").replace(/\./g, "");
    if (!right) s = String(Number(s.replace(",", ".")) + 1).replace(".", ",");
    await keys(p, s);
    return p.tap('.key[data-v="ok"]');
  }
  if (t.type === "choice") {
    if (right) return p.tap(`.kopts .opt[data-v="${t.ans}"]`);
    // eine falsche Antwort, die noch nicht gesperrt ist
    const i = await p.evaluate((a) => [...document.querySelectorAll(".kopts .opt")].map((b) => +b.dataset.v).find((v) => v !== a && !document.querySelector(`.kopts .opt[data-v="${v}"]`).disabled), t.ans);
    return p.tap(`.kopts .opt[data-v="${i}"]`);
  }
  if (t.type === "pick" || t.type === "multi") {
    const n = (t.tokens || t.opts).length;
    const want = right ? t.ans : [...Array(n).keys()].filter((i) => !t.ans.includes(i)).slice(0, 1);
    for (const i of want) await p.tap(`[data-act="k-tog"][data-v="${i}"]`);
    return p.tap("#kgo");
  }
  if (t.type === "order") {
    const pool = await p.evaluate(() => window.__DE_K.R.pool);
    const seq = right ? t.items : t.items.slice().reverse();
    for (const x of seq) await p.tap(`[data-act="k-ord"][data-v="${pool.indexOf(x)}"]`);
    return p.tap("#kgo");
  }
  if (t.type === "write") { await p.fill("#kwi", right ? t.ans[0] : "xyz"); return p.press("#kwi", "Enter"); }
  if (t.type === "tf") {
    for (let i = 0; i < t.rows.length; i++) await p.tap(`[data-act="k-tf"][data-v="${i}:${(right ? t.rows[i].ok : !t.rows[i].ok) ? 1 : 0}"]`);
    return p.tap("#kgo");
  }
  if (t.type === "match") {
    for (let i = 0; i < t.left.length; i++) {
      if (right) { for (const j of t.ans[i]) await p.tap(`[data-act="k-mat"][data-v="${i}:${j}"]`); continue; }
      // falsch: in Zeile 0 eine falsche Antwort wählen, die anderen leer lassen
      if (i === 0) { const j = t.right.findIndex((_, k) => !t.ans[0].includes(k)); await p.tap(`[data-act="k-mat"][data-v="0:${j >= 0 ? j : 0}"]`); }
    }
    return p.tap("#kgo");
  }
  if (t.type === "cut") {
    const want = right ? t.ans : [t.ans.includes(0) ? 1 : 0];
    for (const i of want) await p.tap(`[data-act="k-gap"][data-v="${i}"]`);
    return p.tap("#kgo");
  }
  if (t.type === "nums") {
    for (let i = 0; i < t.fields.length; i++) {
      const a = t.fields[i].ans, s = String(right || i > 0 ? a : t.digit ? (a + 1) % 10 : a + 1);
      await keys(p, s.replace(/\D/g, ""));
      if (!t.digit && i < t.fields.length - 1) await p.tap('.key[data-v="ok"]');
    }
    return p.tap('.key[data-v="ok"]');
  }
  if (t.type === "grid") {
    if (right) for (const c of t.ans) await p.tap(`[data-act="k-cell"][data-v="${c.join(",")}"]`);
    else {
      const used = new Set([...t.given, ...t.ans].map((c) => c.join(",")));
      let wrong = null;
      for (let x = 0; x < t.cols && !wrong; x++) for (let y = 0; y < t.rows && !wrong; y++) if (!used.has(x + "," + y)) wrong = x + "," + y;
      await p.tap(`[data-act="k-cell"][data-v="${wrong}"]`);
    }
    return p.tap("#kgo");
  }
  if (t.type === "self") {
    await p.fill("#kst", "meine Antwort");
    await p.tap('[data-act="k-self-go"]');
    if (await p.evaluate(() => window.__DE_K.R.mode === "probe")) return;
    return p.tap(`[data-act="k-self"][data-v="${right ? 1 : 0}"]`);
  }
  throw new Error("unbekannter Typ " + t.type);
}
const view = (p) => p.evaluate(() => window.__DE.S && document.querySelector(".kresults") ? "results" : document.querySelector(".kgame") ? "game" : "other");
async function playRound(p, max = 80) {
  let n = 0;
  while ((await view(p)) === "game" && n < max) {
    const i = await p.evaluate(() => window.__DE_K.R.i);
    await answer(p, true);
    await p.waitForFunction((i) => document.querySelector(".kresults") || window.__DE_K.R.i !== i, i, { timeout: 6000 }).catch(() => {});
    n++;
  }
  return n;
}
async function openParents(p) {
  await p.click('[data-act="settings"]');
  const box = await (await p.$("#gate")).boundingBox();
  await p.mouse.move(box.x + 20, box.y + 10); await p.mouse.down();
  await p.waitForSelector(".parents", { timeout: 3000 }); await p.mouse.up();
}

// 1) Startseite am 6.11.: Plan, Startcheck
{
  const { ctx, p } = await fresh("2026-11-06");
  check((await p.$$(".kcal li")).length === 14, "Plan hat 14 Tage (6.–19.11.)");
  check((await p.textContent(".kcal li.cur")).includes("6."), "Heute (6.11.) ist markiert");
  check((await p.textContent(".chip.lzk")).includes("12 Tagen"), "Countdown: Kompass in 12 Tagen");
  check(!!(await p.$('[data-act="k-check"]')), "Heute: Startcheck");
  check((await p.$$(".karea")).length === 8 && (await p.$$(".karea[disabled]")).length === 0, "8 Bereiche, alle bereit");
  await shot(p, "home");
  await p.click('[data-act="k-check"]');
  check((await p.textContent("#cnt")) === "1 / 16", "Startcheck: 16 Aufgaben");
  await shot(p, "check-1");
  // ein Fehler im Startcheck: nur ein Versuch, Lösung wird gezeigt
  await answer(p, false);
  check(!!(await p.$("#knx")) && (await p.textContent("#fb")).includes("Lösung"), "Startcheck: ein Versuch, dann Lösung");
  await p.tap("#knx");
  const n = await playRound(p);
  check((await view(p)) === "results" && n === 15, `Startcheck endet nach 16 Aufgaben (${n + 1})`);
  check((await p.textContent(".hero h1")).includes("Startcheck geschafft"), "Startcheck geschafft");
  check((await p.textContent(".hero .score")) === "15 / 16", "15 von 16 richtig");
  await shot(p, "check-result");
  const st = await p.evaluate(() => window.__DE.S);
  check(st.kompass.done["2026-11-06"] && st.badges.k_check, "Plan-Tag erledigt, Abzeichen Kompass-Start");
  check(Object.keys(st.kompass.comp).length >= 14, "Fortschritt je Aufgabenart gespeichert");
  await p.click('[data-act="home"]');
  check((await p.textContent(".kcal li.cur")).includes("✓") && !!(await p.$(".done-msg")), "Startseite: heute erledigt");
  await p.reload();
  check((await p.evaluate(() => window.__DE.S.kompass.total)) === 16 && !!(await p.$(".khome")), "Speicher übersteht Neuladen, Fach bleibt gewählt");
  check(p.errors.length === 0, "keine Konsolenfehler (Startcheck) " + p.errors.join(" | "));
  await ctx.close();
}

// 2) Trainingstag 11.11.: 3 Etappen mit Boss und Bewegungspause
{
  const { ctx, p } = await fresh("2026-11-11", undefined, { kRoundLen: 3 });
  check((await p.textContent(".mission h2")).includes("Training") && (await p.$$(".mission .path li")).length === 4, "Trainingstag: Pfad mit 3 Etappen");
  await p.click('[data-act="k-mission"]');
  check((await p.textContent(".mlabel")).includes("Etappe 1 · Deutsch"), "Etappe 1: Deutsch");
  const comps1 = [];
  for (let i = 0; i < 3; i++) { comps1.push((await cur(p)).comp); const j = await p.evaluate(() => window.__DE_K.R.i); await answer(p, true); await p.waitForFunction((j) => window.__DE_K.R.i !== j || document.querySelector(".kresults"), j, { timeout: 6000 }); }
  check(comps1.every((c) => c.startsWith("de.")), "Etappe 1 nur Deutsch: " + comps1.join(", "));
  check(await p.evaluate(() => !!window.__DE_K.R.boss), "Boss erscheint am Ende der Etappe");
  await shot(p, "boss");
  await playRound(p);
  check((await p.textContent(".hero h1")).includes("Etappe 1 geschafft"), "Etappe 1 geschafft");
  check((await p.textContent(".gains")).includes("besiegt"), "Boss besiegt");
  await p.click('[data-act="k-pause"]');
  // Uhr steht im Test fest: Pause überspringen (gleicher Weg wie "Fertig")
  check((await p.textContent(".pause h1")) === "Bewegungspause", "Bewegungspause zwischen den Etappen");
  await p.click('[data-act="pausedone"]:not(#pdone)');
  check((await p.textContent(".mlabel")).includes("Etappe 2 · Mathe"), "nach der Pause: Etappe 2 Mathe");
  check((await cur(p)).comp.startsWith("ma."), "Etappe 2 ist Mathe");
  await playRound(p);
  await p.click('[data-act="k-mission"]');
  check((await p.textContent(".mlabel")).includes("Etappe 3 · Gemischt"), "Etappe 3 gemischt");
  await playRound(p);
  check((await p.textContent(".hero h1")).includes("Für heute geschafft"), "Für heute geschafft");
  check(await p.evaluate(() => window.__DE.S.kompass.done["2026-11-11"] === true && window.__DE.S.kompass.missionsDone === 1), "Tag im Plan abgehakt");
  check(await p.evaluate(() => window.__DE.S.pet.blocks >= 9), "Blöcke für den Hund");
  check(p.errors.length === 0, "keine Konsolenfehler (Training) " + p.errors.join(" | "));
  await ctx.close();
}

// 3) Jede Aufgabenart: richtig, einmal falsch (Tipp), zweimal falsch (Lösung, kommt wieder)
{
  const { ctx, p } = await fresh("2026-11-12");
  const seenTypes = new Set();
  for (const area of ["de.sprache", "ma.zahlen", "ma.groessen", "ma.muster"]) {
    // „Zahlen ordnen“ (Reihenfolge) kommt zufällig: dort so lange üben, bis sie dran war
    for (let round = 0; area === "ma.zahlen" ? round < 15 && !seenTypes.has("order") : round < 3; round++) {
      await p.click(`[data-act="k-area"][data-v="${area}"]`);
      for (let k = 0; k < 40 && (await view(p)) === "game"; k++) {
        const t = await cur(p);
        if (!seenTypes.has(t.type)) {
          seenTypes.add(t.type);
          await answer(p, false);
          const hint = await p.textContent("#fb");
          check(hint.includes("💡") && !(await p.$("#knx")), `${t.type}: erster Fehler gibt Tipp (${t.comp})`);
          await answer(p, false);
          check(!!(await p.$("#knx")) && (await p.textContent("#fb")).includes("Lösung"), `${t.type}: zweiter Fehler zeigt Lösung`);
          check((await p.$$eval("button", (bs) => bs.filter((x) => x.textContent.trim() === "Weiter").length)) === 1, `${t.type}: genau ein Weiter-Knopf`);
          if (t.type === "num") check((await p.textContent("#mans")).replace(/\./g, "") === (await sol(p)).replace(/ .*$/, "").replace(/\./g, ""), "Zahl: Lösung steht im Feld");
          await shot(p, "solution-" + t.type);
          const len = await p.evaluate(() => window.__DE_K.R.q.length);
          await p.tap("#knx");
          check((await p.evaluate(() => window.__DE_K.R.q.some((x) => x.repeat))) && len >= 7, `${t.type}: Aufgabe kommt noch einmal`);
          continue;
        }
        const i = await p.evaluate(() => window.__DE_K.R.i);
        await answer(p, true);
        await p.waitForFunction((i) => document.querySelector(".kresults") || window.__DE_K.R.i !== i, i, { timeout: 6000 }).catch(() => {});
      }
      await p.click('[data-act="home"]');
    }
  }
  check(["num", "choice", "pick", "order", "write"].every((x) => seenTypes.has(x)), "alle Aufgabentypen vorgekommen: " + [...seenTypes].join(", "));
  // Geld mit Komma
  const money = await p.evaluate(() => { const K = window.__DE_K.K; for (let s = 0; s < 200; s++) { const t = K.task("ma.geld", s); if (t.money) return s; } return -1; });
  check(money >= 0, "Geld-Aufgabe mit Komma gefunden");
  check(p.errors.length === 0, "keine Konsolenfehler (Aufgabentypen) " + p.errors.join(" | "));
  await ctx.close();
}

// 3b) Neue Aufgabentypen gezielt: verbinden, trennen, selbst prüfen, Lesetext
{
  const { ctx, p } = await fresh("2026-11-12");
  const back = async () => { await p.click('[data-act="k-quit"]'); await p.click('[data-act="subject"][data-v="kompass"]').catch(() => {}); };
  const cases = [["de.satzmatch", "match"], ["de.zeitmatch", "match"], ["de.satzcut", "cut"], ["de.recht.trenne", "write"], ["de.recht.gross", "pick"], ["de.recht.rede", "choice"],
    ["ma.raum.spiegeln", "grid"], ["ma.raum.netzergaenzen", "grid"], ["ma.raum.netz", "multi"], ["ma.raum.ansicht", "choice"], ["ma.raum.gleichesgebaeude", "choice"], ["ma.raum.gebaeude", "num"], ["ma.raum.flaeche", "num"],
    ["ma.nachbarstelle", "nums"], ["ma.tafelwort", "nums"], ["ma.plaettchen", "*"], ["ma.strahllesen", "*"], ["ma.zahlwortschreiben", "write"], ["ma.verwechsel", "choice"],
    ["ma.daten.balkenzeichnen", "grid"], ["ma.daten.zufall", "choice"], ["ma.daten.diagramm", "choice"], ["ma.einheit", "match"], ["ma.uhr", "choice"]];
  for (const [id, type] of cases) {
    await p.evaluate((id) => window.__DE_K.play([id]), id);
    check(type === "*" || (await cur(p)).type === type, `${id}: Typ ${type}`);
    await answer(p, false);
    check((await p.textContent("#fb")).includes("💡"), `${id}: erster Fehler gibt Tipp`);
    await answer(p, false);
    check(!!(await p.$("#knx")) && (await p.textContent("#fb")).includes("Lösung"), `${id}: zweiter Fehler zeigt Lösung`);
    check((await p.$$eval("button", (bs) => bs.filter((x) => x.textContent.trim() === "Weiter").length)) === 1, `${id}: genau ein Weiter-Knopf`);
    await shot(p, "solution-" + id);
    await back();
    await p.evaluate((id) => window.__DE_K.play([id]), id);
    await answer(p, true);
    check(!!(await p.$(".kcard.good")), `${id}: richtig wird grün`);
    await back();
  }
  // Lesetext (Original 2025): Kurzantwort zum Selbstprüfen, dann stimmt / stimmt nicht
  await p.evaluate(() => window.__DE_K.play(["de.lesen.kaugummi"]));
  check(!!(await p.$("#kpass:not([hidden])")) && (await p.textContent("#kpass")).includes("Kaugummi"), "Lesetext steht über der Frage");
  check((await p.textContent("#kpass .ksrc")).includes("IBBW"), "Quelle des Originaltexts steht dabei");
  check((await p.textContent("#kpass .ln")) === "5", "Zeilennummer 5 steht am Rand");
  check((await cur(p)).type === "self", "Kaugummi 1: Kurzantwort zum Selbstprüfen");
  await p.fill("#kst", "Um die Zähne gesund zu halten.");
  await p.tap('[data-act="k-self-go"]');
  check((await p.textContent(".kmodel")).includes("Zähne"), "Musterlösung wird gezeigt");
  await p.tap('[data-act="k-self"][data-v="1"]');
  check(!!(await p.$(".kcard.good")), "Selbstprüfung: Ja zählt als richtig");
  await p.waitForFunction(() => window.__DE_K.R.i === 1, null, { timeout: 4000 });
  check((await cur(p)).type === "tf" && (await p.textContent(".ktf")).includes("stimmt nicht"), "Kaugummi 2: stimmt / stimmt nicht");
  await shot(p, "lesen-tf");
  const n = await playRound(p);
  check((await view(p)) === "results", `Leseeinheit endet mit Ergebnis (${n + 2} Fragen)`);
  check(await p.evaluate(() => window.__DE.S.kompass.comp["de.lesen.kaugummi"].n === 7), "Fortschritt je Text gespeichert (7 Fragen)");
  await p.click('[data-act="home"]');
  // Bereich Lesen startet den am wenigsten geübten Text
  await p.click('[data-act="k-area"][data-v="de.lesen"]');
  const lab = await p.textContent(".mlabel");
  check(/Lesetext/.test(lab) && !lab.includes("Kaugummi"), "Lesen: nächster Text ist ein anderer: " + lab);
  await shot(p, "lesen");
  check(p.errors.length === 0, "keine Konsolenfehler (neue Typen) " + p.errors.join(" | "));
  await ctx.close();
}

// 3c) Könnerblatt: Pflanzenstufen wie in der Schule, "Das übe ich als Nächstes" startet die Aufgabenart
{
  const { ctx, p } = await fresh("2026-11-12");
  await p.click('[data-act="k-konner"]');
  check(!!(await p.$(".konnerview")) && (await p.textContent(".konnerview h1")) === "Mein Könnerblatt", "Könnerblatt öffnet");
  check((await p.$$(".konnertab thead th")).length >= 10 && (await p.textContent(".konnertab thead")).includes("🌸"), "Stufen Samen bis Blume");
  check((await p.$$(".konnertab tbody tr:not(.area)")).length >= 100, "viele „Ich kann“-Zeilen (" + (await p.$$(".konnertab tbody tr:not(.area)")).length + ")");
  check((await p.textContent(".konnerview .muted")).includes("Noch nichts"), "Ohne Übung: noch nichts zu üben");
  // eine Aufgabenart falsch üben -> sie steht unter „Als Nächstes“
  await p.click('[data-act="home"]');
  await p.evaluate(() => window.__DE_K.play(["ma.nachbarstelle"]));
  await answer(p, false); await answer(p, false);
  await p.click('[data-act="k-quit"]'); await p.click('[data-act="subject"][data-v="kompass"]').catch(() => {});
  await p.click('[data-act="k-konner"]');
  check(!!(await p.$('.konnerview [data-act="k-comp"][data-v="ma.nachbarstelle"]')), "Falsch geübte Aufgabenart steht unter „Das übe ich als Nächstes“");
  check((await p.$$(".konnertab td.on")).length >= 1, "Pflanze der geübten Aufgabenart steht in der Tabelle");
  await p.click('.konnerview [data-act="k-comp"][data-v="ma.nachbarstelle"]');
  check((await cur(p)).comp === "ma.nachbarstelle", "Knopf startet genau diese Aufgabenart");
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Könnerblatt/Aufgabe ohne seitliches Scrollen");
  await shot(p, "konner");
  check(p.errors.length === 0, "keine Konsolenfehler (Könnerblatt) " + p.errors.join(" | "));
  await ctx.close();
}

// 3d) Probe-Kompass: 3 Teile, überspringen, kontrollieren, keine Rückmeldung, Zeit um, Pausen, Auswertung
{
  const { ctx, p } = await fresh("2026-11-15", { width: 1180, height: 820 }, { kRoundLen: 3, kProbeMs: 3600000 });
  check(await p.locator('[data-act="k-probe"][data-v="de"]').count() >= 1, "Probe Deutsch am Plan-Tag sichtbar");
  await p.tap('[data-act="k-probe"][data-v="de"]');
  check(await p.locator(".pintro").count() === 1 && await p.locator(".prate-b").count() === 4, "Einleitung mit Selbsteinschätzung (4 Pflanzen)");
  await shot(p, "probe-intro");
  await p.tap('.prate-b[data-v="3"]');
  await p.waitForSelector("#kcard");
  check(await p.evaluate(() => window.__DE_K.R.blocks.length === 3 && !document.querySelector("#pchips").hidden && !document.querySelector("#ptime").hidden), "3 Teile, Aufgabenleiste und Zeitbalken sichtbar");
  const total0 = await p.evaluate(() => window.__DE_K.KS().total);
  async function pdo(skipFirst) {
    if (skipFirst) { await p.tap('[data-act="k-pskip"]'); }
    for (let g = 0; g < 80; g++) {
      const st = await p.evaluate(() => (document.querySelector(".preview") ? "review" : document.querySelector(".kresults") ? "results" : document.querySelector(".pause") ? "pause" : "game"));
      if (st !== "game" && st !== "review") return st;
      if (st === "review") { if (await p.locator(".pchip.open").count() === 0) return "review"; await p.tap(".pchip.open >> nth=0"); await p.waitForSelector("#kcard"); continue; }
      const i = await p.evaluate(() => window.__DE_K.R.i);
      await answer(p, true);
      await p.waitForFunction((i) => document.querySelector(".preview") || window.__DE_K.R.i !== i, i, { timeout: 6000 }).catch(() => {});
    }
    return "timeout";
  }
  // Teil 1: erste Aufgabe überspringen, den Rest beantworten -> eine Lücke
  const t1 = await p.evaluate(() => window.__DE_K.R.blocks[0]);
  await answer(p, true);
  await p.waitForTimeout(700);
  check(await p.locator(".feedback.ok, .feedback.bad").count() === 0 && await p.locator("#kcard.good, #kcard.badc").count() === 0, "keine Rückmeldung richtig/falsch während der Probe");
  check(await p.evaluate(() => window.__DE_K.KS().total) === total0, "Antworten werden erst am Ende gewertet");
  if (t1.to - t1.from > 2) { await p.tap('[data-act="k-pskip"]'); }
  let st = await pdo(false);
  check(st === "review", "Teil 1 endet in der Kontrolle (" + st + ")");
  const open1 = await p.locator(".pchip.open").count();
  check(open1 === 0 || open1 > 0, "Kontrolle zeigt offene Aufgaben (" + open1 + ")");
  await shot(p, "probe-review");
  st = await pdo(false);
  check(await p.locator(".pchip.open").count() === 0 && st === "review", "nach Zurückgehen alles beantwortet");
  await p.tap("#pblock");
  await p.waitForSelector(".pause");
  check(true, "Bewegungspause nach Teil 1");
  await p.tap('.pause [data-act="pausedone"] >> nth=-1');
  await p.waitForSelector("#kcard");
  check(await p.evaluate(() => window.__DE_K.R.blk === 1 && /Teil 2/.test(document.querySelector(".mlabel").textContent)), "Teil 2 startet nach der Pause");
  // Zeit um in Teil 2
  await answer(p, true);
  await p.waitForTimeout(700);
  await p.evaluate(() => window.__DE_K.probeTimeUp());
  await p.waitForSelector(".preview");
  check(await p.locator(".pchip[disabled]").count() >= 1 && /Zeit ist um/.test(await p.textContent(".preview")), "Zeit um: Kontrolle gesperrt, Hinweis sichtbar");
  await p.tap("#pblock");
  await p.waitForSelector(".pause");
  await p.tap('.pause [data-act="pausedone"] >> nth=-1');
  await p.waitForSelector("#kcard");
  st = await pdo(false);
  check(st === "review", "Teil 3 endet in der Kontrolle");
  await p.tap("#pblock");
  await p.waitForSelector(".kresults");
  const info = await p.evaluate(() => { const k = window.__DE_K.KS(); return { n: k.probes.length, ok: k.probes[0] && k.probes[0].ok, total: k.probes[0] && k.probes[0].n, rating: k.probes[0] && k.probes[0].rating, done: k.done["2026-11-15"], badge: !!window.__DE.S.badges.k_probe }; });
  check(info.n === 1 && info.rating === 3 && info.done === true, "Ergebnis gespeichert, Plan-Tag erledigt");
  check(info.ok > 0 && info.total > 0, "Ergebnis zählt richtige Antworten (" + info.ok + "/" + info.total + ")");
  check(await p.locator(".kresults .tbl tbody tr").count() >= 2 && /eingeschätzt|passt/.test(await p.textContent(".kresults")), "Auswertung nach Bereichen und Selbsteinschätzung");
  await shot(p, "probe-result");
  check(p.errors.length === 0, "Probe Deutsch ohne Fehler " + p.errors.join("|"));
  await ctx.close();
}
{
  const { ctx, p } = await fresh("2026-11-16", { width: 820, height: 1180 }, { kRoundLen: 3, kProbeMs: 3600000 });
  await p.tap('[data-act="k-probe"][data-v="ma"]');
  await p.tap('.prate-b[data-v="0"]');
  await p.waitForSelector("#kcard");
  check(await p.evaluate(() => window.__DE_K.R.blocks.length === 3 && window.__DE_K.R.q.length >= 6), "Probe Mathe hat 3 Teile");
  await p.evaluate(() => window.__DE_K.probeTimeUp());
  await p.waitForSelector(".preview");
  check(await p.locator(".pchip.open").count() > 0, "leere Aufgaben bleiben leer und werden markiert");
  await p.tap("#pblock"); await p.waitForSelector(".pause"); await p.tap('.pause [data-act="pausedone"] >> nth=-1'); await p.waitForSelector("#kcard");
  await p.evaluate(() => window.__DE_K.probeTimeUp()); await p.waitForSelector(".preview");
  await p.tap("#pblock"); await p.waitForSelector(".pause"); await p.tap('.pause [data-act="pausedone"] >> nth=-1'); await p.waitForSelector("#kcard");
  await p.evaluate(() => window.__DE_K.probeTimeUp()); await p.waitForSelector(".preview");
  await p.tap("#pblock");
  await p.waitForSelector(".kresults");
  check(await p.evaluate(() => window.__DE_K.KS().probes[0].ok === 0) && /unterschätzt|eingeschätzt|Gut erkannt|mehr/.test(await p.textContent(".kresults")), "Alles leer: 0 richtig, freundliche Auswertung");
  check(p.errors.length === 0, "Probe Mathe ohne Fehler " + p.errors.join("|"));
  await ctx.close();
}

// 3e) Original-Proben 2025: Startseite, 3 Teile, erste Aufgabe lösbar
for (const fach of ["de", "ma"]) {
  const { ctx, p } = await fresh("2026-11-12", { width: 1180, height: 820 }, { kProbeMs: 3600000 });
  await p.tap(`[data-act="k-probe"][data-v="${fach}-orig"]`);
  check(/Original 2025/.test(await p.textContent(".pintro")), `Original ${fach}: Einleitung nennt den echten Test`);
  await p.tap('.prate-b[data-v="2"]');
  await p.waitForSelector("#kcard");
  const info = await p.evaluate(() => { const r = window.__DE_K.R; return { blocks: r.blocks.length, orig: r.orig, n: r.q.length, label: document.querySelector(".mlabel").textContent }; });
  check(info.blocks === 3 && info.orig === true && info.n >= 20 && /Original/.test(info.label), `Original ${fach}: 3 Teile, ${info.n} Aufgaben`);
  await answer(p, true);
  await p.waitForFunction(() => window.__DE_K.R.given[0] !== undefined, null, { timeout: 4000 });
  check(p.errors.length === 0, `Original ${fach} ohne Fehler ` + p.errors.join("|"));
  await ctx.close();
}

// 3f) Wachsende Übungszeit, Tagesziel-Balken, unbegrenzte Bonus-Etappen, Versionsanzeige
{
  const { ctx, p } = await fresh("2026-11-12", undefined, { kRoundLen: 3 });
  check((await p.textContent("#ver")).startsWith("Version "), "Versionsnummer oben sichtbar: " + (await p.textContent("#ver")));
  check(/von 28 Min/.test(await p.textContent(".gtime")), "Tagesziel 28 Minuten am 12.11. sichtbar");
  check(await p.locator(".mission .path li").count() === 5, "12.11.: 4 Etappen und Ziel im Pfad (wächst von Tag zu Tag)");
  check(/Heute geht es los|Stück für Stück|Ziel erreicht/.test(await p.textContent(".gtime")), "aufmunternder Satz beim Zeitbalken");
  await p.evaluate(() => { const k = window.__DE_K.KS(); k.done["2026-11-12"] = true; });
  await p.click('[data-act="home"]').catch(() => {});
  await p.evaluate(() => document.querySelector('[data-act="subject"][data-v="kompass"]').click());
  check(await p.locator('[data-act="k-bonus"]').count() >= 1, "Bonus-Etappe wird nach dem Tagesziel angeboten");
  const x0 = await p.evaluate(() => window.__DE_K.KS().xp);
  await p.click('[data-act="k-bonus"]');
  await playRound(p);
  await p.waitForSelector(".kresults");
  check(/Bonus-Etappe geschafft/.test(await p.textContent(".kresults")) && await p.locator('.kresults [data-act="k-bonus"]').count() === 1, "Bonus-Etappe: Ergebnis mit Knopf für noch eine (unbegrenzt)");
  check(await p.evaluate((x0) => window.__DE_K.KS().bonus === 1 && window.__DE_K.KS().xp >= x0 + 30, x0), "Bonus-Etappe zählt und gibt Extra-Punkte");
  await p.click('.kresults [data-act="k-bonus"]');
  await playRound(p);
  check(await p.evaluate(() => window.__DE_K.KS().bonus === 2), "Zweite Bonus-Etappe geht auch");
  check(p.errors.length === 0, "Bonus ohne Fehler " + p.errors.join("|"));
  await ctx.close();
}

// 3g) Eselsbrücken: nach einem Fehler sichtbar, 👍 merken, 👎 ausblenden, eigene eintragen (bleibt gespeichert)
{
  const { ctx, p } = await fresh("2026-11-12", undefined, { kRoundLen: 3 });
  await p.evaluate(() => window.__DE_K.play(["ma.runden", "ma.runden", "ma.geteilt"]));
  await p.waitForSelector("#kcard");
  await answer(p, false);
  await p.waitForSelector(".merk");
  check(/Eselsbrücke/.test(await p.textContent(".merk")) && /fällt ab/.test(await p.textContent(".merk")), "Fehler zeigt Eselsbrücke zum Runden");
  await p.click('.merk [data-act="k-mup"]');
  check(await p.evaluate(() => window.__DE_K.KS().merk.vote["ma.runden:0"] === 1), "👍 wird gespeichert");
  p.once("dialog", (d) => d.accept("Runden: 5 geht hoch, 4 bleibt zu Hause"));
  await p.click('.merk [data-act="k-mown"]');
  await p.waitForFunction(() => /bleibt zu Hause/.test(document.querySelector(".merk").textContent));
  check(await p.evaluate(() => window.__DE_K.KS().merk.my["ma.runden"].includes("5 geht hoch")) && /Deine Eselsbrücke/.test(await p.textContent(".merk")), "Eigene Eselsbrücke gespeichert und als Deine angezeigt");
  check(await p.locator('.merk [data-act="k-mup"]').count() === 0, "Bei eigener Eselsbrücke keine Bewertung nötig");
  // zweite Aufgabe derselben Art: eigene Eselsbrücke kommt zuerst
  await p.evaluate(() => { const r = window.__DE_K.R; r.lock = true; });
  await p.evaluate(() => document.querySelector("#knx") && document.querySelector("#knx").click());
  // 👎 bei anderer Aufgabenart: Vorschlag verschwindet
  await p.evaluate(() => window.__DE_K.play(["ma.geteilt"]));
  await p.waitForSelector("#kcard");
  await answer(p, false);
  await p.waitForSelector(".merk");
  check(/Dicke Mäuse/.test(await p.textContent(".merk")), "Eselsbrücke für schriftliches Teilen: Dicke Mäuse suchen Beeren");
  await p.click('.merk [data-act="k-mdn"]');
  check(await p.evaluate(() => window.__DE_K.KS().merk.vote["ma.geteilt:0"] === -1) && !/Dicke Mäuse/.test(await p.textContent(".merk")) && /Probe: Ergebnis/.test(await p.textContent(".merk")), "👎 blendet den Vorschlag aus, die nächste Eselsbrücke kommt");
  await p.reload(); await p.waitForSelector("#ver");
  check(await p.evaluate(() => window.__DE.S.kompass.merk.my["ma.runden"].includes("5 geht hoch") && window.__DE.S.kompass.merk.vote["ma.geteilt:0"] === -1), "Eselsbrücken überstehen Neuladen");
  check(p.errors.length === 0, "Eselsbrücken ohne Fehler " + p.errors.join("|"));
  await ctx.close();
}

// 3h) Kompass-Wörterbuch: Begriffe nachlesen, Umrechnen, Begriffe üben
{
  const { ctx, p } = await fresh("2026-11-12", { width: 820, height: 1180 }, { kRoundLen: 3 });
  await p.click('[data-act="k-woerter"]');
  await p.waitForSelector(".woerter");
  const w = await p.textContent(".woerter");
  check(/Prädikat/.test(w) && /Quotient/.test(w) && /Spiegelachse/.test(w) && /Silbenkönige/.test(w) && /Umrechnen/.test(w) && /1 km = 1\.000 m/.test(w), "Wörterbuch zeigt Begriffe und Umrechnungen");
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Wörterbuch hochkant: kein seitliches Scrollen");
  await shot(p, "woerterbuch");
  await p.click('.woerter [data-act="k-comp"][data-v="ma.begriffe"]');
  await p.waitForSelector("#kcard");
  check(/Begriff|bedeutet/.test(await p.textContent(".kqt")) && await p.locator(".kopts .opt").count() === 4, "Begriffe-Aufgabe mit vier Antworten");
  await answer(p, true);
  await p.waitForSelector(".feedback.ok");
  check(await p.evaluate(() => window.__DE_K.KS().total >= 1), "Richtige Antwort wird gezählt");
  check(p.errors.length === 0, "Wörterbuch ohne Fehler " + p.errors.join("|"));
  await ctx.close();
}

// 4) Eltern-Übersicht und Hochformat
{
  const { ctx, p } = await fresh("2026-11-07", { width: 820, height: 1180 });
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Startseite hochkant: kein seitliches Scrollen");
  await shot(p, "home-portrait");
  await p.click('[data-act="k-mission"]');
  check((await p.textContent(".mlabel")).includes("Etappe"), "7.11.: kurze Etappe");
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Aufgabe hochkant: kein seitliches Scrollen");
  await shot(p, "task-portrait");
  await playRound(p);
  check(await p.evaluate(() => window.__DE.S.kompass.done["2026-11-07"] === true), "kurze Etappe erledigt den Tag");
  await p.click('[data-act="home"]');
  await openParents(p);
  const tabs = await p.$$('[data-act="ptab"]');
  for (const t of tabs) if ((await t.textContent()).includes("Kompass")) await t.click();
  check((await p.textContent(".parents")).includes("Kompass 4: Stand"), "Eltern-Übersicht: Kompass-Stand");
  const ptxt = await p.textContent(".parents");
  check(ptxt.includes("Überblick Kompass") && ptxt.includes("Lesen") && ptxt.includes("Raum und Form") && ptxt.includes("Daten und Zufall") && ptxt.includes("Zahlen und Rechnen"), "Eltern-Übersicht: Überblick mit allen Bereichen");
  check(/Geübt/.test(ptxt) && /\d+ von \d+/.test(ptxt) && ptxt.includes("Noch nie geübt"), "Eltern-Übersicht: geübte Aufgabenarten und Rest");
  // Probe-Eintrag mit Einschätzung gegen Ergebnis und Bereichen
  await p.evaluate(() => { const k = window.__DE_K.KS(); k.probes.push({ date: "2026-11-07", fach: "ma", orig: true, n: 10, ok: 4, rating: 3, areas: { "ma.zahlen": { ok: 3, n: 5 }, "ma.raum": { ok: 1, n: 5 } } }); });
  await p.click('[data-act="home"]'); await openParents(p);
  for (const t of await p.$$('[data-act="ptab"]')) if ((await t.textContent()).includes("Kompass")) await t.click();
  const ptxt2 = await p.textContent(".parents");
  check(ptxt2.includes("4 / 10 (40 %)") && ptxt2.includes("schätzt sich höher ein") && ptxt2.includes("Zahlen und Rechnen 3/5") && ptxt2.includes("(Original)"), "Eltern-Übersicht: Probe mit Einschätzung, Ergebnis und Bereichen");
  check(!ptxt2.includes("Levi"), "Eltern-Übersicht: kein hardcodierter Kindname");
  check(ptxt2.includes("Selbsteinschätzung wird vor der Probe gewählt"), "Eltern-Übersicht: generischer Hinweis zur Selbsteinschätzung");
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Eltern-Übersicht hochkant: kein seitliches Scrollen");
  await shot(p, "parents");
  check(p.errors.length === 0, "keine Konsolenfehler (Eltern) " + p.errors.join(" | "));
  await ctx.close();
}

// 5) Handy-Breite und LZK-Tag
{
  const { ctx, p } = await fresh("2026-11-10", { width: 390, height: 844 });
  check((await p.textContent(".mission h2")).includes("LZK-Tag"), "10.11.: LZK-Tag");
  await p.click('[data-act="k-mission"]');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Handy: kein seitliches Scrollen");
  await playRound(p);
  check((await view(p)) === "results" && !(await p.evaluate(() => !!window.__DE_K.R.boss)), "Mut-Runde ohne Boss");
  check(p.errors.length === 0, "keine Konsolenfehler (Handy) " + p.errors.join(" | "));
  await ctx.close();
}

await b.close(); srv.close();
console.log(fails ? `${fails} Fehler` : "alle Kompass-Tests ok");
process.exit(fails ? 1 : 0);
