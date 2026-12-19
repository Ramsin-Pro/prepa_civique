# R14 expliqué simplement : trois idées pour les associations

*Document rédigé le 21/11/2026, à la demande du porteur du projet. Source : audit `audits/2026-11-21-brainstorm-ux-apprentissage-ludique.md`, recommandation R14. **Rien de ce qui suit n'est codé.***

## D'abord, de qui parle-t-on ?

Repère a deux sortes de clients :

1. **Les candidats** qui achètent un pass pour eux-mêmes (9 €, 14 € ou 19 €).
2. **Les structures** : associations, centres sociaux, organismes de formation. Elles achètent un **pack de places**, par exemple 20 places. Chaque place donne le Premium à une personne qu'elles accompagnent.

Dans une structure, une personne s'occupe du groupe. Dans l'audit, on l'appelle **Claire** : elle anime un atelier de français dans un centre social, deux fois par semaine, avec une douzaine de personnes qui préparent l'examen civique.

Claire a déjà un **espace structure** sur le site (`/espace/structure`). Elle y trouve :

- ses places ;
- le lien d'invitation et l'affiche avec un QR code ;
- quelques chiffres sur le groupe : combien de personnes ont travaillé cette semaine, combien ont passé un examen blanc.

**R14 regroupe trois idées pour rendre cet espace plus utile à Claire.** Elles ne changent rien pour les candidats qui achètent seuls.

---

## Idée 1 : l'objectif de groupe

**En une phrase :** Claire fixe un but commun pour le mois, et tout le groupe voit une seule barre avancer.

**Exemple.** Le 1er décembre, Claire écrit dans son espace : « Ce mois-ci, ensemble : 1 000 questions ».

Ce que voit **chaque personne du groupe**, dans « Mon suivi » :

> **Votre groupe ce mois-ci**
> 640 questions sur 1 000
> ▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░

Ce que voit **Claire** : la même barre, rien de plus.

**Ce qu'on ne montre jamais :**

- aucun nom ;
- aucun classement, aucun « meilleur du groupe » ;
- aucune part individuelle (« Fatou a fait 200 questions ») ;
- rien du tout si le groupe a moins de 5 personnes. C'est la règle déjà appliquée aux chiffres du groupe (décision n° 25) : sous 5 personnes, on pourrait deviner qui a fait quoi.

**Pourquoi ça peut aider :** on se sent moins seul à réviser, et Claire a un sujet pour lancer l'atelier (« Il nous reste 360 questions, on y arrive ? »).

**Le risque :** une personne qui travaille peu peut se sentir coupable, même sans son nom affiché.

**Travail :** moyen.

---

## Idée 2 : le mode « Animer une séance »

**En une phrase :** une page à projeter au mur pendant l'atelier, avec une question en très grand.

**Exemple.** Mardi, 14 h, salle du centre social. Douze personnes, un vidéoprojecteur. Claire ouvre « Animer une séance » et choisit le thème « Institutions ».

Sur le mur :

> **Qui vote les lois en France ?**
>
> A. Le Président de la République
> B. Le Parlement
> C. Le préfet
> D. Le maire

Le groupe discute, chacun donne son avis. Puis Claire touche **« Voir la réponse »** : la bonne réponse et l'explication s'affichent en grand. Elle passe à la question suivante.

**Les règles :**

- pas de chronomètre : on prend le temps de discuter ;
- **rien n'est enregistré**, ni sur le compte de Claire, ni sur celui des participants ;
- dix questions par thème, plus des mises en situation (« Vous êtes à la mairie… »).

**Pourquoi ça peut aider :**

- Claire n'a plus besoin d'imprimer des questions ;
- les personnes sans téléphone, ou qui lisent difficilement, participent quand même à l'oral.

**Travail :** moyen.

---

## Idée 3 : le bilan à imprimer

**En une phrase :** une feuille A4, prête à imprimer, qui résume le mois du groupe.

**Exemple :**

> **Atelier civique du centre social, novembre 2026**
>
> - 14 personnes actives sur 18 inscrites
> - 1 240 questions travaillées
> - 9 personnes ont passé au moins un examen blanc
> - Thèmes les moins réussis : institutions, histoire
>
> *Chiffres calculés par Repère. Aucun nom n'apparaît.*

**À qui ça sert :** Claire le donne au bureau de son association, ou à ceux qui financent l'atelier, pour montrer que les places achetées servent vraiment.

**Pourquoi c'est simple :** ces chiffres existent déjà dans l'espace structure. Il manque seulement une page propre à imprimer, comme l'affiche ou la présentation A4.

**Travail :** petit.

---

## Les trois idées côte à côte

| | Objectif de groupe | Animer une séance | Bilan à imprimer |
|---|---|---|---|
| **Pour qui** | Le groupe et Claire | Claire, pendant l'atelier | Claire, pour son bureau ou ses financeurs |
| **Ce que ça change** | Motivation collective | Atelier plus vivant, sans photocopies | Preuve que les places servent |
| **Travail** | Moyen | Moyen | Petit |
| **Risque** | Culpabiliser ceux qui travaillent peu | Presque aucun | Presque aucun |
| **Données nouvelles** | Un objectif par mois | Aucune | Aucune |

---

## Ce que l'audit recommande, et mon avis

L'audit dit : **demander d'abord à trois vraies coordinatrices** avant d'écrire une ligne de code. Le panel simulé ne contenait que des candidats, pas de structures : il ne peut pas dire si ces idées plaisent à Claire.

**Trois questions à poser à une coordinatrice (10 minutes au téléphone suffisent) :**

1. « Pendant vos ateliers, comment faites-vous travailler les questions de l'examen aujourd'hui ? Photocopies, téléphone, oral ? » (idée 2)
2. « Devez-vous rendre des comptes sur l'atelier à quelqu'un ? Avec quels chiffres ? » (idée 3)
3. « Un objectif commun pour le groupe, ça motiverait vos participants, ou ça mettrait la pression ? » (idée 1)

**Mon ordre conseillé :**

1. **Le bilan à imprimer** : peu de travail, aucun risque, et utile pour vendre un deuxième pack.
2. **Animer une séance** : la plus utile pendant l'atelier, si les coordinatrices y font travailler les questions à l'oral.
3. **L'objectif de groupe** : seulement si les coordinatrices le demandent.

**Aucune décision n'est attendue maintenant.** Les packs de places sont déjà en vente sans ces trois idées.
