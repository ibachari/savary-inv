/* Bandeau « Inventaire de <mois> à faire » de compter.html?s=co, téléphone (390 px) et ordinateur.
   Toutes les écritures sont simulées (table n8n, classeur, annonce Slack, Hello Harel) ; seules les lectures passent.
   NODE_PATH=~/.claude/tools/agicap-browser/node_modules node tests/rappel-bandeau.cjs */
const { chromium } = require("playwright-core"); const { spawn } = require("child_process");
const R = require("path").resolve(__dirname, ".."), PORT = 8825, B = `http://127.0.0.1:${PORT}/`;
const SHOT = process.env.SHOT || "/tmp";
let ok = 0, ko = 0; const v = (c, m) => { c ? ok++ : ko++; console.log((c ? "OK  " : "KO  ") + m); };
const mois = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 7);
(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: R, stdio: "ignore" });
  await new Promise(s => setTimeout(s, 800));
  const br = await chromium.launch({ channel: "chrome" });
  for (const w of [390, 1280]) {
    console.log("— " + w + " px");
    const ctx = await br.newContext({ viewport: { width: w, height: 900 } });
    let etat = { mois, echeance: mois + "-25", aFaire: true, fait: false, retard: false }, appelsRappel = 0; const slack = [], classeur = [];
    await ctx.route(/n8n\.srv994189/, async r => { const u = new URL(r.request().url());
      if (u.pathname.endsWith("/inventaire-rappel")) { appelsRappel++; return r.fulfill({ json: etat }); }
      if (u.pathname.endsWith("/inventaire-mp") && u.searchParams.get("a") === "lire") return r.continue();
      if (u.pathname.includes("inventaire-emballage")) slack.push(1);
      return r.fulfill({ json: { ok: true } }); });
    await ctx.route(/script\.google/, r => r.request().method() === "GET" ? r.continue() : (classeur.push(1), r.fulfill({ json: { ok: true, recus: 1, sousMin: [] } })));
    await ctx.route(/inventaire-mp-hh|savary-hub/, r => r.fulfill({ json: { ok: true, inventaire: "TEST", produits: 1, url: "#" } }));
    const p = await ctx.newPage(); const err = []; p.on("pageerror", e => err.push(e.message)); p.on("dialog", d => d.accept());
    await p.goto(B + "compter.html?s=co"); await p.evaluate(() => { localStorage.clear(); localStorage.setItem("inv-mois-v1:co", JSON.stringify({ who: "Test" })); });
    await p.goto(B + "compter.html?s=co"); await p.waitForSelector(".row input", { timeout: 30000 }); await p.waitForTimeout(500);
    const ban = p.locator("#rappel");
    v(await ban.isVisible(), "échéance atteinte, rien d'envoyé : bandeau visible");
    const t = await ban.textContent();
    v(/Inventaire de .+ à faire/.test(t) && t.includes("« Envoyer »"), "texte : « Inventaire de … à faire … « Envoyer » » (" + t.trim() + ")");
    const bb = await ban.boundingBox(); v(bb.height < 80, "bandeau discret (" + Math.round(bb.height) + " px de haut)");
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); v(!ov, "pas de débordement horizontal");
    await p.screenshot({ path: `${SHOT}/rappel-afaire-${w}.png` });
    // la saisie n'est pas bloquée
    const inp = p.locator(".row input").first(); await inp.fill("3"); await inp.press("Tab"); await p.waitForTimeout(300);
    v(await p.locator(".row.ok").count() >= 1, "saisie possible avec le bandeau affiché");
    // Envoyer → le bandeau disparaît
    await p.click("#valider"); await p.waitForSelector("#dlg-hh[open]", { timeout: 20000 });
    v(classeur.length >= 1 && slack.length >= 1, "Envoyer : classeur et annonce appelés (simulés)");
    v(await ban.isHidden(), "après « Envoyer » : bandeau disparu");
    await p.click("#hh-ok");
    const n0 = appelsRappel; await p.reload(); await p.waitForSelector(".row input", { timeout: 30000 }); await p.waitForTimeout(800);
    v(await ban.isHidden() && appelsRappel === n0, "rechargé : reste caché, plus d'appel au rappel ce mois-ci");
    // en retard
    etat = { ...etat, retard: true }; await p.evaluate(() => localStorage.removeItem("inv-rappel-v1")); await p.reload(); await p.waitForSelector(".row input", { timeout: 30000 }); await p.waitForTimeout(800);
    v(await ban.isVisible() && /en retard/.test(await ban.textContent()) && await ban.evaluate(e => e.classList.contains("retard")), "relance passée : « en retard », liseré rouge");
    await p.screenshot({ path: `${SHOT}/rappel-retard-${w}.png` });
    // déjà envoyé (autre appareil) → caché
    etat = { mois, echeance: mois + "-25", aFaire: false, fait: true }; await p.evaluate(() => localStorage.removeItem("inv-rappel-v1")); await p.reload(); await p.waitForSelector(".row input", { timeout: 30000 }); await p.waitForTimeout(800);
    v(await ban.isHidden(), "inventaire déjà envoyé : pas de bandeau");
    // avant l'échéance → caché
    etat = { mois, echeance: mois + "-25", aFaire: false }; await p.evaluate(() => localStorage.removeItem("inv-rappel-v1")); await p.reload(); await p.waitForSelector(".row input", { timeout: 30000 }); await p.waitForTimeout(800);
    v(await ban.isHidden(), "avant l'échéance : pas de bandeau");
    // matières premières : pas de bandeau ni d'appel
    const n1 = appelsRappel; await p.goto(B + "compter.html?s=mp"); await p.waitForSelector(".row input", { timeout: 30000 }); await p.waitForTimeout(800);
    v(await ban.isHidden() && appelsRappel === n1, "onglet Matières premières : ni bandeau ni appel");
    v(!err.length, "aucune erreur JS " + err.join(" | "));
    await ctx.close();
  }
  await br.close(); srv.kill(); console.log(`\n${ok} OK, ${ko} KO`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
