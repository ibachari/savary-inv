# Passation — Inventaire (emballages/consommables + matières premières)

## À quoi ça sert, pour qui
Comptage d'inventaire sur téléphone (colis × unités par colis), bilan, écarts avec Hello Harel (HH), export CSV d'import HH. Pour les équipes de production/stock et le responsable stock. Deux onglets : Consommables, Matières premières.

## Adresse, hébergement, code
- https://ibachari.github.io/savary-inv/ (GitHub Pages, branche `main`, dépôt public `ibachari/savary-inv`).
- Fichiers : `index.html` (coquille à onglets + tutoriel), `consommables.html` (écrit à la main), `matieres-premieres.html` (**édité directement depuis le 27/11 : c'est la seule source**), `stocks-hh.js`, `worker/` (Worker inventaire-mp-hh), `photos.js`, `brand/`, `apps-script/` (script du classeur), `n8n/` (annonce Slack).
- `~/inventaire-matieres-premieres/app/` (ancien générateur) est **périmé** : ne plus lancer `build.py`, il écraserait `matieres-premieres.html` avec une vieille version.

## Déployer
1. Modifier directement `matieres-premieres.html` / `consommables.html`, et faire `git pull` avant (d'autres personnes poussent sur ce dépôt).
2. `cd ~/inventaire-matieres-premieres/savary-inv && git add -A && git commit -m "..." && git push` → GitHub Pages publie en 1-2 minutes.

## Tester en local
`cd savary-inv && python3 -m http.server 8800` puis http://localhost:8800/. **Attention** : les pages écrivent vraiment dans le classeur / n8n. Pour tester, remplacer l'URL Apps Script (`cfg.url` dans consommables.html), le webhook Slack (`WEBHOOK_SLACK`) et `SYNC.url` par un faux serveur local, dans une copie du dossier.

## Secrets (noms seulement)
`cfg.token` (jeton de l'Apps Script) et `SYNC.token` (jeton webhook MP) sont dans les pages publiques (protection légère). Côté script : propriétés `HH_API_KEY`… ; clé partagée n8n `CLE_N8N` dans le script et le nœud n8n (jamais dans le dépôt).

## Données et dépendances
- **Maître du catalogue consommables** : feuille « Produits » du classeur Google « Inventaire emballages — Maison Savary » (Apps Script lié, dossier `apps-script/`). `consommables.html` n'en porte qu'une copie de secours (`DATA`) que `pullCatalogue()` écrase au démarrage : corriger le HTML seul ne tient pas.
- Matières premières : webhook n8n `inventaire-mp` (table de données n8n) ; catalogue dans `produits.json`.
- n8n (instance Hostinger partagée) : synchro HH horaire, annonce Slack `#prod-emballage` (`n8n/README.md`). Hello Harel : stock, codes produits ; export CSV à réimporter à la main dans un inventaire HH.

## Utilisateurs
Aucun compte : la page est publique. Qui compte est saisi à chaque inventaire (nom d'opérateur).

## Pannes classiques
- « hors ligne / échec envoi » : réseau ; la saisie reste sur le téléphone et repart seule.
- Catalogue qui revient à l'ancienne version : corriger la feuille Produits, pas seulement le HTML.
- Écart énorme avec HH : unité HH = colis, pas pièce (voir onglet « Reconfigurés dans HH »).
- Tutoriel absent : le portail Savary est injoignable ; l'app fonctionne normalement.

## À savoir / reste à faire
- État git au moment de la passation : `index.html` avait été supprimé localement sans commit (restauré avec le tutoriel) ; `matieres-premieres.html` contient des changements du 20/11 non commités (cohérents avec `app/`).
- Textes à harmoniser : « Valider » (écran) vs « Envoyer » (README n8n, commentaires).
- Écriture automatique dans HH : volontairement non faite (consigne 22/10 tant que les conditionnements HH ne sont pas reconfigurés).

## Contact
Ilyess Bachari (auteur) ; Clément Faure (n8n/RPA HH) ; Paul Jaffre (comptes Cloudflare/portail).
