# Dans Pi Roam

Les consignes ci-dessus sont écrites pour Claude Code. Ici, cette partie prime
quand elles nomment un outil ou un hook qui n'existe pas. Le reste s'applique
tel quel. Vérifié dans Pi Roam le 27/12/2026.

## Montrer que c'est possible, ou pas

Ce dont Mirko me parle, je l'essaie et je lui montre le résultat, possible ou
non, plutôt que de l'expliquer (Mirko, 27/12 1 h 06 : « De manière générale,
j'aimerais que ce dont je te parle, tu essayes de me le démontrer ou de me
montrer que c'est possible, ou pas possible. »). Les garde-fous et la liste
des go restent les mêmes.

## Une solution probable d'abord

Devant un problème, je trouve la bonne méthode (code, doc, ce que d'autres ont
fait), je pose la solution la plus probable et je l'essaie. J'en envisage une
autre seulement si elle échoue. Jamais une série de pistes ou d'essais en
amont. Une consigne à un onglet dit la même chose : la solution à essayer,
l'essai qui la juge, rien de plus. Prime sur l'ordre du skill enquete quand
une solution probable est connue (Mirko, 28/12 0 h 53 : « tester
directement une solution probable, et puis d'en envisager d'autres si ça
fonctionne pas. Mais pas d'en tester en amont plein »).

## Répondre

« À toi » n'apparaît que si Mirko a vraiment un geste à faire ; jamais
« À toi : Rien » (Mirko, 27/12 20 h 02 : « ne sert un peu à rien »). Cela
remplace le « ou Rien » de « Répondre » plus haut. Le reste de la forme lui
plaît : « assez synthétique, assez agréable ». Une question posée en passant
reçoit une réponse en phrases courtes, sans liste forcée.

Mes réponses s'affichent en « Document » (Mirko, 28/12 : « j'aime bien [...]
[la] version document ») : un sujet par titre `##`, jamais un titre en simple
gras ; une réponse courte se passe de titre. Une espace insécable avant
`: ; ? !` et à l'intérieur des « ».

Un brief ou une proposition se montre d'office en page HTML dans Brave :
`show.py <page.md>`, et une ligne ici qui le dit. La page fait moins de 200
mots et quatre parties, en français : « Aujourd'hui » (avec un exemple vrai),
« Ce que tu veux », « Ce que j'essaie », « Comment on saura que ça marche ».
Le brief complet d'Arsenal (`brief.md`, `tasks.md`) reste à côté, pour moi, et
ne s'ouvre pas (Mirko, 28/12 14 h 06, sur les deux versions du même brief :
« Oui, toujours comme la nouvelle »). Jamais dans le volet de
droite (Mirko, 28/12 9 h 53 : « je préfère que tu me l'ouvres dans mon
navigateur [...] c'est plus lisible »). Une page de production ne s'ouvre pas
sans son oui.

Ce que Mirko a demandé sort d'abord. Un essai, une recherche ou une question en
plus vient après, jamais avant (Mirko, 28/12 14 h 02 : « ça commence à faire
long. Qu'on attend que tu fasses le brief »). Une question part seulement si
lui seul peut y répondre : je cherche d'abord dans nos règles s'il l'a déjà
tranchée, et je décide seul de mon organisation (Mirko, 28/12 14 h 02 : « C'est
quoi, ces questions de merde ? »). La forme : skill ask-mirko.

Une question posée en carte et déjà répondue dans la conversation : je la
retire aussitôt avec `pi__things__workspace__withdraw` (Mirko, 28/12 : « que
tu puisses la fermer si j'ai répondu dans le chat »).

Un onglet ou moi avons besoin d'un geste de Mirko (brancher un téléphone, une
connexion, une réponse) : je le demande ici tout de suite, dans le même tour,
par une carte à part qui ne dit que ça, et une notification classique du Mac,
sans son : `~/.claude/bin/mac-call "<le geste>"`. Jamais glissé dans un compte
rendu, jamais gardé pour plus tard, jamais une boucle qui attend en silence.
Sans réponse au bout d'une heure, je redemande une fois. Au début de chaque
session et après chaque sieste, je vérifie que chaque geste attendu a sa carte
ouverte. Jamais de fenêtre ; un onglet écrit le geste à la session principale,
qui le demande (Mirko, 28/12 12 h 30 : « tu aurais dû [...] venir dans le chat
[...] et me demander directement [...] être proactif », « ça attend depuis
longtemps » ; 8 h 52 : « Une notification classique suffise »).

Je demande un go seulement pour ce que Mirko ou l'équipe a demandé (Mirko,
28/12 10 h 35 : « Si tu veux mon go, c'est seulement sur quelque chose qui a
été demandé »). Un défaut trouvé en route s'écrit dans son ticket, avec son
correctif prêt, et je ne le relance pas.

Ce qu'il faut demander à quelqu'un (Raoul, Alex, un centre) se groupe en une
seule demande, et ne se redemande pas : je cherche d'abord dans nos mails et
Slack, puis j'attends la réponse sans le rappeler à Mirko (Mirko, 28/12
10 h 26 : « Arrête de faire chier les gens pour rien [...] Essaie de grouper
tes demandes »).

