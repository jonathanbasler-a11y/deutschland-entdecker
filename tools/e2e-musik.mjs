// Browser-Test „Musik“: Reiter ganz vorne, alter Spielstand bleibt unverändert, Übersichtstabelle, jede Übungsart
// spielen (auch Klatschen: Tipps im Takt, zu wenige Tipps, mit Händen), Tagesmission, Probe-Arbeit, Eltern-Reiter mit
// Datum und Sicherung, kaputter Musik-Spielstand wird repariert, iPad und Handy ohne seitliches Scrollen.
// Aufruf: node tools/e2e-musik.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve("public");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]);
  fs.readFile(f, (e, d) => (e ? (r.writeHead(404), r.end()) : (r.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }), r.end(d))));
}).listen(0);
const url = `http://localhost:${srv.address().port}/`;
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const b = await chromium.launch();
const KEY = "deutschland-entdecker-v1";
// alter Spielstand mit Reli-Fortschritt: darf durch Musik nicht verändert werden
const RELI = { xp: 640, date: "2026-12-16", song: { title: "Lied", lines: [] }, stats: { "c:moench": { n: 4, ok: 3, last: 1 }, "w:d:3": { n: 2, ok: 2, last: 1 } }, probes: [{ date: "2026-12-11", n: 16, ok: 12 }], rounds: 9, total: 60, missionsDone: 2, days: { "2026-12-11": 20 } };
const OLD = { name: "Max", askedName: true, xp: 420, gift2: true, days: {}, mins: {}, badges: { start: "2026-11-01" }, kompass: { xp: 77, total: 12 }, focus: { xp: 30 }, math: { xp: 55 }, reli: RELI, pet: { name: "Saphir", kind: "hase", blocks: 39, decor: ["stern"] } };

const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: "block", acceptDownloads: true });
// alle Ton-Objekte merken, um auf dem iPad typische Ton-Unterbrechungen nachzustellen
await ctx.addInitScript(() => { const A = window.AudioContext; window.__acs = []; window.AudioContext = class extends A { constructor(...x) { super(...x); window.__acs.push(this); } get state() { const st = super.state; return this.__int && st === "suspended" ? "interrupted" : st; } }; });
await ctx.addInitScript(([k, old]) => {
  window.__DE_TEST = { noPlan: true, gateMs: 150, pauseMs: 300, pauseAfterMin: 1e9, mSeed: 5, mRoundLen: 4 };
  if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(k, JSON.stringify(old)); }
}, [KEY, OLD]);
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
p.on("dialog", (d) => d.accept().catch(() => {}));
const MS = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S.musik || null)));
const cur = () => p.evaluate(() => { const r = window.__DE_MU.R; return r && !r.done && r.cur ? JSON.parse(JSON.stringify(Object.assign({ i: r.i, len: r.q.length, mode: r.mode, lock: r.lock, attempt: r.attempt }, r.cur))) : null; });
const wide = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const toMusik = async () => { if (!(await p.$('[data-act="subject"][data-v="musik"]'))) await p.click('[data-act="home"]'); await p.click('[data-act="subject"][data-v="musik"]'); await p.waitForSelector(".muhome"); };

