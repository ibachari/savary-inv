// code.js + marquer.js → rappel.json (corps accepté par l'API n8n : POST /api/v1/workflows ou PUT /api/v1/workflows/<id>).
import { readFileSync, writeFileSync } from 'node:fs';
const ici = new URL('.', import.meta.url);
const lire = (f) => readFileSync(new URL(f, ici), 'utf8');
const planifie = process.argv.includes('--sans-planification') ? { disabled: true } : {};

const wf = {
  name: 'Inventaire — rappel mensuel des consommables (lecture seule)',
  settings: { executionOrder: 'v1', timezone: 'Europe/Paris', callerPolicy: 'workflowsFromSameOwner' },
  nodes: [
    { id: 'r1', name: 'Jours ouvrés 9 h', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0], ...planifie,
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '0 9 * * 1-5' }] } } },
    { id: 'r2', name: 'État pour l\'app', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 220], webhookId: '7ea0313e-1585-47ba-a38a-33503f45d2a8',
      parameters: { httpMethod: 'GET', path: 'inventaire-rappel', responseMode: 'lastNode', responseData: 'firstEntryJson', options: { allowedOrigins: '*' } } },
    { id: 'r3', name: 'Décider', type: 'n8n-nodes-base.code', typeVersion: 2, position: [240, 100],
      parameters: { mode: 'runOnceForAllItems', jsCode: lire('code.js') } },
    { id: 'r4', name: 'Envoyer sur Slack ?', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [460, 100],
      parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: [{ id: 'c1', leftValue: '={{ $json.poster }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and' }, options: {} } },
    { id: 'r5', name: 'Poster dans #prod-emballage', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: [680, 0],
      credentials: { httpHeaderAuth: { id: 'Y363bYdntvl2Y5Fd', name: 'Slack Savary Bot' } },
      parameters: { method: 'POST', url: 'https://slack.com/api/chat.postMessage', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: '={{ JSON.stringify({ channel: $json.channel, text: $json.texte, username: "Inventaire emballages", icon_emoji: ":clipboard:", unfurl_links: false }) }}',
        options: {} } },
    { id: 'r6', name: 'Marquer', type: 'n8n-nodes-base.code', typeVersion: 2, position: [900, 0],
      parameters: { mode: 'runOnceForAllItems', jsCode: lire('marquer.js') } },
    { id: 'r7', name: 'Rien à envoyer', type: 'n8n-nodes-base.noOp', typeVersion: 1, position: [680, 220], parameters: {} },
  ],
  connections: {
    'Jours ouvrés 9 h': { main: [[{ node: 'Décider', type: 'main', index: 0 }]] },
    'État pour l\'app': { main: [[{ node: 'Décider', type: 'main', index: 0 }]] },
    'Décider': { main: [[{ node: 'Envoyer sur Slack ?', type: 'main', index: 0 }]] },
    'Envoyer sur Slack ?': { main: [[{ node: 'Poster dans #prod-emballage', type: 'main', index: 0 }], [{ node: 'Rien à envoyer', type: 'main', index: 0 }]] },
    'Poster dans #prod-emballage': { main: [[{ node: 'Marquer', type: 'main', index: 0 }]] },
  },
};
writeFileSync(new URL('rappel.json', ici), JSON.stringify(wf, null, 2) + '\n');
console.log('rappel.json écrit' + (planifie.disabled ? ' (planification désactivée)' : ''));
