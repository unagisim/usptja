# Cahier des charges : USPTJA, assistant du juge-arbitre

Version 1.0 du 29/11/2026.

## 1. Vision

USPTJA est une PWA (application web installable), utilisable sur smartphone, tablette et PC. Elle aide le **juge-arbitre** à gérer les joueurs de ses tournois :

- **importer** la liste des joueurs exportée de Moja ;
- **consulter** les tournois et les joueurs avec toutes leurs données : téléphone, e-mail, classement, club, tableaux… ;
- **retrouver** un joueur en un instant : par son nom, son numéro de téléphone (quelle que soit sa notation), son classement, son tableau, son club ou son sexe ;
- **contacter** les joueurs : appel, e-mail ou SMS envoyé depuis l'application Messages du téléphone.

L'envoi automatique de SMS par httpSMS a été abandonné, ainsi que la gestion du reste à payer.

Cadre de la V1 :

- **Aucun serveur :** toutes les données restent sur l'appareil, dans le navigateur. Chaque juge-arbitre a ses propres données. Plusieurs juges-arbitres peuvent utiliser l'application, chacun sur son appareil.
- **Pas de connexion à Moja :** les données arrivent uniquement par l'import du fichier exporté de Moja.
- **Fonctionnement hors ligne.**
- **Stack :** la même qu'USPTA (Svelte 5, Vite, TypeScript, Dexie, vite-plugin-pwa, Vitest), hébergée de la même façon.

## 2. Périmètre par version

| Fonction | V1 | V2 | Plus tard |
|---|:-:|:-:|:-:|
| Import de l'export Moja (Excel ou CSV), avec toutes ses colonnes | ✅ | | |
| Mise à jour d'un tournoi par un nouvel import, avec le détail des changements | ✅ | | |
| Liste des tournois, liste et fiche des joueurs | ✅ | | |
| Recherche (nom, téléphone, classement, tableau, club, sexe) | ✅ | | |
| Filtres (prénom, nom, sexe, classement, tableau, club, statut) | ✅ | | |
| Appel, SMS et e-mail depuis la fiche ; e-mail groupé | ✅ | | |
| SMS groupé ou personnalisé un par un, par l'application Messages | ✅ | | |
| Messages pré-écrits, proposés depuis la fiche et la sélection | ✅ | | |
| Suppression des données d'un tournoi | ✅ | | |
| Notes et statut par joueur (convoqué, prévenu, forfait…) | | ✅ | |
| Verrouillage de l'application par code | | | ✅ |

## 3. Import du fichier Moja

- **Un fichier par tournoi.** Moja exporte la liste des joueurs d'un tournoi (« Liste des joueurs »). Le fichier ne contient ni le nom ni les dates du tournoi : le juge-arbitre les saisit à l'import.
- **Formats acceptés :** Excel (`.xlsx`, le format de l'export Moja) et CSV. Pour le CSV, l'application détecte le séparateur (`;` ou `,`) et l'encodage (UTF-8 ou Windows-1252).
- **Colonnes de l'export Moja :** une ligne par joueur et par épreuve.

| Colonne Moja | Usage dans l'application |
|---|---|
| Nom, Prénom | identité, recherche, filtres, tri |
| Date de naissance, Catégorie d'âge | fiche |
| Classement inscription | liste, recherche, filtre, tri |
| Licence, Millésime licence | identifiant du joueur, recherche, fiche |
| Club | liste, recherche, filtre, tri |
| Epreuve | tableau : liste, recherche, filtre ; le sexe (M. ou Mme) s'en déduit : « Messieurs » ou « Dames » |
| Téléphone portable | appel, recherche |
| Montant payé, Montant dû | non utilisés (lus mais pas affichés) |
| Date d'inscription, Inscription en ligne, Statut inscription | fiche, filtre sur le statut |
| Adresse mail | e-mail |
| Commentaires | liste (aperçu 💬), fiche (mis en avant), filtre, recherche |

- **Commentaires :** Moja les écrit sous la forme « (Auteur: texte) », sur une ou plusieurs lignes ; l'auteur est le joueur (à l'inscription) ou le juge-arbitre. L'application sépare l'auteur et le texte, et garde les retours à la ligne.
- **Autres colonnes :** si Moja en ajoute, elles sont conservées et affichées dans la fiche.
- **Joueur inscrit dans plusieurs épreuves :** un seul joueur, identifié par son numéro de licence, avec la liste de ses épreuves.
- **Numéros de téléphone :** ils sont normalisés au format international. Les numéros français sont reconnus sous toutes leurs formes (`06…`, `+336…`, `336…`, `3306…`), comme les numéros étrangers écrits avec leur indicatif (`+32…`, `0032…`) et les numéros d'outre-mer. Un numéro absent, invalide ou fixe est signalé.
- **Le fichier Moja contient des données personnelles :** il ne doit jamais être déposé dans le dépôt du code.
- **Nouvel import pour un tournoi existant :** l'application affiche les joueurs ajoutés, retirés et modifiés avant de valider.
- **Contrôle :** un résumé est affiché avant l'import (nombre de joueurs, colonnes reconnues, numéros à vérifier).

## 4. Consultation

