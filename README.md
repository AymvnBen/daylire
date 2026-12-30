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

Pour ne plus faire de copier-coller, j'ai fait en sorte que Claude puisse ajouter des tâches tout seul. Je touche « Relier à Claude », je lui donne mon code une seule fois, et ensuite ses tâches arrivent quand j'ouvre Daylire.

Comme ce dépôt est public, j'ai voulu que personne ne puisse lire mes tâches. `outils/envoyer.mjs` les chiffre avec mon code et les dépose dans `boite.json`, sur la branche `boite`. Seul mon téléphone a la clé pour les ouvrir (ECDH P-256, HKDF, AES-256-GCM). On voit juste qu'il y a eu un envoi, et quand. Claude ne peut pas lire les tâches déjà dans l'appli.

```
echo "2027-01-04 09:00 | Changer l'imprimante" | node outils/envoyer.mjs DAYLIRE-…
```

Si je supprime l'appli, la clé part avec et je dois redonner un nouveau code.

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
