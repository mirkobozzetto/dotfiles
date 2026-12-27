---
description: "Monte un espace à gauche et fait de cette discussion sa session principale"
argument-hint: "<nom> <dossier>"
---
Monte un espace comme dans Herdr, avec cette discussion comme session principale. Demande : $ARGUMENTS

1. Un projet de ce nom existe déjà : utilise-le. Sinon, demande l'accès global avec `pi__things__workspace__ask_elevation`, en disant ce que tu vas faire, puis termine ton tour.
2. Accès donné : crée le projet avec `pi__coding__project__make` (nom, dossier). Regarde `pi__things__workspace__preview_move` pour cette session ; s'il annonce une perte, demande-moi avant de continuer.
3. Déplace cette session dans le projet, renomme-la « <nom> principal », donne à ses agents le rôle Admin sur ce projet seulement, et ouvre sa boîte (`pi__agent_to_agent__messages__inbox`, `open`) pour que les onglets puissent lui écrire.
4. Rends l'accès global avec `pi__things__workspace__drop_elevation`.
5. Dis-moi que l'espace est prêt, et que `/onglet` y ouvre des onglets.
