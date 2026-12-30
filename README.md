# Daylire

Une appli de journée pour iPhone : la page descend du matin à la nuit, avec chaque tâche à son heure.

<img src="capture.png" alt="Écran principal de Daylire" width="320">

## Ce qu'elle fait

- Affiche la journée en frise, avec l'heure qu'il est, et les 7 prochains jours.
- Ajoute, modifie, coche et supprime des tâches. Les tâches en retard ou sans heure sont rangées à part.
- Transforme un brouillon en tâches : « rappeler le garage demain 14h » devient une tâche datée.
- Propose chaque soir un bilan : ce qui est fait, ce qui reste à reporter, et la chose à ne pas rater demain.
- Fonctionne sans connexion et sans compte.

## L'installer sur iPhone

1. Ouvrir la page dans Safari.
2. Toucher Partager, puis « Sur l'écran d'accueil ».
3. Toucher Ajouter.

## Coller une liste préparée ailleurs

Dans le brouillon, « Coller » lit une tâche par ligne. Une ligne à ce format est reprise telle quelle :

```
2027-01-04 09:00 | Changer l'imprimante du 2e étage | important
2027-01-04 | Préparer trois postes
sans date | Ranger le stock de câbles
```

Le reste est mis au propre comme une note en vrac.

## Recevoir des tâches de Claude

« Relier à Claude » affiche un code à donner une fois à Claude. Ensuite, Claude dépose des tâches et Daylire les ajoute à l'ouverture.

`outils/envoyer.mjs` chiffre les tâches avec ce code et les dépose dans `boite.json`, sur la branche `boite`. Ce fichier est public mais illisible : seul le téléphone qui a créé le code a la clé pour l'ouvrir (ECDH P-256, HKDF, AES-256-GCM). On voit seulement qu'un envoi a eu lieu, et quand. Claude ne peut pas lire les tâches déjà dans l'appli.

```
echo "2027-01-04 09:00 | Changer l'imprimante" | node outils/envoyer.mjs DAYLIRE-…
```

Si l'appli est supprimée, la clé part avec : il faut donner un nouveau code.

## Vie privée

Les tâches et les notes restent sur l'appareil, dans IndexedDB. Aucune tâche n'est envoyée. Tant que l'appli n'est pas reliée à Claude, elle ne contacte aucun autre site ; une fois reliée, elle télécharge la boîte chiffrée depuis GitHub, et la règle de sécurité de la page (Content-Security-Policy) bloque tout le reste. Les tâches disparaissent si l'appli est supprimée, d'où le bouton de sauvegarde.

## Comment c'est fait

HTML, CSS et JavaScript, sans framework ni étape de construction.

| Fichier | Rôle |
|---|---|
| `app.js` | Affichage et actions |
| `brouillon.js` | Lecture des dates, heures et priorités en français |
| `stockage.js` | Enregistrement sur l'appareil |
| `boite.js` | Réception des tâches chiffrées envoyées par Claude |
| `outils/envoyer.mjs` | Envoi de ces tâches, côté Claude |
| `sw.js` | Fonctionnement hors ligne |

Pour l'essayer sur un ordinateur : `python3 -m http.server`, puis ouvrir `http://localhost:8000`.

Pour publier une mise à jour, changer `VERSION` dans `sw.js`.

La police Figtree est distribuée sous licence SIL Open Font License 1.1.
