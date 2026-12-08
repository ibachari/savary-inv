/* Stock déporté STEF dans l'onglet Produits finis + valeur dans le Bilan. Lit la vraie table n8n, écritures simulées.
   NODE_PATH=…/node_modules node tests/stock-stef.cjs (Chrome installé). */
const { chromium } = require("playwright-core"); const { spawn } = require("child_process");
const R = require("path").resolve(__dirname, ".."), PORT = 8824, B = `http://127.0.0.1:${PORT}/`;
let ok = 0, ko = 0; const v = (c, m) => { c ? ok++ : ko++; console.log((c ? "OK  " : "KO  ") + m); };
(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: R, stdio: "ignore" });
  await new Promise(s => setTimeout(s, 800));
  const br = await chromium.launch({ channel: "chrome" });
  for (const w of [390, 1280]) {
    console.log("— " + w + " px");
    const ctx = await br.newContext({ viewport: { width: w, height: 900 } }); const ecrits = [];
    await ctx.route(/n8n\.srv994189/, async r => { const u = new URL(r.request().url());
      if (u.searchParams.get("a") === "lire") return r.continue(); ecrits.push(u.searchParams.get("q")); return r.fulfill({ json: { ok: true } }); });
    await ctx.route(/savary-hub|inventaire-mp-hh|script\.google/, r => r.fulfill({ json: { ok: false } }));
    const p = await ctx.newPage(); const err = []; p.on("pageerror", e => err.push(e.message));
    await p.goto(B + "compter.html?s=pf"); await p.evaluate(() => localStorage.clear()); await p.goto(B + "compter.html?s=pf");
    await p.waitForSelector("#cats [data-c='Stock déporté STEF']");
    v((await p.$$eval("#cats .chip", C => C.map(c => c.dataset.c)))[1] === "Stock déporté STEF", "puce STEF juste après « Tout »"); await p.click("#cats [data-c='Stock déporté STEF']");
    await p.waitForFunction(() => document.querySelector(".row[data-id='280101'] input")?.value === "10", null, { timeout: 20000 });
    v(await p.locator("#liste .row").count() === 5, "5 lignes de palettes STEF");
    v(await p.inputValue(".row[data-id='280102'] input") === "4" && await p.inputValue(".row[data-id='280103'] input") === "1", "quantités 10 / 4 / 1 reprises");
    v(/palettes/.test(await p.textContent(".row[data-id='280101']")) && /576 flans/.test(await p.textContent(".row[data-id='280101']")), "unité palettes + colisage affichés");
    v(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "pas de débordement");
    await p.goto(B + "bilan-valeur.html"); await p.waitForTimeout(6000);
    const txt = await p.textContent("body");
    v(/Palette flan vanille 0,900 kg — Atelier Papilles/.test(txt), "ligne STEF présente dans le Bilan");
    v(/15\D?289,34/.test(txt), "valeur Atelier Papilles = 15 289,34 € (10 × 576 × 2,6544)");
    v(/10 palettes/.test(txt.replace(/\s+/g, " ")), "unité « palettes » en entier dans le Bilan");
    v(!ecrits.length, "aucune écriture");
    v(!err.length, "aucune erreur JS " + err.join(" | "));
    await p.screenshot({ path: `/private/tmp/claude-501/s/522263995847/scratchpad/stef-${w}.png`, fullPage: false });
    await ctx.close();
  }
  await br.close(); srv.kill(); console.log(`\n${ok} OK, ${ko} KO`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
