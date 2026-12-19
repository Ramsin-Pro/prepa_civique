# Brainstorming UX : un site plus simple, un apprentissage plus agréable

*21 novembre 2026 · Repère (nom de travail) · rapport de réflexion, aucun code modifié*

**Ce qui a été regardé.** Le site en local, sur téléphone (375 × 812) et sur ordinateur (1280 × 800), en visiteur anonyme : accueil, entraînement, une série complète de 10 questions (9 erreurs volontaires, 1 bonne réponse), le bilan, un examen blanc complet et son résultat (6 sur 40), les fiches, le lexique, la progression, les tarifs, l'inscription, la connexion, le menu, et les pages d'erreur quand l'API ne répond pas. Le code : `quiz.tsx`, `exam-session.tsx`, `question-ui.tsx`, `route-progress.tsx`, `espace/page.tsx`, `entrainement/page.tsx`, `next-step.ts`, `header-menu.tsx`, `speak-button.tsx`, et côté API `routes/progress.ts`, `routes/training.ts`, `questions/learning.ts`, `organizations/service.ts`, `maintenance/notifications.ts`, `audit.ts`, `prisma/schema.prisma`. Les documents : `docs/direction-artistique.md` (décisions n° 1 à 27), `docs/charte-editoriale.md`, les trois audits de `audits/`, `founder/customer.json` et `founder/pitch.md`.

**Limites.**
- Le tableau de bord (`/espace`) demande un compte : aucun compte n'a été créé, il a été lu dans le code seulement.
- La base locale affiche encore **19 €** pour le pass (`/api/plans` renvoie `priceCents: 1900`), alors que `apps/api/src/seed/data.ts` et la décision n° 2 disent 12 €. La base n'a pas été rechargée : à vérifier avant toute démonstration.
- Les mesures (hauteurs de page, positions) viennent du navigateur intégré à 375 px de large. Elles sont à refaire sur de vrais téléphones, en particulier de petits écrans (360 × 640).
- Les chiffres du panel viennent d'**acheteurs simulés** (section 5). Ils servent à repérer des réactions, pas à prévoir un comportement.

---

## 1. Résumé en 10 lignes

