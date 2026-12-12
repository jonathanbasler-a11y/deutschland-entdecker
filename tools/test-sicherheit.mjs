// Sicherheits-Test: Inhaltsregeln (CSP) der Seite, keine fremden Adressen, kein eingeschleuster Code
// aus einem manipulierten Spielstand oder einer fremden Sicherungsdatei.
// Aufruf: node tools/test-sicherheit.mjs [Klick-Schritte, Standard 150]
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const STEPS = +process.argv[2] || 150;
const root = path.resolve("public");
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

// ---------- 1) Statisch: Inhaltsregeln und keine fremden Adressen ----------
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
const dir = (n) => (csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(n + " ")) || "");
check(!!csp, "index.html hat eine Content-Security-Policy");
check(dir("default-src") === "default-src 'self'", "CSP: default-src nur 'self'");
check(dir("script-src") === "script-src 'self'", "CSP: Skripte nur aus der App selbst (kein inline, kein eval): " + dir("script-src"));
check(/object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp) && /form-action 'none'/.test(csp), "CSP: object-src, base-uri und form-action gesperrt");
check(dir("connect-src") === "connect-src 'self'", "CSP: Verbindungen nur zur App selbst");
check(html.indexOf("Content-Security-Policy") < html.indexOf("<script"), "CSP steht vor dem ersten Skript");
check(/<meta name="referrer" content="no-referrer">/.test(html), "Referrer wird nicht weitergegeben");
check(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/\son[a-z]+="/i.test(html), "index.html ohne Inline-Skripte und ohne on…-Attribute");

const files = fs.readdirSync(root).filter((f) => /\.(js|html|css|webmanifest)$/.test(f));
const ext = [], risky = [];
for (const f of files) {
  const t = fs.readFileSync(path.join(root, f), "utf8");
  for (const m of t.matchAll(/https?:\/\/[^\s"'`)<>]+/g)) if (!/^http:\/\/www\.w3\.org\//.test(m[0])) ext.push(f + ": " + m[0]);
  if (/\beval\s*\(|\bFunction\s*\(|document\.write\s*\(|setTimeout\s*\(\s*["'`]|setInterval\s*\(\s*["'`]/.test(t)) risky.push(f);
}
check(ext.length === 0, "keine fremden Adressen in public/ " + ext.join(" | "));
check(risky.length === 0, "kein eval/Function/document.write/Text-Timer (die CSP würde sie im Browser blockieren) " + risky.join(" | "));

// ---------- 2) Im Browser ----------
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url === "/" ? "index.html" : q.url.split("?")[0]);
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => (e ? (r.writeHead(404), r.end()) : (r.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }), r.end(d))));
}).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch();
const KEY = "deutschland-entdecker-v1";
const TESTFLAGS = { noPlan: true, gateMs: 100, pauseMs: 300, blitzMs: 4000, testSecMs: 1500, sheetMs: 20000, speakWaitMs: 50, pauseAfterMin: 1e9 };

const PAY = '<img src=x onerror="window.__pwn=(window.__pwn||0)+1">';
const ATT = '"><img src=x onerror="window.__pwn=(window.__pwn||0)+1">';

async function open(seed, w = 1180, h = 820) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, serviceWorkers: "block" });
  await ctx.addInitScript(([seed, key, flags]) => {
    window.__DE_TEST = flags;
    if (seed && !sessionStorage.getItem("seed")) { sessionStorage.setItem("seed", "1"); localStorage.setItem(key, seed); }
    window.__csp = 0;
    document.addEventListener("securitypolicyviolation", () => { window.__csp++; });
  }, [seed ? JSON.stringify(seed) : null, KEY, TESTFLAGS]);
  const p = await ctx.newPage();
  p.errors = []; p.reqs = []; p.blocked = [];
  p.on("pageerror", (e) => p.errors.push(String(e).split("\n")[0]));
  p.on("request", (r) => p.reqs.push(r.url()));
  p.on("requestfailed", (r) => { if (/csp/i.test((r.failure() || {}).errorText || "")) p.blocked.push(r.url()); });
  p.on("dialog", (d) => d.dismiss().catch(() => {}));
  await p.goto(url); await p.waitForSelector("#app *");
  const sk = await p.$('[data-act="skipname"]'); if (sk) await sk.click();
  return { ctx, p };
}
const pwned = (p) => p.evaluate(() => [window.__pwn || 0, document.querySelectorAll('img[src="x"], [onerror]').length]).catch(() => [0, 0]);
const stored = (p) => p.evaluate((k) => [localStorage.getItem(k) || "", localStorage.getItem(k + "-bak") || ""].join(""), KEY);
const foreign = (p) => p.reqs.filter((u) => !u.startsWith(url) && !/^(data|blob):/.test(u));
const rng = (s) => () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);

