// Browser-Test „Reli“: ohne Liedtext nur Inhalt, Liedtext in der Eltern-Übersicht einfügen (erfundenes Beispiellied,
// das echte ist geschützt und steht nicht im Repository), Liedansicht, Runden, zweiter Versuch, Mission, Probe-Arbeit,
// alter Spielstand bleibt, Sicherung enthält den Liedtext, eingeschleustes HTML bleibt harmlos, iPad und Handy.
// Aufruf: node tools/e2e-reli.mjs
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
const KEY = "deutschland-entdecker-v1";
// alter Spielstand: darf durch Reli nicht verändert werden
const OLD = { name: "Max", askedName: true, xp: 420, gift2: true, days: {}, mins: {}, badges: { start: "2026-11-01" }, kompass: { xp: 77, total: 12 }, focus: { xp: 30 }, math: { xp: 55 } };
const PAY = '<img src=x onerror="window.__pwn=1">';
const SONG = [
  "Strophe 1", "Am Hafen stand ein alter Turm,", "er trotzte jedem Herbststurm,", "ein Mönch sah es schon von fern", "sein Licht so hell wie einen Stern.",
  "Refrain", "Leuchtturm, Leuchtturm, zeig uns den Weg,", "über das Wasser zum sicheren Steg.", "Wenn es stürmt und die Wellen schlagen,", "wirst du uns durch die Nacht hindurch tragen.",
  "Strophe 2", "Der Wärter stieg die Treppen hoch,", "zweihundert Stufen, immer noch,", "er putzte jeden Abend Glas " + PAY, "und sang dabei ein Lied zum Spaß.",
  "Refrain", "Leuchtturm, Leuchtturm, zeig uns den Weg,", "über das Wasser zum sicheren Steg.", "Wenn es stürmt und die Wellen schlagen,", "wirst du uns durch die Nacht hindurch tragen.",
  "Outro (leise)", "Wenn es stürmt und die Wellen schlagen,", "wirst du uns durch die Nacht hindurch tragen.",
].join("\n");

const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, serviceWorkers: "block", acceptDownloads: true });
await ctx.addInitScript(([k, old]) => {
  window.__DE_TEST = { noPlan: true, gateMs: 150, pauseMs: 300, pauseAfterMin: 1e9, rSeed: 5, rRoundLen: 4 };
  if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem(k, JSON.stringify(old)); }
}, [KEY, OLD]);
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
p.on("dialog", (d) => d.accept().catch(() => {}));
const RS = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S.reli)));
const cur = () => p.evaluate(() => { const r = window.__DE_R.R; return r && !r.done && r.cur ? JSON.parse(JSON.stringify(Object.assign({ i: r.i, len: r.q.length, mode: r.mode, lock: r.lock }, r.cur))) : null; });
const pwned = () => p.evaluate(() => [window.__pwn || 0, document.querySelectorAll('img[src="x"], [onerror]').length]);
const toReli = async () => { await p.click('[data-act="subject"][data-v="reli"]'); await p.waitForSelector(".rhome"); };
const wide = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

