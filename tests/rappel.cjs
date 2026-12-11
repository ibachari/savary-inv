/* Garde-fou du rappel mensuel (n8n/rappel/code.js + marquer.js), sans réseau ni Slack :
   le code des nœuds n8n tourne ici avec un classeur et une table simulés.
   node tests/rappel.cjs */
const fs = require("fs"), path = require("path");
const D = path.resolve(__dirname, "../n8n/rappel");
const CODE = fs.readFileSync(path.join(D, "code.js"), "utf8"), MARQUER = fs.readFileSync(path.join(D, "marquer.js"), "utf8");
let ok = 0, ko = 0; const v = (c, m) => { c ? ok++ : ko++; console.log((c ? "OK  " : "KO  ") + m); };

/* classeur : { "AAAA-MM-JJ": nb de lignes } ; table : lignes de la table n8n */
function monde({ classeur = {}, table = [], panne = false } = {}) {
  const appels = [];
  const helpers = { httpRequest: async ({ url }) => {
    appels.push(url); const u = new URL(url);
    if (u.host === "script.google.com") { if (panne) return { ok: false, error: "quota" }; const d = u.searchParams.get("date"); return { ok: true, date: d, lignes: Array(classeur[d] || 0).fill({ n: "x" }) }; }
    if (u.pathname.endsWith("/inventaire-mp")) return { ok: true, rows: table };
    throw new Error("URL inattendue " + url);
  } };
  return { helpers, appels };
}
async function decider({ jour, query, memoire, m }) {
  const $input = { first: () => ({ json: query ? { query, headers: {} } : { timestamp: jour } }) };
  const $now = { setZone: () => ({ toISODate: () => jour }), toMillis: () => Date.parse(jour + "T09:00:00+01:00") };
  const f = new Function("$input", "$now", "$getWorkflowStaticData", "return (async function(){" + CODE + "\n}).call(this)");
  const r = await f.call({ helpers: m.helpers }, $input, $now, () => memoire);
  return r[0].json;
}
async function marquer(memoire, dec, slack) {
  const f = new Function("$input", "$", "$getWorkflowStaticData", "return (function(){" + MARQUER + "\n}).call(this)");
  return f({ first: () => ({ json: slack }) }, () => ({ first: () => ({ json: dec }) }), () => memoire)[0].json;
}
const ligne = (cle, total, formats = "{}") => ({ cle, total, formats });