// Kurzes Durchklicken (wie tools/monkey.mjs), damit möglichst viele Ansichten den Spielstand anzeigen
async function wander(p, steps, seed) {
  const rnd = rng(seed), seen = new Set();
  for (let s = 0; s < steps; s++) {
    const list = await p.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && !e.disabled && e.checkVisibility(); };
      return [...document.querySelectorAll("[data-act], [data-a], .key, .opt, summary")].filter((e) => vis(e) && !/^(reset|m-reset)$/.test(e.dataset.act || "")).map((e) => { const r = e.getBoundingClientRect(); return { act: e.dataset.act || e.dataset.a || e.className, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    }).catch(() => []);
    if (!list.length) { await p.waitForTimeout(300); continue; }
    const t = list[Math.floor(rnd() * list.length)];
    seen.add(String(t.act));
    await p.touchscreen.tap(t.x, t.y).catch(() => {});
    await p.waitForTimeout(30);
    if (s % 10 === 0) { const [n, el] = await pwned(p); if (n || el) return { seen, hit: `nach ${s} Schritten bei ${t.act}` }; }
  }
  return { seen, hit: null };
}

// Eltern-Übersicht öffnen (Tor: lange drücken)
async function openParents(p) {
  if (!(await p.$("#gate"))) {
    if (!(await p.$('[data-act="settings"]'))) await p.click('[data-act="home"]').catch(() => {});
    await p.click('[data-act="settings"]');
    await p.waitForSelector("#gate", { timeout: 3000 });
  }
  const box = await (await p.$("#gate")).boundingBox();
  await p.mouse.move(box.x + 20, box.y + 10); await p.mouse.down();
  await p.waitForSelector(".parents", { timeout: 3000 }); await p.mouse.up();
  // Sicherung steht im Reiter „Deutschland“
  if (!(await p.$("#bkfile"))) { await p.click('[data-act="ptab"][data-v="de"]'); await p.waitForSelector("#bkfile", { state: "attached", timeout: 3000 }); }
}

// Echter Spielstand als Vorlage: frisch starten, Fächer einmal öffnen, dann alle Texte vergiften
let evil;
{
  const { ctx, p } = await open(null);
  await wander(p, 40, 7);
  const S = await p.evaluate(() => { window.__DE.save(); return JSON.parse(JSON.stringify(window.__DE.S)); });
  const poison = (v, d = 0) => {
    if (typeof v === "string") return v + (d % 2 ? ATT : PAY);
    if (Array.isArray(v)) return v.map((x) => poison(x, d + 1));
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = poison(v[k], d + 1); o[PAY] = PAY; return o; }
    return v;
  };
  evil = poison(S);
  Object.assign(evil, { name: ATT, askedName: true, xp: 400 });
  evil.pet = Object.assign(evil.pet || {}, { name: ATT });
  evil.kompass = evil.kompass || {};
  evil.kompass.merk = { my: { [PAY]: PAY, "d.komma": ATT }, vote: {} };
  // Reli: eingefügter Liedtext mit HTML (wird in Aufgaben, Liedansicht und Eltern-Übersicht angezeigt)
  evil.reli = Object.assign(evil.reli || {}, { song: { title: ATT, lines: ["Strophe 1", "Ein " + PAY + " Lied mit Wörtern", ATT + " zweite Zeile im Lied", "dritte Zeile " + PAY, "vierte Zeile mit Musik", "Refrain " + ATT, "Kehrvers Zeile eins " + PAY, "Kehrvers Zeile zwei hier"] } });
  evil.subject = "reli";
  await ctx.close();
}