// im Takt tippen: die Tipps genau zu den erwarteten Zeiten eintragen (Zeit im Test nicht zuverlässig), dann auswerten
async function tapInTime(t, miss) {
  await p.click('[data-act="mu-tapgo"]');
  await p.waitForFunction(() => window.__DE_MU.R.tapStage === 1);
  check(!(await p.isDisabled("#mpad")), "Trommel ist während des Klatschens frei");
  await p.evaluate((miss) => {
    const r = window.__DE_MU.R, M = window.__DE_MU.M, run = r.tapRun;
    const on = M.onsets(r.cur.play).map((x) => run.start + x * run.q + 25);
    r.taps = miss ? on.slice(1) : on;
    window.__DE_MU.evalNow();
  }, !!miss);
}
// Lückenblatt ausfüllen: Feld antippen, Wort aus dem Wortkasten wählen (oder schreiben); right=false trägt Falsches ein
async function fillTable(right, wrongN = 1) {
  const t = await p.evaluate(() => { const c = window.__DE_MU.R.cur; return { blanks: c.blanks, ans: c.ans, opts: c.opts, write: c.write, accept: c.accept }; });
  let w = right ? 0 : wrongN;
  for (const k of t.blanks) {
    const col = k.split(":")[1];
    if (t.write) { await p.fill(`.mlin[data-k="${k}"]`, w-- > 0 ? "falsch" : t.accept[k][0]); continue; }
    await p.click(`.mlc[data-v="${k}"]`);
    const want = t.ans[k], j = w-- > 0 ? t.opts[col].findIndex((o) => o !== want) : t.opts[col].indexOf(want);
    await p.click(`.mlo[data-v="${j}"]`);
  }
  await p.click("#kgo");
}
async function solve() {
  const t = await cur();
  if (!t) return false;
  const i0 = t.i;
  if (t.type === "choice") await p.click(`.kopts .opt[data-v="${t.ans}"]`);
  else if (t.type === "write") { await p.fill("#kwi", t.accept[0]); await p.click("#kws"); }
  else if (t.type === "tf") { for (let i = 0; i < t.rows.length; i++) await p.click(`[data-act="mu-tf"][data-v="${i}:${t.rows[i].v ? 1 : 0}"]`); await p.click("#kgo"); }
  else if (t.type === "match") { for (let i = 0; i < t.left.length; i++) await p.click(`[data-act="mu-mat"][data-v="${i}:${t.ans[i][0]}"]`); await p.click("#kgo"); }
  else if (t.type === "tap") await tapInTime(t);
  else if (t.type === "table") await fillTable(true);
  await p.waitForFunction((i) => { const r = window.__DE_MU.R; return !r || r.done || r.i > i; }, i0, { timeout: 6000 });
  return true;
}
async function playAll() { for (let k = 0; k < 40 && (await cur()); k++) await solve(); await p.waitForSelector(".kresults"); }
async function openParents() {
  if (!(await p.$('[data-act="settings"]'))) await p.click('[data-act="home"]');
  await p.click('[data-act="settings"]');
  const box = await (await p.waitForSelector("#gate")).boundingBox();
  await p.mouse.move(box.x + 20, box.y + 10); await p.mouse.down();
  await p.waitForSelector(".parents", { timeout: 3000 }); await p.mouse.up();
}

await p.goto(url);
await p.waitForSelector(".top");

// 1) Reiter ganz vorne, Startseite, alter Spielstand unverändert
check((await p.$$eval(".subj", (x) => x.map((y) => y.dataset.v))).join(",") === "musik,reli,focus,kompass,math,de", "Fach-Reiter: Musik zuerst, dann Reli, Fokus, Kompass, Kopfrechnen, Deutschland");
await toMusik();
let txt = await p.textContent(".muhome");
check(txt.includes("Rhythmus-Zug") && txt.includes("Klatschen") && txt.includes("Hördiktat") && txt.includes("Probe-Arbeit"), "Startseite: Rhythmus-Zug, Klatschen, Hördiktat, Probe-Arbeit");
check(/Musikarbeit in|Musikarbeit!/.test(await p.textContent(".top")) || (await MS()).date < (await p.evaluate(() => new Date().toLocaleDateString("sv"))), "Countdown zur Musikarbeit (oder Arbeit schon vorbei)");
const s0 = await p.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S)));
check(JSON.stringify(s0.reli.stats) === JSON.stringify(RELI.stats) && s0.reli.xp === 640 && s0.reli.probes.length === 1 && s0.pet.name === "Saphir" && s0.kompass.xp === 77, "Reli-Fortschritt, Tier und andere Fächer bleiben unverändert");
check((await wide()) <= 0, "iPad quer: kein seitliches Scrollen");

// 2) Übersichtstabelle mit Anhören
await p.click('.right [data-act="mu-tabelle"]');
await p.waitForSelector(".mtab");
txt = await p.textContent(".mtab");
check(["ta", "titi", "ta-o", "ta-o-a-o", "sa", "sa-o", "ti", "tigi", "si"].every((x) => txt.includes(x)) && (await p.$$(".mtable tbody tr")).length === 9, "Tabelle: 9 Zeichen mit Rhythmussprache");
check(txt.includes("alle Plätze belegt"), "Merksatz: Im Zug müssen immer alle Plätze belegt sein");
await p.click('[data-act="mu-hear"][data-v="h"]');
await p.click('[data-act="home"]');
await p.waitForSelector(".muhome");
await p.click('[data-act="mu-demo"]');
await p.waitForSelector("#mdemo .ev.on", { timeout: 3000 });
check(true, "Anhören: Noten leuchten im Takt mit");