(async () => {
  const mem = {};
  const table = [ligne("2027-01-01|MMP|12", 4), ligne("2027-01-01|MMP|13", 2), ligne("2027-01-01|MMP|14", 0, '{"_vide":1}'), ligne("2027-01-01|MCO|5", 9), ligne("2026-12-01|MPF|3", 1)];
  // Janvier 2027 : le 25 est un lundi. Des comptages conso existent dans la table, mais rien n'a été « Envoyé ».
  let m = monde({ table });
  let r = await decider({ jour: "2027-01-22", memoire: mem, m });
  v(!r.poster && !r.aFaire && m.appels.length === 0, "avant le 25 : rien, et aucun appel au classeur");
  r = await decider({ jour: "2027-01-25", memoire: mem, m });
  v(r.poster && r.type === "rappel" && r.channel === "prod-emballage", "le 25 sans envoi : rappel dans #prod-emballage");
  v(r.texte.includes("https://ibachari.github.io/savary-inv/compter.html?s=co") && r.texte.includes("« Envoyer »"), "message : lien direct compter.html?s=co + mot de l'écran « Envoyer »");
  v(/matières premières 2 produits comptés, produits finis \*rien de compté\*/.test(r.texte), "message : MP et PF du mois (clé AAAA-MM-01, lignes vidées exclues)");
  v(r.texte.split("\n").length <= 4, "message court (4 lignes au plus)");
  v(m.appels.filter(u => u.includes("script.google")).length === 25, "« déjà fait » lu dans le classeur jour par jour (25 jours)");
  v(!mem.mois["2027-01"].rappel, "pas de marqueur tant que Slack n'a pas accepté");
  let err = null; try { await marquer(mem, r, { ok: false, error: "not_in_channel" }); } catch (e) { err = e.message; }
  v(/not_in_channel/.test(err || "") && !mem.mois["2027-01"].rappel, "Slack refuse : échec visible, aucun marqueur");
  await marquer(mem, r, { ok: true });
  v(!!mem.mois["2027-01"].rappel, "Slack accepte : marqueur « rappel » posé");
  mem.mois["2027-01"].rappel = "2027-01-25T08:00:05.000Z";
  r = await decider({ jour: "2027-01-25", memoire: mem, m: monde({ table }) });
  v(!r.poster, "relancé le même jour : pas de second rappel (" + r.motif + ")");
  r = await decider({ jour: "2027-01-26", memoire: mem, m: monde({ table }) });
  v(r.poster && r.type === "relance" && /Rappel du 25\/01/.test(r.texte), "le lendemain sans envoi : relance");
  await marquer(mem, r, { ok: true });
  r = await decider({ jour: "2027-01-27", memoire: mem, m: monde({ table }) });
  v(!r.poster && /déjà envoyés/.test(r.motif), "ensuite : plus rien ce mois-ci (au plus 1 rappel + 1 relance)");

  // Envoi fait : rien
  const mem2 = {};
  m = monde({ classeur: { "2027-02-03": 120 }, table });
  r = await decider({ jour: "2027-02-25", memoire: mem2, m });
  v(!r.poster && r.fait && r.envoyeLe === "2027-02-03", "inventaire envoyé le 03 : ni rappel ni relance");
  v(mem2.mois["2027-02"].fait === "2027-02-03", "« fait » mémorisé pour le mois");
  m = monde(); r = await decider({ jour: "2027-02-26", memoire: mem2, m });
  v(!r.poster && m.appels.length === 0, "mois déjà fait : plus aucune lecture du classeur");

  // Week-end et fériés (décembre 2026 : 25 = vendredi férié, 26-27 = week-end)
  for (const j of ["2026-12-25", "2026-12-26", "2026-12-27"]) {
    r = await decider({ jour: j, memoire: {}, m: monde() }); v(!r.poster && /week-end|férié/.test(r.motif), j + " : rien (" + r.motif + ")");
  }
  r = await decider({ jour: "2026-12-28", memoire: {}, m: monde() }); v(r.poster && r.type === "rappel", "2026-12-28 (lundi) : rappel");
  r = await decider({ jour: "2027-05-06", memoire: {}, m: monde() }); v(!r.poster, "2027-05-06 (Ascension) : rien");

  // Classeur illisible : on n'invente pas, l'exécution échoue (visible dans n8n)
  err = null; try { await decider({ jour: "2027-03-25", memoire: {}, m: monde({ panne: true }) }); } catch (e) { err = e.message; }
  v(/classeur illisible/.test(err || ""), "classeur illisible : échec visible, aucun message");

  // Webhook de l'app : jamais de Slack, jamais d'écriture dans la mémoire
  const mem3 = { mois: { "2027-01": { rappel: "2027-01-25T08:00:00.000Z" } } }, avant = JSON.stringify(mem3);
  r = await decider({ jour: "2027-01-28", query: {}, memoire: mem3, m: monde({ table }) });
  v(!r.poster && r.aFaire && r.retard, "bandeau : à faire, en retard");
  v(JSON.stringify(mem3) === avant, "bandeau : la mémoire des marqueurs n'est pas modifiée");
  r = await decider({ jour: "2027-04-20", query: { date: "2027-04-26", essai: "1" }, memoire: {}, m: monde({ table }) });
  v(!r.poster && r.essai && r.type === "rappel" && r.texte, "essai à blanc : message calculé, rien envoyé");
  r = await decider({ jour: "2027-04-20", query: { date: "2027-04-27", essai: "1", rappel: "2027-04-26T07:00:00.000Z" }, memoire: {}, m: monde({ table }) });
  v(!r.poster && r.type === "relance", "essai à blanc de la relance");

  console.log(`\n${ok} OK, ${ko} KO`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
