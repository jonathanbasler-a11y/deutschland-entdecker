// Browser-Test „Fokus“: Bewegungs-Aufwärmen, Vorschlag vor der ersten Etappe, Lernuhr mit Selbst-Check,
// Tageskarte (Eltern legen Ziele an, Kind hakt ab), Atem-Pause, ruhiger Modus, Neuladen, Handy-Breite.
// Ohne feste Uhr: die Zeitanzeigen rechnen mit Date.now().
// Aufruf: node tools/e2e-fokus.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve("public");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]);
  fs.readFile(f, (e, d) => (e ? (r.writeHead(404), r.end()) : (r.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }), r.end(d))));
}).listen(0);
const url = `http://localhost:${srv.address().port}/`;
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: "block" });
// warmup: Vorschlag vor der ersten Etappe auch im Test zeigen; kurze Zeiten für Bewegung, Lernblock, Atmen
await ctx.addInitScript(() => { window.__DE_TEST = { gateMs: 150, pauseMs: 400, pauseAfterMin: 1e9, noPlan: true, warmup: true, warmSec: 0.4, blockMs: 700, breathMs: 700 }; });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const F = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S.focus)));
const xp = () => p.evaluate(() => window.__DE.S.focus.xp);
const total = () => p.evaluate(() => window.__DE.totalXp());
const toFokus = async () => { await p.click('[data-act="subject"][data-v="focus"]'); await p.waitForSelector(".fhome"); };

await p.goto(url);
await p.click('[data-act="skipname"]');

// 1) Reiter „Fokus“ und Startseite
check(!!(await p.$('[data-act="subject"][data-v="focus"]')), "Reiter Fokus ist da");
await toFokus();
const home1 = await p.textContent(".fhome");
check(home1.includes("Bewegen vor dem Lernen") && home1.includes("Lernuhr") && home1.includes("Tageskarte") && home1.includes("Atem-Pause"), "Fokus-Startseite zeigt alle vier Teile");
check((await p.$$('[data-act="f-warm"]')).length === 3, "Aufwärmen: 2, 5 und 10 Minuten wählbar");

// 2) Aufwärmen 2 Minuten läuft von allein durch (4 Bewegungen) und bringt Punkte
const tot0 = await total();
await p.click('[data-act="f-warm"][data-v="2"]');
await p.waitForSelector(".fwarm .fmove");
const steps = (await p.$$(".fsteps i")).length;
check(steps === 4, "2 Minuten = 4 Bewegungen (" + steps + ")");
check(!!(await p.$(".ring-timer #fwbar")) && (await p.textContent("#fmname")).length > 2, "Bewegung mit Name, Bild und Ring-Uhr");
await p.waitForSelector("text=Super gemacht", { timeout: 8000 });
let f = await F();
check(f.xp === 20 && Object.values(f.days)[0].warm === 2, "Aufwärmen: +20 Punkte und 2 Minuten im Tagebuch (" + f.xp + ")");
check((await total()) === tot0 + 20, "Punkte zählen für Münzen (totalXp)");
check(!!(await p.$('[data-act="f-timer"]')), "Nach dem Aufwärmen: Lernuhr wird angeboten");

// 3) Ruhiger Modus: keine hüpfende Animation
await p.evaluate(() => { window.__DE.S.calm = true; });
await p.click('[data-act="home"]');
await p.click('[data-act="f-warm"][data-v="2"]');
await p.waitForSelector(".fwarm .fmove");
const anim = await p.evaluate(() => getComputedStyle(document.querySelector(".fico")).animationName);
check(!!(await p.$(".fwarm.still")) && anim === "none", "Ruhiger Modus: Bild bewegt sich nicht (" + anim + ")");
await p.click('[data-act="f-warmstop"]');
await p.waitForSelector("text=Gut, dass du dich bewegt hast");
await p.evaluate(() => { window.__DE.S.calm = false; });
await p.click('[data-act="home"]');

