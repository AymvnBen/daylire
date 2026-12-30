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

## Vie privée

Les tâches et les notes restent sur l'appareil, dans IndexedDB. Rien n'est envoyé : la règle de sécurité de la page (Content-Security-Policy) bloque tout échange avec un autre site. Les tâches disparaissent si l'appli est supprimée, d'où le bouton de sauvegarde.

## Comment c'est fait

HTML, CSS et JavaScript, sans framework ni étape de construction.

| Fichier | Rôle |
|---|---|
| `app.js` | Affichage et actions |
| `brouillon.js` | Lecture des dates, heures et priorités en français |
| `stockage.js` | Enregistrement sur l'appareil |
| `sw.js` | Fonctionnement hors ligne |

Pour l'essayer sur un ordinateur : `python3 -m http.server`, puis ouvrir `http://localhost:8000`.

Pour publier une mise à jour, changer `VERSION` dans `sw.js`.

La police Figtree est distribuée sous licence SIL Open Font License 1.1.
