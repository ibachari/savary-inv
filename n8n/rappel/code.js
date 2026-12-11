/* Rappel d'inventaire mensuel des consommables — nœud « Décider » du workflow
   « Inventaire — rappel mensuel (lecture seule) ». Deux entrées :
   - la planification (lun→ven 9 h, Paris) : décide s'il faut un rappel ou une relance dans #prod-emballage ;
   - le webhook GET inventaire-rappel : état pour le bandeau de l'app (n'envoie JAMAIS rien sur Slack).
     ?date=AAAA-MM-JJ&essai=1[&rappel=ISO][&relance=ISO] = exécution à blanc de la décision planifiée à cette date.

   Règles (vote du jury, 11/12/2026) :
   - échéance fixe : le JOUR_ECHEANCE de chaque mois (pas de cadence devinée) ;
   - « déjà fait » = lignes du mois dans l'onglet Inventaires du classeur, c.-à-d. un vrai appui sur « Envoyer »
     des consommables. JAMAIS les comptages de la table n8n (ils sont synchronisés à chaque saisie) ;
   - au plus un rappel et une relance par mois : marqueur dans la mémoire du workflow, posé APRÈS un envoi réussi
     (nœud « Marquer »), vérifié ici avant chaque envoi. Seule la planification écrit cette mémoire ;
   - rien le week-end ni les jours fériés ;
   - lecture seule : le classeur et la table ne sont que lus, rien n'est écrit dans Hello Harel. */
const JOUR_ECHEANCE = 25;
const CANAL = 'prod-emballage';
const LIEN = 'https://ibachari.github.io/savary-inv/compter.html?s=co';
const CLASSEUR = 'https://script.google.com/macros/s/AKfycbzIhPZnwo3rPl2dNxVK0VTRii2EiRQEtt68mEFoLvzm3RilfeI3WRfo79ZNUx-vvQhG/exec';
const JETON_CLASSEUR = '553171';
const TABLE = 'https://n8n.srv994189.hstgr.cloud/webhook/inventaire-mp';
const JETON_TABLE = '6479e2122ab6';
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const entree = $input.first().json;
const webhook = entree.query !== undefined;
const q = entree.query || {};
const simule = webhook && /^\d{4}-\d{2}-\d{2}$/.test(q.date || '');
const essai = webhook && q.essai === '1';
const auj = simule ? q.date : $now.setZone('Europe/Paris').toISODate();
const maintenant = simule ? Date.parse(auj + 'T09:00:00+01:00') : $now.toMillis();
const mois = auj.slice(0, 7), jour = Number(auj.slice(8, 10));
const nomMois = MOIS[Number(mois.slice(5)) - 1];
const echeance = `${mois}-${String(JOUR_ECHEANCE).padStart(2, '0')}`;
const dmy = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

/* Jours fériés (France métropolitaine) : fixes + dépendant de Pâques. */
function feries(an) {
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), jo = ((h + l - 7 * m + 114) % 31) + 1;
  const paques = Date.UTC(an, mo - 1, jo), j = (n) => new Date(paques + n * 864e5).toISOString().slice(0, 10);
  return new Set([`${an}-01-01`, j(1), `${an}-05-01`, `${an}-05-08`, j(39), j(50), `${an}-07-14`, `${an}-08-15`, `${an}-11-01`, `${an}-11-11`, `${an}-12-25`]);
}
const dow = new Date(auj + 'T12:00:00Z').getUTCDay();
const ouvre = dow !== 0 && dow !== 6 && !feries(Number(auj.slice(0, 4))).has(auj);

/* Mémoire persistante (marqueurs). Les exécutions du webhook la lisent sans jamais la modifier. */
const memoire = $getWorkflowStaticData('global');
const reel = webhook ? (memoire.mois || {})[mois] || {} : ((memoire.mois ||= {})[mois] ||= {});
const marques = essai ? {rappel: q.rappel || null, relance: q.relance || null, fait: null} : reel;

const http = (url) => this.helpers.httpRequest({url, json: true, timeout: 30000});