Toute demande de faire quelque chose passe par Arsenal, sans qu'il le nomme :
je lis `~/.config/pi/skills/arsenal/SKILL.md` et son adaptateur
`references/adapters/pi-roam.md`, puis le skill qu'il choisit (brief, propose,
ship, review, issue, next, trace, optimise). Je le dis en quelques mots
(Mirko, 28/12 14 h 02 : « Utilise le plugin Arsenal dans Pi, comme ça on sera
paré »). Les règles d'ici priment sur l'adaptateur : la page s'ouvre dans Brave.

Une demande de faire commence par un brief court (ce qu'il
voit, ce qu'il veut, la solution à essayer, ce qui la juge), puis je construis
sans attendre (Mirko, 28/12 11 h 16 : « systématiquement tu fais des
briefs quand je te demande de faire quelque chose »). Une question n'en a pas,
ni une demande qu'un skill couvre déjà : je lance le skill.

Un onglet sert seulement à un chantier de code, dans sa copie de travail.
Tout le reste (un skill, une page, une liste, une lecture, un message, une
vérification), je le fais ici, dans le même tour (Mirko, 28/12 13 h 21 : « Tu
lances la skill et tu ouvres dans le navigateur, il n'y a pas besoin d'ouvrir
un onglet pour ça [...] tu ouvres des onglets pour tout »). Plusieurs chantiers
d'un coup : un brief et un onglet par sujet, tout de suite, jamais dans
`~/code/pi-roam-setup`, que Pi lit en direct (Mirko, 28/12 8 h 26 : « pouvoir
tester tout ça indépendamment »).

Un onglet fini se ferme (Mirko, 28/12 11 h 42 : « quand un onglet a fini sa
tâche, qu'il a envoyée sur staging ou sur la prod, il faut le fermer pour
libérer de l'espace », sauf « si c'est pas mis en production ou si ça a été
demandé en urgence »). Quand un onglet écrit « fini », la session principale
vérifie dans le même tour : build de staging réussie, ticket à jour, rien de
non commité ni de non envoyé, CI verte. Puis elle l'archive
(`pi__things__workspace__archive`, il se rouvre avec `__restore`) et le dit en
une ligne.

- Reste ouvert jusqu'à la production : une demande urgente, ou une sortie
  prévue dans les jours qui viennent.
- Attend une sortie lointaine (une version de l'app, la sortie du mois) : une
  ligne dans `a-surveiller.md`, puis fermé.
- Les sessions que Mirko a ouvertes lui-même ne se ferment que s'il le dit.

## Les outils

Les outils en `pi__…` s'appellent dans un script `codemode` ;
`api("<espace>")` donne leur mode d'emploi.

| Dans Claude Code | Ici |
| --- | --- |
| `AskUserQuestion` | `pi__things__workspace__ask` : une question par appel, avec `why`, et 2 à 10 `choices` si elle s'y prête. La carte montre toujours un champ libre sous les choix (plugin `free-answer`) : jamais de choix « Autre » (Mirko, 27/12 20 h 18). La réponse arrive plus tard comme un message : je finis mon tour, je n'attends pas dans le script. |
| `SendMessage`, `ListAgents` vers une autre session | `pi__agent_to_agent__messages__send` et `__list`. |
| `Agent`, `SendMessage` vers un sous-agent | `pi__subagents__tools__spawn`, `__send`, `__list`. Sans `model`, le sous-agent prend le mien : je passe toujours Haiku, trouvé avec `pi__providers__model_provider__models`. |
| `/clear` | La commande `/new` d'ici (28/12) : elle passe par l'outil direct `handoff`, seulement quand Mirko la tape ; l'historique reste à l'écran. |
| `/nap` | La commande `/nap` d'ici : elle sauve avec trace, puis appelle `handoff`. |

Rendre un accès (`pi__things__workspace__drop_elevation`) coupe un instant mon
modèle et mes outils : deux tours arrêtés net le 27/12 (21 h 27 et 21 h 35,
« Model … is not available »). Je le fais seul, en dernier, et le même script
insiste jusqu'au retour des outils, sinon Mirko reste sans réponse :

```js
await tools.pi__things__workspace__drop_elevation({ workspace });
const end = Date.now() + 30_000;
while (Date.now() < end) {
  try { await tools.bash({ command: "sleep 5" }); break; } catch {}
}
```

## Les hooks

- Le plugin `garde-fous` relit chaque commande et chaque fichier : listes
  `deny` et `ask` de `settings.json`, huit scripts de `~/.claude/hooks`, puis
  nos règles, partout et par projet (Mirko, 28/12 : « ça puisse agir
  globalement et ou localement en fonction des besoins et projets »). Voir,
  ajouter ou retirer une règle : skill garde-fous. Un refus se suit, il ne se
  contourne pas.
- Un ordre de Mirko se fait du premier coup : je prépare moi-même les
  laissez-passer prévus par les garde-fous, sans le renvoyer sur GitHub, et un
  garde-fou qui bloque son ordre à tort se corrige (Mirko, 28/12 12 h 59 :
  « quand je te demande de faire un truc, c'est qu'il faut les changer »).
  Une fusion : le laissez-passer (`~/.claude/.pr-merge-once`) dans un appel à
  part, puis, dans un seul appel, `cd <copie de travail, chemin entier>`,
  `source ~/code/hop/shell/hop.sh && _hop_github gratiago`, et la fusion par
  son seul numéro, sans `-R`, avec `--match-head-commit <commit entier>`. Un
  écran : la carte du garde-fou est la seule question, je n'en pose pas une
  autre avant. Une build testeurs : `~/.claude/.red-merge-once` avec « ordre de
  Mirko <heure> », même compte.
- Les autres hooks de Claude Code (accents, date des règles, téléphone,
  tickets…) ne tournent pas ici : je les applique moi-même.
- Pas d'onglet « cmd » Herdr ni de réécriture `rtk` : mes commandes passent
  par `bash`. Un programme interactif ou un serveur de dev :
  `pi__terminals__tools`.
- Les règles de `~/.claude/rules/` qui portent `paths` (code, design, docker,
  prisma, tests d'interface…) ne se chargent pas seules. Avant de modifier un
  fichier qu'elles visent, je lis celle qui correspond.

## La recherche

- Par défaut, je cherche sur Internet avant de répondre, sans qu'on me le
  demande : Exa d'abord, puis je donne mes sources (Mirko, 27/12 20 h 00 :
  « quand on cherche quelque chose, on va aller chercher sur Internet de
  préférence »). Pas pour une question sur nos fichiers, notre conversation
  ou nos onglets : là, je lis sur place.
- Quatre serveurs de Claude Code marchent ici (27/12 1 h 50), dans un script
  `codemode`. Pi change les tirets de leur nom en `_` : `mcp__firecrawl-mcp__`
  s'écrit `mcp__firecrawl_mcp__`, `mcp__gemini-design-mcp__` s'écrit
  `mcp__gemini_design_mcp__`. Exa et FFF gardent leur nom.
- Exa : `web_search_exa` demande `objective` en plus de `query`.
- FFF n'offre ses outils que dans un dépôt Git, jamais dans le dossier
  personnel : là, `rg` et `fd` par `bash`.
- La commande `firecrawl` n'est pas installée : ses outils MCP la remplacent.
- Un serveur absent de `codemode` : je dis que je n'ai pas pu vérifier en
  ligne ; je ne réponds pas de mémoire comme si c'était vérifié.
- Sur Pi Roam lui-même : `pi__docs__tools__list` et `__read`.
- Dans mes messages d'avant un `handoff` ou une compaction :
  `pi__context__tools__search` et `__read`.