// eine Aufgabe richtig lösen (über die Knöpfe wie ein Kind)
async function solve() {
  const t = await cur();
  if (!t) return false;
  const i0 = t.i;
  if (t.type === "choice") await p.click(`.kopts .opt[data-v="${t.ans}"]`);
  else if (t.type === "write" || t.type === "line") { await p.fill("#kwi", t.type === "write" ? t.accept[0] : t.ans); await p.click("#kws"); }
  else if (t.type === "order") { for (const x of t.items) await p.click(`[data-act="r-ord"][data-v="${t.pool.indexOf(x)}"]`); await p.click("#kgo"); }
  else if (t.type === "tf") { for (let i = 0; i < t.rows.length; i++) await p.click(`[data-act="r-tf"][data-v="${i}:${t.rows[i].v ? 1 : 0}"]`); await p.click("#kgo"); }
  else if (t.type === "match") { for (let i = 0; i < t.left.length; i++) await p.click(`[data-act="r-mat"][data-v="${i}:${t.ans[i][0]}"]`); await p.click("#kgo"); }
  else if (t.type === "self") { if (!t.say && (await p.$("#kst"))) await p.fill("#kst", "Gott liebt uns aus Gnade."); await p.click('[data-act="r-self-go"]'); if (t.mode !== "probe") await p.click('[data-act="r-self"][data-v="1"]'); }
  await p.waitForFunction((i) => { const r = window.__DE_R.R; return !r || r.done || r.i > i; }, i0, { timeout: 5000 });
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

let t;
await p.goto(url);
await p.waitForSelector(".top");

// 1) Reiter und Startseite ohne Liedtext
check(!!(await p.$('[data-act="subject"][data-v="reli"]')), "Reiter Reli ist da");
await toReli();
let txt = await p.textContent(".rhome");
check(txt.includes("Liedtext fehlt noch") && txt.includes("Eltern-Übersicht") && !(await p.$('[data-act="r-play"][data-v="lied"]')), "ohne Liedtext: freundlicher Hinweis, kein „Lied üben“");
check(/Reli-Arbeit in|Reli-Arbeit!/.test(await p.textContent(".top")) || (await RS()).date < (await p.evaluate(() => new Date().toLocaleDateString("sv"))), "Countdown zur Reli-Arbeit (oder Arbeit schon vorbei)");
check((await wide()) <= 1, "iPad quer: Reli-Startseite ohne seitliches Scrollen");
// Reiter: das neueste Fach zuerst, Deutschland ganz rechts
check((await p.$$eval(".subj", (b) => b.map((x) => x.dataset.v))).join(",") === "musik,reli,focus,kompass,math,de", "Fach-Reiter: Musik, Reli, Fokus, Kompass, Kopfrechnen, Deutschland");
// Bilder: Luther-Porträt oben, Bilderleiste, Großansicht mit Quelle; alle Bilder laden
await p.waitForFunction(() => [...document.querySelectorAll(".rhome img")].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5000 }).catch(() => {});
check(await p.$$eval(".rhome img", (l) => l.length >= 8 && l.every((i) => i.naturalWidth > 0)), "Luther-Bilder geladen (Porträt, Bilderleiste, Knöpfe)");
await p.click('.rthumb[data-v="thesen"]');
await p.waitForSelector(".rbild");
check((await p.textContent(".rbild")).includes("gemeinfrei") && (await p.textContent(".rbild h1")).includes("Thesen"), "Großansicht mit Bildquelle");
await p.click('.rbild [data-act="r-bild"]:last-of-type');
check((await p.textContent(".rbild h1")).includes("Dazu stehe ich"), "Nächstes Bild");
await p.click('[data-act="home"]');
await p.waitForSelector(".rhome");

// 2) Inhalt üben: Runde mit 4 Aufgaben
await p.click('[data-act="r-play"][data-v="inhalt"]');
await p.waitForSelector(".rgame");
check((await cur()).area === "inhalt", "Inhalt üben startet");
await playAll();
let s = await RS();
check((await p.textContent(".kresults .score")).trim() === "4 / 4" && s.xp >= 40 && s.rounds === 1 && s.total === 4, `Runde geschafft: 4 / 4, ${s.xp} Punkte`);

// 2b) Leben damals: eigene Runde, Zuordnen mit langen Sprechblasen passt aufs Handy
await p.click('[data-act="home"]');
await p.waitForSelector(".rhome");
await p.click('[data-act="r-play"][data-v="damals"]');
await p.waitForSelector(".rgame");
check((await cur()).area === "damals", "Leben damals startet");
await playAll();
check((await p.textContent(".kresults .score")).trim() === "4 / 4", "Leben damals: Runde geschafft");
await p.click('[data-act="home"]');
await p.waitForSelector(".rhome");

// 2c) Bibel und Reformation (neu): Lückentext, Griechisch, Weihnachtsgeschichte; alter Stand bleibt
const beforeNeu = await RS();
await p.click('[data-act="r-play"][data-v="neu"]');
await p.waitForSelector(".rgame");
for (let k = 0; k < 4; k++) { const c = await cur(); if (!c) break; check(c.area === "inhalt" && /^c:(rl|rlm|gr|grm|lukas|griech|reform|entsetzt|neukirche|unterst|z_urtext|w_krippe|w_griech|z_jahr|z_stadt)/.test(c.key), "Bibel und Reformation: " + c.key); await solve(); }
await p.waitForSelector(".kresults");
const afterNeu = await RS();
check(Object.keys(beforeNeu.stats).every((k) => afterNeu.stats[k] && afterNeu.stats[k].n >= beforeNeu.stats[k].n) && afterNeu.xp > beforeNeu.xp, "Bibel und Reformation: alter Lernstand bleibt, neue Punkte dazu");
await p.click('[data-act="home"]');
await p.waitForSelector(".rhome");