/* « Déjà fait » : une ligne du mois dans l'onglet Inventaires du classeur (écrite par « Envoyer »). */
async function consoEnvoyee() {
  if (marques.fait) return {fait: true, date: marques.fait};
  const jours = [];
  for (let d = 1; d <= jour; d++) jours.push(`${mois}-${String(d).padStart(2, '0')}`);
  let trouve = null;
  for (let i = 0; i < jours.length && !trouve; i += 12) {   // par paquets : Apps Script limite les exécutions simultanées
    const lots = await Promise.all(jours.slice(i, i + 12).map(async (d) => {
      const r = await http(`${CLASSEUR}?action=inventaire&token=${JETON_CLASSEUR}&date=${d}`);
      if (!r || r.ok !== true) throw new Error(`classeur illisible pour le ${d} : ${(r && r.error) || 'réponse vide'}`);
      return (r.lignes || []).length ? d : null;
    }));
    trouve = lots.find(Boolean) || null;
  }
  return {fait: !!trouve, date: trouve};
}

/* Pour info : ce qui est compté ce mois-ci en matières premières et produits finis (clé AAAA-MM-01 de la table). */
async function autresVolets() {
  try {
    const r = await http(`${TABLE}?token=${JETON_TABLE}&a=lire&q=${encodeURIComponent(JSON.stringify({date: mois + '-01'}))}`);
    const n = {MMP: 0, MPF: 0};
    for (const x of r.rows || []) {
      const [d, z] = String(x.cle || '').split('|');
      if (d !== mois + '-01' || !(z in n)) continue;
      let f = {}; try { f = JSON.parse(x.formats || '{}'); } catch (e) {}
      if (!f._vide) n[z]++;
    }
    const t = (k) => n[k] ? `${n[k]} produit${n[k] > 1 ? 's' : ''} compté${n[k] > 1 ? 's' : ''}` : '*rien de compté*';
    return {mp: n.MMP, pf: n.MPF, texte: `Pour info, en ${nomMois} : matières premières ${t('MMP')}, produits finis ${t('MPF')}.`};
  } catch (e) { return {mp: null, pf: null, texte: ''}; }
}

const etat = {mois, echeance, jour: auj, ouvre, rappel: marques.rappel || null, relance: marques.relance || null};
if (jour < JOUR_ECHEANCE) return [{json: {...etat, poster: false, aFaire: false, motif: `échéance le ${dmy(echeance)}`}}];

const conso = await consoEnvoyee();
if (conso.fait) {
  if (!webhook && !reel.fait) reel.fait = conso.date;
  return [{json: {...etat, poster: false, aFaire: false, fait: true, envoyeLe: conso.date, motif: 'inventaire des consommables déjà envoyé ce mois-ci'}}];
}
const retard = !!marques.rappel || jour > JOUR_ECHEANCE;

/* Bandeau de l'app : état seulement. */
if (webhook && !essai) return [{json: {...etat, poster: false, aFaire: true, fait: false, retard}}];

/* Décision planifiée (ou son essai à blanc). */
const refus = (motif) => [{json: {...etat, poster: false, aFaire: true, fait: false, motif}}];
if (!ouvre) return refus('week-end ou jour férié');
let type;
if (!marques.rappel) type = 'rappel';
else if (!marques.relance && maintenant - Date.parse(marques.rappel) >= 23 * 3600e3) type = 'relance';
else return refus(marques.relance ? 'rappel et relance déjà envoyés ce mois-ci' : 'relance prévue 24 h après le rappel');

const autres = await autresVolets();
const lien = `<${LIEN}|Ouvrir l'inventaire des consommables>`;
const texte = (type === 'rappel'
  ? [`:clipboard: *Inventaire des consommables de ${nomMois} à faire*`,
     `C'est le jour prévu (le ${JOUR_ECHEANCE} du mois) et rien n'a encore été envoyé. Comptez les produits puis appuyez sur « Envoyer ».`]
  : [`:warning: *Relance : l'inventaire des consommables de ${nomMois} n'est toujours pas envoyé*`,
     `Rappel du ${dmy(marques.rappel.slice(0, 10))} resté sans suite. Comptez les produits puis appuyez sur « Envoyer ».`]
).concat([lien, autres.texte].filter(Boolean)).join('\n');

return [{json: {...etat, poster: !essai, essai, type, aFaire: true, fait: false, channel: CANAL, texte}}];
