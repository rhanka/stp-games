# The stories of Écris, et hop !

Twenty stories beside the six obstacles of the start (river, wall, night, rain, hungry bear, long road): 26 in all. A round has six different ones.

## How a story goes

1. One short sentence tells what happens, and one question asks what would help. The character shows its trouble.
2. The player writes a thing that helps, among two to four. Each one solves the trouble in its own way, on the scene.
3. A second snail comes with another idea: the story is told again, with another word. The first story of a round has one snail only at the two first levels.
4. After the last snail, a small ending, in one sentence. A touch passes it.

## The twenty

The pieces are those of the tray: written syllables in French, the first sound and the rest in English. What helps is in the order of the hint at the most open level, the shorter words first.

| Lot | Story | Sentence and question | Helps in French | Helps in English | Ending |
| --- | --- | --- | --- | --- | --- |
| 1 | Giraffe with a cold | La girafe a un rhume ! Que lui donner ? | sou-pe, é-char-pe, ti-sa-ne | t-ea, s-oup, sc-arf | She sneezes, and the snail flies away |
| 1 | Fallen chick | Un oisillon est tombé du nid ! Comment remonter ? | bal-lon, pa-nier, é-chel-le | k-ite, cr-ane, st-air | Its mother comes, and sits on the snail as on an egg |
| 1 | Ghost afraid of the dark | Un fantôme a peur du noir ! Que lui apporter ? | bou-gie, nou-nours, lan-ter-ne | l-amp, st-ar, b-ear | It says boo, and scares itself |
| 1 | Dragon asleep on the bridge | Un dragon dort sur le pont ! Comment le réveiller ? | clo-che, flû-te, ré-veil | dr-um, cl-ock, fl-ute | It yawns, and the snail falls asleep |
| 1 | Pirate with a cold head | Le pirate a froid à la tête ! Que mettre dessus ? | bon-net, cha-peau, per-ru-que | h-at, c-ap, w-ig | The parrot steals what he wears |
| 1 | Birthday of the pig | C’est l’anniversaire du cochon ! Que manger ? | tar-te, gâ-teau, gau-fre | p-ie, b-un, c-ake | He eats the plate too |
| 1 | Snowman who melts | Le bonhomme de neige fond ! Que lui apporter ? | fri-go, gla-ce, pa-ra-sol | f-an, sn-ow, fr-idge | Now he is too cold, and shivers in a scarf |
| 2 | Knight in the mud | Le chevalier est coincé dans la boue ! Qui peut l’aider ? | cor-de, che-val, plan-che | r-ope, h-orse, pl-ank | He is out, but his boots are still there |
| 2 | Soup without taste | La soupe n’a aucun goût ! Que mettre dedans ? | ci-tron, to-ma-te, poi-vre | s-alt, l-ime, c-orn | The snail takes a bath in the pot |
| 2 | Broken kite | Le jouet du renard est cassé ! Avec quoi le réparer ? | col-le, ru-ban, fi-cel-le | gl-ue, t-ape, str-ing | The fox flies away with it |
| 2 | Letter for far away | Une lettre doit partir très loin ! Qui la porte ? | a-vion, fu-sée, pi-geon | v-an, b-ird, pl-ane | The answer is there at once: a big kiss |
| 2 | Whale with hiccups | La baleine a le hoquet ! Qu’est-ce qui l’arrête ? | su-cre, mas-que, ci-tron | l-ime, m-ask, m-ilk | Hic! The snail has caught it |
| 2 | Robot that stopped | Le robot ne bouge plus ! Que lui donner ? | pi-le, pri-se, so-leil | k-ey, s-un, pl-ug | He dances, and cannot stop |
| 2 | Lazy train | La locomotive est trop fatiguée ! Comment la faire partir ? | ca-fé, char-bon, dra-peau | t-ea, c-oal, fl-ag | It leaves so fast that it forgets its wagon |
| 3 | Moon in the pond | La lune est tombée dans la mare ! Comment la sortir ? | fi-let, cor-de, fu-sée | n-et, r-ope, cr-ane | A frog has gone up with her |
| 3 | Octopus with cold feet | La pieuvre a froid aux pieds ! Que lui mettre ? | bot-te, mou-fle, chaus-son | b-oot, s-ock, gl-ove | The snail wears one as a hat |
| 3 | King who never laughs | Le roi ne rit jamais ! Que lui montrer ? | bal-lon, mas-que, gui-ta-re | b-all, m-ask, fl-ute | He laughs so much that his crown falls on his nose |
| 3 | Hole in the boat | La barque du canard a un trou ! Comment le boucher ? | ru-ban, bou-chon, plan-che | c-ork, t-ape, pl-ank | Pop! The duck gets a shower |
| 3 | Crocodile who cannot sleep | Le crocodile n’arrive pas à dormir ! Que lui faut-il ? | li-vre, mou-ton, o-reil-ler | b-ed, b-ook, sh-eep | He snores: nobody sleeps any more |
| 3 | Hedgehog among balloons | Un hérisson à la fête des ballons ! Que mettre dessus ? | lai-ne, man-teau, é-pon-ge | c-oat, w-ool, c-ork | Pop! One spine was left |

