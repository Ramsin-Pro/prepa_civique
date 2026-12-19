# Tests de bout en bout (Maestro)

Ces scénarios pilotent le site dans Chromium, comme un candidat : accueil, entraînement, révisions, examen blanc, progression, lexique, favoris, fiches de révision, tarifs et orientation, contact, offre associations, invitation d'une structure, révision à l'écoute et essai sans compte. Le scénario 11 ouvre le back-office avec le compte de développement.

Prérequis : [Maestro](https://maestro.dev) 2.x et Java 17 ou plus récent, et le site lancé sur http://localhost:3001 (`npm run dev`, ou `docker compose up`), avec des questions chargées (`npm run db:seed`).

```bash
npm run test:e2e
```

Pour lancer un seul scénario :

```bash
maestro test e2e/maestro/04-examen-blanc.yaml
```

Règles pour écrire un scénario :

- cibler des textes visibles qui tiennent dans un seul élément (un texte coupé par une balise `<strong>` ne se trouve pas en entier) ;
- cibler les propositions de réponse par leur identifiant (`proposition-1` à `proposition-4`) : leur ordre est tiré au sort ;
- faire défiler avec `scrollUntilVisible` avant de toucher un bouton qui peut être sous la ligne de flottaison ;
- `launchApp` avec `clearState: true` pour repartir d'un visiteur sans historique.

Le scénario du back-office lit le mot de passe du compte de développement dans une variable, jamais dans le fichier :

```bash
maestro test -e DEV_ADMIN_PASSWORD=<valeur de DEV_ADMIN_PASSWORD dans le .env> e2e/maestro/11-back-office.yaml
```

Sans cette variable, `npm run test:e2e` lance aussi ce scénario et il échoue à la connexion : passez la variable avec `-e`, ou lancez les autres scénarios un par un.

Sans compte, un visiteur fait 40 questions d'essai, puis le site lui demande un compte gratuit ; l'examen blanc et la révision à l'écoute demandent toujours un compte. Les scénarios 04 (examen blanc) et 15 (révision à l'écoute) se connectent donc avec le compte apprenant de démonstration, créé par `npm run db:seed` en développement seulement (`apprenant@repere.test`, accès Premium pour rejouer l'examen blanc sans limite). Ils passent par le sous-scénario `_connexion-apprenant.yaml`, qui lit le mot de passe dans une variable, jamais dans le fichier : la valeur de `DEV_LEARNER_PASSWORD` dans le `.env`, sinon la valeur de développement par défaut écrite dans `apps/api/src/seed/index.ts` (`seedDemoLearner`).

```bash
maestro test -e DEV_LEARNER_PASSWORD=<mot de passe du compte apprenant> e2e/maestro/04-examen-blanc.yaml
```

Le sous-scénario porte l'étiquette `sous-scenario`, exclue par `config.yaml` : il ne se lance pas seul avec `npm run test:e2e`. Le scénario 17 vérifie l'essai sans compte (40 questions : il en fait une et contrôle le compteur ; l'essai épuisé est couvert par les tests d'intégration), l'invitation à créer un compte sur l'examen blanc, puis l'inscription qui connecte tout de suite et ramène sur la page d'origine. Les autres scénarios repartent d'un visiteur neuf (`clearState: true`) et restent sous les 40 questions de l'essai.

La connexion est limitée à 8 tentatives en 15 minutes par adresse email (protection contre les attaques par essais répétés). Si vous relancez le scénario du back-office plusieurs fois de suite, il peut échouer à la connexion : attendez quelques minutes.

Le scénario 14 utilise la structure de démonstration créée par `npm run db:seed` en développement (code d'invitation `PREPA234`, 10 places d'essai). Il inscrit un compte jetable `structure-14-…@exemple.test`, connecté tout de suite (décision n° 31), et vérifie qu'il faut confirmer l'email avant d'activer la place. Le scénario 13 envoie une vraie demande de places d'essai : elle apparaît dans le back-office (Associations), et l'API accepte 5 demandes par heure depuis une même adresse.

Sur les conteneurs Docker (mode production), la double authentification est exigée pour l'équipe (`ADMIN_MFA_REQUIRED`). Le scénario du back-office ne tourne donc qu'en développement (`npm run dev`), comme le scénario 14, dont la structure de démonstration n'existe pas en production. Les autres scénarios passent dans les deux modes : sans clés Stripe, la page Tarifs annonce que le paiement n'est pas encore ouvert, et le scénario 09 l'accepte.


## Lancer les scénarios plus vite (en parallèle)

`npm run test:e2e` lance les scénarios dans **plusieurs navigateurs sans fenêtre en même temps** (script `run-parallel.mjs`). Maestro ne sait pas répartir lui-même les scénarios web : le script le fait, en équilibrant les groupes selon la durée de chaque scénario. Le 21/11/2026 : 15 scénarios en 2 min 30 s avec 4 navigateurs, contre environ 7 min un par un. Le scénario le plus long fixe la durée minimale.

| Commande | Ce qu'elle lance |
|---|---|
| `npm run test:e2e` | tous les scénarios, 3 navigateurs en parallèle |
| `node e2e/maestro/run-parallel.mjs --workers 4` | idem avec 4 navigateurs (plus rapide si l'ordinateur suit) |
| `npm run test:e2e:rapide` | le jeu rapide, un scénario par grand parcours : environ 1 minute |
| `node e2e/maestro/run-parallel.mjs 02 17` | seulement les scénarios 02 et 17 |
| `node e2e/maestro/run-parallel.mjs --fenetre` | avec les fenêtres du navigateur, pour regarder |
| `npm run test:e2e:un-par-un` | l'ancien mode, un scénario après l'autre, avec fenêtre |

Les scénarios 04 et 15 ne sont lancés que si `DEV_LEARNER_PASSWORD` est défini dans l'environnement, et le 11 que si `DEV_ADMIN_PASSWORD` l'est. Les journaux de chaque navigateur sont écrits dans le dossier temporaire `maestro-parallele`.
