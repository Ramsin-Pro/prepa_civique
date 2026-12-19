# Conversion, confiance et potentiel : avis franc sur Repère

*21 novembre 2026 · Repère (nom de travail, domaine envisagé : coachcivique.fr) · rapport d'analyse, aucun code modifié, rien de commité*

**Ce qui a été fait.**
- **Parcours réel dans le navigateur**, en local, en visiteur neuf, sur téléphone (375 × 812) puis sur ordinateur (1280 × 800) : accueil, entraînement, essai de 10 questions, mur d'inscription, inscription, email de confirmation, connexion, compte gratuit, examen blanc complet (20 sur 40), résultat, offre Premium, tarifs, paiement simulé, confirmation, « Mon suivi », « Mon compte », déconnexion, puis les murs de l'examen blanc et de l'écoute, la page associations et une fiche.
- **Lecture du code** des pages modifiées : `tarifs/page.tsx`, `account-wall.tsx`, `premium/checkout-form.tsx`, le bilan de `quiz.tsx`, le résultat de `exam-session.tsx`, `examen-blanc/page.tsx`, `premium/access.ts`, `http/learner.ts`, `sitemap.ts`, et les pages légales de `apps/api/content/pages/`.
- **Recherche de marché** sur le web, le 21/11/2026, par un sous-agent : chaque chiffre porte sa source et son statut (officiel, presse, estimation).
- **Skills founder** : `founder-consumer` (20 acheteurs simulés), `founder-board`, `founder-pricing`, `founder-offer`. Fichiers dans `founder/panel-v5/` (ignoré par git).

**Limites.**
- La base locale sert encore **19 €** (`/api/plans` renvoie `priceCents: 1900`) alors que la décision n° 2, la FAQ, les CGV et `seed/data.ts` disent 12 €. Tout ce que j'ai vu à l'écran affiche donc 19 €. Le panel a été interrogé à 12 €.
- Le paiement est simulé : la page Stripe réelle, Apple Pay et Google Pay n'ont pas été vus.
- La révision à l'écoute n'a été testée que jusqu'à son mur (sans compte), pas en séance.
- L'ordinateur a été regardé sur deux pages seulement (accueil, tarifs). Le parcours complet a été fait sur téléphone.
- Les panels sont **simulés**. Ils servent à trouver des objections, pas à prévoir des ventes. Aucun chiffre de panel n'est une donnée réelle.
- Je ne suis pas juriste : tout ce qui touche à la rétractation et aux mentions légales est à valider par un professionnel.

---

## 1. Verdict en 10 lignes

1. **Potentiel : oui, sous conditions, et à une échelle modeste.** Le besoin est réel et daté : 71 125 personnes ont passé l'examen entre le 1er janvier et le 26 mai 2026 (chiffre officiel).
2. Mais 81 % réussissent, les énoncés sont publics, et au moins sept sites et treize applications vendent déjà la même chose. Côté particuliers, Repère vend une commodité.
3. Le produit lui-même est **bon, honnête et plus soigné que la moyenne** : sources par question, ton sobre, écoute, aucune promesse, aucun faux air officiel. Sur ces points : c'est bien, on peut y aller.
4. **La conversion est faite de la bonne manière sur le fond** (pas de piège, mur annoncé, score jamais caché), mais elle fuit à trois endroits : l'inscription, le moment de l'offre, la case juste avant de payer.
5. L'inscription demande **sept écrans et deux saisies du mot de passe** pour reprendre là où l'on s'est arrêté. Dans le panel simulé, 16 personnes sur 20 la remettent « à plus tard ».
6. L'essai de 10 questions est **le gratuit sans compte le plus court** parmi les concurrents relevés. Ce n'est tenable que si créer le compte ne coûte presque rien.
7. Au moment de payer, la phrase « Je reconnais perdre mon droit de rétractation » bloque 11 acheteurs simulés sur 20. Sans avis, sans garantie, sans éditeur identifié, c'est là que la peur de l'arnaque se réveille.
8. **Le vrai avantage est l'offre associations** : aucun concurrent relevé ne la met en avant, et « un code offert par mon association » est la première chose qui ferait basculer un refus.
9. Le conseil simulé vote trois fois « financer sous conditions », avec une note moyenne de 5 sur 10.
10. **Les trois actions qui comptent le plus :**
    - **finir les prérequis de confiance** : contenus relus, éditeur identifié, nom et domaine alignés, garantie de remboursement à la place de la renonciation ;
    - **alléger la création du compte** : on continue tout de suite après le formulaire, l'email se confirme ensuite ;
    - **lancer par trois à cinq associations pilotes**, pour obtenir des avis vérifiables et de vrais taux avant tout autre effort.

---

## 2. Pertinence et potentiel du projet

### 2.1 Le projet est-il pertinent ?

Oui. Trois raisons tiennent sans effort :

- **L'examen est une obligation légale récente**, qui conditionne un titre de séjour ou la nationalité. On ne choisit pas de le passer.
- **L'échec coûte cher** : l'inscription à l'examen coûte 60 à 80 € selon le centre (chiffre officiel), elle n'est pas remboursable, et un échec retarde le dossier.
- **Le ministère publie les questions sans les réponses.** Le besoin de « la bonne réponse, expliquée simplement » est donc créé par la source officielle elle-même.

Une réserve honnête : **81 % de réussite en moyenne** (chiffre officiel au 26/05/2026). La majorité réussit sans outil payant. Le client naturel n'est pas « tout candidat », c'est la personne inquiète, celle qui lit difficilement, et celle qui a déjà échoué.

### 2.2 Taille du marché

