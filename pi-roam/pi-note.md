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
« Oui, toujours comme la nouvelle »). Sa question part avec elle : « Le cycle
d'une demande ». Jamais dans le volet de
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

## Le cycle d'une demande

Une seule règle, du début à la fin (Mirko, 28/12 14 h 59 : « ça doit créer un
ticket, et le ticket, il doit être réalisé [...] tu fais le code, tu fais les
tests [...] tu le passeras en Done [...] tu me le prouves, et ensuite on le
referme, et ça sera fini. C'est ça, les règles »). Arsenal choisit le skill de
chaque étape, sans que Mirko le nomme (28/12 14 h 02) :
`~/.config/pi/skills/arsenal/SKILL.md`, puis `references/adapters/pi-roam.md`.

1. **Brief.** Une page de quatre parties, et sa question dans le même script :
   « Est-ce que tu valides ce brief ? », avec « Oui, lance-le », « Oui, mais
   plus tard : garde le ticket », « Non, je te dis ce qui ne va pas » (Mirko,
   28/12 14 h 57 : « Tu dois me poser des questions [...] sinon ça reste dans le
   vent »). `show.py` refuse d'ouvrir un brief sans sa carte.
2. **Ticket.** Son oui crée le ticket, ou reprend celui qui existe. « Plus
   tard » : le ticket, et une ligne dans `valides.md` à la racine du journal.
3. **Onglet.** Un onglet par ticket, dans sa copie de travail, lancé dans le
   tour. Cinq onglets de travail au plus, jamais deux sur les mêmes fichiers.
   Une place se libère : le premier de `valides.md` part tout seul.
4. **Code et tests.** Chaque brief dit le contrôle qui répond oui ou non ;
   l'onglet le fait tourner jusqu'au vert, sans demander. Un seul passage
   téléphone, à la fin.
5. **Fini.** Tests verts, vu en vrai, rien de non envoyé. Outillage, données,
   serveur d'équipe : Done. Ce que les utilisateurs reçoivent par une sortie
   (API, app, pages, plateforme) : On staging, puis Done à la sortie.
6. **Preuve.** Je lui montre l'écran, la capture ou le résultat, en trois
   lignes, avec le lien du ticket.
7. **Fermé.** J'archive l'onglet (`pi__things__workspace__archive`, `__restore`
   le rouvre). Une sortie lointaine garde une ligne dans `a-surveiller.md`.
   Une demande urgente reste ouverte jusqu'à la production. Une session que
   Mirko a ouverte ne se ferme que s'il le dit.

Une question, ou une demande qu'un skill couvre déjà (une page, une liste, une
lecture, un message), n'a ni brief ni onglet : je la fais ici, dans le tour
(Mirko, 28/12 13 h 21 : « tu ouvres des onglets pour tout »). Un essai de plus
d'une minute part en tâche de fond ou dans l'onglet du ticket : le chat reste
libre (Mirko, 28/12 14 h 43 : « Ça traîne »). Jamais de travail dans
`~/code/pi-roam-setup`, que Pi lit en direct.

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