// 3) jede Übungsart einmal ganz spielen
for (const mode of ["kennen", "zug", "sprechen", "hoeren"]) {
  await toMusik();
  await p.click(`[data-act="mu-play"][data-v="${mode}"]`);
  await p.waitForSelector(".mugame");
  const t = await cur();
  check(!!t && t.area === (mode === "sprechen" && t.key.startsWith("m:hd") ? "hoeren" : mode), `${mode}: Aufgabe ${t && t.key}`);
  if (t.type === "choice" && t.svgs) check((await p.$$(".msvgopts .opt svg")).length === t.svgs.length, `${mode}: Antworten als Noten gezeichnet`);
  await playAll();
  check((await p.textContent(".kresults .score")).includes("/"), `${mode}: Runde fertig`);
}
let ms = await MS();
check(ms.rounds === 4 && ms.xp > 0 && Object.keys(ms.stats).length >= 8 && ms.total >= 12, `Stand gespeichert: ${ms.rounds} Runden, ${ms.xp} Punkte`);

// 4) zweiter Versuch und Lösung bei Auswahl
await toMusik();
await p.click('[data-act="mu-play"][data-v="zug"]');
await p.waitForSelector(".mugame");
let t = await cur();
if (t.type === "choice") {
  const bad = (t.ans + 1) % t.opts.length;
  await p.click(`.kopts .opt[data-v="${bad}"]`);
  check((await p.textContent("#fb")).includes("Nicht ganz") && (await p.isDisabled(`.kopts .opt[data-v="${bad}"]`)), "Falsch: Tipp, falsche Antwort gesperrt");
  const bad2 = [0, 1, 2, 3].find((i) => i !== t.ans && i !== bad && i < t.opts.length);
  if (bad2 != null) { await p.click(`.kopts .opt[data-v="${bad2}"]`); check((await p.textContent("#fb")).includes("Lösung"), "Zweimal falsch: Lösung und Weiter"); await p.click("#knx"); }
}
await p.click('[data-act="mu-quit"]');

// 5) Klatschen: im Takt, zu wenig, mit Händen
await toMusik();
await p.click('[data-act="mu-play"][data-v="klatschen"]');
await p.waitForSelector(".mugame");
t = await cur();
check(t.type === "tap" && (await p.isDisabled("#mpad")) && !!(await p.$('[data-act="mu-listen"]')), "Klatschen: erst anhören, Trommel noch zu");
check((await p.textContent("#kq")).includes(t.explain.replace("Sprich dabei mit: ", "").split("  ")[0]), "Klatschen: Silben stehen unter den Noten");
await tapInTime(t, true);
await p.waitForFunction(() => window.__DE_MU.R.attempt === 1);
check((await p.textContent("#fb")).includes("Fast") && (await p.$$(".mdots i.miss")).length === 1, "Ein Schlag fehlt: freundlicher Hinweis, roter Punkt");
await tapInTime(t);
await p.waitForFunction((i) => window.__DE_MU.R.i > i || window.__DE_MU.R.done, t.i);
check(true, "Im Takt getippt: richtig");
t = await cur();
if (t) {
  await p.click('[data-act="mu-hands"]');
  check((await p.textContent("#kans")).includes("Klatsch den Rhythmus"), "Mit Händen klatschen: Silben zum Mitsprechen");
  await p.click('[data-act="mu-selfok"]');
  await p.waitForFunction((i) => window.__DE_MU.R.i > i || window.__DE_MU.R.done, t.i);
}
t = await cur();
if (t && t.type === "tap") {
  // echt getippt: 0,3 s zu spät (Ton-Verzögerung) und 20 % langsamer; die App merkt selbst, wann Levi fertig ist
  await p.click('[data-act="mu-tapgo"]');
  await p.waitForFunction(() => window.__DE_MU.R.tapStage === 1);
  const plan = await p.evaluate(() => { const r = window.__DE_MU.R, run = r.tapRun; return window.__DE_MU.M.onsets(r.cur.play).map((x) => run.start + 300 + x * run.q * 1.2); });
  for (const at of plan) {
    const wait = await p.evaluate((at) => at - performance.now(), at);
    if (wait > 0) await p.waitForTimeout(wait);
    await p.tap("#mpad");
  }
  await p.waitForFunction((i) => window.__DE_MU.R.i > i || window.__DE_MU.R.done, t.i, { timeout: 8000 });
  check(true, "Trommel: echt getippt, etwas spät und langsamer = richtig, Auswertung kommt von selbst");
}
await playAll();
ms = await MS();
check(ms.claps >= 3 && Object.keys(ms.stats).some((k) => k.startsWith("m:kl:")), `Klatschen gezählt (${ms.claps})`);