## How the words were chosen

- No word list and no cutting of words was found to use again: `src/core` has none, nor have the design system and the packages of sentropic. `src/games/mot-mystere/words.ts` has words of five to seven letters without any cutting, and one game never reads the code of another one.
- The French cutting is checked by the rule of `rules.test.ts` (one written syllable for each vowel, a cut between two consonants, the final e counts), the English one by the first sound and the rest. Both hold for every word of the book, without an exception.
- Every order of one to three pieces of each tray, its extra piece included, was tried against `/usr/share/dict/french` and `/usr/share/dict/american-english` of Debian, accents forgiven as in the game. What is a word is in the tray: `real` for one that a child can know, with a star for a rare one. Letters alone and short forms are no words.
- A list of rude or sad words was looked for in the same orders. It has set aside: `crê-pe` beside `tar-te` ("pète"), `ca-rot-te` ("rot"), `tam-bour` beside `char-bon` ("bourbon") and `ré-veil` ("bourré"), `lu-ne` beside `pi-geon`, `mou-le`; in English `dr-um` beside `b` or `c`, `c-orn` beside `p`, `s-ock` beside `c`.
- `ballon` is a balloon in this game, never a ball: one word has one drawing.

## In a round

- `memory.ts` keeps the names of the stories that the player has met, in one entry of the device, `stp-games.ecris-et-hop`. A round takes those that were never met first, and none of the last round while there are others. Once all are met, only the last round is remembered.
- The easy ones come first: those whose two shortest helping words have the fewest letters. At the first level, the pieces are those of a pair of short words.
- Nothing is written for the tutorial. A change of view keeps the same stories.

## Where they are

The page never waits for a story: the giraffe, the chick and the ghost are in the script of the game (but for five of their toys), and the seventeen others in `parts/histoires.ts`, a part of the game ([LOADING.md](LOADING.md)) with its own limit of 15 kB. No option names it, so the page shows no choice, and it comes with the game: it is kept without a connection from the first visit.

Each lot is a file of `stories/`: its toys, made of the shared shapes of `src/gl3d/toys/`, its words, its sentences and one function that draws each scene for the 2D and the 3D view. `stories/props.ts` has what several of them draw.
The files of the part import nothing but types: the game gives them its tools (`stories/kit.ts`), in a list: their names, written in each file, weighed 0.2 kB. A part that reached the toys itself would have the build cut the shared 3D renderer in two, and every game in 3D would weigh 0.3 kB more.

The game weighs 39.6 of 40 kB and the part 14.8 of 15: one more story needs a second part, or something taken away. The limits are those of an official Node; the one of a Linux distribution shows less.