// 3) Liedtext in der Eltern-Übersicht einfügen (mit eingeschleustem HTML)
await openParents();
await p.click('.ptabs [data-v="reli"]');
await p.waitForSelector("#r-lyrics");
check((await p.textContent(".parents")).includes("urheberrechtlich geschützt"), "Eltern: Hinweis, warum der Text eingefügt werden muss");
check(!!(await p.$('.parents [data-act="backup"]')) && (await p.$$eval(".ptabs .segbtn", (b) => b[1].dataset.v)) === "reli", "Eltern: Sicherung auch im Reli-Reiter, Reli-Reiter vorn (nach Musik)");
await p.fill("#r-title", "Das Leuchtturm-Lied");
await p.fill("#r-lyrics", SONG);
await p.click("#r-save");
await p.waitForFunction(() => /Erkannt/.test(document.querySelector("#r-sum").textContent));
const sum = await p.textContent("#r-sum");
check(sum.includes("Strophe 1: 4 Zeilen") && sum.includes("Refrain: 4 Zeilen (kommt 3-mal)") && sum.includes("Strophe 2"), "Eltern: Zusammenfassung zeigt Teile, Refrain einmal (" + sum.trim() + ")");
s = await RS();
check(s.song.title === "Das Leuchtturm-Lied" && s.song.lines.length === 23 && !s.song.lines.some((l) => /[<>`]/.test(l)), "Liedtext gespeichert, ohne < > `");
const [n1, e1] = await pwned();
check(n1 === 0 && e1 === 0, "eingeschleustes HTML im Liedtext wird nicht ausgeführt");
// Datum ändern
await p.fill("#r-date", "2026-12-17"); await p.dispatchEvent("#r-date", "change");
check((await RS()).date === "2026-12-17", "Datum der Reli-Arbeit änderbar");
await p.fill("#r-date", "2026-12-16"); await p.dispatchEvent("#r-date", "change");

// 4) Liedtext ansehen: Teile, Anfangsbuchstaben, Zudecken
await p.click('[data-act="home"]');
await p.waitForSelector(".rhome");
txt = await p.textContent(".rhome");
check(!txt.includes("Liedtext fehlt") && !!(await p.$('[data-act="r-play"][data-v="lied"]')) && txt.includes("Das Leuchtturm-Lied"), "mit Liedtext: „Lied üben“ und Titel auf der Startseite");
await p.click('[data-act="r-text"]');
await p.waitForSelector(".rtext");
check((await p.$$(".rsec")).length === 3 && (await p.$$(".rsec.refrain")).length === 1 && (await p.textContent(".rtext")).includes("kommt 3-mal"), "Liedansicht: 3 Teile, Refrain markiert");
check((await p.textContent(".rtext")).includes("img src=x onerror"), "eingeschleustes HTML erscheint nur als Text");
await p.click('[data-act="r-tmode"][data-v="abc"]');
check((await p.textContent(".rsec .rline")).trim() === "A H s e a T,", "Anfangsbuchstaben: „" + (await p.textContent(".rsec .rline")).trim() + "“");
await p.click('[data-act="r-tmode"][data-v="zu"]');
await p.click('[data-act="r-reveal"][data-v="0:0"]');
check((await p.textContent(".rline.shown")) === "Am Hafen stand ein alter Turm,", "Zudecken: Antippen zeigt die Zeile");
const [n2, e2] = await pwned();
check(n2 === 0 && e2 === 0, "Liedansicht: kein Code ausgeführt");

// 4b) Wichtige Wörter: Liste lesen und üben
await p.click('[data-act="home"]'); await p.waitForSelector(".rhome");
await p.click('[data-act="r-woerter"]'); await p.waitForSelector(".rwoerter");
txt = await p.textContent(".rwoerter");
check(["Mönch", "Kloster", "Papst", "Kaiser", "These", "Kirchenbann", "Theologe", "Gnade"].every((w) => txt.includes(w)), "Wörterliste: Mönch, Kloster, Papst, These, Kirchenbann …");
await p.click('[data-act="r-play"][data-v="begriffe"]'); await p.waitForSelector(".rgame");
check((await cur()).area === "begriffe", "Wörter üben startet");
await playAll();
check((await p.textContent(".kresults .score")).trim() === "4 / 4", "Wörter-Runde geschafft");

// 4c) Was bedeutet das? Stelle aus dem eingefügten Text, Erklärung in eigenen Worten
await p.click('[data-act="home"]'); await p.waitForSelector(".rhome");
await p.click('[data-act="r-play"][data-v="bedeutung"]'); await p.waitForSelector(".rgame");
let sawBed = false;
for (let k = 0; k < 10 && (t = await cur()); k++) {
  if (t.area === "bedeutung") sawBed = t.quote.join(" ").includes("Mönch") && (await p.textContent(".rquote")).includes("ein Mönch sah es schon von fern") && t.opts.length === 4;
  await solve();
}
await p.waitForSelector(".kresults");
check(sawBed, "Bedeutung: zeigt die Zeile aus dem Liedtext mit 4 Erklärungen");

// 5) Lied üben
await p.click('[data-act="home"]'); await p.waitForSelector(".rhome");
await p.click('[data-act="r-play"][data-v="lied"]');
await p.waitForSelector(".rgame");
check((await cur()).area === "lied", "Lied üben startet mit Liedaufgaben");
await playAll();
check((await p.textContent(".kresults .score")).trim() === "4 / 4", "Lied-Runde geschafft");

// 6) Zweiter Versuch und Lösung: zweimal falsch -> Lösung, Aufgabe kommt später noch einmal
// (bis zu 5 Runden, bis eine Auswahlaufgabe kommt; welche kommt, hängt vom Zufall ab)
for (let rr = 0; rr < 5 && !(t && t.type === "choice"); rr++) {
  await p.click('[data-act="r-again"]');
  await p.waitForSelector(".rgame");
  for (let k = 0; k < 10; k++) { t = await cur(); if (!t || t.type === "choice") break; await solve(); }
  if (!(t && t.type === "choice")) await p.waitForSelector(".kresults");
}
if (t && t.type === "choice") {
  const len0 = t.len, w = [0, 1, 2, 3].filter((x) => x !== t.ans);
  await p.click(`.kopts .opt[data-v="${w[0]}"]`);
  check((await p.textContent("#fb")).includes("Nicht ganz") && (await p.$(`.kopts .opt[data-v="${w[0]}"][disabled]`)), "erster Fehler: Tipp, falsche Antwort ausgegraut");
  await p.click(`.kopts .opt[data-v="${w[1]}"]`);
  check((await p.textContent("#fb")).includes("Lösung") && (await cur()).len === len0 + 1, "zweiter Fehler: Lösung, Aufgabe kommt noch einmal");
  await p.click("#knx");
  await playAll();
  check((await p.textContent(".kresults")).includes("Das üben wir noch"), "Ergebnis: falsche Aufgabe steht unter „Das üben wir noch“");
} else check(false, "keine Auswahlaufgabe gefunden");

// 7) Tagesmission: 4 Etappen (Wörter, Lied, Bedeutung, Leben damals)
await p.click('[data-act="home"]');
await p.waitForSelector(".rhome");
check((await p.textContent(".rhome .mission")).includes("von 4"), "Mission zeigt 4 Etappen");
for (let st = 0; st < 4; st++) {
  await p.click('[data-act="r-mission"]');
  await p.waitForSelector(".rgame");
  await playAll();
  if (st === 3) check((await p.evaluate(() => window.__DE_R.R.results.every((x) => x.t.area === "damals"))), "Etappe 4 übt Leben damals");
  if (st < 3) { check((await p.textContent(".kresults h1")).includes(`Etappe ${st + 1} geschafft`), `Etappe ${st + 1} geschafft`); await p.click('[data-act="home"]'); await p.waitForSelector(".rhome"); }
}
s = await RS();
check((await p.textContent(".kresults h1")).includes("Für heute geschafft") && s.missionsDone === 1 && !!(await p.$('.kresults [data-act="r-probe"]')), "Mission: alle 4 Etappen, danach Probe-Arbeit angeboten");
check(await p.evaluate(() => !!window.__DE.S.badges.r_mission), "Abzeichen „Wartburg-Tag“");

// 8) Probe-Arbeit: ohne Rückmeldung, am Ende Note und Lösungen
await p.evaluate(() => { window.__DE_TEST.rRoundLen = 6; });
await p.click('.kresults [data-act="r-probe"]');
await p.waitForSelector(".rgame");
let sawLied = false, sawInh = false, firstWrong = true;
for (let k = 0; k < 20; k++) {
  t = await cur();
  if (!t) break;
  if (t.area === "lied") sawLied = true; else sawInh = true;
  if (firstWrong && t.type === "choice") {
    firstWrong = false;
    await p.click(`.kopts .opt[data-v="${(t.ans + 1) % 4}"]`);
    check((await p.textContent("#fb")).includes("Gespeichert") && !(await p.textContent("#fb")).includes("Lösung"), "Probe: nur „Gespeichert“, keine Lösung");
    await p.waitForFunction((i) => { const r = window.__DE_R.R; return r.done || r.i > i; }, t.i);
  } else await solve();
}
await p.waitForSelector(".kresults");
s = await RS();
txt = await p.textContent(".kresults");
check(txt.includes("Probe-Arbeit geschafft") && /ungefähr eine \d/.test(txt) && s.probes.length === 1, "Probe-Arbeit: Ergebnis mit Note zur Orientierung");
check(sawLied && sawInh, "Probe mischt Lied und Inhalt");
check(firstWrong || (txt.includes("Das schauen wir uns an") && txt.includes("Deine Antwort")), "Probe: Fehler mit eigener Antwort und Lösung");
check(txt.includes("Deine eigenen Sätze") && txt.includes("Gott liebt uns aus Gnade."), "Probe: eigener Satz zum Nachlesen");

// 9) Alter Spielstand bleibt, Neuladen behält Reli, Sicherung enthält den Liedtext
const S = await p.evaluate(() => JSON.parse(JSON.stringify(window.__DE.S)));
check(S.xp === 420 && S.name === "Max" && S.kompass.xp === 77 && S.focus.xp === 30 && S.math.xp === 55 && S.badges.start === "2026-11-01", "alter Spielstand (Punkte, Kompass, Fokus, Rechnen, Abzeichen) unverändert");
const before = await RS();
await p.reload();
await p.waitForSelector(".top");
const after = await RS();
check(after.xp === before.xp && after.song.lines.join("|") === before.song.lines.join("|") && after.probes.length === 1, "Neuladen behält Reli und Liedtext");
await openParents();
if (!(await p.$('[data-act="backup"]'))) await p.click('.ptabs [data-v="de"]');
const dl = await Promise.all([p.waitForEvent("download"), p.click('[data-act="backup"]')]).then(([d]) => d).catch(() => null);
const file = dl && (await dl.path());
const bk = file ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
check(bk && bk.reli && bk.reli.song.lines.includes("Am Hafen stand ein alter Turm,") && bk.reli.xp === after.xp, "Sicherungsdatei enthält den Liedtext und die Reli-Punkte");
// Liedtext löschen (zweimal tippen)
await p.click('.ptabs [data-v="reli"]');
await p.click('[data-act="r-delsong"]');
check((await RS()).song.lines.length > 0, "Löschen braucht ein zweites Tippen");
await p.click('[data-act="r-delsong"]');
await p.waitForSelector("#r-lyrics");
check((await RS()).song.lines.length === 0 && (await RS()).xp === after.xp, "Liedtext gelöscht, Punkte bleiben");
// wieder einfügen für die Gerätetests
await p.fill("#r-lyrics", SONG); await p.click("#r-save");

// 10) iPad hochkant und Handy: nichts ragt seitlich heraus (auch bei langen Zeilen zum Ordnen)
for (const [w, h, name] of [[820, 1180, "iPad hochkant"], [375, 740, "Handy"]]) {
  await p.setViewportSize({ width: w, height: h });
  if (await p.$('[data-act="home"]')) await p.click('[data-act="home"]');
  await toReli();
  let o = await wide();
  await p.click('[data-act="r-text"]'); await p.waitForSelector(".rtext");
  o = Math.max(o, await wide());
  await p.click('[data-act="r-play"][data-v="lied"]'); await p.waitForSelector(".rgame");
  for (let k = 0; k < 4 && (await cur()); k++) { o = Math.max(o, await wide()); await solve(); }
  // Ordnen mit langen Zeilen direkt prüfen
  await p.evaluate(() => { const R = window.__DE_R; const m = R.song(); const sp = R.RL.liedSpecs(m).find((x) => x.kind === "order"); const r = R.R; if (r && !r.done) { r.q.splice(r.i, 0, { t: R.RL.liedTask(m, sp, R.RL.rng(1)) }); } });
  if (await cur()) { await p.evaluate(() => window.__DE_R.go("r-game")); await p.waitForSelector(".rpool"); o = Math.max(o, await wide()); }
  check(o <= 1, `${name}: Startseite, Liedansicht und Aufgaben ohne seitliches Scrollen (${o})`);
  if (await p.$('[data-act="r-quit"]')) await p.click('[data-act="r-quit"]'); else await p.click('[data-act="home"]');
}

check(errors.length === 0, "keine Konsolenfehler " + errors.slice(0, 3).join(" | "));
await b.close(); srv.close();
console.log(fails ? `${fails} Fehler` : "Reli-Test ok");
process.exit(fails ? 1 : 0);