// 5b) Lückenblatt: Felder antippen, Wortkasten, Fehler rot, dann richtig
await p.click('[data-act="home"]');
await p.click('[data-act="mu-play"][data-v="luecke"]');
await p.waitForSelector(".mugame");
t = await cur();
check(t.type === "table" && (await p.$$(".mlt tbody tr")).length >= 4 && !!(await p.$(".mlt th")), "Lückenblatt: Tabelle mit Spalten wie auf dem Blatt");
if (!(await p.evaluate(() => window.__DE_MU.R.cur.write))) {
  check(await p.isDisabled("#kgo"), "Lückenblatt: Prüfen erst, wenn alles ausgefüllt ist");
  await fillTable(false, 1);
  await p.waitForFunction(() => window.__DE_MU.R.attempt === 1);
  check((await p.$$(".mlc.bad")).length === 1 && (await p.textContent("#fb")).includes("Fast"), "Lückenblatt: ein falsches Feld wird rot markiert");
  const k = await p.evaluate(() => window.__DE_MU.R.lbad[0]);
  const j = await p.evaluate((k) => { const c = window.__DE_MU.R.cur; return c.opts[k.split(":")[1]].indexOf(c.ans[k]); }, k);
  await p.click(`.mlo[data-v="${j}"]`);
  await p.click("#kgo");
  await p.waitForFunction((i) => window.__DE_MU.R.i > i || window.__DE_MU.R.done, t.i);
  check(true, "Lückenblatt: verbessert = richtig");
}
await playAll();
ms = await MS();
check(Object.keys(ms.stats).some((k) => k.startsWith("m:lt:")), "Lückenblatt: Lernstand gezählt");

// 6) Profi-Klatschen
await p.click('[data-act="home"]');
await p.click('[data-act="mu-play"][data-v="profi"]');
await p.waitForSelector(".mugame");
t = await cur();
check(t.type === "tap" && t.key.startsWith("m:pk:"), "Profi-Klatschen: " + t.key);
await playAll();

// 6b) iPad: Ton unterbrochen (z. B. nach Bildschirm-Dimmen oder Abspielen ohne Tippen) – „Noch einmal hören“ muss ihn wieder anwerfen
await toMusik();
await p.click('[data-act="mu-play"][data-v="hoeren"]');
await p.waitForSelector('.mugame [data-act="mu-listen"]');
await p.waitForTimeout(700);
await p.evaluate(() => Promise.all(window.__acs.map((a) => { a.__int = true; return a.suspend(); })));
check(await p.evaluate(() => window.__acs.length > 0 && window.__acs.every((a) => a.state === "interrupted")), "Ton künstlich unterbrochen (wie iOS: „interrupted“)");
await p.tap('[data-act="mu-listen"]');
await p.waitForFunction(() => window.__acs.some((a) => a.state === "running"), null, { timeout: 3000 }).catch(() => {});
check(await p.evaluate(() => window.__acs.some((a) => a.state === "running")), "„Noch einmal hören“ wirft unterbrochenen Ton wieder an");
await p.click('[data-act="mu-quit"]');

// 7) Tagesmission: 5 Etappen, dann Probe-Arbeit
await toMusik();
for (let step = 0; step < 5; step++) {
  await p.click(step === 0 ? '[data-act="mu-mission"]' : '.kresults [data-act="mu-mission"]');
  await p.waitForSelector(".mugame");
  await playAll();
}
ms = await MS();
check(ms.missionsDone === 1 && ms.mission.step === 5, "Tagesmission mit 5 Etappen (mit Lückenblatt) geschafft");
check(!!(await p.$('.kresults [data-act="mu-probe"]')), "danach: Probe-Arbeit angeboten");
await p.click('.kresults [data-act="mu-probe"]');
await p.waitForSelector(".mugame");
t = await cur();
check(t.mode === "probe", "Probe-Arbeit läuft");

