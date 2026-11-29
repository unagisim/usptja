# Cahier des charges : USPTJA, assistant du juge-arbitre

Version 0.1 du 29/11/2026, brouillon à valider.

## 1. Vision

USPTJA est une PWA (application web installable), utilisable sur smartphone, tablette et PC. Elle aide le **juge-arbitre** à gérer les joueurs de ses tournois :

- **importer** la liste des joueurs exportée de Moja (fichier CSV) ;
- **consulter** les tournois et les joueurs avec toutes leurs données : téléphone, e-mail, classement, club, épreuves… ;
- **contacter** les joueurs : appel, e-mail ou **SMS**, un par un ou en groupe, avec un texte libre ou un **message type** personnalisé (nom du joueur, épreuve, etc.) ;
- **envoyer les SMS** automatiquement via **httpSMS**, ou à défaut avec l'application SMS du téléphone.

Cadre de la V1 :

- **Aucun serveur :** toutes les données restent sur l'appareil, dans le navigateur. Chaque juge-arbitre a ses propres données. Plusieurs juges-arbitres peuvent utiliser l'application, chacun sur son appareil.
- **Pas de connexion à Moja :** les données arrivent uniquement par l'import du fichier CSV exporté de Moja.
- **Fonctionnement hors ligne**, sauf pour l'envoi des SMS par httpSMS.
- **Stack :** la même qu'USPTA (Svelte 5, Vite, TypeScript, Dexie, vite-plugin-pwa, Vitest), hébergée de la même façon.

## 2. Périmètre par version

| Fonction | V1 | V2 | Plus tard |
|---|:-:|:-:|:-:|
| Import du CSV Moja, avec toutes ses colonnes | ✅ | | |
| Mise à jour d'un tournoi par un nouvel import, avec le détail des changements | ✅ | | |
| Liste des tournois, liste et fiche des joueurs | ✅ | | |
| Recherche et filtres (épreuve, club, classement…) | ✅ | | |
| Appel, e-mail et SMS depuis la fiche | ✅ | | |
| SMS en texte libre ou à partir d'un message type avec variables | ✅ | | |
| Envoi groupé avec un message personnalisé pour chaque joueur | ✅ | | |
| Envoi via l'API httpSMS | ✅ | | |
| Envoi via l'application SMS du téléphone (sans httpSMS) | ✅ | | |
| Historique des SMS envoyés, avec leur statut | ✅ | | |
| Suppression des données d'un tournoi | ✅ | | |
| Envoi programmé (date et heure) | | ✅ | |
| Notes et statut par joueur (convoqué, prévenu, forfait…) | | ✅ | |
| Sauvegarde et restauration des messages types et des réglages | | ✅ | |
| Verrouillage de l'application par code | | | ✅ |

## 3. Import du fichier Moja