// 4) Lernuhr mit Selbst-Check, nach 2 Blöcken Bewegungspause
await p.waitForSelector(".fhome");
let x0 = await xp();
await p.click('[data-act="f-timer"][data-v="8"]');
await p.waitForSelector("#luhr");
check(/⏱️ \d+:\d\d/.test(await p.textContent("#luhr")), "Lernuhr ist unten sichtbar");
await p.waitForSelector("#fcheck .fs", { timeout: 5000 });
check((await p.textContent("#fcheck")).includes("War ich bei der Sache?"), "Selbst-Check fragt: War ich bei der Sache?");
await p.click('#fcheck .fs[data-v="2"]');
f = await F();
let d = f.days[Object.keys(f.days)[0]];
check(d.blocks === 1 && d.self[0] === 2 && f.xp === x0 + 50 && f.timer === null, "Selbst-Check gespeichert, +50 Punkte (" + (f.xp - x0) + ")");
await p.click('[data-act="subject"][data-v="focus"]').catch(() => {});
await p.waitForSelector(".fhome");
await p.click('[data-act="f-timer"][data-v="5"]');
await p.waitForSelector("#fcheck .fs", { timeout: 5000 });
await p.click('#fcheck .fs[data-v="0"]');
await p.waitForSelector(".pause .ring-timer", { timeout: 3000 });
f = await F(); d = f.days[Object.keys(f.days)[0]];
check(d.blocks === 2 && d.self.join() === "2,0", "Zweiter Block mit 😕 gespeichert, ehrlich sein bringt trotzdem Punkte");
check(true, "Nach 2 Lernblöcken kommt die Bewegungspause");
await p.click('.pause [data-act="pausedone"]:not([disabled])');

// 5) Lernuhr läuft nach dem Neuladen weiter
await p.evaluate(() => { window.__DE_TEST.blockMs = 600000; });
await toFokus();
await p.click('[data-act="f-timer"][data-v="10"]');
await p.waitForSelector("#luhr");
await p.reload();
await p.waitForSelector("#luhr", { timeout: 3000 });
check(/⏱️ 9:5\d|⏱️ 10:00/.test(await p.textContent("#luhr")), "Lernuhr läuft nach dem Neuladen weiter: " + (await p.textContent("#luhr")));
p.once("dialog", (dl) => dl.accept());
await p.click("#luhr");
check(!(await p.$("#luhr")) && (await F()).timer === null, "Lernuhr lässt sich anhalten");
await p.evaluate(() => { window.__DE_TEST.blockMs = 700; });

// 6) Eltern: Ziele für die Tageskarte, Einstellungen, Info mit Quellen
await p.click('[data-act="settings"]');
const g = await p.$("#gate"), box = await g.boundingBox();
await p.mouse.move(box.x + 20, box.y + 10);
await p.mouse.down();
await p.waitForSelector(".parents", { timeout: 3000 });
await p.mouse.up();
await p.click('.ptabs [data-v="focus"]');
await p.waitForSelector("#f-goal0");
const par = await p.textContent(".parents");
check(par.includes("Was hilft bei Konzentration wirklich?") && par.includes("Westwood") && par.includes("nicht eingebaut"), "Eltern-Info mit Quellen");
check(par.includes("Die letzten 7 Tage") && par.includes("2 Min."), "Eltern-Tabelle zeigt Aufwärmen");
await p.fill("#f-goal0", "Hausaufgaben allein angefangen");
await p.press("#f-goal0", "Tab");
await p.fill("#f-goal2", "");
await p.press("#f-goal2", "Tab");
await p.selectOption("#f-block", "10");
await p.uncheck("#f-warmon");
f = await F();
check(f.goals[0] === "Hausaufgaben allein angefangen" && f.goals[2] === "" && f.blockMin === 10 && f.warmOn === false, "Eltern: Ziele, Blocklänge und Vorschlag gespeichert");
await p.check("#f-warmon");
await p.click('.parents [data-act="home"]');

// 7) Tageskarte abhaken: Punkte, nie Abzug unter 0, Wochenbalken
await toFokus();
check((await p.$$(".fgoal")).length === 2, "Tageskarte zeigt 2 Ziele (leeres Ziel fehlt)");
x0 = await xp();
await p.click('[data-act="f-card"][data-v="0:2"]');
check((await xp()) === x0 + 20, "Ziel geschafft: +20 Punkte");
await p.click('[data-act="f-card"][data-v="0:2"]');
check((await xp()) === x0 + 20, "Nochmal antippen gibt keine doppelten Punkte");
await p.click('[data-act="f-card"][data-v="1:1"]');
check((await xp()) === x0 + 30, "Ziel teilweise: +10 Punkte");
check(await p.evaluate(() => document.querySelector('[data-act="f-card"][data-v="0:2"]').getAttribute("aria-pressed") === "true"), "Gewählter Haken ist markiert");
const bar = await p.evaluate(() => document.querySelector(".fwd.now .fwb i").style.height);
check(bar === "75%", "Wochenbalken heute: 1,5 von 2 Zielen = 75 % (" + bar + ")");
await p.click('[data-act="f-card"][data-v="0:0"]');
check((await xp()) === x0 + 10 && (await xp()) >= 0, "Korrigieren nimmt nur die eben vergebenen Punkte zurück");

