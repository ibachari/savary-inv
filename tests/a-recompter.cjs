const { chromium } = require("playwright-core"); const { spawn } = require("child_process");
const R = require("path").resolve(__dirname, ".."), PORT = 8823, B = `http://127.0.0.1:${PORT}/`;
let ok = 0, ko = 0; const v = (c, m) => { c ? ok++ : ko++; console.log((c ? "OK  " : "KO  ") + m); };
(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: R, stdio: "ignore" });
  await new Promise(s => setTimeout(s, 800));
  const br = await chromium.launch({ channel: "chrome" });
  for (const w of [390, 1280]) {
    console.log("— " + w + " px");
    const ctx = await br.newContext({ viewport: { width: w, height: 900 } }); let ecrits = [];
    await ctx.route(/n8n\.srv994189/, async r => { const u = new URL(r.request().url());
      if (u.searchParams.get("a") === "ecrire") { ecrits.push(JSON.parse(u.searchParams.get("q"))); return r.fulfill({ json: { ok: true } }); }
      if (u.searchParams.get("a") === "lire") return r.continue(); return r.fulfill({ json: { ok: true } }); });
    await ctx.route(/savary-hub|inventaire-mp-hh|script\.google/, r => r.fulfill({ json: { ok: false } }));
    const p = await ctx.newPage(); const err = []; p.on("pageerror", e => err.push(e.message));
    await p.goto(B + "compter.html?s=mp"); await p.evaluate(() => { localStorage.clear(); localStorage.setItem("inv-mois-v1:mp", JSON.stringify({ who: "Test" })); });
    await p.goto(B + "compter.html?s=mp");
    await p.waitForFunction(() => !document.querySelector("#arc").hidden, null, { timeout: 20000 });
    v((await p.textContent("#arc-n")) === "19", "puce « À recompter » = 19 (" + await p.textContent("#arc-n") + ")");
    v(/19 à recompter/.test(await p.textContent("#etat")), "état : 19 à recompter");
    await p.click("#arc");
    v(await p.locator("#liste .row").count() === 19, "filtre : 19 lignes (" + await p.locator("#liste .row").count() + ")");
    v(await p.locator("#liste .row.manque .bas", { hasText: "À recompter" }).count() === 19, "19 lignes marquées en rouge");
    v(await p.locator(".row[data-id='1310'] .note").textContent().then(t => /FRAISE/.test(t)), "motif framboise/fraise affiché");
    v(await p.locator(".row[data-id='1313']").count() === 0, "orange sanguine pas à recompter");
    const champ = p.locator(".row[data-id='523'] input"); await champ.fill("40"); await champ.press("Tab");
    await p.waitForTimeout(3500);
    v((await p.textContent("#arc-n")) === "18", "après comptage de la mangue : 18 (" + await p.textContent("#arc-n") + ")");
    v(ecrits.some(e => e.cle === "2026-12-01|MMP|523" && e.total === 40), "comptage envoyé (simulé, rien écrit en vrai)");
    await p.click("#arc"); await p.fill("#q", "ravifruit");
    v(await p.locator("#liste .row").count() >= 4 && await p.locator(".row[data-id='1391']").count() === 1, "4 purées Ravifruit ajoutées visibles");
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); v(!ov, "pas de débordement horizontal");
    v(!err.length, "aucune erreur JS " + err.join(" | "));
    await p.screenshot({ path: `/private/tmp/claude-501/s/522263995847/scratchpad/arc-${w}.png` });
    await ctx.close();
  }
  await br.close(); srv.kill(); console.log(`\n${ok} OK, ${ko} KO`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