### 4.1 Tournois
- Liste des tournois importés : nom, dates, nombre de joueurs.
- Actions : ouvrir, modifier le nom et les dates, mettre à jour par un nouvel import, supprimer (bouton corbeille sur l'accueil, ou menu ⋯ du tournoi ; suppression confirmée, irréversible).

### 4.2 Joueurs
- **Liste :** nom, prénom, classement, club, téléphone, tableaux. Un numéro absent, invalide ou fixe est signalé en rouge. Quand le joueur a un commentaire, un aperçu 💬 de deux lignes au plus s'affiche sur fond jaune.
- **Recherche :** sans tenir compte des accents ni des majuscules, sur le nom, le prénom, la licence, le club, le tableau (épreuve), les commentaires et le sexe (« dames », « femme », « messieurs », « homme »). Plusieurs mots se combinent : « dames 15/2 ».
- **Recherche par classement :** un classement tapé seul désigne exactement ce classement : « 30 » trouve les 30, pas les 30/1 ; « NC » trouve les non classés.
- **Recherche par téléphone :** un numéro se retrouve quelle que soit la façon dont il est écrit, dans la recherche comme dans Moja : `06.23.45.25.52`, `0623452552`, `06/23/45/25/52`, `06 23 45 25 52`, `+33 6 23 45 25 52`, `+33 (0)6…`, `0033 6…`. Un début ou une fin de numéro suffit (`06 23 45`, `25 52`). Même chose pour les numéros étrangers (`+32 470…` ou `0470…`) et d'outre-mer.
- **Filtres :** prénom, nom (une partie suffit, sans accents), sexe (Messieurs ou Dames, déduit du tableau), plage de classements (de 30/1 à 15/2, par exemple), tableau, club, statut, joueurs sans portable, joueurs avec un commentaire. Les filtres se combinent ; le bouton indique combien sont actifs.
- **Tri :** nom, prénom, classement, club.
- **Sélection multiple :** pour envoyer un SMS ou écrire un e-mail groupé (destinataires en copie cachée) à des joueurs choisis, à un tableau entier ou à toute la liste filtrée.

### 4.3 Fiche joueur
- Toutes les données de l'export, les plus utiles en premier. Le commentaire, quand il existe, est affiché juste sous les contacts, sur fond jaune, avec son auteur.
- Boutons `Appeler`, `SMS` et `E-mail`. Un appui sur le numéro le copie.

## 5. SMS

Les SMS partent de l'application Messages du téléphone, depuis le numéro et le forfait du juge-arbitre : ni compte, ni service extérieur, et les joueurs peuvent répondre. USPTJA prépare les numéros et le texte ; l'utilisateur appuie sur « Envoyer ».

- **Groupé :** un même texte pour tous les joueurs sélectionnés (sans les numéros fixes ou absents, qui sont signalés). Les joueurs sont répartis en paquets de 20 destinataires au plus, un SMS par paquet. Sur Android, Messages doit être réglé sur l'envoi individuel des messages de groupe, pour que chacun reçoive un SMS normal sans voir les autres.
- **Personnalisé, un par un :** le texte contient des données du joueur, insérées par des boutons : `{prénom}`, `{nom}`, `{civilité}`, `{classement}`, `{club}`, `{tableau}`, `{tournoi}`. L'écran montre le message réel de chaque joueur et ouvre Messages pour lui ; au retour, le joueur suivant s'affiche. Une donnée vide ou un nom mal orthographié sont signalés.
- **Messages pré-écrits :** l'utilisateur les crée, modifie et supprime (accueil ➜ « Messages pré-écrits (SMS) »), avec ou sans données du joueur. Trois exemples sont fournis : Convocation, Retard (pluie), Appel au court. Les « ... » sont à compléter au moment de l'envoi.
  - **Depuis la fiche d'un joueur,** le bouton `SMS` propose la liste des messages, déjà remplis avec ses données, et « Message vide » ; Messages s'ouvre avec le texte choisi.
  - **Depuis une sélection,** la liste « Message pré-écrit » remplit le texte ; un message avec des données du joueur passe en envoi un par un.
- **Brouillon :** le texte en cours est gardé sur l'appareil, par tournoi.
- **Sur PC :** le lien n'ouvre que l'application de SMS de Windows reliée au téléphone ; l'usage prévu est sur téléphone.

## 6. Données personnelles (RGPD)

- Les données des joueurs restent sur l'appareil. Elles ne sont envoyées à aucun serveur.
- Les données servent uniquement à l'organisation du tournoi.
- Un bouton supprime toutes les données d'un tournoi, un autre celles de tous les tournois.
- Quand un tournoi est terminé depuis un certain temps (30 jours par défaut), l'application propose de supprimer ses données.

## 7. Technique

- **Base locale (Dexie) :** tournois, joueurs, messages pré-écrits, réglages. La version 2 de la base supprime l'historique des SMS et la clé httpSMS des installations existantes ; la version 3 ajoute les messages pré-écrits, avec les exemples.
- **Tests (Vitest) :** lecture des fichiers Moja, normalisation des numéros, recherche, filtres, liens SMS et e-mail, texte personnalisé.
- **Hébergement :** comme USPTA (GitHub Pages).