| Donnée | Valeur | Statut | Source |
|---|---|---|---|
| Personnes ayant passé l'examen du 01/01 au 26/05/2026 | 71 125 | officiel | Réponse ministérielle, JO du 11/08/2026, [question n° 11488](https://www.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE11488) |
| Taux de réussite moyen | 81 % | officiel | même réponse |
| Centres d'examen | 444 | officiel | même réponse |
| Prix de l'inscription à l'examen | 60 à 80 € | officiel | même réponse |
| Signataires de CIR qui demandent une CSP chaque année | 55 000 à 60 000 | officiel (2023) | [étude d'impact du projet de loi](https://www.senat.fr/leg/etudes-impact/pjl22-304-ei/pjl22-304-ei.html) |
| Cartes de résident délivrées après un autre titre (2024) | 64 795, dont une partie dispensée | officiel | [rapport au Parlement « Les étrangers en France 2025 »](https://www.vie-publique.fr/files/rapport/pdf/304984.pdf) |
| Acquisitions de nationalité par décret (2025) | 42 246, dont 9 196 enfants | officiel | [Insee](https://www.insee.fr/fr/statistiques/2381644) |
| Passages d'examen par an | environ 170 000 | **estimation fragile** | extrapolation des 71 125 ; inclut les repassages et un effet de rattrapage au démarrage |
| Nombre officiel de candidats par an | non trouvé | | |

Dispenses à garder en tête : plus de 65 ans, réfugiés et protégés, Algériens, renouvellements, titres étudiant, talent, saisonnier et quelques autres.

**Ce que cela donne en argent (mon estimation, pas une prévision).** Avec 170 000 passages par an et un pass à 12 € TTC :
- 1 % des candidats qui paient : environ 1 700 ventes, soit 20 000 € TTC par an ;
- 3 % : environ 5 100 ventes, soit 61 000 € TTC par an.

Atteindre 3 % d'un marché où une dizaine d'acteurs sont déjà installés serait un très bon résultat. **C'est donc un petit commerce rentable possible, pas une entreprise de croissance.** L'achat est unique, sans renouvellement : la valeur d'un client est de 12 €, une fois. La seule chose qui multiplie, c'est la recommandation.

**Les associations changent l'ordre de grandeur du panier, pas celui du marché.** Un pack vaut 200 à 600 €. Cinquante structures qui achètent un pack de 25 ou 50 places par an donneraient 10 000 à 17 500 €. On compte plus de 2 400 centres sociaux et près de 1 800 espaces de vie sociale (chiffre cité par un député, [question n° 14293](https://questions.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE14293.pdf), source d'origine non vérifiée) et de l'ordre de 1 500 associations de cours de français (source secondaire de 2021, incertaine). Aucun financement public dédié à la préparation de l'examen n'a été trouvé : c'est le point à vérifier en premier auprès des structures.

### 2.3 La concurrence

Prix relevés le 21/11/2026 sur les pages des sites. Les audiences sont déclarées par les sites eux-mêmes.

| Site | 3 mois | Gratuit sans compte | Confiance affichée |
|---|---|---|---|
| letestcivique.fr | 29 € | simulation de 40 questions illimitée + 30 questions | « 37 323 candidats », « réussite ou remboursé » sous conditions |
| qcmcivique.fr | 19,99 € | essai, limites non précisées | « 54 498 inscrits » |
| prepacivique.fr | 17 € | 1 examen blanc par niveau | micro-entreprise identifiée, « 19 283 candidats », application Android |
| testciviques.com | 21,99 € | 30 questions | remboursement sous 24 h |
| entrainementcivique.fr | « dès 9,99 € » | test de 40 questions | remboursement 48 h si moins de 3 quiz |
| examencivique.fr | non affiché | inscription obligatoire | « 33 080 étudiants », « 97 % » |
| **Repère** | **12 €** | **10 questions** | sources par question, indépendance affichée, aucun avis |

Ce que ce tableau dit :
- **Repère est le moins cher pour 3 mois.** Le prix n'est pas un problème.
- **Repère a le gratuit sans compte le plus court.** Trois concurrents laissent faire 30 à 40 questions, voire une simulation complète, sans rien demander.
- **Personne n'a d'avis externes.** Aucun de ces sites n'a de profil Trustpilot. Les notes affichées sont internes. Le premier qui aura vingt avis Google ou Trustpilot vérifiables aura quelque chose que les autres n'ont pas.
- **Plusieurs concurrents proposent un remboursement.** Repère demande au contraire de renoncer à la rétractation.
- Au moins 13 applications existent sur Google Play, dont des gratuites avec publicité. Repère n'a pas d'application.

### 2.4 Ce qui différencie réellement Repère

| Élément | Différenciant ? | Commentaire |
|---|---|---|
| Source officielle sur chaque réponse | **Oui** | 13 acheteurs simulés sur 20 le citent comme ce qui rassure le plus |
| Ton honnête : pas de promesse, indépendance dite partout | **Oui** | rare dans ce marché de compteurs et de pourcentages |
| « Nous ne demandons jamais de document d'identité » | **Oui** | cité par 13 sur 20 ; aujourd'hui visible seulement sur le formulaire |
| Écoute de chaque question et explication, lexique | Oui, pour le public qui lit difficilement | à dire à côté du prix |
| Offre associations complète | **Oui, la plus forte** | aucun concurrent relevé ne la met en avant (relevé non exhaustif) |
| Prix de 12 € pour 3 mois | Faiblement | être le moins cher ne protège de rien |
| Révisions espacées, 5 questions du jour, Mon suivi | Non, aux yeux de l'acheteur | utile pour faire revenir, pas pour faire acheter |
| Les questions elles-mêmes | Non | elles sont publiques |

### 2.5 Canaux d'acquisition, par ordre de pertinence

1. **Associations, centres sociaux, organismes de formation.** Elles apportent en même temps la distribution et la confiance. Dans le panel simulé, 11 personnes sur 20 citent une association ou un code offert.
2. **Bouche-à-oreille par WhatsApp.** Les boutons de partage existent déjà sur le résultat d'examen. Ce canal ne s'achète pas : il suit la satisfaction et les avis.
3. **Recherche Google sur le texte des questions.** Comme le ministère ne donne pas les réponses, les candidats cherchent l'énoncé mot pour mot. Aujourd'hui le plan du site (`sitemap.ts`) contient les thèmes et les fiches, mais aucune page par question. Une page publique par question gratuite (énoncé, bonne réponse, explication, source, bouton « Essayez 10 questions ») est le levier de référencement le plus naturel. À faire après la relecture, pas avant.
4. **Réseaux sociaux (TikTok, YouTube courts).** Possible, mais cela demande une personne qui publie chaque semaine. À ne lancer que si quelqu'un s'y engage.
5. **Publicité payante : non.** Avec 12 € par client, une fois, aucun coût par clic réaliste n'est rentable tant que le taux de conversion réel n'est pas connu.

### 2.6 Les risques

1. **Une erreur dans une réponse.** Tout le positionnement repose sur la fiabilité. Une réponse fausse partagée dans un groupe WhatsApp détruit plus que n'importe quel défaut d'interface.
2. **Un quiz officiel gratuit du ministère.** Rien n'a été trouvé à ce jour, mais rien ne l'empêche.
3. **Pas de distribution.** Zéro trafic, zéro avis, domaine neuf, concurrents avec un an d'avance sur Google.
4. **Un concurrent copie l'offre associations.** L'avance se joue en mois.
5. **Le droit.** Rétractation, mentions légales, et un point de vigilance sur les données : la démarche choisie (CSP, carte de résident, naturalisation) renseigne sur la situation administrative de la personne. Le site a raison de ne jamais demander de document.

### 2.7 Verdict franc

Il y a du potentiel **si** on accepte trois choses :
- **L'ambition est celle d'un petit service utile et rentable**, pas d'un produit qui « prend le marché ».
- **Le lancement passe par les associations**, parce que c'est le seul endroit où Repère a une avance, et le seul moyen d'obtenir la confiance qui manque pour vendre aux particuliers.
- **Rien ne s'ouvre avant la relecture des contenus et l'identification de l'éditeur.**

Sans ces trois conditions, le site arriverait huitième sur un marché de gratuit, sans preuve, avec le gratuit le plus court : je ne le recommanderais pas.

---

## 3. L'entonnoir de conversion, marche par marche

### Vue d'ensemble

| Marche | Promesse | Preuve | Friction | Verdict |
|---|---|---|---|---|
| Visite → essai | « Préparez l'examen civique, étape par étape » | exemple de correction, sources | aucune : un seul geste jusqu'à la première question | **C'est bien, on peut y aller** |
| Essai → compte | « Continuez avec un compte gratuit » | les 10 questions vécues | sept écrans, mot de passe saisi deux fois, sortie vers la boîte mail | **À corriger en premier** |
| Compte → examen blanc | « 10 questions par thème et 1 examen blanc » | le suivi, les questions à revoir | on retombe sur les mêmes 10 questions | À corriger |
| Examen blanc → offre | « Envie de refaire un examen blanc ? » | le score, le plan de 3 séries | offre trois écrans plus bas, sans prix ni écart chiffré | À corriger |
| Offre → paiement | « Pass 3 mois, payé une fois » | prolongation, Stripe | case « je reconnais perdre mon droit », aucun avis, aucune garantie | À corriger |
| Paiement → usage | « Votre accès est ouvert jusqu'au… » | date de fin, reçu, prolongation | aucune | **C'est bien, on peut y aller** |

**Un calcul pour fixer les idées (hypothèses de travail, à remplacer par des mesures).** Pour 1 000 visiteurs : 400 font l'essai, 60 à 100 créent un compte, 30 à 50 terminent l'examen blanc, 3 à 7 achètent. Cela ferait 36 à 84 € pour 1 000 visiteurs. Deux conséquences : le visiteur doit arriver gratuitement (association, recommandation, recherche), et **la marche « essai → compte » est celle où l'on perd le plus de monde**.

### 3.1 Visite → essai

**Ce que j'ai vu.** L'accueil sur téléphone montre le titre, la promesse et le bouton « Tester mes connaissances » sans faire défiler. Ce bouton mène directement à la première question d'une série mélangée : un seul geste. Sous le bouton, trois lignes : « Essayez 10 questions sans inscription », « Chaque question indique sa source », « Plateforme indépendante, sans lien avec l'administration ».

**Avis.** C'est la meilleure marche du parcours. La promesse est sobre, la preuve arrive tout de suite, le texte du bouton est concret. Rien à changer.

Deux remarques mineures :
- La page fait 10 557 px de haut sur téléphone. Ce n'est pas grave, parce que le bouton principal est en haut et répété en bas.
- Le prix du pass n'apparaît qu'à 6 800 px. C'est un bon choix pour un premier contact.

### 3.2 L'essai de 10 questions

**Ce que j'ai vu.** L'écran de question est compact : l'énoncé et les quatre réponses tiennent à l'écran. Un compteur discret dit « Essai sans compte : 10 questions restantes », puis 9, puis 8. La correction dit « Pas encore. La bonne réponse est : … », puis « Pourquoi ? », une phrase, la source, la fiche. Après la dixième question : « Essai sans compte : vous avez fait vos 10 questions ».

**Avis.** Très bon. Le compteur annonce le mur dès la première question : personne n'est pris par surprise, et c'est exactement ce qui sépare un mur honnête d'un piège. La correction en deux temps est claire. C'est bien, on peut y aller.

### 3.3 Le mur des 10 questions

**Est-il au bon endroit ?** Oui. Il arrive à la fin d'une série, dans le bilan, jamais au milieu. Le résultat de la série reste visible en dessous. La règle de la décision n° 30 est respectée à la lettre.

**A-t-il le bon message ?** Presque. Le texte actuel :

> **Continuez avec un compte gratuit**
> Vous avez fait vos 10 questions d'essai. Créez votre compte gratuit pour continuer : vos réponses sont gardées.
> Avec un compte gratuit : 10 questions par thème et 1 examen blanc.

Il dit ce qu'on gagne, mais il ne répond pas aux deux peurs du moment : « est-ce qu'on va me demander ma carte ? » et « est-ce qu'on va me demander mes papiers ? ». Or la phrase « Nous ne demandons jamais de document d'identité ni de numéro de dossier » est ce qui rassure le plus dans le panel simulé (13 sur 20), et elle n'apparaît que sur le formulaire, un écran plus loin.

**Faut-il plus ou moins de 10 questions ?** Mon avis en trois points :

- **Pas moins.** En dessous de 10, la personne n'a pas vu assez de corrections pour juger. Et le site aurait de loin le gratuit le plus court du marché.
- **10 est défendable, à une condition : que le compte coûte presque rien.** Aujourd'hui, 10 questions de preuve sont échangées contre sept écrans d'effort. Trois concurrents donnent 30 à 40 questions sans rien demander. Le rapport est défavorable.
- **Ne pas passer à 20 tout de suite.** Le nombre se règle en une ligne (`ANONYMOUS_TRIAL_QUESTIONS`). La bonne séquence est : d'abord alléger l'inscription, mesurer le taux essai → compte, puis tester 10 contre 20. Changer les deux en même temps empêcherait de savoir ce qui a marché.

**Ce que dit le panel simulé.** Les 20 acheteurs font l'essai. Les 20 répondent « ça m'agace mais je continue ». Aucun ne dit partir pour de bon. Mais **4 seulement créent le compte tout de suite, 16 disent « plus tard »**. Dans la vraie vie, « plus tard » veut souvent dire jamais : c'est le chiffre à surveiller.

### 3.4 Essai → compte : l'inscription

C'est la marche la plus coûteuse du parcours. Voici ce que j'ai dû faire pour reprendre ma série :

1. Toucher « Créer mon compte gratuit » sur le mur.
2. Remplir le formulaire : email, mot de passe de 10 caractères au moins, démarche, case des conditions.
3. Lire « Vérifiez votre boîte mail ».
4. Quitter le site, ouvrir la boîte mail, toucher le lien.
5. Sur la page « Confirmer mon adresse », toucher encore « Confirmer mon adresse ».
6. Toucher « Me connecter ».
7. **Retaper l'email et le mot de passe** : le champ email n'est pas prérempli.

Sept écrans, une sortie de l'application, deux saisies du mot de passe. Les raisons de chaque étape sont bonnes (décision n° 27 : empêcher qu'un tiers inscrive l'adresse de quelqu'un). Mais pour le public visé, sur téléphone, dans les transports, c'est beaucoup.

Ce qui est bien fait et qu'il faut garder :
- la page de retour est conservée d'un bout à l'autre (paramètre `suite`) ;
- les réponses de l'essai sont bien rattachées au compte (vérifié : « 3 réussies » dans Mon suivi) ;
- « Une petite phrase facile à retenir fonctionne bien » est un bon conseil ;
- la case des offres par email n'est pas cochée d'avance.

**Ce que dit le panel simulé.** 12 des 16 « plus tard » citent le mot de passe de 10 caractères ou le lien dans la boîte mail. Mode d'inscription préféré : compte Google 11, numéro de téléphone 3, email et mot de passe 3, aucune inscription 3.

**Un risque à connaître.** La promesse « vos réponses sont gardées » tient par un cookie du navigateur. Si la personne arrive depuis WhatsApp, Facebook ou TikTok, elle est dans le navigateur intégré de l'application. Le lien de l'email s'ouvrira dans un autre navigateur, sans ce cookie : les réponses de l'essai ne suivront pas. À tester sur de vrais téléphones avant de promettre.

**Ma recommandation** (détail en P0-2) : après le formulaire, la personne continue tout de suite, connectée à un compte « à confirmer ». La confirmation de l'email reste obligatoire avant tout achat. Cela reste dans la décision n° 30 (email et mot de passe, pas de lien de connexion) et ne rouvre pas le risque de la décision n° 27, à vérifier avec la personne chargée de la sécurité.

### 3.5 Compte gratuit → examen blanc

**Ce que j'ai vu.** Après la connexion, je suis revenu sur le thème où j'étais. Le site m'a proposé une série de 10 questions : **les mêmes que celles de l'essai**, puisque le compte gratuit ouvre 10 questions par thème et que je venais de les faire. La première était une question que j'avais manquée.

Sur le plan pédagogique, c'est cohérent : revoir ses erreurs. Sur le plan de la conversion, c'est une déception : « j'ai créé un compte pour continuer, et je refais la même chose ». Ce que le compte ouvre de neuf (quatre autres thèmes, l'examen blanc, l'écoute) n'est dit nulle part à ce moment.

**La valeur perçue du compte gratuit.** Elle est réelle : 50 questions, un examen blanc complet, les révisions, les fiches, l'écoute. Dans le panel simulé, les 20 finissent par créer le compte, et 9 citent l'examen blanc gratuit comme la raison. **L'examen blanc est l'appât du compte : il faut le dire en premier sur le mur.**

### 3.6 Examen blanc → offre Premium

**Ce que j'ai vu.** Résultat de 20 sur 40. L'écran dit « Seuil pas encore atteint », « Il vous manque 12 bonnes réponses. Voici par où commencer. », puis « Votre plan : 3 séries », le détail par thème, la correction repliée par thème. C'est clair, calme, utile. La page fait environ 4 150 px au lieu des 28 850 px relevés par l'audit précédent. C'est bien, on peut y aller.

L'offre arrive à 2 400 px, après la correction :

> **Envie de refaire un examen blanc ?**
> Votre examen blanc gratuit est utilisé. Le pass Premium, payé une seule fois et sans abonnement, ouvre toutes les questions de votre parcours et des examens blancs illimités.
> [Voir l'offre Premium]

**Le moment est le bon.** Les panels v1 à v3 disaient que la décision se prend après l'examen blanc, et le panel v5 va dans le même sens : les trois acheteurs simulés veulent voir leur score avant de payer, et 4 des 17 refus citent un échec (à l'examen blanc ou à l'examen) comme ce qui pourrait les faire changer d'avis. Le placement après la correction respecte la décision n° 29.

**Le message est trop faible pour ce moment.** Trois manques :
- **Le prix n'est pas écrit.** L'argument le plus fort (« 12 €, une seule fois ») demande un clic de plus.
- **L'écart n'est pas chiffré.** La personne ne sait pas qu'elle a accès à 50 questions sur 221. Or c'est ce qui décide les trois acheteurs du panel simulé : « 50 questions sur 220, ça ne me laisse pas tranquille ».
- **L'accroche parle de « refaire un examen »**, pas de « voir tout le programme ».

Un détail : en bas de page, le bouton « Repasser un examen blanc » mène un compte gratuit vers une page qui dit « Vous avez utilisé l'examen blanc de l'offre gratuite ». Le libellé promet ce que la page refuse.

### 3.7 La valeur perçue du gratuit face au Premium

| | Compte gratuit | Premium |
|---|---|---|
| Questions | 50 sur 221 (parcours CSP) | 221 |
| Examens blancs | 1 | illimités |
| Corrections, sources, écoute, fiches, révisions, suivi | oui | oui |

- **L'écart est-il juste ?** Oui. Le gratuit est un vrai produit, pas une démonstration. Les aides à la lecture restent gratuites, et il faut que cela dure.
- **Est-il clair ?** À moitié. Il est toujours dit en quantité (« 10 par thème », « Toutes »), jamais en conséquence. Le chiffre « 221 » n'apparaît que dans Mon suivi.
- **Est-il désirable ?** Pour la personne inquiète, oui. Pour les autres, non : 6 acheteurs simulés sur 20 pensent que le gratuit suffit, et plusieurs autres complètent avec d'autres sites gratuits.

La phrase qui manque est factuelle et ne promet rien : « L'examen tire ses questions de connaissance dans toute la liste officielle. Avec le compte gratuit, vous en avez vu 50 sur 221. »

### 3.8 Le prix de 12 € et la durée de 3 mois

**Garder 12 € pour 3 mois.** C'est le moins cher du marché pour cette durée, et il est dans la zone acceptable du panel simulé (3 à 15 €). Un seul refus sur 17 est motivé par le prix. Les trois acheteurs placent « cher » à 20 €.

- **Ne pas baisser.** Ceux qui refusent refusent pour la confiance (8) ou par habitude du gratuit (6). Ils n'achèteraient pas à 9 €.
- **Ne pas monter avant d'avoir des avis.** Un test à 15 € pourra venir ensuite.
- **Un seul prix, une seule durée.** Pour ce public, la simplicité est un argument de confiance. L'échelle de prix existe déjà par les packs.
- **Trois mois plus trente jours offerts** couvrent le cas courant. Deux acheteurs simulés sur 20 s'inquiètent encore d'un report plus long : dire « une fois » clairement, et accepter de prolonger à la main quand quelqu'un écrit.

### 3.9 Offre → paiement

**Ce que j'ai vu sur `/tarifs`, téléphone, connecté.** La page s'ouvre sur « Commencez gratuitement. Passez au Premium si vous en avez besoin. » La première carte est « Compte gratuit, 0 € », avec le bouton « Commencer gratuitement ». La carte du pass commence à 1 217 px. Le bouton de paiement est à 1 854 px. **Une personne qui vient de toucher « Voir l'offre Premium » doit faire défiler plus de deux écrans pour payer**, en passant d'abord devant l'offre qu'elle a déjà.

Dans la carte du pass, « sans renouvellement automatique » est écrit trois fois. Puis viennent deux cases :

> ☐ J'accepte les conditions générales de vente.
> ☐ Je demande l'accès immédiat au Premium. Je reconnais perdre mon droit de rétractation de 14 jours dès cet accès.

**La deuxième case est le point le plus dangereux du parcours.** Pour quelqu'un qui a peur des arnaques et qui lit le français avec effort, « je reconnais perdre mon droit » juste au-dessus de « Payer » est un signal d'alarme. Panel simulé : cette case **bloque 11 personnes sur 20 et en inquiète 8**. Quinze citent d'elles-mêmes la renonciation ou l'absence de remboursement comme motif de méfiance.

**Ce qui est bien fait** : le récapitulatif avec la date de fin exacte (« jusqu'au 19 février 2027 »), « sans renouvellement automatique », la mention Stripe prévue, le bandeau de réassurance, la FAQ repliable avec « Qui est derrière ce site ? ».

### 3.10 Après le paiement

Confirmation claire : « Paiement confirmé. Merci ! Pass 3 mois. Votre accès Premium est ouvert jusqu'au 19 février 2027. » Dans Mon suivi : « Premium, 90 jours restants… L'accès s'arrête seul à cette date. » Dans Mon compte : le reçu, et « Votre examen est repoussé ? Prolonger de 30 jours ». C'est bien, on peut y aller.

Une seule idée : le bouton « Commencer à m'entraîner » pourrait ramener au plan de 3 séries de l'examen blanc, puisque c'est lui qui a motivé l'achat.

### 3.11 L'offre associations

**Avis.** La page est bonne et l'offre est juste. Les prix sont lisibles (200, 350, 600 €), le paiement par virement et le bon de commande sont prévus, la question « que voit la structure ? » a une réponse nette, les places d'essai existent. C'est bien, on peut y aller sur le fond.

Ce qui manque pour qu'une coordinatrice décide :
- **Une preuve** : pas encore de structure cliente, pas de retour d'expérience. Seul le pilote la donnera.
- **Un document à transmettre** : une page à imprimer ou à joindre à un email pour le bureau de l'association.
- **Un interlocuteur** : un nom et une adresse email visibles, pas seulement un formulaire.
- **L'aperçu « Votre espace structure »** montre des emails masqués et « 18 places activées sur 25 » sans dire que c'est un exemple.

Sur le prix : 6 à 8 € par personne pour 6 mois est cohérent avec le pass à 12 € pour 3 mois. Ne pas baisser. La vraie question est le budget des structures, et elle ne se règle pas sur la page.

---

## 4. La confiance

### 4.1 Ce qui rassure déjà

| Élément | Où | Avis |
|---|---|---|
| Bandeau « plateforme indépendante, aucun lien avec l'administration » | pied de chaque page, accueil, emails | très bien |
| Source cliquable sous chaque correction (Élysée, Légifrance…) | quiz, examen, fiches | **le meilleur atout du site** |
| « Question officielle » contre « Mise en situation · rédigée par Repère » | chaque question | très bien, honnête |
| « Énoncé repris de la Liste officielle… (ministère de l'Intérieur) » avec le lien | sous la correction | exactement la bonne formulation |
| « Nous ne demandons jamais de document d'identité ni de numéro de dossier » | formulaire d'inscription | très bien, à montrer plus tôt |
| « Aucun entraînement ne garantit la réussite » | tarifs, FAQ, CGV | très bien |
| « Personne ne peut vous vendre l'attestation » | FAQ des tarifs | très bien, à remonter |
| Paiement unique, date de fin écrite, prolongation gratuite | tarifs, compte | très bien |
| Télécharger ses données, supprimer son compte | Mon compte | très bien, rare chez les concurrents |
| Pas de compte à rebours, pas de prix barré, pas de compteur d'inscrits | partout | très bien |

**Vérification demandée : rien n'imite un site officiel.** Palette verte et ocre, aucune Marianne, aucun bleu-blanc-rouge, aucun logo d'État, typographie éloignée de celle des sites publics. **C'est bien, on peut y aller.**

**Vérification demandée : rien ne promet la réussite.** J'ai relu l'accueil, les tarifs, la FAQ, l'examen blanc, le résultat, les CGV et la page associations. Aucune promesse, aucune « chance de réussite », aucun pourcentage. L'expression « les questions réellement posées à l'examen » n'apparaît nulle part. **C'est bien, on peut y aller.**

Une seule formule à surveiller : le titre de la page examen blanc, « Passez l'examen dans les conditions réelles ». Lu vite, « passez l'examen » peut laisser croire que l'on passe l'examen ici. Voir P1-6.

### 4.2 Ce qui manque

Par ordre d'importance.

1. **Qui est derrière le site.** Les mentions légales et les CGV sont des projets avec des champs « À COMPLÉTER » (société, SIREN, adresse, hébergeur, directeur de la publication). C'est un prérequis à l'ouverture, pas un défaut de développement. Mais au-delà de la page légale, **il n'existe aucune page « Qui sommes-nous »** (`/a-propos` renvoie une erreur 404). La question « Qui est derrière ce site ? » renvoie aux mentions légales : c'est la réponse d'un juriste, pas celle qui rassure une personne inquiète.
2. **Des avis vérifiables.** Les 20 acheteurs simulés citent l'absence d'avis. Le mécanisme existe déjà (`REVIEW_URL`, invitation après un seuil atteint) : il n'est pas réglé.
3. **Une garantie de remboursement.** Voir 3.9.
4. **Un moyen de parler à quelqu'un.** 19 acheteurs simulés sur 20 citent « pas de téléphone, pas de WhatsApp ». Un formulaire seul ressemble à un site sans personne derrière.
5. **Le nom de la personne qui relit.** La direction artistique prévoyait « rédigée par [Nom] » et « vérifiée le… ». Un prénom, un nom et une qualité valent plus que n'importe quel badge.
6. **Le nom et le domaine.** La marque s'appelle « Repère », le domaine envisagé « coachcivique.fr ». Quelqu'un à qui une amie dit « va sur Repère » ne trouvera pas le site. Et quelqu'un qui arrive sur coachcivique.fr et lit « Repère » se demande s'il est au bon endroit. Pour un public qui a peur des faux sites, **un seul nom, identique dans l'adresse, le logo, les emails et le reçu de paiement**. Le mot « coach » n'a rien d'officiel : c'est bien. À vérifier à l'INPI avant de choisir.

### 4.3 Ce qui pourrait faire « arnaque » ou « trop commercial »

| Élément | Risque | Avis |
|---|---|---|
| La case « Je reconnais perdre mon droit de rétractation » | fort | à remplacer, voir P0-3 |
| Les champs « À COMPLÉTER » dans les pages légales | bloquant en production | prérequis |
| Le prix différent selon les pages (19 € à l'écran, 12 € dans la FAQ et les CGV) | fort s'il passait en production | P0-1 |
| La pastille « Soit 0,22 € par jour » | faible | acceptable une fois, ne pas la répéter ailleurs |
| L'aperçu « espace structure » avec des emails masqués | faible | écrire « Exemple » |
| Le libellé « Premium » | faible | à tester contre « Préparation complète » |
| Les étiquettes « Brouillon à relire » | aucun en production | rappel : relecture obligatoire avant ouverture |

Rien d'autre. Le site est nettement moins commercial que ses concurrents, et c'est une force à ne pas abîmer.

### 4.4 Paiement, données, contact

- **Paiement.** La phrase prévue (« Paiement sécurisé par Stripe : carte bancaire, Apple Pay ou Google Pay. Nous ne voyons jamais votre numéro de carte. ») est la bonne. Apple Pay et Google Pay comptent pour ce public : on paie sans taper de numéro de carte. À activer et à vérifier sur la vraie page Stripe.
- **Données.** Bon niveau. L'engagement « l'administration ne voit pas vos résultats » est dans la FAQ : il mérite une ligne sur le formulaire d'inscription.
- **Contact.** La page est honnête (« nous ne pouvons pas répondre sur votre situation personnelle »). Il manque une adresse email écrite et un délai de réponse.

---

## 5. Résultats des panels et des skills founder

> **Tout ce qui suit vient d'acheteurs et de membres de conseil simulés.** Ce ne sont pas des données réelles. Les modèles ont tendance à dire oui : les taux sont des plafonds. Vingt profils, c'est peu : un écart d'une ou deux personnes ne veut rien dire. Aucune phrase citée n'est un témoignage et aucune ne doit être publiée.

### 5.1 Panel d'acheteurs simulés v5 (`founder-consumer`)

**Méthode.** 20 acheteurs, tirés de `founder/customer.json` avec la graine 819337 : ce sont exactement les 20 profils du panel v4. J'ai choisi 20 plutôt que 100 pour cette raison : la comparaison avec le v4 se fait sur les mêmes personnes, au même prix. Passer à 100 n'aurait pas corrigé le biais principal, qui vient de la simulation et non de la taille. Le pitch (`founder/panel-v5/pitch.md`) décrit le parcours actuel étape par étape, y compris ce qui manque : pas d'avis, pas de téléphone, pas de garantie, la case de renonciation. Douze questions ont été ajoutées. 20 réponses valides sur 20.

**Chiffres clés.**

| Mesure | Résultat (panel simulé) |
|---|---|
| Font l'essai de 10 questions | 20 sur 20 |
| Réaction au mur | 20 « ça m'agace mais je continue », 0 « ça me fait partir », 0 « ça me rassure » |
| Créent le compte **tout de suite** | **4 sur 20** |
| Créent le compte « plus tard » | 16 sur 20 |
| Ne créent jamais le compte | 0 |
| **Achètent le pass à 12 €** | **3 sur 20** (les 3 profils « anxieux ») |
| Achèteraient avec « Remboursé sur simple demande pendant 7 jours » | **7 sur 20** |
| Case de renonciation | bloque 11, inquiète 8, indifférent 1 |
| Inscription préférée | Google 11, téléphone 3, email et mot de passe 3, aucune 3 |
| Pensent que le compte gratuit suffit | 6 sur 20 |
| Raisons du refus (17) | confiance 8, habitude du gratuit 6, pas besoin 2, prix 1 |
| Prix médians | trop bon marché 2 €, bonne affaire 5 €, « ça devient cher » 11 à 12 €, trop cher 18 € |

**Où ils s'arrêtent pour de bon.**

| Étape | Personnes |
|---|---:|
| « Le compte gratuit me suffit » | 11 |
| Après l'examen blanc | 3 |
| Sur la page Tarifs | 2 |
| Devant les cases avant le paiement | 1 |
| Vont jusqu'au paiement | 3 |

**Par comportement d'achat.** Anxieux : 3 sur 3. Tous les autres : 0. « Gratuit seulement » (5), « lit les avis » (3), « conseillé par sa communauté » (3), « compare » (2), « tout sur le téléphone » (2), « accompagné par une association » (2).

**Ce qui ferait basculer un refus**, par nombre de citations : un code offert par une association ou sa recommandation (11), la recommandation d'une personne connue (5), des avis vérifiables sur Google ou Trustpilot (4), un échec à l'examen blanc ou à l'examen (4), un remboursement simple (3).

**Ce qui rassure le plus** : la source officielle sur chaque réponse (13), « on ne demande ni papier ni numéro de dossier » (13), la prolongation de 30 jours (les 3 acheteurs).

**Ce qui fait douter** : aucun avis (20), pas de téléphone ni de WhatsApp (19), la renonciation ou l'absence de remboursement (15), « on fait payer des questions que le ministère publie gratuitement » (8).

**L'effet du compte obligatoire.** Sur les mêmes 20 profils et au même prix, le panel v4 (gratuit sans inscription) donnait 5 acheteurs ; le v5 en donne 3. **Je ne conclus pas que le compte obligatoire coûte deux ventes** : l'écart est dans le bruit, et le pitch v5 est aussi plus franc sur ce qui manque. Ce que le panel dit avec plus de solidité :
- personne ne part à cause du mur lui-même ;
- presque tout le monde remet l'inscription à plus tard à cause de sa longueur ;
- le mur ne rassure personne.

### 5.2 Conseil simulé (`founder-board`)

Trois lectures par grille publiée. Ce ne sont pas les avis des auteurs de ces grilles.

| Grille | Note | Vote | Force principale | Risque principal |
|---|---:|---|---|---|
| Offres | 5 | Financer sous conditions | douleur réelle et datée ; l'offre associations est le seul vrai écart | commodité dans un marché de gratuit |
| Monopole | 4 | Financer sous conditions | un segment que personne n'occupe : les associations | aucun avantage décisif, aucune distribution |
| Produit | 6 | Financer sous conditions | le soin se voit dans les détails | la confiance repose sur des parties non finies |

**Vote : 3 « sous conditions », note moyenne 5 sur 10.**

Conditions communes : contenus relus, éditeur identifié, nom tranché ; associations d'abord, avec trois à cinq pilotes et au moins un pack payé ; une garantie simple ; une inscription plus légère ; un test avec de vrais paiements.

Désaccord à garder : la grille Monopole veut faire des associations **le** marché, avec un seuil d'arrêt (cinq packs payés ou promis par écrit en 60 jours). Les deux autres y voient le premier canal de preuve, le particulier restant le client. Mon avis rejoint les deux autres, avec le seuil d'arrêt de la première : il oblige à décider.

Détail : `founder/panel-v5/board.md` et `founder/panel-v5/board/`.

### 5.3 Prix (`founder-pricing`)

- Zone acceptable du panel simulé : **3 à 15 €**. 12 € est dedans, vers le haut.
- 12 acheteurs simulés sur 20 trouvent 12 € « cher », 6 « trop cher pour acheter ». Ces six-là n'achètent à aucun prix.
- Décision proposée : **garder 12 € pour 3 mois**, sans échelle de prix, sans promotion d'ouverture.
- À tester avec de vraies personnes : d'abord 12 € avec et sans garantie ; plus tard 12 € contre 15 €.
- Aucune marge n'est calculée : il n'y a pas de fichier de coûts. À faire avant l'ouverture (frais de paiement, TVA, voix, hébergement, support).

Détail : `founder/panel-v5/pricing-v5.md` et `pricing-curve.md`.

### 5.4 Offre (`founder-offer`)

L'offre actuelle est bonne sur le résultat promis et faible sur deux termes : **la probabilité perçue que cela marche** (pas d'avis, pas d'éditeur, pas de garantie) et **l'effort demandé** (inscription, risque de perdre 12 €).

L'empilement proposé, sans rien promettre de faux :
- le cœur : toutes les questions de la démarche, expliquées et sourcées, et autant d'examens blancs que voulu ;
- contre la peur de perdre son argent : un remboursement simple pendant quelques jours ;
- contre le rendez-vous repoussé : 30 jours de plus, une fois (existe) ;
- contre « je ne comprends pas tout » : l'écoute, dite à côté du prix, sans la rendre payante.

Écartés : « réussite ou remboursé » (promet la réussite), les compteurs d'inscrits et les pourcentages de réussite (invérifiables), toute baisse de prix.

Détail : `founder/panel-v5/offer-v5.md`.

---

## 6. Revue des pages modifiées

### 6.1 Page par page

| Page | Verdict | Ce qui est bon | À corriger |
|---|---|---|---|
| **Accueil** (`app/page.tsx`) | **Bonne. On peut y aller.** | un geste jusqu'à la première question ; trois lignes de réassurance ; comparatif ministère, gratuit, Premium ; exemple de correction ; FAQ courte | le prix affiché vient de la base (19 € en local) |
| **Entraînement** (`entrainement/page.tsx`) | **Bonne. On peut y aller.** | « Par où commencer ? » avec un seul bouton ; « 10 gratuites » sur chaque thème ; la ligne d'essai dit les trois niveaux en une phrase | rien d'important |
| **Séance de questions** (`quiz.tsx`) | **Très bonne. On peut y aller.** | écran compact ; compteur d'essai ; « Pas encore » ; « Pourquoi ? » ; deux sources distinctes (réponse, énoncé) | rien |
| **Bilan de série** (`quiz.tsx`) | **Bon. On peut y aller.** | pas de note sous la moitié ; liste « À revoir » et « Réussie » ; rappel « seul l'examen officiel donne l'attestation » | rien |
| **Mur d'inscription** (`account-wall.tsx`) | Correct, à renforcer | bon endroit, bon titre, chiffres lus depuis l'API | manque la réassurance ; « vos réponses sont gardées » n'a pas de sens devant l'examen blanc quand on n'a encore rien répondu |
| **Inscription et confirmation** | **À alléger en priorité** | conseils sur le mot de passe ; page de retour conservée ; progression rattachée | sept écrans ; email non prérempli à la connexion |
| **Page examen blanc** (`examen-blanc/page.tsx`) | Bonne | « Premier essai ? Il sert à savoir où vous en êtes. » ; consignes repliées | le titre « Passez l'examen dans les conditions réelles » |
| **Épreuve** (`exam-session.tsx`) | **Bonne. On peut y aller.** | minuteur et avancement visibles ; confirmation avant de terminer | sur la dernière question, les deux boutons du bas passent sur deux lignes : mineur |
| **Résultat d'examen** | Bon sur la pédagogie, faible sur l'offre | plan de 3 séries ; correction par thème ; ton calme ; message tout prêt pour l'association | offre sans prix ni écart ; bouton « Repasser un examen blanc » trompeur pour un compte gratuit |
| **Tarifs** (`tarifs/page.tsx`) | Bonne sur ordinateur, à réordonner sur téléphone | trois offres côte à côte ; date de fin exacte ; bandeau de réassurance ; FAQ repliable | sur téléphone le pass est sous l'offre gratuite ; répétitions ; case de renonciation |
| **Mon suivi** (`espace/page.tsx`) | **Bonne. On peut y aller.** | une prochaine étape ; anneau « réussies » dont « retenues » ; Ma semaine sans culpabilité ; définition des deux mots en bas | pour un compte gratuit, l'anneau dit « sur 221 » sans dire que 50 sont ouvertes |
| **Écoute** | Mur correct ; séance non testée | lien « Pas encore décidé ? Essayez 10 questions sans inscription » | même remarque que le mur |
| **Fiche** (`fiches/[slug]/page.tsx`) | **Bonne. On peut y aller.** | « L'essentiel » en tête ; mini-quiz remonté ; « Dans la vie de tous les jours » ; sources en bas | rien |
| **Associations** (`associations/page.tsx`) | **Bonne. On peut y aller sur le fond.** | prix lisibles ; virement et bon de commande ; places d'essai ; réponse nette sur les données | aperçu sans mention « Exemple » ; pas de document à transmettre |
| **Navigation** | Bonne | barre du bas à cinq entrées ; fil de retour ; « Suivi » ou « Connexion » selon l'état | « Ma progression » subsiste à côté de « Mon suivi » |

### 6.2 Incohérences de textes et de chiffres

| # | Incohérence | Où | Gravité |
|---|---|---|---|
| 1 | **19 € à l'écran, 12 € dans les textes.** L'accueil, les tarifs, le paiement et la page associations (« le pass individuel coûte 19 € pour 3 mois ») lisent la base. La FAQ et les CGV écrivent 12 € en dur. | base locale, `faq.md`, `cgv.md` | forte si elle passe en production |
| 2 | **Le prix est écrit à deux endroits** : dans la base et dans les fichiers Markdown. Tout changement de prix créera le même écart. | `faq.md` ligne 186, `cgv.md` ligne 76 | moyenne |
| 3 | **« Mon suivi » et « Ma progression »** coexistent : le menu de l'ordinateur et le résultat d'examen disent « Ma progression ». La décision n° 28 demande un seul nom pour la page personnelle. | `site-header.tsx`, `header-menu.tsx`, `exam-session.tsx` | faible |
| 4 | **« 221 questions » n'est expliqué nulle part.** La FAQ parle de 191 énoncés officiels pour la CSP ; Mon suivi et l'entraînement en comptent 221 (énoncés officiels et mises en situation). | Mon suivi, entraînement, FAQ | faible, mais c'est un chiffre de vente |
| 5 | **Trois noms pour la même offre** : « Pass 3 mois », « Premium », « pass Premium ». Deux noms pour le gratuit : « Compte gratuit » et « Offre gratuite ». | tarifs, Mon suivi, entraînement | faible |
| 6 | **« Repasser un examen blanc »** mène un compte gratuit à une page de refus. | résultat d'examen | moyenne |
| 7 | **« Soit 0,22 € par jour »** : le calcul arrondit au centime supérieur (19 € sur 90 jours font 0,211 €). À 12 €, il affichera 0,14 € pour 0,133 €. | `tarifs/page.tsx` | faible |
| 8 | **« sans renouvellement automatique »** trois fois dans la même carte. | `tarifs/page.tsx`, description du pass, `checkout-form.tsx` | faible |

Les mots **« réussie » et « retenue »** sont employés de la même façon partout où je les ai vus : entraînement, bilan, Mon suivi, résultat d'examen. C'est bien, on peut y aller.

Les nombres **10 questions d'essai, 10 par thème, 1 examen blanc, 40 questions, 45 minutes, 32 sur 40** sont identiques sur l'accueil, l'entraînement, le mur, les tarifs, la FAQ et l'examen blanc. C'est bien.

### 6.3 Bogues et comportements à connaître

| # | Constat | Gravité |
|---|---|---|
| 1 | **L'essai repart à zéro après une déconnexion.** Les réponses de l'essai sont déplacées vers le compte ; le visiteur anonyme du même navigateur retrouve alors 10 questions d'essai neuves. Vérifié : après déconnexion, l'entraînement affiche de nouveau « Pas encore commencé ». | faible |
| 2 | **Les réponses de l'essai peuvent ne pas suivre** si l'email de confirmation s'ouvre dans un autre navigateur que celui de l'essai (navigateur intégré de WhatsApp, Facebook, TikTok). Non reproduit ici, déduit du code (`mergeVisitorProgress` lit le cookie du visiteur). | à tester sur de vrais téléphones |
| 3 | Sur la fiche, juste après la déconnexion, la barre du bas a paru afficher « Suivi » avant de revenir à « Connexion ». Vu une fois sur une capture, non reproduit. | à vérifier |

Aucune erreur bloquante rencontrée sur tout le parcours.

### 6.4 Accessibilité

**Ce qui est bon** : les réponses sont de vrais boutons radio dans un groupe avec légende ; le mur prend le focus quand il remplace le contenu ; lien « Aller au contenu » ; aucun défilement horizontal à 375 px ; boutons d'au moins 48 px ; la couleur n'est jamais le seul signal (« Pas encore », « votre réponse », « bonne réponse »).

**À corriger** :
- le lien isolé « Toutes les questions fréquentes » de l'accueil fait 29 px de haut : sous le plancher de 44 px que le site s'est fixé ;
- le premier tableau comparatif des tarifs dépasse de 3 px sur téléphone (344 pour 341) : sans conséquence visible, à surveiller sur un écran de 360 px ;
- l'aperçu de la page associations est caché aux lecteurs d'écran, ce qui est correct, mais il n'a pas non plus de légende visible.

---

## 7. Recommandations

Chaque recommandation donne : le problème, la correction avec ses textes, les fichiers, l'effort (S, M, L), l'impact attendu et le risque.

### P0 : avant l'ouverture

#### P0-1. Finir les prérequis de confiance

- **Problème.** Contenus marqués « à relire », pages légales à compléter, nom non tranché, prix différent selon les pages. Chacun de ces points, seul, suffit à faire classer le site parmi les arnaques.
- **Correction.**
  1. Relecture humaine de toutes les questions, corrections et fiches, avec le nom du relecteur et la date.
  2. Mentions légales et CGV complétées et validées par un juriste.
  3. Un seul nom, identique dans l'adresse, le logo, les emails et le reçu. Vérification à l'INPI.
  4. Recharger la base à 12 €, et ne plus écrire le prix en dur dans la FAQ et les CGV (ou ajouter un test qui compare les deux).
- **Fichiers.** `apps/api/content/pages/*.md`, `apps/web/src/lib/site.ts`, `apps/api/src/seed/data.ts`, la base.
- **Effort.** L, surtout hors code. **Impact.** Condition d'existence. **Risque.** Aucun à le faire ; tout à ne pas le faire.

#### P0-2. Après le formulaire, on continue tout de suite

- **Problème.** Sept écrans entre le mur et la question suivante. 16 acheteurs simulés sur 20 remettent à plus tard.
- **Correction.** La personne remplit le formulaire et reprend sa série, connectée à un compte « à confirmer ». L'email de confirmation part quand même. La confirmation est exigée avant tout achat, et le compte non confirmé est supprimé après un délai à fixer.

  Écran 1, le formulaire, inchangé sauf la phrase du haut :
  > **Créer mon compte gratuit**
  > Une adresse email et un mot de passe. C'est tout : pas de carte bancaire, pas de document d'identité.

  Écran 2, retour direct dans la série, avec un bandeau discret :
  > Votre compte est créé. Nous vous avons envoyé un email : touchez le lien quand vous pouvez, pour garder votre compte.

  Dans Mon suivi, tant que l'email n'est pas confirmé :
  > **Confirmez votre adresse email.** Sans confirmation, votre compte sera supprimé dans 7 jours. [Renvoyer le lien]

  Après le clic dans l'email (la personne est déjà connectée sur son téléphone) :
  > **Votre adresse est confirmée.** [Reprendre mon entraînement]

- **Si cette option est refusée**, faire au moins la version courte (effort S) : préremplir l'adresse email sur la page de connexion après la confirmation, et remplacer « Connectez-vous avec votre adresse email et votre mot de passe » par « Dernière étape : tapez votre mot de passe pour reprendre où vous étiez. »
- **Fichiers.** Routes d'authentification de `apps/api/src/routes/`, `apps/web/src/components/auth/` (formulaires d'inscription et de connexion), `apps/web/src/app/confirmer-email/`, `apps/web/src/app/espace/page.tsx`, `premium/checkout-form.tsx` (qui bloque déjà l'achat sans email confirmé).
- **Effort.** M. **Impact.** Fort : c'est la marche où l'on perd le plus de monde.
- **Risque.** Sécurité, à trancher avec la personne qui en est chargée. La décision n° 27 voulait empêcher qu'un tiers inscrive l'adresse de quelqu'un avec son propre mot de passe, puis profite de la confirmation faite par la victime. Ici, la confirmation ne connecte toujours personne ; elle valide un compte que le tiers aurait déjà. Il faut donc garder la phrase de l'email (« Si vous n'avez pas créé de compte, ne cliquez pas ») et ne rien permettre de sensible sur un compte non confirmé (pas d'achat, pas de place d'association). Second risque : des comptes avec de fausses adresses, d'où la suppression après délai.

#### P0-3. Remplacer la renonciation par un remboursement simple

- **Problème.** « Je reconnais perdre mon droit de rétractation de 14 jours » bloque 11 acheteurs simulés sur 20. Plusieurs concurrents affichent un remboursement.
- **Correction.** Deux options à soumettre au juriste :
  - **Option A, la plus simple à dire** : ne plus demander de renonciation. Le droit de 14 jours s'applique et devient un argument.
  - **Option B** : garder la renonciation, et ajouter une garantie commerciale de 7 jours.

  Texte pour l'option A, dans la carte du pass, à la place de la deuxième case :
  > **Remboursé sur simple demande pendant 14 jours.** Écrivez-nous depuis votre compte : nous vous remboursons sur votre moyen de paiement.

  Bandeau de réassurance, à la place de « Une question ? On vous répond par email » :
  > Remboursé sur demande pendant 14 jours

  FAQ des tarifs, nouvelle question en tête :
  > **Et si cela ne me convient pas ?**
  > Vous avez 14 jours pour demander le remboursement, sans donner de raison. Vous le faites depuis votre compte, en un geste.

- **Fichiers.** `premium/checkout-form.tsx`, `tarifs/page.tsx`, `content/pages/cgv.md` (articles 5, 7 et 9), `content/pages/faq.md` (« Puis-je être remboursé ? »), `mail/templates.ts`, `espace/compte/page.tsx` (bouton de demande). Le remboursement par un super-administrateur existe déjà (décision n° 19).
- **Effort.** S à M côté code ; décision juridique. **Impact.** Fort : de 3 à 7 acheteurs sur 20 dans le panel simulé avec une garantie de 7 jours.
- **Risque.** Des personnes qui révisent 14 jours puis demandent le remboursement. Le risque est borné à 12 € par cas. Suivre le taux de demande chaque semaine et fixer à l'avance le seuil qui ferait passer à l'option B. Les CGV notent aussi que, depuis le 19 juin 2026, un droit de rétractation en ligne doit s'exercer par une fonction dédiée : à confirmer par le juriste.

#### P0-4. L'offre au moment de vérité : le prix, l'écart, la garantie

- **Problème.** Sur le résultat d'examen blanc, l'offre ne dit ni le prix ni ce qui manque. Sur les tarifs, la personne qui vient de là doit faire défiler deux écrans.
- **Correction.**

  Résultat d'examen, à la place de l'encart actuel, au même endroit (après la correction), seulement quand le score est d'au moins la moitié :
  > **Vous avez vu 50 questions sur 221.**
  > L'examen tire ses questions de connaissance dans toute la liste officielle. Le pass Premium ouvre les 221 questions de votre parcours et autant d'examens blancs que vous voulez.
  > **12 €, une seule fois, pour 3 mois.** Sans abonnement. Remboursé sur demande pendant 14 jours.
  > [Voir le pass Premium]

  Les nombres 50 et 221 viennent de l'API, jamais écrits en dur. La phrase sur le remboursement n'apparaît qu'une fois P0-3 décidé.

  Bas de la même page, pour un compte gratuit dont l'examen est utilisé : remplacer « Repasser un examen blanc » par « Faire ma première série » (le premier lien du plan).

  Tarifs :
  - le lien « Voir le pass Premium » mène à `/tarifs#pass` ;
  - sur téléphone, pour une personne connectée sans Premium, la carte du pass passe avant la carte gratuite ;
  - dans la carte, garder une seule mention « sans renouvellement automatique » et utiliser la place pour : « Les 221 questions de votre parcours · examens blancs illimités · écoute de chaque question ».

- **Fichiers.** `exam-session.tsx` (bloc de l'offre et boutons de fin), `premium/offer-link.tsx`, `tarifs/page.tsx`, la description du pass dans `seed/data.ts`.
- **Effort.** S. **Impact.** Moyen à fort : c'est le moment où l'achat se décide.
- **Risque.** Paraître insistant. Tenu par trois garde-fous existants : après la correction, jamais sous la moitié, jamais l'écart au seuil dans le titre.

#### P0-5. Un mur qui rassure

- **Problème.** Le mur dit ce qu'on gagne, pas ce qu'on ne risque pas.
- **Correction.**

  Après l'essai :
  > **Continuez avec un compte gratuit**
  > Vous avez fait vos 10 questions d'essai. Avec un compte gratuit, vous avez **1 examen blanc complet** et 10 questions par thème. Vos réponses sont gardées.
  > Une adresse email et un mot de passe. Pas de carte bancaire, pas de document d'identité.
  > [Créer mon compte gratuit] [J'ai déjà un compte]

  Devant l'examen blanc :
  > **L'examen blanc est gratuit, avec un compte**
  > Créez votre compte gratuit : vous retrouverez votre résultat et vos questions à revoir.
  > Une adresse email et un mot de passe. Pas de carte bancaire, pas de document d'identité.

  Devant l'écoute :
  > **La révision à l'écoute est gratuite, avec un compte**
  > (même deuxième ligne)

- **Fichiers.** `components/account-wall.tsx`. **Effort.** S. **Impact.** Moyen. **Risque.** Aucun.

### P1 : dans le mois qui suit

#### P1-1. Un premier écran de compte qui montre ce qui est nouveau

- **Problème.** Après l'inscription, on retombe sur les 10 questions déjà faites.
- **Correction.** À la première connexion venant du mur, afficher une fois :
  > **Votre compte est prêt.**
  > Vos 10 réponses sont gardées. Voici ce qui s'ouvre :
  > [Passer l'examen blanc · 40 questions, 45 minutes]
  > [Thème suivant : Système institutionnel et politique · 10 questions]
  > [Revoir mes 7 questions manquées]

  Un seul bouton plein : l'examen blanc.
- **Fichiers.** Formulaire de connexion (redirection), `entrainement/page.tsx` ou `espace/page.tsx`, `lib/next-step.ts`.
- **Effort.** M. **Impact.** Moyen : plus de comptes arrivent à l'examen blanc. **Risque.** Envoyer trop tôt vers un examen de 45 minutes ; le texte « Premier essai ? Il sert à savoir où vous en êtes » y répond déjà.

#### P1-2. Une page « Qui sommes-nous » et un vrai contact

- **Problème.** « Qui est derrière ce site ? » renvoie aux mentions légales. Pas d'adresse email visible, pas de WhatsApp.
- **Correction.** Une page courte, liée depuis le pied de page et la FAQ des tarifs :
  > **Qui sommes-nous ?**
  > Repère est édité par [nom de la société], à [ville]. Nous sommes [nombre] personnes.
  > [Prénom Nom] écrit les explications. [Prénom Nom, qualité] les relit. Chaque réponse renvoie à sa source officielle : vous pouvez la vérifier vous-même.
  > Nous ne sommes pas l'administration. Nous ne faisons pas passer l'examen et nous ne vendons aucune attestation : personne ne peut vous la vendre.
  > Pour nous écrire : [adresse email]. Nous répondons en [délai], du lundi au vendredi.

  Réponse de la FAQ des tarifs :
  > **Qui est derrière ce site ?** [Nom de la société], à [ville]. Voyez la page « Qui sommes-nous ». Vous pouvez nous écrire à [adresse email].

  À étudier : un numéro WhatsApp Business pour les questions sur le site et le paiement, avec des horaires annoncés. Seulement si quelqu'un peut répondre.
- **Fichiers.** Nouvelle page sous `apps/web/src/app/`, `site-footer.tsx`, `tarifs/page.tsx`, `contact/page.tsx`, `sitemap.ts`.
- **Effort.** S. **Impact.** Fort sur la confiance. **Risque.** Promettre un délai de réponse qu'on ne tient pas.

#### P1-3. Des avis publics, dès le pilote

- **Problème.** Aucun avis ; les 20 acheteurs simulés le citent. Aucun concurrent n'a de profil Trustpilot : la place est libre.
- **Correction.** Ouvrir une fiche Google ou Trustpilot, renseigner `REVIEW_URL`. Le site invite déjà à laisser un avis quand le seuil est atteint. Ajouter une invitation quelques jours après la date d'examen saisie, sur accord :
  > Vous avez passé votre examen ? Dites aux autres candidats si le site vous a aidé. [Laisser un avis public]

  Afficher la note sur les tarifs seulement à partir d'une vingtaine d'avis, avec le lien vers la source.
- **Fichiers.** `.env` (variable `REVIEW_URL`), `exam-session.tsx`, `maintenance/notifications.ts`, `mail/templates.ts`.
- **Effort.** S. **Impact.** Fort, mais lent. **Risque.** Un avis négatif. Il faut l'accepter : une note de 4,6 avec des avis réels rassure plus qu'un 5,0 interne. Jamais de contrepartie contre un avis.

#### P1-4. Associations : passer de la page au pilote

- **Problème.** L'offre est prête, la preuve manque.
- **Correction.**
  1. Écrire « Exemple d'écran » au-dessus de l'aperçu.
  2. Mettre « Demander des places d'essai » en bouton principal tant qu'il n'y a pas de référence.
  3. Ajouter une page à imprimer pour le bureau de l'association : ce que c'est, le prix, ce que la structure voit, qui contacter.
  4. Ajouter un nom et une adresse email sous « Parlons de votre groupe ».
  5. Après le pilote, avec leur accord écrit : « Utilisé par [nom de la structure], [ville] ».
- **Fichiers.** `associations/page.tsx`, `components/organizations/group-illustration.tsx`.
- **Effort.** S. **Impact.** Fort : c'est le canal de lancement. **Risque.** Aucun.

#### P1-5. Mesurer l'entonnoir du compte

- **Problème.** Le site mesure les visites, les séries, les inscriptions, les offres vues, les paiements. Il ne mesure pas le mur.
- **Correction.** Ajouter quatre événements agrégés, sans identifiant durable : `account_wall_view` (avec la raison : essai, examen, écoute), `signup_start` (formulaire affiché), `email_confirmed`, `first_login`. Les afficher dans l'entonnoir du back-office.
- **Fichiers.** `apps/api/src/audit.ts`, `account-wall.tsx`, formulaires d'authentification, `routes/admin/stats.ts`.
- **Effort.** S à M. **Impact.** Indirect mais indispensable : sans cela, P0-2 et le test 10 contre 20 sont invérifiables. **Risque.** Aucun, si la politique de confidentialité est mise à jour.

#### P1-6. Petites cohérences

- **Titre de l'examen blanc.** « Passez l'examen dans les conditions réelles » devient « Entraînez-vous dans les conditions de l'examen ». Fichier : `examen-blanc/page.tsx`.
- **Un seul nom pour la page personnelle.** Dans le menu de l'ordinateur et sur le résultat d'examen, « Ma progression » devient « Mon suivi », ou la page de détail s'appelle clairement « Détail par thème ». Fichiers : `site-header.tsx`, `header-menu.tsx`, `exam-session.tsx`.
- **Expliquer 221.** Sur les tarifs et dans la FAQ : « 221 questions pour la carte de séjour pluriannuelle : les 191 énoncés de la liste officielle et 30 mises en situation rédigées par Repère. » Chiffres à lire depuis l'API ; la répartition exacte est à vérifier.
- **Mon suivi, compte gratuit.** Sous l'anneau : « 50 questions sur 221 sont ouvertes avec le compte gratuit. »
- **Prix par jour.** « Moins de 14 centimes par jour », au lieu d'un arrondi au centime supérieur.
- **Noms des offres.** « Compte gratuit » et « pass Premium » partout.
- **Lien « Toutes les questions fréquentes ».** Lui donner 44 px de haut. Fichier : `app/page.tsx`.
- **Effort.** S pour l'ensemble. **Impact.** Faible à moyen. **Risque.** Aucun.

### P2 : à tester une fois les mesures en place

| # | Idée | Condition | Effort |
|---|---|---|---|
| P2-1 | **Essai de 10 contre 20 questions** (`ANONYMOUS_TRIAL_QUESTIONS`). Mesure : comptes créés par visiteur ayant commencé l'essai. | après P0-2 et P1-5, sur au moins quelques centaines de visiteurs par variante | S |
| P2-2 | **Connexion avec Google.** 11 acheteurs simulés sur 20 la préfèrent. Elle crée une dépendance à un tiers et un sujet de confidentialité. | seulement si le taux essai → compte reste bas après P0-2 | M |
| P2-3 | **Une page publique par question gratuite**, pour la recherche Google sur le texte des énoncés. | après la relecture ; une question = une page, avec sa source | M |
| P2-4 | **La date d'examen dans l'offre** : « Votre examen est dans 21 jours. Il vous reste 171 questions à voir. » Factuel, sans prédiction. | seulement si la personne a saisi sa date | S |
| P2-5 | **Prix : 12 € contre 15 €.** | après une vingtaine d'avis publics | S |
| P2-6 | **« Préparation complète » contre « Premium ».** | test de libellé sur la page tarifs | S |
| P2-7 | **Garder la trace de l'essai après la déconnexion**, pour que le compteur ne reparte pas à 10. | quand il y a du trafic | S |
| P2-8 | **Ajout à l'écran d'accueil du téléphone** (le manifeste existe déjà), en réponse à « je préfère une application ». | après le pilote | S à M |

---

## 8. Ce qu'il ne faut surtout pas faire

**Sur la confiance**
- Ne pas afficher de compteur d'inscrits ni de pourcentage de réussite. C'est la signature des concurrents, c'est invérifiable au lancement, et un site honnête qui s'y met perd ce qui le distingue.
- Ne pas proposer « réussite ou remboursé ». C'est une promesse de réussite déguisée. Le remboursement se donne sans condition de résultat, ou pas du tout.
- Ne jamais écrire « les questions réellement posées à l'examen », « questions de l'examen 2026 », « taux de réussite de nos candidats ». Les énoncés viennent de la liste officielle publiée par le ministère ; les réponses et les explications sont rédigées par l'équipe.
- Ne rien emprunter à l'apparence de l'administration : ni couleurs, ni Marianne, ni « officiel » dans un nom d'offre, ni adresse qui ressemble à un site public.
- Ne pas publier d'avis inventés, ni les phrases des panels simulés, ni un avis obtenu contre un avantage.
- Ne pas ouvrir avec des champs « À COMPLÉTER » ou des contenus non relus, même « pour tester ».

**Sur la conversion**
- Ne pas raccourcir l'essai en dessous de 10 questions, et ne pas mettre le mur au milieu d'une série.
- Ne jamais cacher un résultat derrière l'inscription ou le paiement.
- Ne pas demander le numéro de téléphone, la date de naissance ou la nationalité à l'inscription.
- Ne pas précocher la case des offres par email.
- Ne pas ajouter de fenêtre surgissante, de bandeau de promotion, de prix barré, de compte à rebours.
- Ne pas placer l'offre sous un mauvais score, ni utiliser l'écart au seuil comme titre de vente.
- Ne pas rendre payants l'écoute, le lexique ou les fiches.

**Sur le prix et l'acquisition**
- Ne pas baisser le prix pour « convertir » : le refus n'est pas le prix.
- Ne pas acheter de publicité avant de connaître le taux de conversion réel.
- Ne pas démarcher par WhatsApp des personnes qui n'ont rien demandé.
- Ne pas présenter un chiffre de panel simulé comme un résultat, ni en interne ni à un partenaire.

**Sur le projet**
- Ne pas ajouter de fonctions avant le pilote. Le produit en a déjà plus que nécessaire ; ce qui manque est de la preuve.
- Ne pas changer en même temps le mur, l'inscription et le prix : on ne saurait plus ce qui a agi.

---

## 9. Indicateurs à suivre et premier test réel

### 9.1 Le tableau de bord de l'entonnoir

| Marche | Calcul | Existe ? | Repère de travail (hypothèse, à remplacer par la première mesure) |
|---|---|---|---|
| Visite → essai commencé | `series_start` / `visit` | oui | 30 à 40 % |
| Essai commencé → essai terminé | `series_finish` / `series_start`, visiteurs sans compte | oui | 60 % |
| Mur vu → formulaire affiché | `signup_start` / `account_wall_view` | à ajouter | 40 % |
| Formulaire affiché → compte créé | `signup` / `signup_start` | en partie | 60 % |
| Compte créé → email confirmé | `email_confirmed` / `signup` | à ajouter | 70 % |
| **Mur vu → compte utilisable** | produit des trois lignes | à ajouter | **25 % ou plus** |
| Compte → examen blanc terminé | `exam_finish` / `signup` | oui | 40 % |
| Examen terminé → offre touchée | `premium_click` / `paywall_view`, place `resultat-examen` | oui | 20 % |
| Offre touchée → paiement commencé | `checkout_start` / `premium_click` | oui | 30 % |
| Paiement commencé → achat | `purchase` / `checkout_start` | oui | 70 % |
| **Examen terminé → achat** | | oui | **8 % ou plus** |
| Demandes de remboursement | remboursements / achats | à suivre à la main | seuil d'alerte à décider avant l'ouverture |
| Avis publics | nombre et note | à suivre à la main | 20 avis en trois mois |
| Places d'association activées | places activées / places vendues | oui (espace structure) | 60 % |

Ces repères sont des hypothèses de travail. Sans trafic réel, aucun n'est justifié.

### 9.2 Premier test réel : trois associations, quatre semaines

**Pourquoi celui-là.** Il teste en même temps le produit, l'inscription, la confiance et le seul avantage du projet, pour un coût presque nul. Il produit ce qui manque : des avis, une référence, de vrais taux.

**Préalables.** Relecture terminée au moins pour le parcours CSP ; mentions légales en règle ; prix à 12 € partout ; P0-2 à P0-5 livrés ou, à défaut, la version courte de P0-2.

**Déroulé.**
1. **Semaine 0.** Contacter dix structures (centres sociaux, ateliers de français, associations d'aide aux démarches). En retenir trois. Leur offrir 15 places d'essai chacune, en échange de deux choses : une séance d'observation et un retour écrit.
2. **Semaine 1.** Dans chaque structure, une séance où cinq personnes créent leur compte **sur leur propre téléphone**, sans aide. Noter où chacune bloque, combien de temps prend l'inscription, et si l'email de confirmation arrive.
3. **Semaines 2 et 3.** Laisser faire. Relever chaque semaine : places activées, jours actifs, examens blancs terminés.
4. **Semaine 4.** Trois questions à chaque personne : « Qu'est-ce qui vous a aidé ? », « Qu'est-ce qui vous a gêné ? », « Le recommanderiez-vous à un ami ? ». Inviter celles qui le veulent à laisser un avis public. Demander à chaque structure : « Achèteriez-vous un pack pour votre prochain groupe, et sur quel budget ? »

**Ce qui décide de la suite.**
- **On continue** si au moins une structure sur trois achète un pack ou s'y engage par écrit, et si plus de la moitié des personnes créent leur compte seules en moins de trois minutes.
- **On corrige d'abord** si l'inscription bloque plus d'une personne sur deux : rouvrir la question de la connexion avec Google ou par lien.
- **On s'arrête ou on change de cible** si aucune structure n'a de budget et qu'aucune ne recommande le site.

### 9.3 Deuxième test : cent premiers comptes en accès libre

Une fois le pilote passé, ouvrir sans publicité, avec le prix à 12 € et la garantie. Sur les cent premiers comptes créés par des particuliers, relever toutes les lignes du tableau 9.1. C'est ce relevé, et non les panels simulés, qui dira si la vente directe mérite un effort de référencement.

### 9.4 Ce que les chiffres ne diront pas

Une réponse fausse. Faire relire les questions par une personne qui connaît le sujet, et traiter chaque « Signaler une erreur dans cette question » dans la journée, vaut plus que toute optimisation de l'entonnoir.

---

## Annexes

### Compte jetable créé dans la base de développement locale

| Adresse | État | Traces à supprimer avec le compte |
|---|---|---|
| `audit-conv-a@exemple.test` | email confirmé, parcours CSP, Premium par paiement simulé | une commande simulée (`f2e3c61d-2d05-40aa-94d7-0876a7064f37`, 19 €), un examen blanc terminé (`0e328507-d38f-4651-a91f-ccac7d508463`, 20 sur 40), une cinquantaine de réponses, des événements statistiques |

Aucun autre compte n'a été créé. Aucun compte sur un service extérieur. Le compte est déconnecté. Il peut se supprimer depuis « Mon compte » ou depuis le back-office.

### Fichiers écrits

- Ce rapport : `audits/2026-11-21-conversion-confiance-potentiel.md`.
- Dans `founder/panel-v5/` (ignoré par git) : `pitch.md`, `panel.json`, `personas.json`, `briefs/`, `answers/` (20 réponses), `results.md`, `results.json`, `pricing-curve.md`, `pricing-v5.md`, `offer-v5.md`, `board.md`, `board/brief.md`, `board/offers.md`, `board/monopoly.md`, `board/product.md`.

Aucun fichier de `apps/`, `e2e/` ou `docs/` n'a été modifié. Rien n'a été commité ni poussé.

### Sources de la recherche de marché (consultées le 21/11/2026)

- Réponse ministérielle sur l'examen civique, JO du 11/08/2026 : https://www.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE11488
- Rapport au Parlement « Les étrangers en France 2025 » : https://www.vie-publique.fr/files/rapport/pdf/304984.pdf
- Étude d'impact du projet de loi (2023) : https://www.senat.fr/leg/etudes-impact/pjl22-304-ei/pjl22-304-ei.html
- Insee, acquisitions de la nationalité : https://www.insee.fr/fr/statistiques/2381644
- Service-public, format de l'examen : https://www.service-public.gouv.fr/particuliers/actualites/A18713
- Dispenses, préfecture de Seine-Maritime : https://www.seine-maritime.gouv.fr/contenu/telechargement/71626/505613/file/CIR-EC%20Dispense%20-%20Diagramme.pdf
- Gisti, critique du dispositif (juin 2026) : https://www.gisti.org/article7793
- Question parlementaire citant le nombre de centres sociaux : https://questions.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE14293.pdf
- Applications Google Play : https://play.google.com/store/search?q=examen%20civique&c=apps&hl=fr&gl=FR
- Mise en garde générale sur les faux sites administratifs : https://www.economie.gouv.fr/particuliers/faux-sites-administratifs

Points non trouvés ou incertains : le nombre officiel de candidats par an ; la ventilation du taux de réussite ; le nombre exact de questions des listes officielles (comptages de tiers : 191, 209, 258) ; l'existence d'un financement public pour la préparation ; aucune alerte officielle propre aux arnaques à l'examen civique. Les pages du ministère de l'Intérieur refusaient les lectures automatiques : leurs chiffres sont repris par des sources secondaires officielles.
