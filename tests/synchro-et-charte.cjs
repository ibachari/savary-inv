/* Garde-fou : synchro en échec visible, bouton « Envoyer », charte Savary, « Vider » sécurisé.
   Aucun appel réel : n8n, Apps Script, relais Hello Harel et portail sont simulés par Playwright.
   Lancer depuis la racine du dépôt :
     npm i playwright-core   (dans un dossier temporaire, puis NODE_PATH=<ce dossier>/node_modules)
     node tests/synchro-et-charte.cjs
   Sort en code 1 au premier contrôle raté. */
const { chromium } = require("playwright-core");
const { spawn } = require("child_process");
const path = require("path");

const RACINE = path.resolve(__dirname, "..");
const PORT = 8817, BASE = `http://127.0.0.1:${PORT}/`;
let ok = 0;
const verif = (cond, msg) => { if (!cond) { console.error("ÉCHEC : " + msg); process.exit(1); } ok++; console.log("ok  " + msg); };

/* réseau simulé ; ECRIRE / CLASSEUR : true = accepté, false = rejet serveur */
let ECRIRE = false, CLASSEUR = false, LIRE_LENT = 0;
async function simuler(ctx, signaux) {
  await ctx.addInitScript(() => { window.SavaryTuto = { signaler: m => (window.__signaux ||= []).push(m) }; try { localStorage.setItem("svc", ""); } catch (e) {} });
  await ctx.route(/fonts\.googleapis|fonts\.gstatic/, r => { signaux.polices++; r.abort(); });
  await ctx.route(/savary-hub/, r => r.fulfill({ status: 200, contentType: "application/javascript", body: "" }));
  await ctx.route(/n8n\.srv994189/, async r => {
    const u = new URL(r.request().url());
    if (u.searchParams.get("a") === "lire") { await new Promise(s => setTimeout(s, LIRE_LENT)); return r.fulfill({ json: { rows: [] } }); }
    if (u.searchParams.get("a") === "ecrire") { await new Promise(s => setTimeout(s, 300)); return ECRIRE ? r.fulfill({ json: { ok: true } }) : r.fulfill({ status: 500, body: "<html>erreur</html>" }); }
    return r.fulfill({ json: { ok: true } });
  });
  await ctx.route(/script\.google\.com/, r => {
    if (r.request().method() === "GET") { const cb = new URL(r.request().url()).searchParams.get("callback");   // repli JSONP de la page
      return cb ? r.fulfill({ contentType: "application/javascript", body: cb + '({"ok":false})' }) : r.fulfill({ json: { ok: false } }); }          // catalogue : la copie de secours sert
    return CLASSEUR ? r.fulfill({ json: { ok: true, recus: 1 } }) : r.abort("connectionrefused");
  });
  await ctx.route(/inventaire-mp-hh\.paul-5af\.workers\.dev/, r => r.fulfill({ json: { ok: false, erreur: "simulé" } }));
}

async function hauteur(page, sel) { const b = await page.locator(sel).boundingBox(); return b ? b.height : 0; }

