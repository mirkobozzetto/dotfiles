---
description: "Connecte un compte IA (Claude, ChatGPT, Grok…), utilisable partout ou dans un seul espace"
argument-hint: "<fournisseur> <nom du compte> [espace]"
---
Ajoute un compte IA à mon Pi Roam. Demande : $ARGUMENTS

1. Fournisseur, avec son type : Claude `pi__providers__anthropic`, ChatGPT `pi__providers__openai`, Grok `pi__providers__xai`, Google AI Ultra `pi__providers__google_ai_ultra`, Copilot `pi__providers__github_copilot`. Un autre : vérifie qu'il existe avec `pi__things__workspace__request_schema`.
2. Lieu : sans espace nommé, tout en haut, pour que le compte soit choisi depuis n'importe où. Avec un espace, seulement là. Pas de rôle à cet endroit : demande l'accès avec `pi__things__workspace__ask_elevation`, puis termine ton tour.
3. Nom : clair et différent des autres comptes (« Claude Gratiago 2 », « Grok Gratiago »). Il manque : propose-le toi-même, sans poser de question.
4. Affiche la carte de connexion avec `pi__things__workspace__request` (`kind`, `workspace`, `prefill.name`). Dis-y quelle adresse utiliser et de choisir l'abonnement. Ne demande jamais une clé, un mot de passe ni un code dans le chat.
5. Même fournisseur qu'un compte déjà connecté : rappelle-moi de me déconnecter de son site dans le navigateur avant, sinon il reprend le même compte.
6. Carte résolue : vérifie que le compte est là, avec `pi__things__workspace__things` sur ce lieu. Le compte par défaut d'un espace ne change que si je le demande (`pi__sessions__defaults__configure`).
7. Rends l'accès avec `pi__things__workspace__drop_elevation`, puis dis-moi en une ligne où le compte apparaît. J'en change avec le bouton à gauche du modèle.
