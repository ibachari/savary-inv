/* « Non stocké » dans compter.html : écritures simulées (rien n'est écrit en vrai), lecture réelle des comptages. */
const { chromium } = require("playwright-core"); const { spawn } = require("child_process");
const R = require("path").resolve(__dirname, ".."), PORT = 8824, B = `http://127.0.0.1:${PORT}/`;
const SHOT = process.env.SHOT || "/tmp";
let ok = 0, ko = 0; const v = (c, m) => { c ? ok++ : ko++; console.log((c ? "OK  " : "KO  ") + m); };
(async () => {
  const srv = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: R, stdio: "ignore" });
  await new Promise(s => setTimeout(s, 800));
  const br = await chromium.launch({ channel: "chrome" });
  for (const w of [390, 1280]) {
    console.log("— " + w + " px");
    const ctx = await br.newContext({ viewport: { width: w, height: 900 } }); const ecrits = [], NSROWS = {};
    await ctx.route(/n8n\.srv994189/, async r => { const u = new URL(r.request().url()), a = u.searchParams.get("a"), q = JSON.parse(u.searchParams.get("q") || "{}");
      if (a === "ecrire") { ecrits.push(q); if (q.zone.startsWith("NS")) NSROWS[q.cle] = q; return r.fulfill({ json: { ok: true } }); }
      if (a === "lire" && q.date === "2000-01-01") return r.fulfill({ json: { ok: true, rows: Object.values(NSROWS) } });
      if (a === "lire") return r.continue(); return r.fulfill({ json: { ok: true } }); });
    await ctx.route(/savary-hub|inventaire-mp-hh|script\.google/, r => r.fulfill({ json: { ok: false } }));
    const p = await ctx.newPage(); const err = []; p.on("pageerror", e => err.push(e.message));
    await p.goto(B + "compter.html?s=mp"); await p.evaluate(() => { localStorage.clear(); localStorage.setItem("inv-mois-v1:mp", JSON.stringify({ who: "Test" })); });
    await p.goto(B + "compter.html?s=mp"); await p.waitForSelector(".row .ns-btn");
    const total0 = Number((await p.textContent("#etat")).match(/\/ (\d+)/)[1]);
    v(await p.locator("#nsf").isHidden(), "puce « Non stockés » cachée au départ");
    // 1) produit avec stock : on le compte 12 puis on le retire
    const id = await p.locator(".row").first().getAttribute("data-id");
    await p.locator(`.row[data-id='${id}'] input`).first().fill("12"); await p.locator(`.row[data-id='${id}'] input`).first().press("Tab");
    await p.click(`[data-ns='${id}']`); await p.waitForSelector("#dlg-ns[open]");
    v(/reste <b>12/.test(await p.innerHTML("#dlg-ns")), "dialogue : il reste 12 en stock");
    await p.screenshot({ path: `${SHOT}/ns-dlg-${w}.png` });
    await p.click("#ns-retirer"); await p.waitForTimeout(400);
    v(await p.locator(`#liste .row[data-id='${id}']`).count() === 0, "retiré de la liste à compter");
    v(Number((await p.textContent("#etat")).match(/\/ (\d+)/)[1]) === total0 - 1, "total à compter diminué de 1");
    v(ecrits.some(e => e.cle === `2000-01-01|NSMMP|${id}` && e.total === 1 && JSON.parse(e.formats).reste === 12), "drapeau envoyé avec reste 12");
    v((await p.textContent("#ns-n")) === "1", "puce « Non stockés » = 1");
    await p.click("#nsf");
    v(/reste 12/.test(await p.textContent(`.row[data-id='${id}']`)), "dans Non stockés : reste 12");
    await p.screenshot({ path: `${SHOT}/ns-liste-${w}.png` });
    // 2) stock compté à 0 → supprimé
    await p.locator(`.row[data-id='${id}'] input`).first().fill("0"); await p.locator(`.row[data-id='${id}'] input`).first().press("Tab"); await p.waitForTimeout(400);
    v(await p.locator(`.row.suppr[data-id='${id}']`).count() === 1, "stock à 0 → supprimé");
    v(ecrits.some(e => e.cle === `2000-01-01|NSMMP|${id}` && JSON.parse(e.formats).reste === 0), "drapeau mis à jour (reste 0)");
    await p.waitForTimeout(1500); v(ecrits.some(e => e.cle.endsWith(`|MMP|${id}`) && e.total === 0), "comptage 0 envoyé (part à HH au prochain Envoyer)");
    // 3) persistance après rechargement (lu dans la table)
    await p.evaluate(k => localStorage.removeItem(k), "inv-ns-v1:mp"); await p.reload(); await p.waitForSelector(".row .ns-btn"); await p.waitForTimeout(2500);
    v(await p.locator(`#liste .row[data-id='${id}']`).count() === 0 && (await p.textContent("#ns-n")) === "1", "relu depuis la table après rechargement");
    // 4) remettre
    await p.click("#nsf"); await p.click(`[data-remettre='${id}']`); await p.waitForTimeout(400);
    v(ecrits.some(e => e.cle === `2000-01-01|NSMMP|${id}` && e.total === 0), "remis : drapeau à 0");
    v(await p.locator("#nsf").isHidden() && await p.locator(`#liste .row[data-id='${id}']`).count() === 1, "remis dans la liste");
    // 5) produit sans stock → suppression directe
    const id2 = await p.locator(".row:not(.ok)").nth(3).getAttribute("data-id");
    await p.click(`[data-ns='${id2}']`); await p.waitForSelector("#dlg-ns[open]", { timeout: 20000 });
    const txt = await p.textContent("#dlg-ns");
    if (/Supprimer de l/.test(txt)) { await p.click("#ns-suppr"); await p.waitForTimeout(400); v(await p.locator(`#liste .row[data-id='${id2}']`).count() === 0, "sans stock : supprimé directement"); }
    else { v(true, "produit 2 avait du stock (" + txt.match(/reste[^)]*\)/i)?.[0] + ") : annulé"); await p.click("#ns-non"); }
    const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); v(!ov, "pas de débordement horizontal");
    v(!err.length, "aucune erreur JS " + err.join(" | "));
    await p.screenshot({ path: `${SHOT}/ns-fin-${w}.png` });
    await ctx.close();
  }
  await br.close(); srv.kill(); console.log(`\n${ok} OK, ${ko} KO`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