1. Le site est honnête, lisible et complet. Son défaut n'est plus le manque de fonctions, c'est **le nombre de choix et de mots** qu'il montre à quelqu'un qui lit lentement.
2. Trois écrans concentrent le problème : la **question** (à la première question, l'énoncé commence à 442 px sur 812 et la réponse D est cachée sous le bouton), la **correction** (un bloc rouge brique de 565 à 689 px de haut, 85 à 113 mots) et le **résultat d'examen blanc** (28 850 px de haut, 34 corrections à la suite).
3. La jauge principale reste à **0 %** pendant au moins quatre jours, quel que soit le travail fourni : une question n'est « acquise » qu'à la boîte 4 (`MASTERED_BOX`), soit trois bonnes réponses étalées sur quatre jours. Après 43 questions, la page Progression affiche « 0 / 221 question acquise ».
4. « Mes révisions » et « Mes erreurs » montrent presque les mêmes questions, sous deux noms, avec deux boutons.
5. Panel simulé (20 acheteurs, mêmes profils, même prix de 12 €) : la version « agréable et simplifiée » ne change **ni l'achat** (5 puis 6 sur 20) **ni l'envie de revenir** (5,9 sur 10 dans les deux cas).
6. Mais il trie nettement les idées. Plébiscitées : l'**écran simple** (20 sur 20), la **révision à l'écoute** (20 sur 20, préférée de 16), les **5 questions du jour** (19), le **retour après erreur sans rouge** (19), les **mises en situation en scènes** (18).
7. Rejetés : les **petits messages animés de félicitation** (14 « ça me gêne », 0 « ça me donne envie », 20 sur 20 les citent comme enfantins), le **vrai ou faux** (0 envie), le **« Le saviez-vous ? »** (20 indifférents).
8. Conclusion : « agréable » doit vouloir dire **moins d'effort et un progrès visible**, pas des récompenses. Le plaisir vient de comprendre vite, d'avancer, et de pouvoir réviser sans lire.
9. Six recommandations P0 simplifient les écrans existants sans nouveau contenu ; six P1 font revenir (5 questions du jour, écoute, semaine, scènes) ; cinq P2 sont à valider avec de vraies structures.
10. L'axe ludique ne remplace pas la preuve : les freins à l'achat restent la confiance (avis, recommandation) et l'habitude du gratuit, comme dans les panels v1 à v3.

---

## 2. Personas

Quatre personnes fictives, construites à partir de `founder/customer.json` et du public décrit dans le cahier des charges. Elles servent de grille de lecture, pas de preuve.

### Fatou, 52 ans : « Je n'utilise que WhatsApp »
- Première carte de séjour pluriannuelle. Français A2 à l'oral, lecture lente. Agent d'entretien, horaires coupés.
- Téléphone Android d'entrée de gamme, 6 pouces, forfait limité. N'a jamais créé un mot de passe seule : sa fille l'a fait pour elle.
- Ce qu'elle sait faire : toucher un gros bouton, écouter un message vocal, revenir en arrière avec le bouton du téléphone.
- Ce qui la perd : un menu, deux boutons côte à côte, un texte de plus de trois lignes, une icône sans mot, une page qui ne tient pas dans l'écran.
- Ce qui l'inquiète : se tromper et « casser » quelque chose, payer sans le vouloir, voir du rouge.
- Elle revient si : quelqu'un de son association lui a dit de le faire, et si elle peut écouter.

### Karim, 30 ans : « J'ai dix minutes dans le bus »
- Demande de carte de résident. Français B1, à l'aise avec le téléphone. Livreur, deux trajets de 25 minutes par jour.
- Révise debout, une main sur la barre, souvent sans réseau stable.
- Ce qui le fatigue : faire défiler, lire une longue explication, un écran qui saute après la validation, choisir quoi faire.
- Ce qu'il veut : ouvrir, reprendre où il en était, voir qu'il avance. Il compare avec d'autres applications.
- Il paie si : l'examen blanc gratuit lui montre qu'il est juste sous le seuil et que son rendez-vous approche.

### Vasile, 61 ans : « Je vois mal les petites lettres »
- Demande de naturalisation, en France depuis 22 ans. Français B2 à l'oral. Préretraité, malvoyant (glaucome) : zoom du téléphone à 150 %, parfois une loupe, lecture d'écran pour les longs textes.
- Utilise une tablette à la maison et l'ordinateur de la médiathèque.
- Ce qui le gêne : le gris sur fond clair, les textes de 12 ou 13 px, les pastilles de 12 px de la barre de progression, les boutons de 36 px, la couleur comme seul signal.
- Ce qu'il veut : tout écouter, agrandir le texte sans casser la page, ne pas être pressé.
- À vérifier sur service-public.gouv.fr : les dispenses liées à l'âge ou au handicap selon la démarche. Le site ne doit jamais dire à quelqu'un s'il est dispensé.

### Claire, 44 ans : coordinatrice dans un centre social
- Accompagne un groupe de 18 personnes, deux ateliers par semaine avec un vidéoprojecteur. A acheté, ou veut acheter, un pack de 25 places.
- Ce qu'elle veut : savoir si le groupe avance sans surveiller les personnes, avoir de quoi animer une séance, pouvoir dire à son bureau à quoi a servi l'argent.
- Ce qui la bloque : des apprenants sans adresse email, des mots de passe oubliés, un tableau qui montre des noms et des scores.
- Ce qui la ferait recommander le site : que Fatou y arrive seule.

---

## 3. Diagnostic écran par écran

Chaque constat est daté du 21/11/2026, sur la version locale. Les lettres F, K, V, C renvoient à Fatou, Karim, Vasile et Claire.

### 3.1 Accueil (`apps/web/src/app/page.tsx`)

| Constat mesuré | Qui est gêné | Pourquoi |
|---|---|---|
| 10 289 px de haut à 375 px de large, soit près de 13 écrans ; 918 mots ; 45 liens | F, K | La réorganisation récente a mis les bons éléments en haut. Mais la page reste un long document : la plupart des visiteurs ne verront pas la FAQ ni la réassurance du bas. |
| Trois choix dès le haut : « Tester mes connaissances », « Choisir mon parcours », l'encart associations | F | Deux boutons qui mènent à deux endroits différents, plus un encart cliquable. Fatou ne sait pas lequel est « le bon ». |
| Les trois coches de réassurance (« Sans inscription », « Chaque question indique sa source », « Plateforme indépendante ») arrivent sous l'encart associations | F | C'est ce qui rassure le plus dans le panel (section 5). Elles méritent d'être juste sous le bouton. |
| Le prix affiché est 19 € (base locale non rechargée) | tous | Voir les limites en tête de rapport. |
| L'exemple de correction porte l'étiquette « Brouillon à relire » | tous | Visible en développement seulement, d'après `DraftTag`. À confirmer en production : un brouillon sur la page d'accueil détruirait la confiance. |

Ce qui marche et qu'il faut garder : la promesse en une phrase, le tableau « ministère, gratuit, Premium », l'exemple de correction que l'on peut écouter.

### 3.2 Menu et navigation (`header-menu.tsx`, `site-header.tsx`)

- Le menu mobile a **10 rubriques** en trois groupes, plus « Se connecter » et « Créer un compte ». Les icônes et les descriptions aident. Le nombre reste élevé pour Fatou.
- Trois noms pour presque la même chose : « Ma progression » (menu), « Mon compte » (barre du bas, qui mène au tableau de bord), « Tableau de bord » (titre de la page). Karim ne sait pas où est « sa » page.
- La barre du bas est bien : cinq mots, toujours visibles. Elle disparaît pendant une série et un examen (`HIDDEN_BOTTOM_NAV`), ce qui est le bon choix.
- Les libellés de la barre du bas sont en 12 px (`text-[0.75rem]`), sous le plancher de 15 px de la direction artistique (§5). V est gêné.
- Panel simulé A : 15 acheteurs sur 20 citent « le menu avec une dizaine de rubriques » comme ce qui les agace ou les perd. Attention : la phrase figurait dans le pitch, ce qui gonfle le chiffre.

### 3.3 Page Entraînement (`entrainement/page.tsx`)

- 3 939 px de haut, 238 mots, 18 liens. Après le bandeau « Par où commencer ? » viennent 5 thèmes, puis 6 « autres façons de s'entraîner », soit **11 portes** en plus du choix de démarche (3) et de deux liens.
- Chaque thème affiche « 0 acquises sur 52 · 10 gratuites ». Trois nombres, dont un zéro qui ne bougera pas avant quatre jours (voir 3.10).
- « Mes révisions » et « Mes erreurs » sont deux cartes voisines. Le premier jour elles contiennent les mêmes questions : dans `routes/training.ts`, `errors` filtre sur `lastCorrect: false` et `review` sur `dueAt` dépassé, or une erreur renvoie en boîte 1 avec une échéance immédiate.
- « Série personnalisée » (thème, difficulté, nombre de questions) est un réglage d'expert au même niveau que le reste.
- Le bandeau « Par où commencer ? » est la bonne idée. Il devrait suffire à lui seul pour Fatou.

### 3.4 Séance de questions (`quiz.tsx`, `question-ui.tsx`, `route-progress.tsx`)

| Constat mesuré | Qui | Détail |
|---|---|---|
| À la première question, l'énoncé commence à **442 px** sur 812 | F, K | Au-dessus : l'en-tête du site (72 px), « Retour : … », le titre du thème sur deux lignes, le compteur, la barre de jalons, les étiquettes, les boutons d'écoute. Plus de la moitié de l'écran avant la question. |
| La réponse **D commence à 752 px**, exactement là où commence la barre « Valider ma réponse » | F | Sur le premier écran, D est cachée et C est coupée. Une personne qui ne fait pas défiler choisit entre A et B. Dès la deuxième question la carte remonte (`scrollIntoView`), et le problème disparaît : il touche donc surtout la toute première impression. |
| « Écouter la question » : 167 × 36 px ; « 1× » : 41 × 36 ; favori : 42 × 36 | F, V | La direction artistique demande 48 × 48 (§9). Ce sont les boutons les plus utiles pour ce public, et les plus petits de l'écran. |
| « 1× » | F, V | Sigle incompris. La vitesse tourne dans l'ordre 0,75 → 1 → 1,25 → 1,5 → 2 (`SPEECH_RATES`) : pour ralentir depuis 1×, il faut toucher quatre fois et passer par la vitesse double. |
| Le favori est une étoile sans mot | F | Le libellé n'existe que pour les lecteurs d'écran. |
| « Énoncé repris de la Liste officielle… » est affiché sous les réponses, avant la validation | F, K | Trois lignes en 13 px entre les réponses et le bouton. Utile pour la confiance, mais pas à ce moment. |
| Compteur « 0 bonne réponse » en haut à droite, en permanence | F | Pendant une série difficile, il rappelle l'échec à chaque question. |
| Barre de jalons : une pastille **brique** par erreur | F | Après 9 erreurs, 9 points rouges alignés en haut de chaque question, puis à nouveau sur le bilan. La charte dit « une erreur est une étape d'apprentissage ». |
| La barre collée en bas fait **133 px** dès que « ← Question précédente » apparaît | K | Deux lignes de boutons, soit 16 % de l'écran. |
| Sur ordinateur (1280 × 800), « Valider ma réponse » est à 858 px : sous l'écran | V | La barre n'est collante que sur téléphone (`sm:static`). Sur l'ordinateur de la médiathèque, il faut faire défiler à chaque question. |
| « Signaler une erreur dans cette question » : lien de 23 px de haut | V | Peu grave, c'est une action rare. |
| Chargement : la phrase « Chargement des questions… » seule | K | Pas de forme d'attente. Sur un réseau lent, l'écran paraît vide. |

Ce qui marche : une seule question par écran, de grandes réponses de 56 à 81 px, la reprise d'une série interrompue pendant 24 heures, le focus géré au clavier, la validation en 86 ms en local.

### 3.5 Correction (`quiz.tsx`, bloc `shownResult`)

- Le bloc fait **565 à 689 px de haut** sur téléphone et contient **85 à 113 mots** (mesuré sur 9 questions). Il prend le focus, la page saute de 800 px, et les réponses A à D sortent de l'écran : on ne voit plus ce qu'on avait choisi.
- Quand la réponse est fausse, **tout le bloc est rouge brique** (`bg-brique-100`), explication comprise. La partie la plus utile de l'écran, celle où l'on apprend, porte la couleur de l'erreur.
- L'explication du 14 juillet contient trois dates (1880, 1789, 1790). Pour A2, l'idée à retenir, « le 14 juillet est la fête nationale », est noyée.
- Titre « Ce n'est pas la bonne réponse » : conforme à la charte, mais c'est la seule phrase adressée à la personne. Rien ne dit que c'est normal.
- « Cette question reviendra dans vos révisions pour que vous la reteniez » : très bien, à garder.
- « Mots expliqués (3) » est replié sous la correction. Fatou ne l'ouvrira pas. Le mot difficile devrait être expliqué là où il apparaît.

### 3.6 Bilan de série (`Summary` dans `quiz.tsx`)

- « 1 / 10 » en caractères de 48 px, puis la rangée de 9 pastilles brique. Le message « Ce n'est pas grave : c'est en se trompant qu'on apprend » est juste, mais il arrive après.
- Le bouton principal est « Refaire une série ». Après 9 erreurs, l'étape utile est de **revoir ces 9 questions tout de suite**. Le composant garde pourtant tout ce qu'il faut dans l'état `answered`.
- Juste dessous : « 42 autres questions vous attendent avec le Premium ». Proposer de payer à quelqu'un qui vient d'avoir 1 sur 10 tombe mal : la personne pense « je n'y arrive déjà pas avec dix ».
- Aucune trace de ce qui a été vu : ni la liste des questions, ni le lien vers la fiche du thème.

### 3.7 Examen blanc : présentation, épreuve, résultat (`examen-blanc/page.tsx`, `exam-session.tsx`)

**Présentation.** Le bouton « Commencer l'examen blanc » est à **2 395 px** : trois écrans de défilement. Avant lui : quatre tuiles empilées (40, 45 min, 32 / 40, 1 sur 4), cinq consignes, le tableau par thème et la référence de l'arrêté. Tout est exact. Mais la seule action de la page est invisible.

**Épreuve.** C'est l'écran le plus réussi du site : minuteur et avancement en haut, une question, deux boutons. Remarques :
- « Terminer » est collé au minuteur, en haut à droite. Une confirmation protège du geste involontaire : bien.
- Pas de moyen de marquer une question « à revoir avant de terminer ». La grille « Voir toutes les questions » distingue seulement répondue ou non, et son lien fait 23 px de haut.
- Le minuteur passe au rouge brique sous 5 minutes. Pour une personne anxieuse, un fond ocre et la phrase « Il reste 5 minutes » suffiraient.

**Résultat.** Mesuré après un 6 sur 40 :
- **28 850 px de haut, 4 261 mots**, 34 corrections affichées d'un coup. Personne ne lit 34 corrections à la suite sur un téléphone.
- L'ordre : score, « Par thème », « À revoir en priorité », **offre Premium**, **message pour l'association** (trois boutons), et seulement ensuite « Revoir mes erreurs », à 2 089 px. L'action d'apprentissage vient après deux blocs commerciaux.
- « Il vous manque 26 bonnes réponses » apparaît deux fois : sous le score, puis en titre de l'encart Premium. La seconde fois, c'est l'écart qui sert d'argument de vente. C'est factuel, mais à ce niveau de score cela ressemble à une pression.
- « Revoir mes erreurs » ouvre une série de 10 parmi 34. Rien ne dit qu'il en reste 24.
- Aucun mot sur le fait qu'un premier examen blanc sert à savoir où l'on en est.

### 3.8 Fiches (`fiches/page.tsx`, `fiches/[slug]/page.tsx`)

- La fiche « La laïcité » fait 6 580 px et 650 mots. Les 7 points clés ont chacun deux phrases, avec des mots comme « prosélytisme », « culte », « blasphème ».
- Le mini-quiz est à 4 107 px, après le vocabulaire et les sources. C'est la partie active de la fiche, et la plus enterrée.
- « Écouter la fiche » lit le résumé et tous les points clés d'une traite. Pas d'écoute point par point.
- La rubrique « Dans la vie de tous les jours » (champ `examples` de `RevisionSheet`) est excellente et sous-exploitée : ce sont déjà de petites scènes.

### 3.9 Lexique (`lexique/page.tsx`)

- 185 mots, **32 587 px** de haut, un index de A à Z, pas de champ de recherche. Chaque mot a son bouton « Écouter ».
- C'est une réserve de contenu relu, ou à relire, qui ne sert aujourd'hui qu'en consultation.

### 3.10 Progression et tableau de bord (`progression/page.tsx`, `espace/page.tsx`, `routes/progress.ts`)

- Après 43 questions travaillées, la page affiche **« 0 / 221 question acquise »**. C'est mécanique : `questions/learning.ts` donne `BOX_INTERVAL_DAYS = [0, 1, 3, 7, 16]` et `MASTERED_BOX = 4`. Une question passe en boîte 2 à la première bonne réponse, en boîte 3 à la deuxième (au plus tôt le lendemain), en boîte 4 à la troisième (au plus tôt trois jours après). **Aucune question ne peut être « acquise » avant le quatrième jour.**
- L'anneau du tableau de bord (`ProgressRing`) affiche ce même pourcentage. Il reste donc à 0 % pendant toute la première semaine d'un débutant. Or 6 acheteurs simulés sur 20, dont les trois anxieux qui achètent, disent revenir pour « voir mon pourcentage monter ».
- Par thème : « 0 acquises sur 46 · 0 % de bonnes réponses ». Un double zéro.
- Deux boutons, « Revoir mes 30 erreurs » et « Faire mes révisions » (30 questions à revoir) : la même chose deux fois.
- Six mots pour l'état d'une question : vue, travaillée, acquise, à revoir, erreur, favori. La définition d'« acquise » demande une phrase d'explication en haut de page.
- « Mon rythme » (tableau de bord) demande d'aller dans « Mon compte » pour saisir la date d'examen, puis de revenir.
- « Votre progression est enregistrée sur cet appareil » : exact et honnête. Mais rien ne propose de la garder au bon moment (voir R12).

### 3.11 Inscription et connexion (`register-form.tsx`, `login-form.tsx`)

- Formulaire court et bien écrit. « Nous ne demandons jamais de document d'identité ni de numéro de dossier » est la meilleure phrase du site pour ce public.
- Le mot de passe de 10 caractères est un mur pour Fatou. Le conseil « une petite phrase facile à retenir » aide, mais écrire dix caractères sans faute, deux fois de suite sur deux écrans, reste difficile.
- Après la confirmation de l'email, il faut se connecter à nouveau (décision n° 27, pour une bonne raison de sécurité). Pour Fatou, cela fait : formulaire, boîte mail, lien, formulaire de connexion. Quatre étapes où elle peut abandonner.
- Les cases à cocher font 20 px. Si le libellé entier est cliquable, c'est acceptable : à vérifier au doigt.

### 3.12 Tarifs (`tarifs/page.tsx`)

- 7 070 px, 594 mots, trois cartes. La page vient d'être refaite : rien à reproposer sur sa structure.
- Le mot « Premium » est lu par quatre acheteurs simulés comme « on veut me faire payer » (voir `founder/panel-v4/offer-v4.md`). À tester : un nom qui dit le service, « Préparation complète ».

### 3.13 Erreurs, attente, états vides

- API arrêtée : `/entrainement` affiche « Une erreur est survenue. Réessayez dans un instant. » **sans bouton**. La page d'un thème affiche « Le service ne répond pas » avec un bouton « Réessayer » : c'est ce deuxième modèle qu'il faut partout.
- Pendant l'examen, une réponse non enregistrée affiche « Votre réponse n'a pas été enregistrée. Vérifiez votre connexion, puis choisissez-la à nouveau. » : très bien.
- Les états vides (« Pas encore de favoris », « Aucune erreur à revoir ») sont bien écrits. Celui des révisions explique la répétition espacée en deux phrases : à garder.
- Deux acheteurs simulés craignent un site « qui mange mes données ». Le poids des pages et de l'audio n'a pas été mesuré ici (déjà R13 de l'audit du 31/10).

### 3.14 Synthèse par persona

| | Où elle ou il décroche | Ce qui l'aiderait le plus |
|---|---|---|
| Fatou | Premier écran de question (D cachée), bloc rouge, mot de passe | Un seul bouton, l'écoute en grand, une correction en une phrase |
| Karim | Défilement, choix parmi 11 portes, anneau à 0 % | « Continuer », 5 questions du jour, un progrès visible le jour même |
| Vasile | Textes de 12 et 13 px, boutons de 36 px, validation hors écran sur ordinateur | Plancher de 15 px, cibles de 48 px, révision à l'écoute |
| Claire | Rien pour animer une séance, comptes par email | Un écran à projeter, un objectif de groupe sans noms |

---

## 4. Idées explorées

Vingt idées, triées après le diagnostic et le panel simulé. Pour chacune : la décision, la raison, et ce qu'il ne faut pas en faire.

| # | Idée | Décision | Pourquoi | À ne pas faire |
|---|---|---|---|---|
| 1 | Écran de question « une chose à la fois » | **Retenue, P0** (R1) | 20 « envie » sur 20 dans le panel simulé ; corrige le défaut le plus visible | Cacher la source ou l'étiquette « Question officielle » : ce sont les signaux de confiance |
| 2 | Retour encourageant après une erreur | **Retenue, P0** (R2) | 19 sur 20 ; conforme à la charte | « Bravo d'avoir essayé ! », smileys, ton d'institutrice. Une phrase factuelle suffit |
| 3 | Bilan qui montre ce qu'on a appris | **Retenue, P0** (R3) | Réutilise l'état `answered`, aucun contenu nouveau | Une note en gros, une médaille, un pourcentage de « niveau » |
| 4 | Progrès visible dès le premier jour | **Retenue, P0** (R4) | L'anneau reste à 0 % quatre jours ; 6 sur 20 reviennent pour « voir monter » | Un score de « chances de réussite » : interdit par le cahier (E13) |
| 5 | Un seul bouton « Continuer » | **Retenue, P0** (R5) | 15 sur 20 gênés par le menu ; `nextStep()` existe déjà | Supprimer l'accès libre aux thèmes : Karim veut choisir |
| 6 | Défi du jour court | **Retenue, P1** (R7) sous le nom « Les 5 questions du jour » | 19 sur 20 ; cité 12 fois comme raison de revenir | Le mot « défi », un chrono, une flamme, « vous avez raté hier » |
| 7 | Révision à l'écoute | **Retenue, P1** (R8) | 20 sur 20, préférée de 16 ; l'audio existe déjà question par question | La réserver au Premium : c'est une aide à la lecture, pas un bonus |
| 8 | Régularité bienveillante | **Retenue, P1** (R9), « Ma semaine » | 11 « envie », 9 indifférents, 0 gêné | Série de jours à ne pas casser, gel de série, rappel quotidien |
| 9 | Mises en situation en scènes | **Retenue, P1** (R10) | 18 sur 20 ; les 30 mises en situation existent | Personnages avec prénom « typique », dessins de personnes, humour |
| 10 | Garder sa progression sans mot de passe | **Retenue, P1** (R12), avec décision de sécurité | Le mot de passe est le mur de Fatou et des groupes de Claire | Un compte par numéro de téléphone ou WhatsApp : donnée sensible, coût, dépendance |
| 11 | Parcours visuel en forme de route | **Retenue, P2** (R13), version sobre | 5 « envie », 15 indifférents ; deux le trouvent « jeu ». C'est déjà le motif de la charte | Carte de jeu avec niveaux verrouillés, avatar qui avance, étoiles par station |
| 12 | Objectif de groupe pour les associations | **Retenue, P2** (R14), à valider avec des structures | 1 « envie », 19 indifférents chez les candidats : normal, ce n'est pas leur besoin. La cible est Claire, absente du panel | Classement, tableau des « meilleurs », nom des personnes en retard |
| 13 | Mode animation de groupe (écran à projeter) | **Retenue, P2** (R14) | Idée née du persona Claire ; pas testée | Enregistrer les réponses du groupe sur le compte de la coordinatrice |
| 14 | Associer un mot à sa définition | **Retenue, P2** (R15) | 10 « envie », 10 indifférents ; 185 mots disponibles | Glisser-déposer (difficile au doigt), chrono, score |
| 15 | Petites victoires et célébrations | **Écartée sous forme de messages animés** ; gardée sous forme d'états qui changent (R3, R4) | 0 « envie », 14 « ça me gêne », retirée par 16 sur 20, citée comme enfantine par 20 sur 20 | Confettis, « dans votre poche », sons, points, vies, mascotte |
| 16 | Vrai ou faux rapide | **Écartée** | 0 « envie », 3 « gêne » ; s'éloigne du format officiel (1 bonne réponse sur 4) ; demande d'écrire et de relire de nouvelles affirmations | Transformer une question officielle en affirmation : ce ne serait plus l'énoncé officiel |
| 17 | « Le saviez-vous ? » sourcé | **Écartée comme fonction** ; reportée dans les fiches (R16) | 20 indifférents sur 20 ; coût éditorial élevé (source et relecture pour chaque anecdote) | Des anecdotes non sourcées, ou affichées entre deux questions, qui allongent la série |
| 18 | Examen blanc avec lecture audio | **À étudier, P2** (R17) | Besoin de Vasile ; mais l'examen blanc doit rester fidèle | La laisser activée par défaut, ou sans dire que ce n'est plus « les conditions de l'examen » |
| 19 | Notifications sur le téléphone | **Écartée** | Le rappel par email sur accord, une fois par semaine, existe (décision n° 21). Les notifications poussent à la culpabilisation et demandent une application installée | « Vous nous manquez », « Il vous reste 3 jours » |
| 20 | Points, niveaux, badges, classement | **Écartée** | Contraire à la direction artistique (§1 « rassurer sans infantiliser ») ; le panel rejette déjà bien moins que cela | Tout ce qui compare les personnes entre elles |

---

## 5. Résultats du panel simulé

### Méthode

- Skill `founder-consumer`, mode rapide : **20 acheteurs simulés**, tirés de `founder/customer.json` avec la graine 819337 (celle des panels v1 à v3). Répartition : 5 « gratuit seulement », 3 anxieux, 3 « lit les avis », 3 « conseillé par sa communauté », 2 « compare », 2 « tout sur le téléphone », 2 « accompagné par une association ».
- **Deux pitchs, mêmes 20 profils, même prix (12 €)** :
  - A, le site actuel : `founder/pitch.md` suivi de six lignes décrivant l'apprentissage tel qu'il est aujourd'hui ;
  - B, la version « agréable et simplifiée » : la même offre, suivie de douze idées décrites en une ligne chacune.
- Cinq questions ajoutées à la fin des deux pitchs, identiques pour tous : envie de revenir (0 à 10), ce qui ferait revenir, ce qui rassure, ce qui agace, ce qui paraît enfantin. Pour B : une note par idée (« me donne envie », « ne change rien », « me gêne »), l'idée préférée, l'idée à retirer.
- 40 réponses valides sur 40. Fichiers : `founder/panel-v4/` (pitchs, fiches des acheteurs, réponses, `A/results.md`, `B/results.md`, `synthese-brute.txt`, `offer-v4.md`).

> **Ce sont des acheteurs simulés.** Ils sont utiles pour repérer des objections et des mots, mauvais pour prévoir des ventes ou une fidélité. Ils ont tendance à dire oui : les taux sont des plafonds. Vingt profils, c'est peu : un écart d'une ou deux personnes ne veut rien dire. Aucune phrase citée ici n'est un témoignage, et aucune ne doit être publiée comme tel.

### Chiffres clés

| | A, site actuel | B, agréable et simplifié |
|---|---:|---:|
| Achètent le pass à 12 € | **5 sur 20** | **6 sur 20** |
| Passent de non à oui / de oui à non | | 2 / 1 |
| Envie de revenir plusieurs fois par semaine (moyenne sur 10) | **5,9** | **5,9** |
| Envie de revenir (médiane) | 6 | 6 |
| Refus pour « confiance » | 8 | 6 |
| Refus pour « prix » ou « habitude du gratuit » | 6 | 6 |
| Refus pour « pas besoin » | 1 | 2 |
| Citent le menu trop long comme gêne | 15 | 0 |
| Jugent quelque chose enfantin | 0 (3 disent « un peu scolaire ») | **20** (tous citent les petits messages animés) |
| Prix « bonne affaire » (médiane) | 6,50 € | 6,50 € |
| Prix « ça devient cher » (médiane) | 13,50 € | 15 € |
| Trouvent 12 € « cher » ou plus | 10 | 8 |
| Trouvent 12 € « trop cher pour acheter » | 4 | 4 |

Par comportement, les achats ne bougent presque pas : les 3 anxieux achètent dans les deux cas ; « lit les avis » passe de 1 à 2 sur 3 ; les 12 profils « gratuit », « communauté », « association » et « compare » restent à zéro ; « tout sur le téléphone » reste à 1 sur 2.

### Les douze idées, notées par les 20 acheteurs simulés (pitch B)

| Idée | Me donne envie | Ne change rien | Me gêne | Préférée | À retirer |
|---|---:|---:|---:|---:|---:|
| Écran simple, un seul bouton « Continuer » | **20** | 0 | 0 | | |
| Révision à l'écoute | **20** | 0 | 0 | **16** | |
| Les 5 questions du jour | **19** | 1 | 0 | 3 | |
| Retour après erreur sans bloc rouge | **19** | 1 | 0 | | |
| Mises en situation en scènes | **18** | 2 | 0 | | |
| « Ma semaine », sans série de jours | 11 | 9 | 0 | | |
| Associer un mot à sa définition | 10 | 10 | 0 | | |
| « Mon chemin », la route dessinée | 5 | 15 | 0 | 1 | |
| Objectif commun du groupe | 1 | 19 | 0 | | |
| « Le saviez-vous ? » | 0 | **20** | 0 | | 1 |
| Vrai ou faux | 0 | 17 | 3 | | 3 |
| Petits messages animés quand on avance | **0** | 6 | **14** | | **16** |

### Ce que cela dit

1. **Rendre le site plus agréable ne fait pas acheter davantage.** 5 puis 6 sur 20 : l'écart est dans le bruit. Les raisons de refuser sont celles des panels v1 à v3 : pas d'avis, personne dans le groupe WhatsApp n'en parle, le gratuit suffit peut-être, « mon association me donnera un code ».
2. **L'envie de revenir ne bouge pas non plus** (5,9). Mais sa raison change. Pour A, on revient pour les corrections expliquées, l'écoute (citée par 11 acheteurs) et « voir mon score monter » (6). Pour B, l'écoute reste citée (13), et **12 acheteurs sur 20 citent « les 5 questions du jour »**, qui n'existaient pas dans A. La forme courte donne une raison d'ouvrir le site chaque jour : c'est une hypothèse à vérifier avec de vraies personnes, pas un résultat.
3. **Ce public classe les idées en deux familles.** Tout ce qui **enlève de l'effort** est approuvé presque à l'unanimité : écran simple, écoute, format court, correction plus douce, scènes concrètes. Tout ce qui **ajoute de la récompense ou du jeu** est ignoré ou rejeté.
4. **La félicitation est le point dangereux.** La phrase testée, « 10 questions de plus dans votre poche », avec une animation discrète, est jugée enfantine par les 20, y compris par ceux qui achètent. Formulations relevées : « pour un examen qui décide de mon titre de séjour, je veux du sérieux », « je veux juste réviser ». Une réserve : la formulation choisie pour le test a pu aggraver le rejet. Le sens du résultat est quand même clair.
5. **Dire trop de choses nuit.** Cinq acheteurs de B trouvent qu'il y a « beaucoup de choses annoncées », alors qu'ils veulent « juste les questions avec les bonnes réponses ». La version cible doit avoir moins d'éléments que l'actuelle, pas plus.
6. **Ce qui rassure est identique dans A et B** : le paiement unique sans abonnement (cité par 14 acheteurs, puis 14), la source de chaque réponse (8, puis 10), l'essai gratuit sans inscription (11, puis 9), l'exemple de correction avant de payer (4, puis 4). Rien de ludique n'apparaît dans les réponses à « ce qui me rassure ».
7. **Quand le menu ne gêne plus, c'est le verrou payant qui agace.** Dans A, 15 acheteurs citent le menu et 8 le fait de devoir payer pour la suite. Dans B, plus personne ne cite le menu, et 12 citent le paiement. Simplifier ne supprime pas l'irritation : elle se déplace vers la limite du gratuit. Raison de plus pour ne pas montrer l'offre au mauvais moment (R3, R6).
8. **Premier relevé à 12 €.** 5 sur 20 achètent, contre 16 sur 100 à 19 € dans le panel v3. Les deux panels n'ont ni la même taille ni le même modèle : la comparaison indique un sens, pas une mesure. La médiane « ça devient cher » reste autour de 13,50 à 15 €.

### Effet sur l'offre (skill `founder-offer`, détail dans `founder/panel-v4/offer-v4.md`)

- L'axe agréable agit sur deux termes de la valeur perçue, **l'effort** et **le délai avant un premier résultat**. Il n'agit pas sur le terme le plus faible, **la probabilité perçue d'y arriver**, qui dépend de preuves : avis, recommandations, sources.
- Trois éléments méritent d'entrer dans la présentation du pass, sans nouveau verrou : la **révision à l'écoute sur toutes les questions**, un **plan de rattrapage après un examen blanc sous le seuil**, une **jauge « Prêt pour l'examen » par thème**.
- Le mot « Premium » est à tester contre « Préparation complète ».
- Les idées rejetées (messages animés, vrai ou faux) ne doivent pas figurer dans l'offre : elles en baissent la crédibilité.

---

## 6. Recommandations détaillées

Effort : **S** = un jour ou moins, **M** = deux à quatre jours, **L** = une semaine ou plus. Tous les textes proposés sont en français simple, au vouvoiement, et restent à relire par l'équipe.

### P0 : simplifier ce qui existe (aucun contenu nouveau)

#### R1. Un écran de question où tout tient

- **Problème et persona.** À la première question, la réponse D est cachée, les boutons d'écoute font 36 px, la validation est hors écran sur ordinateur (3.4). Fatou, Vasile, Karim.
- **Solution, écran par écran.**
  1. *En-tête de série.* Sur les pages de série (`training-header.tsx`), remplacer le fil d'Ariane et le grand titre par une seule ligne : « ← Quitter · Principes et valeurs ». Le titre du thème passe en 15 px gras. Gain : environ 150 px.
  2. *Ligne d'outils.* Deux boutons de 48 px de haut, avec une icône et un mot : « Écouter » (l'icône haut-parleur existante) et « Garder » (l'étoile existante). La vitesse sort de la ligne : elle va dans un réglage unique, « Vitesse de lecture : Lente · Normale · Rapide » (0,75, 1, 1,25), mémorisé comme aujourd'hui par `useSpeechRate`.
  3. *Étiquettes.* « Question officielle » reste, en une ligne avec le compteur « 3 sur 10 ».
  4. *Source de l'énoncé.* « Énoncé repris de la liste officielle… » descend dans la correction, à côté de la source de la réponse. Avant la validation, l'étiquette « Question officielle » suffit.
  5. *Compteur.* Retirer « 0 bonne réponse » de l'en-tête de carte. Le résultat se lit sur les jalons et dans le bilan.
  6. *Barre du bas.* Une seule ligne : « Valider ma réponse » en pleine largeur. « ← Question précédente » devient un petit bouton flèche à gauche du bouton principal, avec le libellé accessible « Revoir la question précédente ».
  7. *Ordinateur.* Garder la barre collante au-dessus de 640 px quand la carte dépasse la hauteur de l'écran, ou limiter la carte à la hauteur visible.
  8. *Attente.* Pendant le chargement, afficher la forme de la carte (un bloc pour l'énoncé, quatre pour les réponses) au lieu d'une phrase seule.
- **Critère de réussite.** Sur un écran de 360 × 640, l'énoncé et les quatre réponses d'une question courte sont visibles sans défiler, dès la première question.
- **Existant réutilisé.** `quiz.tsx` (structure actuelle), `speak-button.tsx` (`SPEECH_RATES`, `useSpeechRate`), `favorite-button.tsx` (prop `compact`), `optionClasses` inchangé. Aucun changement d'API.
- **Effort.** M. **Impact attendu.** Fort sur l'abandon à la première question. **Risques.** Les parcours Maestro (`e2e/maestro/03-…`) ciblent des libellés : à mettre à jour. La source moins visible avant validation : compenser par l'étiquette « Question officielle » bien lisible.
- **Mesure.** Part des séries commencées où la première question reçoit une réponse ; part des séries terminées (deux événements à ajouter, section 9). Avant et après, sur deux semaines.

#### R2. Une correction en deux temps : « À retenir », puis « Pourquoi ? »

- **Problème et persona.** Bloc rouge de 565 à 689 px, 85 à 113 mots, saut de page qui cache les réponses (3.5). Fatou, Karim.
- **Solution.**
  1. *Les réponses restent visibles.* Après la validation, ne plus donner le focus avec défilement au bloc de correction. Annoncer le verdict aux lecteurs d'écran (`role="status"`) et faire défiler juste assez pour que le verdict touche le bas des réponses.
  2. *Un bandeau court*, seul élément coloré :
     - bonne réponse, fond sapin clair : « ✓ Bonne réponse » ;
     - mauvaise réponse, **fond ocre clair et non brique** : « Pas encore. La bonne réponse est : **À la fête nationale française** ».
  3. *« Pourquoi ? »* sur fond blanc, texte courant : la première phrase de l'explication est affichée ; le reste s'ouvre avec « Lire la suite de l'explication ». Le bouton « Écouter l'explication » fait 48 px.
  4. *Mots difficiles* : soulignés en pointillé dans l'explication ; un toucher ouvre la définition dans une petite fenêtre. La liste repliée « Mots expliqués » disparaît.
  5. *Pied de correction*, en petit : la source de la réponse, la source de l'énoncé, le lien vers la fiche, puis la phrase existante « Vous la reverrez demain pour bien la retenir. »
  6. *Sur la réponse choisie par erreur* : garder le contour brique et la mention « votre réponse ». C'est le seul endroit où le rouge reste, car il désigne un objet précis.
- **Textes.**
  - « Pas encore. La bonne réponse est : … »
  - « Pourquoi ? »
  - « Lire la suite de l'explication » / « Réduire »
  - « Cette question reviendra bientôt. C'est normal : on retient mieux ce qu'on revoit. »
- **Existant réutilisé.** `CheckResult` contient déjà `explanation`, `answerSource`, `glossary`, `sheet`, `nextReviewAt`. `findGlossaryTerms` (API) donne les mots présents : il suffit de les repérer dans le texte côté client. Couper à la première phrase se fait à l'affichage, sans champ nouveau.
- **Plus tard, côté contenu.** Un champ facultatif « à retenir » par question (une phrase de 12 mots au plus), saisi dans le back-office et soumis à la relecture à quatre yeux (décision n° 20). Tant qu'il est vide, la bonne réponse en gras en tient lieu.
- **Effort.** M. **Impact.** Fort : c'est l'écran vu le plus souvent. **Risques.** Une explication coupée peut cacher une nuance utile : la suite doit être à un toucher, et l'audio doit lire l'explication entière. Vérifier le contraste de l'ocre clair avec le texte encre (5:1 annoncé dans la charte).
- **Mesure.** Délai médian entre la validation et « Question suivante » (calculé dans le navigateur, envoyé en tranche : moins de 5 s, 5 à 20 s, plus de 20 s) ; taux de séries terminées après une première erreur.

#### R3. Un bilan qui dit ce qu'on a appris et quoi faire ensuite

- **Problème et persona.** « 1 / 10 » en 48 px, neuf points rouges, « Refaire une série », puis l'offre Premium (3.6). Fatou, Karim.
- **Solution, selon le score.**
  - *Titre* : « Série terminée ».
  - *Une phrase qui remplace la note en gros* :
    - 8 à 10 : « 9 bonnes réponses sur 10. Ces questions reviendront dans quelques jours, pour vérifier que vous les retenez. »
    - 5 à 7 : « 6 bonnes réponses sur 10. Les 4 autres reviennent dans vos révisions. »
    - 0 à 4 : « Vous avez vu 10 questions et leurs réponses. C'est le début : on apprend en se trompant. »
  - *« Ce que vous avez vu aujourd'hui »* : la liste des 10 questions, chacune sur deux lignes, l'énoncé raccourci puis la bonne réponse en gras, avec ✓ ou ↻. Un toucher rouvre la correction (le mode `viewing` existe).
  - *Bouton principal* :
    - s'il y a des erreurs : « Revoir mes 4 questions maintenant (2 min) », vers le mode `errors` limité à ces questions ;
    - sinon : « Continuer avec 10 nouvelles questions ».
  - *Bouton secondaire* : « Arrêter pour aujourd'hui », qui ramène à l'entraînement. Donner le droit de s'arrêter fait partie de la régularité bienveillante.
  - *Lien* : « Lire la fiche de ce thème ».
  - *Offre Premium* : jamais sous un score inférieur à 5 sur 10. Au-dessus, la garder en bas, avec le texte actuel.
- **Existant réutilisé.** Dans `quiz.tsx`, `questions`, `answered` et `outcomes` contiennent tout. `Summary` reçoit déjà `outcomes` : lui passer aussi `questions` et `answered`. Le mode `errors` de `/api/training/questions` existe.
- **Effort.** S à M. **Impact.** Moyen à fort : transforme la fin de série en étape suivante. **Risques.** Moins de vues de l'offre (`paywall_view` place `quiz`) : à suivre, mais le panel montre que l'achat se décide après l'examen blanc, pas après une série.
- **Mesure.** Part des bilans suivis d'une nouvelle série dans les 10 minutes ; `paywall_view` et `premium_click` pour la place `quiz`, avant et après.

#### R4. Un progrès visible dès le premier jour

- **Problème et persona.** « 0 / 221 question acquise » après 43 questions ; anneau à 0 % pendant quatre jours au moins (3.10). Karim, et les profils anxieux qui paient.
- **Solution.**
  1. *Deux états au lieu d'un, avec des mots simples* :
     - **« Réussies »** : la dernière réponse est juste ;
     - **« Retenues »** : réussies encore après plusieurs jours (l'actuel « acquises »).
  2. *Anneau du tableau de bord* (`ProgressRing`) : deux arcs, sapin clair pour « réussies », ocre pour « retenues ». Au centre : « 34 réussies sur 221 ». Dessous : « dont 0 retenue pour l'instant ».
  3. *Une phrase d'explication, une seule fois* : « Une question est “retenue” quand vous la réussissez encore après quelques jours. C'est pour cela que le site vous la repose. »
  4. *Par thème*, sur l'entraînement et la progression : remplacer « 0 acquises sur 52 · 10 % de bonnes réponses » par « 5 réussies · 4 à revoir · 43 pas encore vues ». Supprimer le pourcentage de bonnes réponses, qui est une note.
  5. *Vocabulaire unique sur tout le site* : pas encore vue, à revoir, réussie, retenue. Les mots « acquise », « travaillée », « maîtrisée » disparaissent de l'interface.
- **Existant réutilisé.** `routes/progress.ts` lit déjà `lastCorrect` et `box` pour chaque état. Ajouter par thème et au total un compteur `known` (états avec `lastCorrect` à vrai) à côté de `mastered` : quelques lignes. `MasteryBar` a déjà trois teintes (acquises, vues, pas encore vues) : changer « vues » en « réussies ». `next-step.ts` et `recommend()` restent inchangés.
- **Effort.** S (API) plus M (libellés sur quatre pages). **Impact.** Fort sur le retour des deuxième et troisième jours. **Risques.** « Réussie » peut être lu comme « c'est bon, je sais » : la phrase d'explication et l'arc distinct sont nécessaires. Ne jamais additionner les deux états en un « pourcentage de préparation ».
- **Mesure.** Part des apprenants actifs au jour 1 qui reviennent entre le jour 2 et le jour 7 (section 9).

#### R5. Un seul bouton « Continuer », et moins de portes

- **Problème et persona.** 11 portes sur la page Entraînement, 10 rubriques au menu, « Mes révisions » et « Mes erreurs » en double (3.2, 3.3). Fatou surtout.
- **Solution.**
  1. *Page Entraînement.* Le bandeau « Par où commencer ? » devient le haut de page, avec un seul gros bouton dont le libellé dit l'action :
     - « Commencer : 10 questions sur les valeurs de la République »
     - « Continuer : 8 questions à revoir »
     - « Continuer : Droits et devoirs »
     Sous le bouton : « environ 5 minutes ».
  2. *Dessous*, la liste des 5 thèmes, inchangée.
  3. *« Autres façons de s'entraîner »* passe de 6 cartes à 3 : « À revoir » (fusion de révisions et erreurs), « Série mélangée », « Examen blanc ». « Mes favoris » va dans le tableau de bord. « Série personnalisée » va derrière un lien « Régler ma série ».
  4. *Fusion révisions et erreurs dans l'interface.* Une seule entrée, « À revoir », qui ouvre le mode `review`. La page `/erreurs` reste accessible par son adresse, pour ne rien casser.
  5. *Menu mobile* : 6 rubriques au lieu de 10. S'entraîner, Examen blanc, Fiches et lexique, Mon suivi, Tarifs, Aide. « Quel examen pour moi ? », « Associations », « Questions fréquentes » et « Nous écrire » passent dans « Aide », dans le pied de page et sur l'accueil.
  6. *Un seul nom* pour la page personnelle : « Mon suivi », dans le menu, la barre du bas et le titre.
  7. *Barre du bas, visiteur déjà venu* : le deuxième bouton, « S'entraîner », mène directement à l'adresse de `nextStep()`.
- **Existant réutilisé.** `lib/next-step.ts` renvoie déjà `text`, `label`, `href` : enrichir `label`. `header-menu.tsx` porte les groupes. `recommend()` côté API inchangé.
- **Effort.** M. **Impact.** Fort pour les débutants ; neutre pour les habitués si les thèmes restent visibles. **Risques.** Décision n° 26 : l'offre associations doit rester au niveau du Premium. Elle garde son encart d'accueil, sa carte Tarifs et un lien dans l'en-tête sur ordinateur ; seul le menu mobile la range dans « Aide ». À valider par l'équipe. Référencement : aucune adresse supprimée.
- **Mesure.** Part des visites de `/entrainement` qui démarrent une série ; délai médian entre l'arrivée et la première réponse.

#### R6. Un examen blanc qu'on peut lancer, et un résultat qu'on peut lire

- **Problème et persona.** Bouton « Commencer » à 2 395 px ; résultat de 28 850 px avec 34 corrections ; « Revoir mes erreurs » après deux blocs commerciaux (3.7). Tous.
- **Solution, présentation.**
  1. En haut : le titre, une ligne « 40 questions · 45 minutes · 32 bonnes réponses pour atteindre le seuil », le bouton « Commencer l'examen blanc », et la phrase « Le chronomètre démarre quand vous touchez le bouton. »
  2. Dessous, repliés : « Les consignes », « La répartition par thème », « Le texte officiel ».
  3. Une phrase pour les débutants : « Premier essai ? Il sert à savoir où vous en êtes. »
- **Solution, résultat.** Nouvel ordre :
  1. Le score et le seuil (inchangés), avec une phrase selon le cas :
     - sous le seuil : « Il vous manque 6 bonnes réponses. Voici par où commencer. »
     - très loin du seuil (moins de la moitié) : « C'est un premier repère. Beaucoup de questions sont nouvelles pour vous : commencez par les thèmes ci-dessous. » Le nombre de réponses manquantes n'est pas répété.
  2. **« Votre plan : 3 séries »**, trois boutons vers les deux thèmes les plus faibles et vers « À revoir ». Les thèmes sont déjà calculés (`weakest`).
  3. « Par thème » (inchangé).
  4. **La correction, regroupée par thème et repliée** : « Droits et devoirs : 9 questions à revoir ». À l'ouverture, 5 corrections, puis « Voir les 4 suivantes ».
  5. Ensuite seulement : l'offre Premium (sans répéter l'écart en titre : « Envie de refaire un examen blanc ? »), puis « Une association vous accompagne ? ».
- **Pendant l'épreuve** : un bouton « Marquer pour y revenir » sur chaque question, visible dans la grille ; minuteur sur fond ocre, et non texte brique, sous 5 minutes.
- **Existant réutilisé.** `ExamResultView` a déjà `result.byTopic`, `weakest`, `corrections` avec `question.topic`. `QuestionGrid` existe. Le marquage reste dans l'état du composant, sans API.
- **Effort.** M. **Impact.** Fort : c'est l'écran où l'achat se décide (panels v1 à v3) et où le découragement est le plus probable. **Risques.** Déplacer l'offre plus bas peut réduire `premium_click` depuis la place `resultat-examen` : à mesurer. L'offre reste dans le premier tiers de la page une fois la correction repliée.
- **Mesure.** Part des examens terminés suivis d'une série dans l'heure ; `paywall_view` et `premium_click` place `resultat-examen` ; part des examens commencés parmi les visites de `/examen-blanc`.

### P1 : donner une raison de revenir

#### R7. « Les 5 questions du jour »

- **Problème et persona.** Rien ne dit quoi faire quand on a trois minutes. Karim ; cité par 12 acheteurs simulés sur 20 comme raison de revenir.
- **Solution.**
  1. *Entrée* : sur l'accueil pour un visiteur déjà venu, et en haut de l'entraînement, une carte « Les 5 questions du jour · 3 minutes ». Bouton : « Commencer ».
  2. *Contenu* : 5 questions tirées par l'ordre existant, d'abord celles à revoir, puis des nouvelles. C'est exactement `prioritize()`.
  3. *Fin* : « C'est fait pour aujourd'hui. » Puis deux boutons de même poids : « Continuer avec 10 questions » et « Arrêter là ». Et la ligne de « Ma semaine » (R9).
  4. *Le lendemain* : la carte est de nouveau disponible. Si la personne n'est pas venue pendant cinq jours, **aucun message à ce sujet**.
  5. *Déjà fait aujourd'hui* : la carte devient « Fait aujourd'hui ✓ · Vous pouvez continuer si vous voulez. »
- **Nom.** « Les 5 questions du jour », pas « défi » : le mot « défi » suppose qu'on peut perdre.
- **Existant réutilisé.** `GET /api/training/questions?path=…&mode=mixed&limit=5` fait déjà le travail, offre gratuite comprise. `Quiz` accepte `size={5}`. « Fait aujourd'hui » se lit dans le navigateur (date gardée localement, comme `repere:serie:…`) ou, pour un compte, dans `VisitorQuestionState.lastAnsweredAt`.
- **Limite à traiter.** En offre gratuite, il y a 50 questions ouvertes par parcours : au bout de quelques semaines, les 5 du jour ne seront que des révisions. C'est acceptable et honnête. L'écrire : « Aujourd'hui : 5 questions à revoir. »
- **Effort.** S à M. **Impact.** Moyen à fort sur la fréquence. **Risques.** Devenir un compteur de série déguisé : pas de nombre de jours consécutifs, nulle part.
- **Mesure.** Nombre de jours actifs par semaine et par apprenant ; part des « 5 du jour » terminées ; part suivie d'une série de 10.

#### R8. La révision à l'écoute

- **Problème et persona.** Lire fatigue (Fatou), on ne peut pas toujours regarder l'écran (Karim), on voit mal (Vasile). Idée préférée de 16 acheteurs simulés sur 20.
- **Solution.**
  1. *Entrée* : une carte « Réviser en écoutant » sur l'entraînement et dans les fiches. « Mettez vos écouteurs. Le site lit la question, vous laisse réfléchir, puis donne la réponse. »
  2. *Écran* : presque vide. Le titre du thème, l'énoncé en grand, et trois gros boutons, chacun avec une icône et un mot : « Répéter », « Pause », « Suivante ». Sous l'énoncé, les quatre réponses s'allument une à une pendant la lecture.
  3. *Déroulé* : la question et ses réponses (extrait existant), 5 secondes de silence avec un point qui se remplit et la phrase « Réfléchissez… », puis « La bonne réponse est… » et l'explication (extrait existant).
  4. *Deux boutons facultatifs après l'explication* : « Je le savais » et « Je ne le savais pas ». En première version, ils ne modifient pas la répétition espacée : ils servent à proposer, à la fin, « Refaire en questions les 3 que vous ne saviez pas ».
  5. *Fin* : « Vous avez écouté 10 questions. »
  6. *Écran verrouillé* : titres et commandes par l'API Media Session du navigateur, pour mettre en pause depuis les écouteurs.
- **Existant réutilisé.** `/api/speech/question/:id?order=…` et `/api/speech/correction/:id` (`routes/speech.ts`), le cache `SpeechClip`, la voix de secours du navigateur (`lib/speech.ts`), le réglage de vitesse.
- **Gratuit ou payant.** L'écoute porte sur les questions ouvertes à la personne : les questions gratuites pour tous, toutes en Premium. Aucun nouveau verrou.
- **Risques.**
  - *Quota de voix* : la décision n° 27 limite à 30 nouvelles lectures Azure par heure et par adresse IP, et la décision n° 16 rappelle la limite gratuite de 0,5 million de caractères par mois. Une salle d'association derrière la même adresse atteindra la limite. Parade : générer à l'avance les extraits des questions gratuites, et ne compter dans la limite que les lectures hors cache (à vérifier dans `routes/speech.ts`).
  - *Données mobiles* : afficher « environ 2 Mo pour 10 questions » (à mesurer), et proposer « Préparer ma série en Wi-Fi ».
  - *Examen blanc* : pas d'écoute, comme aujourd'hui.
- **Effort.** M à L. **Impact.** Fort sur l'accessibilité et sur la valeur perçue. **Mesure.** Part des apprenants actifs qui lancent une écoute dans la semaine ; nombre de questions écoutées par séance ; coût Azure par mois.

#### R9. « Ma semaine » : une régularité sans culpabilité

- **Problème et persona.** Aucun retour sur l'effort fourni ; le seul rappel est un email qui compte des questions « à revoir ». Karim, Fatou. 11 « envie », 0 « gêne » dans le panel simulé.
- **Solution.**
  1. *Une ligne sur le tableau de bord et à la fin des « 5 du jour »* : sept petits ronds, lundi à dimanche, pleins les jours où la personne a répondu à au moins une question. Texte : « Cette semaine : 3 jours, 42 questions. »
  2. *Jamais* : de nombre de jours d'affilée, de record, de « vous avez perdu votre série ». Le lundi, les ronds repartent vides, avec la phrase « Nouvelle semaine. »
  3. *Objectif choisi par la personne, facultatif* : « Combien de jours par semaine voulez-vous réviser ? 2 · 3 · 5 · Je ne sais pas ». Si elle choisit 3 : « 2 jours sur 3 cette semaine. »
  4. *Avec une date d'examen* (`User.examDate`) : remplacer « comptez environ 12 questions par jour » par « Il reste 5 semaines. Avec 3 jours par semaine, vous aurez vu toutes les questions avant l'examen. » C'est un calcul d'organisation, jamais une prédiction (E13).
  5. *Saisir la date d'examen sur place*, dans la carte « Mon rythme », sans passer par « Mon compte ».
  6. *Le rappel par email* (décision n° 21, `revisionReminderMail`) : garder le rythme d'une fois par semaine au plus. Proposer d'écrire : objet « Vos questions de la semaine sont prêtes » ; corps « 12 questions à revoir, environ 6 minutes. Si ce n'est pas le moment, ne faites rien : elles vous attendent. »
- **Existant réutilisé.** `VisitorQuestionState.lastAnsweredAt` donne les jours de la semaine en cours (la dernière réponse par question : c'est une estimation basse, suffisante pour une première version). Pour un compte exact, un compteur par apprenant et par jour serait à ajouter : c'est une donnée personnelle de plus, à inscrire dans la politique de confidentialité. `studyPlan()` dans `espace/page.tsx` fait déjà le calcul par jour.
- **Effort.** M. **Impact.** Moyen. **Risques.** Glisser vers la série de jours « parce que ça marche ailleurs » : l'interdire dans la direction artistique (section 8).
- **Mesure.** Jours actifs par semaine ; part des comptes avec une date d'examen saisie ; taux de désinscription des rappels.

#### R10. Les mises en situation présentées comme de petites scènes

- **Problème et persona.** Les mises en situation sont affichées comme les autres questions, alors qu'elles racontent une scène. 18 « envie » sur 20. Fatou comprend mieux ce qui se passe « à la mairie » que « le principe de neutralité ».
- **Solution.**
  1. *Un bandeau de lieu* au-dessus de l'énoncé : un pictogramme au trait (SVG, dans le style des icônes existantes) et un mot : « À l'école », « À la mairie », « Au travail », « Chez le médecin », « Dans la rue », « À la maison ».
  2. *L'énoncé en deux blocs*, sans changer un mot : « La situation » (les premières phrases) et « La question » (la dernière, en gras).
  3. *Dans la correction* : « Ce que dit la loi » en titre de l'explication.
  4. *Une entrée dédiée* : « S'entraîner par situations », 6 scènes.
- **Existant réutilisé.** 30 mises en situation dans `apps/api/content/csp/*.json`, type `ORIGINAL_SITUATION`, étiquette « Mise en situation · rédigée par Repère » (`TypeTag`). Le champ `examples` des fiches (« Dans la vie de tous les jours ») donne le ton.
- **Contenu à produire, à relire.** Un champ « lieu » par mise en situation (30 valeurs à choisir dans une liste fermée), saisi dans le back-office et relu. Les pictogrammes ne montrent **pas de personnes** : un bâtiment, un bureau, une blouse. Aucun prénom, aucune origine.
- **Alerte, hors périmètre.** L'examen blanc tire 12 mises en situation parmi 30 : dès le troisième examen, la moitié est déjà vue. Si le Premium promet des « examens blancs illimités », il faudra en rédiger d'autres.
- **Effort.** M (interface) plus S (30 étiquettes à relire). **Impact.** Moyen. **Risques.** Laisser croire que ces scènes sont celles de l'examen : garder « rédigée par Repère » bien visible.
- **Mesure.** Taux de bonnes réponses et taux d'abandon sur les mises en situation, avant et après.

#### R11. Lisibilité : appliquer partout les planchers de la charte

- **Problème et persona.** Vasile. La direction artistique fixe 15 px pour le petit texte et 48 px pour les zones tactiles (§5, §9). Relevé : 12 px pour la barre du bas et les étiquettes (`text-xs`, `text-[0.75rem]`), 13 px pour les sources et les boutons d'écoute (`text-[0.8125rem]`), 36 px pour écoute et favori (`min-h-9`), 40 px pour les choix de démarche, jalons de 12 px, réponses écartées à 70 % d'opacité.
- **Solution.** Passer tous les textes à 15 px au moins ; les boutons d'écoute et de favori à 48 px ; les jalons à 16 px avec un symbole (✓ ou ↻) et pas seulement une couleur ; remplacer l'opacité des réponses écartées par un texte « encre douce ». Vérifier la page à 200 % de zoom et avec la taille de police du téléphone au maximum. Ajouter un champ de recherche au lexique, comme celui des fiches (`sheets-browser.tsx`).
- **Effort.** S à M. **Impact.** Moyen, mais c'est une promesse écrite de la charte. **Risques.** La barre du bas à 15 px sur cinq colonnes : raccourcir un libellé (« Examen », « Fiches », « Suivi »).
- **Mesure.** Contrôle manuel (grille RGAA) ; zéro élément interactif sous 44 px relevé par script sur les six pages principales.

#### R12. Garder sa progression sans mot de passe

- **Problème et persona.** Le mot de passe de 10 caractères et le parcours en quatre étapes (3.11). Fatou, et tous les apprenants de Claire.
- **Solution.**
  1. *Le bon moment* : après la première série terminée, une carte « Gardez ce que vous venez de faire ». « Aujourd'hui, votre progression est seulement sur ce téléphone. Écrivez votre adresse email : nous vous envoyons un lien pour la retrouver partout. » Un champ, un bouton « Recevoir mon lien ».
  2. *Connexion par lien* : la personne touche le lien reçu et arrive connectée. Le mot de passe devient facultatif (« Ajouter un mot de passe » dans Mon suivi).
  3. *Pour les groupes* : sur la page « Rejoindre » (`/rejoindre/[code]`), la même entrée par email seul.
  4. Garder la phrase « Nous ne demandons jamais de document d'identité ni de numéro de dossier. »
- **Existant réutilisé.** `EmailToken` (jetons à usage unique, `TokenPurpose`), `auth/tokens.ts`, les sessions en cookie. La progression anonyme est déjà rattachée au compte à la connexion (clé `learnerKey`, à vérifier dans `http/learner.ts`).
- **Décision à prendre avant tout développement.** La décision n° 27 a retiré la connexion automatique à la confirmation de l'email, pour qu'un tiers ne puisse pas inscrire l'adresse de quelqu'un avec son propre mot de passe. Un lien de connexion n'a pas ce défaut, puisqu'il n'y a pas de mot de passe choisi par un tiers. Mais il crée un autre risque : la personne qui lit la boîte mail entre dans le compte. À trancher avec la personne chargée de la sécurité : durée du lien (15 minutes), usage unique, jamais pour les comptes de l'équipe.
- **Effort.** M à L. **Impact.** Fort pour le public le moins à l'aise et pour les associations. **Risques.** Sécurité (ci-dessus) ; emails en indésirables.
- **Mesure.** Taux de création de compte après une première série ; part des inscriptions abandonnées entre le formulaire et la première connexion.

### P2 : à valider avant de construire

#### R13. « Mon chemin » : la liste des thèmes devient une route, sobrement

- **Idée.** Le motif signature de la charte (§6, le tracé ponctué de jalons) est absent de la page où il aurait le plus de sens. La liste des 5 thèmes devient une ligne verticale avec 5 stations ; chaque station porte un jalon par dizaine de questions (6 pour 52 questions), rempli quand les questions sont « réussies », cerclé d'ocre quand elles sont « retenues ».
- **Panel simulé.** 5 « envie », 15 indifférents, 2 remarques « ça fait jeu ». Ce n'est donc pas une raison de revenir : c'est un habillage. À faire seulement après R4, et sans rien verrouiller.
- **Ne pas faire.** Stations fermées tant que la précédente n'est pas finie ; personnage qui avance ; étoiles.
- **Existant.** `route-illustration.tsx`, `RouteProgress`, `MasteryBar`, `Progress.topics`.
- **Effort.** M. **Mesure.** Part des séries lancées depuis la route ; test de compréhension avec 5 personnes : « Montrez-moi où vous en êtes. »

#### R14. Pour les associations : un objectif commun et un écran à projeter

- **Idée 1, l'objectif de groupe.** Dans `espace/structure`, la coordinatrice choisit un objectif pour le mois : « Ensemble, 1 000 questions ». Une barre unique montre l'avancée du groupe. Les membres la voient dans leur suivi : « Votre groupe : 640 questions sur 1 000 ce mois-ci. » Pas de nom, pas de rang, pas de part individuelle.
- **Règles de confidentialité à reprendre telles quelles.** `groupStatistics()` ne publie un chiffre qu'à partir de 5 personnes, et seulement s'il ne permet pas de retrouver quelqu'un par différence (`MIN_GROUP_FOR_AVERAGES`, décision n° 25). Un total de questions répond à la même règle : rien d'affiché sous 5 membres.
- **Idée 2, le mode animation.** Une page « Animer une séance » : une question en très grand, pour un vidéoprojecteur, sans minuteur. La coordinatrice touche « Voir la réponse » après la discussion. Rien n'est enregistré, sur aucun compte. Dix questions par thème, plus les scènes de R10.
- **Idée 3, le bilan pour le bureau.** Une page à imprimer : « Ce mois-ci : 14 personnes actives sur 18, 1 240 questions travaillées, 9 examens blancs. » Les chiffres existent déjà (`activeLast7Days`, `withExam`).
- **Panel simulé.** 1 « envie », 19 indifférents chez les candidats : attendu, puisque l'idée s'adresse aux structures, qui n'étaient pas dans le panel. **À valider avec trois coordinatrices réelles avant d'écrire une ligne de code.**
- **Ne pas faire.** Classement, « meilleur apprenant », alerte nominative « n'a pas travaillé cette semaine » sans l'accord de la personne.
- **Effort.** M (objectif), M (animation, avec une lecture de question sans enregistrement côté API), S (bilan). **Mesure.** Part des structures qui fixent un objectif ; part des places activées ; renouvellement des packs.

#### R15. « Les mots du thème » : associer un mot et sa définition

- **Idée.** À la fin d'une fiche, avant le mini-quiz : quatre mots à gauche, quatre définitions à droite. On touche un mot, puis sa définition : la paire se colore en sapin. En cas d'erreur, rien ne devient rouge, la paire se défait. Pas de score, pas de temps.
- **Existant.** 185 termes dans `GlossaryTerm`, 75 rattachés aux thèmes du parcours CSP, le champ `vocabulary` de chaque fiche.
- **Panel simulé.** 10 « envie », 10 indifférents, 0 gêné. Utile pour le vocabulaire, qui est une vraie barrière en A2, mais pas prioritaire.
- **Ne pas faire.** Glisser-déposer ; présenter cela comme un « jeu » dans le menu. C'est un exercice de vocabulaire, rangé dans les fiches.
- **Effort.** M. **Mesure.** Part des lecteurs de fiche qui font l'exercice ; taux de bonnes réponses aux questions qui contiennent ces mots, avant et après.

#### R16. Des fiches plus courtes, avec un repère pour mémoriser

- **Idée.** Chaque fiche commence par « L'essentiel en 3 phrases », et le mini-quiz remonte juste après les points clés. Chaque point clé peut être écouté séparément. Le « Le saviez-vous ? », rejeté comme fonction à part (20 indifférents sur 20), trouve ici une petite place : **un seul** repère pour mémoriser par fiche, facultatif, sourcé. Exemple à relire : « La loi qui sépare les Églises et l'État date de 1905. »
- **Contenu à produire, à relire.** 14 résumés et au plus 14 repères, chacun avec sa source et sa date de vérification, dans le circuit de relecture existant (`RevisionSheet.status`, `reviewedByName`).
- **Effort.** M (éditorial surtout). **Mesure.** Part des lecteurs de fiche qui lancent le mini-quiz.

#### R17. Un examen blanc « avec aides », clairement à part

- **Idée.** Pour Vasile, et pour un premier essai : un second mode, « Examen blanc avec aides », avec la lecture audio, sans minuteur visible. Un bandeau permanent : « Mode avec aides : ce ne sont pas les conditions de l'examen. » Le résultat ne dit pas « seuil atteint », seulement le nombre de bonnes réponses.
- **À vérifier d'abord, sur les sources officielles.** Les aménagements prévus le jour de l'examen pour les personnes en situation de handicap : le site ne doit ni les promettre ni les contredire.
- **Ne pas faire.** En faire le mode par défaut : l'examen blanc fidèle est ce que les acheteurs simulés citent comme rassurant.
- **Effort.** M. **Mesure.** Part des examens lancés dans ce mode ; part de ces personnes qui passent ensuite un examen fidèle.

---

## 7. Feuille de route en trois vagues

Chaque vague se livre seule et apporte un gain par elle-même. Les durées supposent une personne au développement.

### Vague 1 : « On ne se perd plus » (environ 2 semaines)

- R1, écran de question · R2, correction en deux temps · R3, bilan de série · R4, progrès visible · R5, bouton « Continuer » et menu réduit · R6, examen blanc · la partie « tailles et cibles » de R11.
- **Aucun contenu nouveau, un seul ajout d'API** (le compteur `known` dans `routes/progress.ts`).
- Avant de commencer : poser les six événements de mesure de la section 9 et relever deux semaines de référence, même avec peu de trafic.
- Sortie : une personne qui n'a jamais vu le site termine une série de 10 questions sur un téléphone de 360 px sans aide. À vérifier avec cinq personnes d'une association, pas seulement avec Maestro.

### Vague 2 : « On revient » (environ 3 semaines)

- R7, les 5 questions du jour · R9, Ma semaine et le nouveau texte du rappel · R8, la révision à l'écoute · R12, la progression sans mot de passe, **si** la décision de sécurité est prise.
- Dépendances : R7 et R9 s'appuient sur les mots de R4 (« réussie », « retenue »). R8 demande d'avoir vérifié le quota Azure et généré les extraits à l'avance.
- Sortie : le nombre de jours actifs par semaine est mesuré et comparé à la référence.

### Vague 3 : « On apprend autrement » (à la demande, après retours réels)

- R10, les scènes · R16, les fiches plus courtes · R13, Mon chemin · R15, les mots du thème · R14, l'offre associations, après trois entretiens avec des coordinatrices · R17, l'examen avec aides, après vérification des aménagements officiels.
- Cette vague contient tout ce qui demande du **contenu à écrire et à relire**. Elle ne doit pas retarder la relecture des questions, qui reste le chantier principal (décision n° 6).
- Avant de la lancer : un panel simulé C avec le pitch nettoyé (`offer-v4.md`), puis de vrais entretiens.

---

## 8. Ce qu'il ne faut pas faire

**Sur le ton et la récompense**
- Pas de messages animés de félicitation, de confettis, de sons, de « Bravo ! », de « dans votre poche ». Le panel simulé les rejette à 14 contre 0, et les 20 les jugent enfantins.
- Pas de points, de niveaux, de vies, de badges, de mascotte, d'avatar.
- Pas de tutoiement, pas d'émojis dans l'interface, pas d'humour sur les institutions ou les situations des personnes.
- Une victoire se montre par un **état qui change** (un jalon rempli, « réussie » qui devient « retenue »), jamais par un compliment.

**Sur la pression**
- Pas de série de jours consécutifs, de flamme, de « ne cassez pas votre série », de gel de série.
- Pas de notification ni d'email de reproche (« Vous nous manquez », « Vous n'avez pas révisé depuis 5 jours »). Le rappel reste sur accord, une fois par semaine au plus (décision n° 21).
- Pas de chronomètre à l'entraînement. Le temps n'apparaît que dans l'examen blanc fidèle.
- Pas de compte à rebours commercial, de fausse rareté, de prix barré inventé (direction artistique §2, cahier E14).
- Pas d'offre payante juste sous un mauvais score, et pas d'écart au seuil utilisé comme titre d'un encart de vente.

**Sur la comparaison**
- Aucun classement entre personnes, ni public, ni dans un groupe, ni « vous faites mieux que 60 % des candidats ».
- Pour les associations : des chiffres de groupe seulement, à partir de 5 personnes, et le détail d'une personne uniquement avec son accord (décision n° 25).

**Sur l'honnêteté**
- Jamais de « chances de réussite », de « niveau estimé », de « prêt à 82 % ». La jauge dit ce qui a été travaillé, pas ce qui arrivera.
- Ne jamais promettre la réussite, ni écrire « les questions réellement posées à l'examen » : les énoncés viennent de la liste officielle publiée par le ministère ; les réponses et les explications sont rédigées par l'équipe.
- Rester visiblement indépendant : pas de Marianne, pas de bleu-blanc-rouge, pas de « officiel » dans un nom de mode ou d'offre.
- Toute nouvelle phrase pédagogique (repère pour mémoriser, « à retenir », lieu d'une scène) passe par la relecture humaine, avec une source et une date. Rien de généré ne se publie seul.
- Les réactions du panel simulé ne sont jamais citées comme des avis de clients.

**Sur la simplicité**
- Ne pas ajouter une rubrique au menu pour chaque idée. La règle : toute nouveauté remplace quelque chose ou se range dans un écran existant.
- Ne pas cacher les sources, la mention d'indépendance, ni l'étiquette « Question officielle » au nom de l'épure : ce sont les premiers motifs de confiance du panel.
- Ne pas rendre l'aide à la lecture (audio, lexique) payante.
- Ne pas faire dépendre une fonction d'une application à installer ou d'un numéro de téléphone.

---

## 9. Indicateurs à suivre

### Ce que l'on peut déjà mesurer

`AnalyticsEvent` enregistre, sans traceur : `visit`, `training_answer`, `exam_start`, `exam_finish`, `signup`, `checkout_start`, `purchase`, `paywall_view`, `premium_click` (avec `place`). L'empreinte de l'apprenant change chaque jour (`dailyFingerprint` dans `audit.ts`) : c'est voulu, et cela **interdit de calculer un retour à 7 jours** à partir de cette table.

### Six événements à ajouter (toujours agrégés, sans identifiant durable)

| Événement | Quand | Sert à |
|---|---|---|
| `series_start` | Première question d'une série affichée, avec le mode dans `place` | Dénominateur de tout le reste |
| `series_first_answer` | Première réponse validée | Mesurer R1 |
| `series_finish` | Bilan affiché | Mesurer R1, R2, R3 |
| `daily_done` | « 5 du jour » terminées | Mesurer R7 |
| `listen_start` | Une écoute lancée | Mesurer R8 |
| `return_day` | Une fois par jour et par appareil, avec une tranche dans `place` : `j1`, `j2-7`, `j8-30` | Mesurer le retour sans suivre personne |

Pour `return_day`, le navigateur garde la date de la première réponse (stockage local) et envoie seulement la tranche. Aucune donnée personnelle ne quitte l'appareil. À décrire dans la politique de confidentialité.

### Tableau de bord proposé

| Indicateur | Calcul | Référence | Cible indicative, à confirmer après la référence |
|---|---|---|---|
| Première question répondue | `series_first_answer` / `series_start` | à relever | + 10 points après R1 |
| Série terminée | `series_finish` / `series_start` | à relever | + 10 points après R1 à R3 |
| Retour dans la semaine | `return_day` tranche `j2-7` / apprenants du jour 1 | à relever | + 5 points après R4 et R7 |
| Jours actifs par semaine | comptes : jours distincts de `lastAnsweredAt` | à relever | 2 jours et plus pour un tiers des actifs |
| Atteinte de l'examen blanc | `exam_start` / visiteurs distincts | à relever | stable ou en hausse |
| Examen terminé | `exam_finish` / `exam_start` | à relever | stable |
| Reprise après un examen | séries lancées dans l'heure / `exam_finish` | à relever | + 15 points après R6 |
| Clic sur l'offre après l'examen | `premium_click` / `paywall_view`, place `resultat-examen` | relevé dans le back-office | ne pas baisser de plus d'un quart après R6 |
| Usage de l'écoute | `listen_start` / apprenants actifs de la semaine | 0 | à observer |
| Compte créé après une série | `signup` dans l'heure / `series_finish` | à relever | × 2 après R12 |
| Désinscription des rappels | désinscriptions / rappels envoyés | à relever | ne pas monter après R9 |
| Coût de la voix | caractères Azure par mois | à relever | rester sous la limite gratuite |

Les cibles chiffrées sont des hypothèses de travail. Sans trafic réel, aucune n'est justifiée : la première tâche est de relever la référence.

### Ce que les chiffres ne diront pas

Cinq séances d'observation valent mieux qu'un tableau : une personne de niveau A2, son propre téléphone, la consigne « Entraînez-vous dix minutes », et quelqu'un qui regarde sans aider. À faire avant la vague 1 et après, dans une association partenaire. Trois questions à poser à la fin : « Qu'avez-vous appris ? », « Qu'est-ce qui vous a gêné ? », « Est-ce que vous reviendriez demain ? »

---

## Annexes

**Fichiers du panel simulé** (`founder/panel-v4/`, ignoré par git) : `pitch-A.md`, `pitch-B.md`, `A/` et `B/` (profils, fiches, réponses, `results.md`), `synthese-brute.txt` (toutes les réponses ouvertes), `offer-v4.md` (analyse de l'offre).

**Traces laissées par le diagnostic sur la base locale.** Un visiteur anonyme (cookie du navigateur intégré) a répondu à 10 questions d'entraînement et terminé un examen blanc : l'examen gratuit de ce visiteur est utilisé. Aucun compte créé, aucun identifiant saisi, aucun fichier de `apps/`, `e2e/` ou `docs/` modifié, aucun commit.

**Points à vérifier par l'équipe.**
- Le prix du pass dans la base locale (19 € affichés, 12 € décidés).
- L'étiquette « Brouillon à relire » ne doit jamais apparaître en production, y compris dans l'exemple de correction de l'accueil.
- Les limites de la voix (30 nouvelles lectures par heure et par adresse IP) face à une salle d'association.
- Le nombre de mises en situation (30) face à la promesse d'examens blancs illimités.
- Les dispenses et aménagements officiels, avant R17 : service-public.gouv.fr et formation-civique.interieur.gouv.fr.
