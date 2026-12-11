/* Après l'envoi Slack : pose le marqueur du mois (rappel ou relance) SEULEMENT si Slack a accepté le message.
   Slack répond 200 même en cas de refus (ok:false, ex. not_in_channel) : on échoue alors bruyamment, sans marqueur,
   et la planification retentera le prochain jour ouvré. */
const r = $input.first().json;
const d = $('Décider').first().json;
if (r.ok !== true) throw new Error(`Slack a refusé le ${d.type} : ${r.error || 'réponse inattendue'}`);
const memoire = $getWorkflowStaticData('global');
memoire.mois = memoire.mois || {};
memoire.mois[d.mois] = memoire.mois[d.mois] || {};
memoire.mois[d.mois][d.type] = new Date().toISOString();
for (const k of Object.keys(memoire.mois).sort().slice(0, -3)) delete memoire.mois[k];   // on garde 3 mois
return [{json: {envoye: d.type, mois: d.mois, le: memoire.mois[d.mois][d.type]}}];