await playAll();
txt = await p.textContent(".kresults");
check(txt.includes("Probe-Arbeit geschafft") && /Note|ungefähr eine/.test(txt), "Probe-Arbeit: Ergebnis mit Note zur Orientierung");
ms = await MS();
check(ms.probes.length === 1 && ms.probes[0].n >= 4, `Probe gespeichert (${ms.probes[0] && ms.probes[0].n} Aufgaben)`);

// 8) Eltern-Übersicht: Musik-Reiter zuerst, Datum, Sicherung
await openParents();
check((await p.$$eval(".ptabs .segbtn", (x) => x.map((y) => y.dataset.v))).join(",").startsWith("musik,reli"), "Eltern-Reiter: Musik zuerst");
if (!(await p.$("#mu-date"))) await p.click('.ptabs [data-v="musik"]');
await p.waitForSelector("#mu-date");
await p.fill("#mu-date", "2026-12-15");
await p.dispatchEvent("#mu-date", "change");
check((await MS()).date === "2026-12-15", "Datum der Musikarbeit änderbar");
check(!!(await p.$('.parents [data-act="backup"]')) && (await p.textContent(".parents")).includes("Mal geklatscht"), "Musik-Reiter: Stand und Sicherung");
const dl = p.waitForEvent("download");
await p.click('.parents [data-act="backup"]');
const file = await (await dl).path();
const bk = JSON.parse(fs.readFileSync(file, "utf8"));
const data = bk.data || bk.state || bk;
check(JSON.stringify(data).includes('"musik"') && JSON.stringify(data).includes("m:kl:"), "Sicherung enthält den Musik-Stand");

// 9) Handy hochkant
await p.setViewportSize({ width: 375, height: 740 });
await p.goto(url);
await toMusik();
check((await wide()) <= 0, "Handy: Startseite ohne seitliches Scrollen");
await p.click('.right [data-act="mu-tabelle"]');
check((await wide()) <= 0, "Handy: Tabelle ohne seitliches Scrollen");
for (const mode of ["zug", "sprechen", "klatschen"]) {
  await toMusik();
  await p.click(`[data-act="mu-play"][data-v="${mode}"]`);
  await p.waitForSelector(".mugame");
  check((await wide()) <= 0, `Handy: ${mode} ohne seitliches Scrollen`);
  await p.click('[data-act="mu-quit"]');
}

// 10) kaputter Musik-Spielstand wird repariert, nichts anderes geht verloren
const ctx2 = await b.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: "block" });
await ctx2.addInitScript(([k, old]) => { window.__DE_TEST = { noPlan: true }; localStorage.setItem(k, JSON.stringify(old)); }, [KEY, Object.assign({}, OLD, { subject: "musik", musik: { xp: "viel", stats: { "m:kn:q": null, "m:ks:h": { n: 2, ok: 1 } }, probes: [null, { n: 3, ok: 2 }], recent: "x", mission: null, date: "Montag" } })]);
const p2 = await ctx2.newPage();
const e2 = [];
p2.on("pageerror", (e) => e2.push(String(e)));
await p2.goto(url);
await p2.waitForSelector(".muhome");
const s2 = await p2.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S)));
check(s2.musik.xp === 0 && s2.musik.date === "2026-12-14" && !s2.musik.stats["m:kn:q"] && s2.musik.stats["m:ks:h"].ok === 1 && s2.musik.probes.length === 1, "kaputter Musik-Stand repariert, gute Teile bleiben");
check(s2.reli.xp === 640 && JSON.stringify(s2.reli.stats) === JSON.stringify(RELI.stats), "Reli bleibt dabei unverändert");
check(e2.length === 0, "keine Fehler beim reparierten Stand " + e2.join(" | "));
await ctx2.close();

check(errors.length === 0, "keine Fehler in der Konsole " + errors.slice(0, 3).join(" | "));
await b.close(); srv.close();
console.log(fails ? `${fails} FEHLER` : "Musik-Test ok");
process.exit(fails ? 1 : 0);