- **Un fichier par tournoi.** Moja exporte la liste des joueurs d'un tournoi (« Liste des joueurs »). Le fichier ne contient ni le nom ni les dates du tournoi : le juge-arbitre les saisit à l'import.
- **Formats acceptés :** Excel (`.xlsx`, le format de l'export Moja) et CSV. Pour le CSV, l'application détecte le séparateur (`;` ou `,`) et l'encodage (UTF-8 ou Windows-1252).
- **Colonnes de l'export Moja :** une ligne par joueur et par épreuve.

| Colonne Moja | Usage dans l'application |
|---|---|
| Nom, Prénom | identité, recherche, variables `{nom}`, `{prénom}` |
| Date de naissance, Catégorie d'âge | fiche, filtre |
| Classement inscription | liste, filtre, tri, variable `{classement}` |
| Licence, Millésime licence | identifiant du joueur, fiche |
| Club | liste, filtre, variable `{club}` |
| Epreuve | liste, filtre, variable `{épreuves}` ; la civilité (M. ou Mme) s'en déduit : « Messieurs » ou « Dames » |
| Téléphone portable | appel et SMS |
| Montant payé, Montant dû | fiche, filtre « reste à payer », variable `{reste à payer}` |
| Date d'inscription, Inscription en ligne, Statut inscription | fiche, filtre sur le statut |
| Adresse mail | e-mail |
| Commentaires | fiche (texte sur plusieurs lignes) |

- **Autres colonnes :** si Moja en ajoute, elles sont conservées, affichées dans la fiche et utilisables comme variables.
- **Joueur inscrit dans plusieurs épreuves :** un seul joueur, identifié par son numéro de licence, avec la liste de ses épreuves.
- **Numéros de téléphone :** ils sont normalisés au format international. Les numéros français sont reconnus sous toutes leurs formes (`06…`, `+336…`, `336…`, `3306…`), comme les numéros étrangers écrits avec leur indicatif (`+32…`, `0032…`). Un numéro absent ou invalide est signalé.
- **Le fichier Moja contient des données personnelles :** il ne doit jamais être déposé dans le dépôt du code.
- **Nouvel import pour un tournoi existant :** l'application affiche les joueurs ajoutés, retirés et modifiés avant de valider.
- **Contrôle :** un résumé est affiché avant l'import (nombre de joueurs, colonnes reconnues, lignes en erreur).

## 4. Consultation

### 4.1 Tournois
- Liste des tournois importés : nom, dates, nombre de joueurs, date du dernier import.
- Actions : ouvrir, mettre à jour par un nouvel import, supprimer.

### 4.2 Joueurs
- **Liste :** nom, prénom, classement, club, épreuves. Une icône signale un joueur sans téléphone.
- **Recherche :** sans tenir compte des accents ni des majuscules, sur le nom, le prénom, la licence, le club, le tableau (épreuve) et le sexe (« dames », « femme », « messieurs », « homme »). Plusieurs mots se combinent : « dames 15/2 ».
- **Recherche par classement :** un classement tapé seul désigne exactement ce classement : « 30 » trouve les 30, pas les 30/1 ; « NC » trouve les non classés.
- **Recherche par téléphone :** un numéro se retrouve quelle que soit la façon dont il est écrit, dans la recherche comme dans Moja : `06.23.45.25.52`, `0623452552`, `06/23/45/25/52`, `06 23 45 25 52`, `+33 6 23 45 25 52`, `+33 (0)6…`, `0033 6…`. Un début ou une fin de numéro suffit (`06 23 45`, `25 52`). Même chose pour les numéros étrangers (`+32 470…` ou `0470…`) et d'outre-mer.
- **Filtres :** prénom, nom (une partie suffit, sans accents), sexe (Messieurs ou Dames, déduit du tableau), plage de classements (de 30/1 à 15/2, par exemple), tableau, club, statut, joueurs sans portable, reste à payer. Les filtres se combinent ; le bouton indique combien sont actifs.
- **Tri :** nom, prénom, classement, club.
- **Sélection multiple :** pour envoyer un SMS groupé à des joueurs choisis, à une épreuve entière ou à toute la liste filtrée.

### 4.3 Fiche joueur
- Toutes les données du CSV, les plus utiles en premier.
- Boutons `Appeler`, `SMS` et `E-mail`.
- Historique des SMS envoyés à ce joueur.

## 5. SMS

### 5.1 Rédaction
- **Texte libre**, ou **message type** choisi dans une liste.
- **Variables**, insérées par un bouton : `{civilité}`, `{prénom}`, `{nom}`, `{classement}`, `{club}`, `{épreuves}`, `{tournoi}`, et toute autre colonne du CSV.
- **Aperçu** du message réel de chaque destinataire, avec le nombre de caractères et de SMS (160 caractères par SMS, 70 si le texte contient des caractères spéciaux comme les emojis).
- Une variable vide pour un joueur (par exemple un club absent) est signalée avant l'envoi.
- Les caractères qui font passer un SMS à 70 caractères (ê, ç, â, emojis…) sont signalés. Un bouton les remplace par leur forme simple (ê → e, ç → c).

### 5.2 Messages types
- L'utilisateur crée, modifie, duplique et supprime ses messages types.
- Quelques exemples sont fournis au départ, par exemple :
  - « Bonjour {prénom}, votre match du tournoi {tournoi} est prévu le … à … Merci de confirmer votre présence. Le juge-arbitre »
  - « Bonjour {prénom}, suite à la pluie, les matchs reprendront à … »

### 5.3 Envoi via httpSMS
httpSMS fait partir les SMS d'un téléphone Android qui sert de passerelle. Ce téléphone doit avoir l'application httpSMS installée et être connecté à Internet.

- **Réglages :** clé API httpSMS et numéro d'envoi (le numéro du téléphone passerelle). Un bouton `Tester` envoie un SMS de test à un numéro choisi.
- **Envoi :** un appel à l'API par destinataire, puisque chaque message est personnalisé. httpSMS met les messages en file d'attente et les envoie à son rythme (10 par minute par défaut, 29 au maximum).
- **Suivi :** chaque envoi est enregistré dans l'historique, avec son statut (accepté par httpSMS ou erreur, et le motif de l'erreur).
- **Sécurité :** la clé API reste sur l'appareil. Elle n'est jamais exportée.

### 5.4 Envoi sans httpSMS
- Sur smartphone, le bouton `SMS` ouvre l'application SMS avec le numéro et le message déjà remplis. L'utilisateur n'a plus qu'à appuyer sur `Envoyer`.
- Pour un envoi groupé, les messages s'ouvrent un par un.
- Sur PC, cette option n'est pas disponible : seul httpSMS permet d'envoyer.

## 6. Données personnelles (RGPD)

- Les données des joueurs restent sur l'appareil. Elles ne sont envoyées à aucun serveur, sauf à httpSMS au moment d'un envoi (le numéro et le texte du message).
- Les données servent uniquement à l'organisation du tournoi.
- Un bouton supprime toutes les données d'un tournoi : joueurs et historique des SMS.
- Quand un tournoi est terminé depuis un certain temps (30 jours par défaut), l'application propose de supprimer ses données.

## 7. Technique

- **Base locale (Dexie) :** tournois, joueurs, épreuves, messages types, historique des envois, réglages.
- **Tests (Vitest) :** lecture du CSV, normalisation des numéros, remplacement des variables, comptage des caractères et des SMS.
- **Hébergement :** comme USPTA (pages statiques). L'API httpSMS accepte les appels depuis un navigateur.

## 8. Points à confirmer

1. Les messages types à fournir au départ (à venir). En attendant, l'application en propose deux exemples.

Points réglés : un export par tournoi (fichier Excel) ; numéros étrangers gérés ; nom USPTJA, logo et couleurs d'USPTA.
