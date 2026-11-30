// Browser-Test „Lernen lernen“: Ziel-Fenster, Einschätzung am Ende der Etappe, Wiederholen in Abständen,
// Wochenanzeige statt Serie, Eltern-Tabelle, alter und kaputter Spielstand.
// Aufruf: node tools/e2e-lernen.mjs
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
// bewusst ohne noPlan: hier soll das Ziel-Fenster erscheinen
await ctx.addInitScript(() => { window.__DE_TEST = { gateMs: 150, pauseMs: 600, pauseAfterMin: 1e9 }; });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const S = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S)));
// Wechselt den Tag und lädt neu, ohne dass das Neuladen den Spielstand überschreibt
const toDay = async (iso) => {
  await p.evaluate(() => { window.__DE.save(); window.__DE.skipSave = true; });
  await p.clock.setFixedTime(new Date(iso));
  await p.reload();
  await p.waitForSelector(".chips");
};
// Beantwortet die aktuelle Frage der Mission richtig (Etappe 1: Namen wählen)
async function answerRight() {
  if (await p.$(".flagbox")) { for (const c of ["Schwarz", "Rot", "Gold"]) await p.click(`.fchip[data-n="${c}"]`); return; }
  const sol = await p.evaluate(() => { const it = window.__DE.R.cur.it; return it.g ? it.g.options[it.g.correct] : it.name; });
  await p.click(`.opt:text-is("${sol}")`);
}
async function playRound(max = 40) {
  let n = 0;
  while (!(await p.$(".results")) && n < max) {
    const before = await p.textContent("#cnt");
    await answerRight();
    n++;
    await p.waitForFunction((x) => document.querySelector(".results") || (document.querySelector("#cnt") && document.querySelector("#cnt").textContent !== x), before, { timeout: 5000 }).catch(() => {});
  }
}

await p.clock.setFixedTime(new Date("2026-11-12T10:00:00")); // Donnerstag
await p.goto(url);
await p.click('[data-act="skipname"]');

// 1) Wochenanzeige statt Serie
let chips = await p.textContent(".chips");
check(chips.includes("Diese Woche") && /📅 0\/7/.test(chips) && !chips.includes("Serie") && !chips.includes("🔥"), "Startseite: „Diese Woche 0/7“ statt Serie: " + chips.replace(/\s+/g, " "));

// 2) Ziel-Fenster vor der ersten Etappe des Tages
await p.click('[data-act="mission"]');
await p.waitForSelector("#plan .card");
check((await p.$$("#plan .face")).length === 3 && (await p.$$("#plan .gchip")).length === 3, "Ziel-Fenster: 3 Gesichter, 3 Ziele");
await p.click('#plan [data-p="conf"][data-v="2"]');
await p.click('#plan [data-p="goal"][data-v="langsam"]');
await p.click('#plan [data-p="go"]');
await p.waitForSelector("#cnt");
check(!(await p.$("#plan")), "Ziel-Fenster ist weg, die Etappe läuft");
let s = await S();
check(s.plan.conf === 2 && s.plan.goal === "langsam" && s.plan.day === "2026-11-12", "Plan gespeichert: " + JSON.stringify(s.plan));

// 3) Prüfen: Einschätzung gegen Ergebnis
await playRound();
await p.waitForSelector(".results");
const cal = (await p.textContent(".calib")) || "";
check(cal.includes("Ergebnis: 100 %") && cal.includes("geht so"), "Einschätzung gegen Ergebnis: " + cal.replace(/\s+/g, " ").slice(0, 90));
check(((await p.textContent(".results")) || "").includes("Dein Ziel war: Langsam und genau lesen"), "Ziel steht im Ergebnis");
check(!!(await p.$(".reflect .gchip")) && !!(await p.$(".tip")), "Hilfe fürs nächste Mal und Lern-Tipp");
await p.click('.reflect [data-act="helpnext"][data-v="pruefen"]');
s = await S();
check(s.next === "pruefen", "Wahl „Mehr nachprüfen“ gespeichert");
check(s.meta.length === 1 && s.meta[0].conf === 2 && s.meta[0].pct === 100, "Verlauf gespeichert: " + JSON.stringify(s.meta[0]));
check(!!(await p.$(".reflect .gchip.sel")), "Gewählte Hilfe ist markiert");
const reps = Object.values(s.items).filter((e) => e.rep && Object.values(e.rep).some((r) => r.due === "2026-11-13" && r.b === 1)).length;
check(reps >= 5, "Richtig gelöste Begriffe sind für morgen zur Wiederholung eingeplant: " + reps);