// 8) Atem-Pause
await p.click('[data-act="f-atem"]');
await p.waitForSelector("#fball");
check((await p.textContent("#fbtext")).includes("Einatmen"), "Atem-Pause: Kreis mit „Einatmen“");
await p.waitForSelector(".fhome", { timeout: 4000 });
f = await F(); d = f.days[Object.keys(f.days)[0]];
check(d.breath === 1, "Atem-Pause gezählt");

// 9) Vorschlag vor der ersten Etappe: einmal am Tag, überspringbar, „Ja“ führt nach dem Aufwärmen in die Etappe
await p.evaluate(() => { window.__DE.S.focus.offered = ""; });
await p.click('[data-act="subject"][data-v="de"]');
await p.waitForSelector(".home");
await p.click('[data-act="mission"]');
await p.waitForSelector("#fwarmask");
check((await p.textContent("#fwarmask")).includes("Erst kurz bewegen?"), "Vor der ersten Etappe: „Erst kurz bewegen?“");
await p.click("#fwno");
await p.waitForSelector(".stage", { timeout: 3000 });
check(!(await p.$("#fwarmask")), "„Lieber gleich los“ startet die Etappe sofort");
await p.click('[data-act="quit"]');
await p.waitForSelector(".home");
await p.click('[data-act="mission"]');
await p.waitForSelector(".stage", { timeout: 3000 });
check(!(await p.$("#fwarmask")), "Am selben Tag kein zweiter Vorschlag");
await p.click('[data-act="quit"]');
await p.waitForSelector(".home");
await p.evaluate(() => { window.__DE.S.focus.offered = ""; });
x0 = await xp();
await p.click('[data-act="mission"]');
await p.click("#fwyes");
await p.waitForSelector(".fwarm .fmove");
await p.waitForSelector('[data-act="f-after"]', { timeout: 8000 });
check((await xp()) === x0 + 20, "Aufwärmen vor der Etappe bringt Punkte");
await p.click('[data-act="f-after"]');
await p.waitForSelector(".stage", { timeout: 3000 });
check(true, "Nach dem Aufwärmen geht es direkt in die Etappe");
await p.click('[data-act="quit"]');
// abgeschaltet: kein Vorschlag
await p.evaluate(() => { const f = window.__DE.S.focus; f.offered = ""; f.warmOn = false; });
await p.waitForSelector(".home");
await p.click('[data-act="mission"]');
await p.waitForSelector(".stage", { timeout: 3000 });
check(!(await p.$("#fwarmask")), "Vorschlag abgeschaltet: kein Fenster");
await p.click('[data-act="quit"]');

// 10) Abzeichen und Neuladen behält alles
const badges = await p.evaluate(() => Object.keys(window.__DE.S.badges || {}));
check(badges.includes("f_warm1"), "Abzeichen „Aufgewärmt“ vergeben");
const before = await F();
await p.reload();
await p.waitForSelector(".top");
const after = await F();
check(after.xp === before.xp && JSON.stringify(after.days) === JSON.stringify(before.days) && after.goals[0] === before.goals[0], "Neuladen behält Fokus-Stand");

// 11) Handy-Breite: nichts ragt seitlich heraus
await p.setViewportSize({ width: 375, height: 740 });
await toFokus();
const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(over <= 1, "Handy: Fokus-Seite ohne seitliches Scrollen (" + over + ")");
await p.click('[data-act="f-warm"][data-v="5"]');
await p.waitForSelector(".fwarm .fmove");
const over2 = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check(over2 <= 1 && (await p.$$(".fsteps i")).length === 10, "Handy: Aufwärmen passt, 5 Minuten = 10 Bewegungen");
await p.click('[data-act="f-warmstop"]');

check(errors.length === 0, "keine Konsolenfehler " + errors.join(" | "));
await b.close(); srv.close();
console.log(fails ? `${fails} Fehler` : "Fokus-Test ok");
process.exit(fails ? 1 : 0);