// 2a) Manipulierter Spielstand im Speicher: nichts wird ausgeführt
{
  const { ctx, p } = await open(evil);
  const w = await wander(p, STEPS, 11);
  await openParents(p).catch(() => {});
  await p.waitForTimeout(200);
  for (const t of await p.$$(".ptab, [data-ptab], .parents [data-act]")) { await t.click().catch(() => {}); await p.waitForTimeout(60); }
  const [n, el] = await pwned(p);
  check(!w.hit && n === 0 && el === 0, `Manipulierter Spielstand: kein Code ausgeführt, kein eingeschleustes Element (${n}/${el}) ${w.hit || ""}; besucht: ${w.seen.size} Arten von Knöpfen`);
  await p.evaluate(() => window.__DE.save()).catch(() => {});
  check(!/[<>`]/.test(await stored(p)), "Manipulierter Spielstand: gespeichert wird er ohne < > `");
  check(await p.evaluate(() => window.__DE.S.xp) >= 400, "… Punkte bleiben erhalten (mindestens 400, beim Durchklicken kommen welche dazu)");
  check(p.errors.length === 0, "… ohne Absturz " + p.errors.slice(0, 3).join(" | "));
  check(foreign(p).length === 0, "… keine Anfrage an fremde Adressen " + foreign(p).slice(0, 3).join(" | "));
  await ctx.close();
}

// 2b) Fremde Sicherungsdatei mit eingeschleustem HTML und __proto__
{
  const { ctx, p } = await open(null);
  await openParents(p);
  const txt = JSON.stringify(Object.assign({}, evil, { xp: 321 })).replace(/^\{/, '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},');
  await Promise.all([
    p.waitForFunction(() => window.__DE && window.__DE.S.xp === 321, null, { timeout: 10000 }),
    p.setInputFiles("#bkfile", { name: "sicherung.json", mimeType: "application/json", buffer: Buffer.from(txt) }),
  ]).catch(() => {});
  check(await p.evaluate(() => window.__DE.S.xp) === 321, "Fremde Sicherung: Punkte übernommen (321)");
  check(!/[<>`]/.test(await stored(p)), "Fremde Sicherung: gespeichert ohne < > `");
  check(await p.evaluate(() => ({}).polluted === undefined && Object.prototype.polluted === undefined && window.__DE.S.polluted === undefined), "Fremde Sicherung: __proto__/constructor werden nicht übernommen");
  const w = await wander(p, 60, 23);
  const [n, el] = await pwned(p);
  check(!w.hit && n === 0 && el === 0, `Fremde Sicherung: kein Code ausgeführt (${n}/${el}) ${w.hit || ""}`);

  // zu große Datei wird abgelehnt, Stand bleibt
  await p.evaluate(() => window.__DE.save());
  await p.goto(url); await p.waitForSelector("#app *");
  await openParents(p);
  const xpVorher = await p.evaluate(() => window.__DE.S.xp);
  await p.setInputFiles("#bkfile", { name: "gross.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ xp: 1, pad: "x".repeat(5.5e6) })) });
  await p.waitForTimeout(800);
  check(await p.evaluate(() => window.__DE.S.xp) === xpVorher && xpVorher >= 321, `Zu große Datei: abgelehnt, Stand bleibt (${xpVorher})`);
  check(p.errors.length === 0, "… ohne Absturz " + p.errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// 2b2) Normale Benutzung verletzt die Inhaltsregeln nicht. Node-Tests sehen die CSP nicht: eval/Function oder Inline-Handler
// liefen dort, im Browser würden sie still blockiert (so geschehen in der Schwester-App beim Überschlag).
{
  const { ctx, p } = await open(null);
  await wander(p, 250, 7);
  check(await p.evaluate(() => window.__csp) === 0, "Normale Benutzung (250 Schritte): keine Verstöße gegen die Inhaltsregeln (" + (await p.evaluate(() => window.__csp)) + ")");
  check(p.errors.length === 0, "… ohne Absturz " + p.errors.slice(0, 3).join(" | "));
  await ctx.close();
}

// 2c) Die Inhaltsregeln greifen wirklich: eingeschleustes HTML führt nichts aus
{
  const { ctx, p } = await open(null);
  await p.evaluate(() => {
    document.getElementById("app").insertAdjacentHTML("beforeend", '<img id="t1" src="data:," onerror="window.__pwn=1"><div onclick="window.__pwn=2" id="t2">x</div>');
    const s = document.createElement("script"); s.textContent = "window.__pwn = 3"; document.body.appendChild(s);
    const e = document.createElement("script"); e.src = "https://example.invalid/x.js"; document.body.appendChild(e);
  });
  await p.click("#t2", { timeout: 1000 }).catch(() => {});
  await p.waitForTimeout(400);
  check(await p.evaluate(() => window.__pwn) === undefined, "CSP: Inline-Code aus eingeschleustem HTML läuft nicht");
  check(await p.evaluate(() => window.__csp) > 0, "CSP: Verstöße werden blockiert und gemeldet");
  check(p.blocked.some((u) => u.includes("example.invalid")), "CSP: fremdes Skript wird vom Browser blockiert");
  await ctx.close();
}

await b.close(); srv.close();
console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen` : "\nAlles in Ordnung");
process.exit(fails ? 1 : 0);