// 4) Zweite Etappe am selben Tag: kein neues Ziel-Fenster
await p.click('[data-act="mission"]');
await p.waitForSelector("#cnt");
check(!(await p.$("#plan")), "zweite Etappe ohne Ziel-Fenster");
await p.click('[data-act="quit"]');
chips = await p.textContent(".chips");
check(/📅 1\/7/.test(chips), "Diese Woche: 1/7 nach dem Üben");

// 5) Eltern: Verlauf und Erklärung
await p.click('[data-act="settings"]');
const g = await p.$("#gate"), box = await g.boundingBox();
await p.mouse.move(box.x + 20, box.y + 10);
await p.mouse.down();
await p.waitForSelector(".parents", { timeout: 3000 });
await p.mouse.up();
const par = (await p.textContent(".parents")) || "";
check(par.includes("Lernen lernen") && par.includes("Gefühl vorher") && par.includes("100 %"), "Eltern: Tabelle Einschätzung und Ergebnis");
await p.click(".howto summary");
check(((await p.textContent(".howto")) || "").includes("Lerntypen"), "Eltern: Erklärung ohne Lerntypen");
check(par.includes("Rekord-Rennen"), "Eltern: Schalter Rekord-Rennen");
await p.click('[data-act="home"]');

// 6) Wiederholen am nächsten Tag; die Wochenanzeige fällt nicht ab
await toDay("2026-11-13T10:00:00");
await p.waitForSelector(".duehint");
check(((await p.textContent(".duehint")) || "").includes("Heute zum Wiederholen"), "Nächster Tag: Hinweis zum Wiederholen: " + ((await p.textContent(".duehint")) || "").slice(0, 60));
check(/📅 1\/7/.test(await p.textContent(".chips")), "Wochenanzeige bleibt bei 1/7");
await toDay("2026-11-15T10:00:00"); // Sonntag, zwei Tage nichts geübt
check(/📅 1\/7/.test(await p.textContent(".chips")), "Nach Pausentagen fällt die Wochenanzeige nicht auf 0");
await toDay("2026-11-16T10:00:00"); // neue Woche
check(/📅 0\/7/.test(await p.textContent(".chips")), "Neue Woche beginnt bei 0/7, ohne Strafe");
check(!(await p.textContent(".chips")).includes("🔥"), "nirgends eine Serie");

// 7) Kopfrechnen: Wochenanzeige, Ziel-Fenster am neuen Tag, fällige Stufen
await p.click('[data-act="subject"][data-v="math"]');
await p.waitForSelector(".mhome");
check(/Diese Woche/.test(await p.textContent(".mhome .chips, .chips")), "Kopfrechnen zeigt die Wochenanzeige");
await p.click('[data-act="m-mission"]');
await p.waitForSelector("#plan .card");
await p.click('#plan [data-p="skip"]');
await p.waitForSelector("#mcard");
check(!(await p.$("#plan")), "Kopfrechnen: Ziel-Fenster am neuen Tag, „Heute ohne“ startet die Etappe");
s = await S();
check(s.plan.day === "2026-11-16" && s.plan.conf === 0, "„Heute ohne“ merkt sich den Tag");
await p.click('[data-act="m-quit"]');

// 8) Kaputte neue Felder werden repariert
await p.evaluate(() => {
  window.__DE.skipSave = true;
  const o = JSON.parse(localStorage.getItem(window.__DE.KEY));
  o.meta = [null, 7, { pct: "x" }, { d: "2026-11-01", conf: 1, pct: 50 }]; o.plan = "kaputt"; o.next = "gibtsnicht";
  const id = Object.keys(o.items)[0]; if (id) o.items[id].rep = "x";
  localStorage.setItem(window.__DE.KEY, JSON.stringify(o)); localStorage.setItem(window.__DE.KEY + "-bak", JSON.stringify(o));
});
await p.reload();
await p.waitForSelector(".chips");
s = await S();
check(s.meta.length === 1 && s.plan.day === "" && s.next === "" && Object.values(s.items).every((e) => !e.rep || typeof e.rep === "object"), "kaputte neue Felder werden repariert");
await p.click('[data-act="subject"][data-v="de"]');
await p.click('[data-act="mission"]');
check(!!(await p.waitForSelector("#plan .card", { timeout: 2000 }).catch(() => null)), "nach der Reparatur startet das Ziel-Fenster normal");

check(errors.length === 0, "keine Konsolenfehler " + errors.join(" | "));
await b.close();
srv.close();
console.log(fails ? `${fails} Fehler` : "e2e-lernen ok");
process.exit(fails ? 1 : 0);
