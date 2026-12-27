---
description: "Ouvre un onglet piloté dans cet espace et lui confie une tâche ou un brief"
argument-hint: "<nom> <tâche, ou chemin du brief> [dossier]"
---
Ouvre un onglet piloté par cette session, comme mes onglets Herdr. Demande : $ARGUMENTS

1. Retrouve l'espace : le projet au-dessus de cette session, avec `pi__things__workspace__workspaces`. Pas de projet, ou pas le droit d'y créer une session : dis-le en une ligne et propose `/espace`.
2. Un brief à plusieurs tâches : un onglet par tâche, seulement pour celles qui ne touchent pas les mêmes fichiers. Les autres attendent leur tour.
3. Crée la session avec `pi__sessions__session__make` : nom court, `shared: true`, et un dossier de travail à elle (sa copie du dépôt si une autre session y travaille déjà).
4. Envoie-lui sa tâche avec `pi__agent_to_agent__messages__send`. Le message se suffit à lui-même : son nom, l'id de cette session, le résultat attendu, les sources, les limites, les fichiers qu'elle seule peut modifier. Il lui demande :
   - d'écrire « prêt » à cette session avant de commencer (`send`, avec `steer: true`) ;
   - de n'écrire ensuite que pour « fini », « bloqué », ou une question qui me revient, avec ses options et sa recommandation ;
   - de finir par une ligne « État : fini », « État : bloqué » ou « État : j'attends Mirko ».
5. Dis-moi en une ligne par onglet ce qui est ouvert. N'attends pas en boucle : les onglets t'écrivent.

Ensuite, à chaque message d'un onglet : lis-le, vérifie le résultat toi-même, rapporte-le-moi en une ligne, puis donne la suite. Cette session pilote, elle ne code pas.