async function scenario(browser, largeur) {
  const signaux = { polices: 0 };
  const ctx = await browser.newContext({ viewport: { width: largeur, height: largeur < 600 ? 844 : 900 }, hasTouch: largeur < 600 });
  await simuler(ctx, signaux);
  const page = await ctx.newPage();
  const erreursJs = []; page.on("pageerror", e => erreursJs.push(e.message + " @ " + page.url() + " " + String(e.stack).slice(0, 600)));
  page.on("dialog", d => d.accept("Test"));
  console.log(`\n— ${largeur} px —`);

  /* coquille : charte, onglets tactiles */
  await page.goto(BASE + "index.html#mp");
  const police = await page.locator("nav button").first().evaluate(e => getComputedStyle(e).fontFamily);
  verif(!/Plex|Barlow/.test(police), "coquille en police système");
  verif(await hauteur(page, "nav button >> nth=0") >= 44, "onglets ≥ 44 px");

  /* comptage MP : échec de synchro */
  ECRIRE = false; LIRE_LENT = 0;
  await page.goto(BASE + "compter.html?s=mp");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("inv-mois-v1:mp", JSON.stringify({ who: "Test" })); });
  await page.goto(BASE + "compter.html?s=mp");
  await page.waitForSelector("#liste input");
  verif((await page.textContent("#valider")).trim() === "Envoyer", "bouton « Envoyer » (plus « Valider »)");
  const champ = page.locator("#liste input").first();
  await champ.fill("12"); await champ.press("Tab");
  await page.waitForSelector("#alerte-sync:not([hidden])", { timeout: 5000 });
  verif((await page.textContent("#alerte-sync")).includes("Synchro en échec (données conservées)"), "bandeau rouge « Synchro en échec (données conservées) »");
  verif(!/enregistré$/.test((await page.textContent("#etat")).trim()), "jamais « enregistré » tant qu'une saisie attend");
  verif(await hauteur(page, "#reessayer") >= 44, "« Réessayer » ≥ 44 px");
  verif((await page.evaluate(() => window.__signaux || [])).length === 1, "agent de suivi prévenu une fois");
  await page.screenshot({ path: path.join(process.env.CAPTURES || "/tmp", `echec-${largeur}.png`) });

  /* lecture réussie pendant que l'écriture échoue : ne doit pas rassurer à tort (cause du faux « relié ») */
  await page.evaluate(() => lire());
  await page.waitForTimeout(400);
  verif(!(await page.locator("#alerte-sync").isHidden()), "une lecture réussie ne masque pas l'échec");

  /* réseau rétabli : Réessayer */
  ECRIRE = true;
  await page.click("#reessayer");
  await page.waitForSelector("#alerte-sync[hidden]", { state: "attached", timeout: 5000 });
  verif((await page.textContent("#etat")).includes("enregistré"), "après « Réessayer » : enregistré, bandeau masqué");

  /* rechargement avec une saisie en attente : lecture rapide, écriture qui échoue */
  ECRIRE = false;
  await champ.fill("13"); await champ.press("Tab");
  await page.waitForSelector("#alerte-sync:not([hidden])", { timeout: 5000 });
  await page.reload(); await page.waitForSelector("#liste input");
  await page.waitForTimeout(2000);
  verif(!(await page.locator("#alerte-sync").isHidden()), "après rechargement, la saisie non partie reste signalée");

  /* ancienne page consommables : charte, Envoyer, Vider, synchro */
  CLASSEUR = false;
  await page.evaluate(() => { const j = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10); localStorage.setItem("op:" + j, "Test"); });
  await page.goto(BASE + "consommables.html");
  await page.waitForSelector("#push");
  verif((await page.textContent("#push")).trim() === "Envoyer", "consommables : bouton « Envoyer »");
  const reset = page.locator("#reset");
  verif(await hauteur(page, "#reset") >= 44, "« Vider le comptage du jour » ≥ 44 px");
  verif(/rgb\(181, 18, 31\)/.test(await reset.evaluate(e => getComputedStyle(e).backgroundColor)), "« Vider » en rouge");
  let message = ""; page.removeAllListeners("dialog"); page.on("dialog", d => { message = d.message(); d.dismiss(); });
  await page.evaluate(() => { state = { "x": { c: 1 } }; });
  await reset.click(); await page.waitForTimeout(200);
  verif(/définitive/.test(message) && /1 produit/.test(message), "« Vider » demande une confirmation explicite");
  verif(await page.evaluate(() => Object.keys(state).length) === 1, "refuser la confirmation ne vide rien");
  await page.evaluate(() => { state = {}; });
  page.removeAllListeners("dialog"); page.on("dialog", d => d.accept("Test"));
  const premier = page.locator(".row .qty, .row input[type=number]").first();
  if (await premier.count()) {
    await premier.fill("3"); await premier.press("Tab");
    await page.waitForSelector("#alerte-sync:not([hidden])", { timeout: 8000 });
    verif((await page.textContent("#syncbtn")).includes("Synchro en échec"), "consommables : badge « Synchro en échec (données conservées) »");
    verif(await hauteur(page, "#reessayer") >= 44, "consommables : « Réessayer » ≥ 44 px");
    CLASSEUR = true; await page.click("#reessayer");
    await page.waitForSelector("#alerte-sync[hidden]", { state: "attached", timeout: 8000 });
    verif(true, "consommables : « Réessayer » renvoie et masque l'alerte");
  }
  verif(signaux.polices === 0, "aucune police Google chargée");
  verif(!erreursJs.length, "aucune erreur JavaScript (" + erreursJs.join(" | ") + ")");
  await ctx.close();
}

(async () => {
  const serveur = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: RACINE, stdio: "ignore" });
  await new Promise(s => setTimeout(s, 800));
  const browser = await chromium.launch();
  try { await scenario(browser, 390); await scenario(browser, 1280); }
  finally { await browser.close(); serveur.kill(); }
  console.log(`\n${ok} contrôles réussis`);
})().catch(e => { console.error(e); process.exit(1); });
