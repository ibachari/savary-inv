# Rappel mensuel d'inventaire des consommables

Workflow n8n **« Inventaire — rappel mensuel des consommables (lecture seule) »** (`Js0k9BADn62VYF4w`, actif).
`code.js` = nœud « Décider », `marquer.js` = nœud « Marquer », `construire.mjs` → `rappel.json`.

## Ce qu'il fait
- **Planification lun→ven 9 h (Paris)**, rien les jours fériés. À partir du **25 du mois** (`JOUR_ECHEANCE`), si
  l'inventaire des consommables du mois n'est pas envoyé : **rappel** dans `#prod-emballage`, puis **relance**
  le jour ouvré suivant (≥ 23 h après) si toujours rien. Au plus un rappel et une relance par mois.
- **Webhook GET `/webhook/inventaire-rappel`** : état pour le bandeau de `compter.html?s=co`
  (`aFaire`, `retard`, `fait`, `echeance`). N'envoie jamais rien sur Slack et ne modifie pas la mémoire.
  Exécution à blanc de la décision planifiée : `?date=AAAA-MM-JJ&essai=1[&rappel=ISO]`.

## Règles (vote du jury du 11/12/2026)
- « Envoyé » = lignes du mois dans l'onglet **Inventaires** du classeur (écrites par « Envoyer »), lues jour par jour
  par `action=inventaire&date=`. **Jamais** les comptages de la table n8n, synchronisés à chaque saisie.
- Matières premières et produits finis : simple ligne d'info (produits comptés, clé `AAAA-MM-01|MMP|MPF`).
- Marqueurs `staticData.mois[AAAA-MM] = {rappel, relance, fait}` posés par « Marquer » **après** un `ok:true` de Slack ;
  Slack refuse → exécution en échec, pas de marqueur, nouvel essai le jour ouvré suivant.
- Lecture seule : ne touche ni l'annonce `O63WxC72f1YR6tX4`, ni la synchro `u7Ex88Ym9HHBNVFa`, ni `inventaire-mp`,
  ni Hello Harel. Classeur illisible → exécution en échec (pas de message inventé).

## Tester / réappliquer
```sh
node tests/rappel.cjs                       # 25 contrôles, sans réseau ni Slack
NODE_PATH=~/.claude/tools/agicap-browser/node_modules node tests/rappel-bandeau.cjs   # bandeau 390 px + 1280 px
cd n8n/rappel && node construire.mjs
set -a && . ~/.claude/secrets/secrets.env && set +a
curl -X PUT "$N8N_API_URL/api/v1/workflows/Js0k9BADn62VYF4w" -H "X-N8N-API-KEY: $N8N_API_KEY" \
     -H 'Content-Type: application/json' -d @rappel.json
```
