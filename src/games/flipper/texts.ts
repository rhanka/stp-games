/**
 * Every text that a player reads, in French and in English. Port of `docs/design/pinball/texts.mjs`, where the sentences with a number are
 * examples. A name of a step has 26 characters at most and a status 38; a goal, what is said when it is done and a step of the tutorial, 60.
 */
import type { TableName } from './tables';

export type Lang = 'fr' | 'en';

export interface Common {
  readonly title: string;
  readonly summary: string;
  readonly learning: string;
  readonly rules: readonly string[];
  /** Labels of the options `table`, `niveau`, `doigts` and `vue`, and of their choices. */
  readonly options: Readonly<Record<'table' | 'niveau' | 'facile' | 'moyen' | 'difficile' | 'doigts' | 'cotes' | 'ensemble' | 'vue', string>>;
  /** Launcher, left, right, goal, push. `keys`: the same gesture with the keyboard. */
  readonly tutorial: readonly { readonly text: string; readonly keys?: string }[];
  readonly status: {
    ready(ball: number, balls: number): string;
    step(name: string, done: number, of: number): string;
    readonly saved: string;
    /** After a ball is lost: how many are left, with the one that comes. */
    lost(left: number): string;
  };
  readonly won: string;
  /** `name`: step where the last ball was lost. */
  ended(name: string): string;
}
export interface StepText {
  readonly name: string;
  /** A list when the goals come one after the other and need their own sentence. */
  readonly goal: string | readonly string[];
  /** Said when the step is over. The last step has none: `told` is said instead. */
  readonly done?: string;
}
export interface Story { readonly title: string; readonly from: string; readonly steps: Readonly<Record<string, StepText>>; readonly told: string }

export const COMMON_FR: Common = {
  title: 'Flipper des histoires',
  summary: 'Une histoire à raconter avec deux flippers et une balle.',
  learning: 'Viser, attendre le bon moment, suivre une histoire jusqu’au bout.',
  rules: [
    'Tirez le lanceur vers le bas, puis lâchez.',
    'Touchez la moitié gauche ou la moitié droite : le flipper de ce côté se lève.',
    'La flèche ambre montre le but du moment.',
    'Une balle ne se perd qu’entre les deux flippers.',
    'Quatre étapes, et l’histoire est racontée.',
    'Facile et Moyen : un bon tir se courbe un peu vers son but. Difficile : jamais.',
    'La touche V passe de la 3D à la 2D, sans arrêter la partie.',
  ],
  options: {
    table: 'Histoire', niveau: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile',
    doigts: 'Flippers', cotes: 'Un flipper par côté', ensemble: 'Les deux flippers ensemble', vue: 'Vue',
  },
  tutorial: [
    { text: 'Tirez vers le bas, puis lâchez.', keys: 'Maintenez la flèche du bas, puis lâchez.' },
    { text: 'Touchez à gauche : le flipper gauche se lève.', keys: 'Flèche gauche : le flipper gauche se lève.' },
    { text: 'Touchez à droite : le flipper droit se lève.', keys: 'Flèche droite : le flipper droit se lève.' },
    { text: 'Touchez l’écran : la balle part vers la flèche ambre.', keys: 'Appuyez sur Espace : elle part vers la flèche ambre.' },
    { text: 'Glissez vers le haut : la table bouge un peu.', keys: 'Flèche du haut : la table bouge un peu.' },
  ],
  status: {
    ready: (ball, balls) => `Balle ${ball} sur ${balls}. Tirez, puis lâchez !`,
    step: (name, done, of) => `${name} : ${done} sur ${of}`,
    saved: 'La balle revient !',
    lost: (left) => (left > 1 ? `Il reste ${left} balles.` : 'Dernière balle.'),
  },
  won: 'L’histoire est racontée !',
  ended: (name) => `La dernière balle est partie, à l’étape « ${name} ».`,
};
export const COMMON_EN: Common = {
  title: 'Storybook Pinball',
  summary: 'A story to tell with two flippers and one ball.',
  learning: 'Aim, wait for the right moment, follow a story to its end.',
  rules: [
    'Pull the launcher down, then let go.',
    'Touch the left half or the right half: the flipper on that side rises.',
    'The amber arrow shows the goal of the moment.',
    'A ball is lost only between the two flippers.',
    'Four steps, and the story is told.',
    'Easy and Medium: a good shot bends a little towards its goal. Hard: never.',
    'The V key goes from 3D to 2D, without ending the round.',
  ],
  options: {
    table: 'Story', niveau: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard',
    doigts: 'Flippers', cotes: 'One flipper on each side', ensemble: 'Both flippers together', vue: 'View',
  },
  tutorial: [
    { text: 'Pull down, then let go.', keys: 'Hold the down arrow, then let go.' },
    { text: 'Touch the left side: the left flipper rises.', keys: 'Left arrow: the left flipper rises.' },
    { text: 'Touch the right side: the right flipper rises.', keys: 'Right arrow: the right flipper rises.' },
    { text: 'Touch the screen: the ball goes to the amber arrow.', keys: 'Press Space: it goes to the amber arrow.' },
    { text: 'Swipe up: the table moves a little.', keys: 'Up arrow: the table moves a little.' },
  ],
  status: {
    ready: (ball, balls) => `Ball ${ball} of ${balls}. Pull, then let go!`,
    step: (name, done, of) => `${name}: ${done} of ${of}`,
    saved: 'The ball comes back!',
    lost: (left) => (left > 1 ? `${left} balls left.` : 'Last ball.'),
  },
  won: 'The story is told!',
  ended: (name) => `The last ball has gone, at the step “${name}”.`,
};
export const TREASURE_ISLAND_FR: Story = {
  title: 'L’Île au trésor', from: 'D’après Robert Louis Stevenson, 1883',
  steps: {
    chest: { name: 'Le coffre du marin', goal: 'Ouvrez les trois serrures du vieux coffre.', done: 'Une carte ! Elle montre une île et une croix rouge.' },
    ship: { name: 'Le départ', goal: 'Montez par la passerelle : le navire attend.', done: 'Terre ! Mais l’équipage prépare un mauvais coup.' },
    fort: { name: 'Le fortin', goal: 'Couchez les quatre pieux qui barrent la colline.', done: 'La voie est libre. Où est la croix ?' },
    cross: { name: 'La croix rouge', goal: ['Creusez sous la croix rouge.', 'Le trou est vide ! Cherchez dans la grotte.'] },
  },
  told: 'Ben Gunn avait mis le trésor à l’abri. Il est à vous !',
};
export const TREASURE_ISLAND_EN: Story = {
  title: 'Treasure Island', from: 'After Robert Louis Stevenson, 1883',
  steps: {
    chest: { name: 'The seaman’s chest', goal: 'Open the three locks of the old chest.', done: 'A map! It shows an island and a red cross.' },
    ship: { name: 'Setting sail', goal: 'Go up the gangplank: the ship is waiting.', done: 'Land! But the crew is up to no good.' },
    fort: { name: 'The stockade', goal: 'Lay down the four stakes that bar the hill.', done: 'The way is clear. Where is the cross?' },
    cross: { name: 'The red cross', goal: ['Dig under the red cross.', 'The hole is empty! Look in the cave.'] },
  },
  told: 'Ben Gunn had moved the treasure to safety. It is yours!',
};

export const TWENTY_THOUSAND_LEAGUES_FR: Story = {
  title: 'Vingt mille lieues sous les mers', from: 'D’après Jules Verne, 1870',
  steps: {
    monster: { name: 'Le monstre des mers', goal: ['Frappez ses écailles : est-ce un animal ?', 'C’est du fer ! Entrez par l’écoutille.'], done: 'Le Nautilus plonge. Regardez par la vitre !' },
    wonders: { name: 'Le jardin sous la mer', goal: 'Voyez le corail, l’Atlantide et la perle.', done: 'Une ombre passe devant la lanterne…' },
    squid: { name: 'Les bras du poulpe', goal: 'Repoussez les quatre bras.', done: 'Il lâche prise. Mais la mer se met à tourner.' },
    maelstrom: { name: 'Le Maelstrom', goal: 'Laissez-vous prendre par le tourbillon.' },
  },
  told: 'Revenu à l’air libre, vous seul pouvez tout raconter.',
};
export const TWENTY_THOUSAND_LEAGUES_EN: Story = {
  title: 'Twenty Thousand Leagues Under the Seas', from: 'After Jules Verne, 1870',
  steps: {
    monster: { name: 'The sea monster', goal: ['Knock on its scales: is it an animal?', 'It is iron! Go in through the hatch.'], done: 'The Nautilus dives. Look through the window!' },
    wonders: { name: 'The garden under the sea', goal: 'See the coral, Atlantis and the pearl.', done: 'A shadow passes in front of the lantern…' },
    squid: { name: 'The arms of the squid', goal: 'Push back the four arms.', done: 'It lets go. But the sea begins to turn.' },
    maelstrom: { name: 'The Maelstrom', goal: 'Let the whirlpool take you.' },
  },
  told: 'Back in the open air, only you can tell it all.',
};

export const EIGHTY_DAYS_FR: Story = {
  title: 'Le Tour du monde en 80 jours', from: 'D’après Jules Verne, 1872',
  steps: {
    wager: { name: 'Le pari', goal: 'Trois tampons sur le passeport, et en route !', done: 'Quatre-vingts jours, pas un de plus.' },
    india: { name: 'L’Inde', goal: 'Prenez le train, sonnez le gong, suivez l’éléphant.', done: 'La voie ferrée s’arrête là : voici la mer.' },
    ocean: { name: 'L’océan et la neige', goal: 'Embarquez sur le vapeur, puis prenez le traîneau.', done: 'Un jour de retard ? Recomptez bien…' },
    london: { name: 'Londres', goal: 'Vite, à la gare ! On vous attend au club.' },
  },
  told: 'En allant vers l’est, ils avaient gagné un jour.',
};
export const EIGHTY_DAYS_EN: Story = {
  title: 'Around the World in Eighty Days', from: 'After Jules Verne, 1872',
  steps: {
    wager: { name: 'The wager', goal: 'Three stamps on the passport, and off we go!', done: 'Eighty days, and not one more.' },
    india: { name: 'India', goal: 'Take the train, ring the gong, follow the elephant.', done: 'The railway stops here: this is the sea.' },
    ocean: { name: 'The ocean and the snow', goal: 'Board the steamer, then take the sledge.', done: 'One day late? Count again…' },
    london: { name: 'London', goal: 'Quick, to the station! They wait at the club.' },
  },
  told: 'By going east, they had gained a day.',
};

export const ODYSSEY_FR: Story = {
  title: 'L’Odyssée', from: 'D’après Homère',
  steps: {
    winds: { name: 'Le sac des vents', goal: 'Ouvrez le sac où dorment les vents.', done: 'Les vents sont lâchés ! Ils poussent la balle.' },
    cyclops: { name: 'La grotte du Cyclope', goal: 'Poussez le rocher, puis entrez et ressortez vite.', done: 'Libre ! Ne lui dites pas votre nom.' },
    strait: { name: 'Le détroit', goal: 'Prenez le radeau, puis passez entre les rochers.', done: 'Voici Ithaque. Personne ne vous reconnaît…' },
    axes: { name: 'Les douze haches', goal: 'Une flèche, à travers les douze haches.' },
  },
  told: 'Ulysse est chez lui, et son chien l’a reconnu.',
};
export const ODYSSEY_EN: Story = {
  title: 'The Odyssey', from: 'After Homer',
  steps: {
    winds: { name: 'The bag of winds', goal: 'Open the bag where the winds sleep.', done: 'The winds are loose! They push the ball.' },
    cyclops: { name: 'The Cyclops’ cave', goal: 'Push the rock away, go in, and out again fast.', done: 'Free! Do not tell him your name.' },
    strait: { name: 'The strait', goal: 'Take the raft, then pass between the rocks.', done: 'Here is Ithaca. Nobody knows you…' },
    axes: { name: 'The twelve axes', goal: 'One arrow, through the twelve axes.' },
  },
  told: 'Odysseus is home, and his dog knew him.',
};

export const ARABIAN_NIGHTS_FR: Story = {
  title: 'Les Mille et Une Nuits', from: 'D’après Antoine Galland, 1704',
  steps: {
    sesame: { name: 'Les trois signes', goal: ['D’abord la lune.', 'Puis l’étoile.', 'Enfin le soleil.'], done: 'Le rocher a frémi. Dites-lui le mot !' },
    cave: { name: 'Sésame, ouvre-toi', goal: 'Frappez le rocher, entrez, puis prenez la lampe.', done: 'Frottez la lampe : un tapis se déroule.' },
    carpet: { name: 'Le tapis volant', goal: 'Montez à la terrasse : à gauche, à droite, il obéit.', done: 'Quelle est cette grande coupole blanche ?' },
    roc: { name: 'L’œuf de l’oiseau Roc', goal: 'Frappez doucement l’œuf : on répond, dedans.' },
  },
  told: 'La suite ? À la mille et deuxième nuit.',
};
export const ARABIAN_NIGHTS_EN: Story = {
  title: 'The Thousand and One Nights', from: 'After Antoine Galland, 1704',
  steps: {
    sesame: { name: 'The three signs', goal: ['First the moon.', 'Then the star.', 'At last the sun.'], done: 'The rock has stirred. Say the word!' },
    cave: { name: 'Open, sesame', goal: 'Knock on the rock, go in, then take the lamp.', done: 'Rub the lamp: a carpet unrolls.' },
    carpet: { name: 'The flying carpet', goal: 'Go up to the terrace: left or right, it obeys.', done: 'What is this great white dome?' },
    roc: { name: 'The egg of the Roc', goal: 'Knock gently on the egg: something answers.' },
  },
  told: 'The rest? On night one thousand and two.',
};

export const TALES_FR: Story = {
  title: 'Le Livre des contes', from: 'D’après Charles Perrault et les frères Grimm',
  steps: {
    pebbles: { name: 'Les cailloux blancs', goal: 'Suivez les cinq cailloux du Petit Poucet.', done: 'Le chemin mène à une maison. On tourne la page…' },
    wolf: { name: 'Chez la grand-mère', goal: 'Tirez la chevillette, puis chassez le loup du lit.', done: 'Il court encore. On tourne la page…' },
    ball: { name: 'Le bal', goal: 'Frappez la citrouille, puis montez au palais.', done: 'Minuit ! On tourne la page…' },
    band: { name: 'Les musiciens de Brême', goal: 'Réveillez l’âne, le chien, le chat et le coq.' },
  },
  told: 'Ils chantèrent si fort que le livre se referma.',
};
export const TALES_EN: Story = {
  title: 'The Book of Tales', from: 'After Charles Perrault and the Brothers Grimm',
  steps: {
    pebbles: { name: 'The white pebbles', goal: 'Follow the five pebbles of Little Thumb.', done: 'The path leads to a house. Turn the page…' },
    wolf: { name: 'At grandmother’s', goal: 'Lift the latch, then chase the wolf from the bed.', done: 'He is still running. Turn the page…' },
    ball: { name: 'The ball', goal: 'Strike the pumpkin, then go up to the palace.', done: 'Midnight! Turn the page…' },
    band: { name: 'The Bremen musicians', goal: 'Wake the donkey, the dog, the cat and the rooster.' },
  },
  told: 'They sang so loud that the book closed itself.',
};

export const NORSE_MYTHS_FR: Story = {
  title: 'Les Neuf Mondes', from: 'D’après Snorri Sturluson, vers 1220',
  steps: {
    hammer: { name: 'Le marteau de Thor', goal: 'Le troisième flipper est un marteau : les runes !', done: 'Les runes brillent. L’arc-en-ciel se lève.' },
    rainbow: { name: 'Le pont arc-en-ciel', goal: 'Passez le pont, puis suivez Sleipnir, à huit pattes.', done: 'La mer se soulève : quelque chose s’y retourne…' },
    serpent: { name: 'Le serpent du monde', goal: 'Repoussez ses anneaux dans la mer.', done: 'Il replonge. L’hiver vient, et un loup avec lui.' },
    ash: { name: 'Le puits sous le frêne', goal: 'Semez le loup, puis buvez au puits.' },
  },
  told: 'Qui boit au puits connaît les neuf mondes.',
};
export const NORSE_MYTHS_EN: Story = {
  title: 'The Nine Worlds', from: 'After Snorri Sturluson, about 1220',
  steps: {
    hammer: { name: 'Thor’s hammer', goal: 'The third flipper is a hammer: strike the runes!', done: 'The runes glow. The rainbow rises.' },
    rainbow: { name: 'The rainbow bridge', goal: 'Cross the bridge, then follow eight-legged Sleipnir.', done: 'The sea heaves: something turns over in it…' },
    serpent: { name: 'The world serpent', goal: 'Push its coils back into the sea.', done: 'It dives. Winter comes, and a wolf with it.' },
    ash: { name: 'The well under the ash', goal: 'Outrun the wolf, then drink at the well.' },
  },
  told: 'Who drinks at the well knows the nine worlds.',
};

export const EARTH_TO_MOON_FR: Story = {
  title: 'De la Terre à la Lune', from: 'D’après Jules Verne, 1865 et 1870',
  steps: {
    club: { name: 'Les quatre fourneaux', goal: 'Coulez le canon : ouvrez les quatre fourneaux.', done: 'Le canon refroidit. Il est long comme une rue.' },
    gun: { name: 'Feu !', goal: ['Réglez la lunette sur la Lune.', 'Entrez dans le canon !'], done: 'Partis ! Tout devient léger.' },
    moon: { name: 'Autour de la Lune', goal: 'Touchez les trois cratères : là-haut, tout flotte.', done: 'La Terre vous rappelle.' },
    return: { name: 'Le retour', goal: 'Suivez la comète, puis la grande tour.' },
  },
  told: 'Tombés dans la mer, ils jouaient aux dominos.',
};
export const EARTH_TO_MOON_EN: Story = {
  title: 'From the Earth to the Moon', from: 'After Jules Verne, 1865 and 1870',
  steps: {
    club: { name: 'The four furnaces', goal: 'Cast the great gun: open the four furnaces.', done: 'The gun cools down. It is as long as a street.' },
    gun: { name: 'Fire!', goal: ['Point the telescope at the Moon.', 'Go into the gun!'], done: 'Off they go! Everything turns light.' },
    moon: { name: 'Around the Moon', goal: 'Touch the three craters: up there, all floats.', done: 'The Earth calls you back.' },
    return: { name: 'The return', goal: 'Follow the comet, then the great tower.' },
  },
  told: 'Fallen into the sea, they were playing dominoes.',
};

export const ALICE_FR: Story = {
  title: 'Alice au pays des merveilles', from: 'D’après Lewis Carroll, 1865',
  steps: {
    burrow: { name: 'Le lapin pressé', goal: 'Suivez le lapin, puis tombez dans le terrier.', done: 'En bas, une porte bien trop petite.' },
    door: { name: 'La petite porte', goal: ['Buvez : vous rapetissez.', 'Passez la petite porte.', 'Mangez : vous grandissez.'], done: 'Vous voilà dans le jardin de la Reine.' },
    croquet: { name: 'Le croquet', goal: 'Passez sous les trois arceaux. Ils bougent un peu.', done: 'La Reine crie. Les cartes arrivent !' },
    cards: { name: 'Un jeu de cartes', goal: 'Vous êtes si grand : renversez les quatre cartes.' },
  },
  told: 'Ce n’étaient que des cartes, et un long rêve d’été.',
};
export const ALICE_EN: Story = {
  title: 'Alice in Wonderland', from: 'After Lewis Carroll, 1865',
  steps: {
    burrow: { name: 'The hurried rabbit', goal: 'Follow the rabbit, then fall down its hole.', done: 'Below, a door that is much too small.' },
    door: { name: 'The little door', goal: ['Drink: you shrink.', 'Go through the little door.', 'Eat: you grow.'], done: 'Here you are, in the Queen’s garden.' },
    croquet: { name: 'Croquet', goal: 'Go under the three hoops. They move a little.', done: 'The Queen shouts. The cards are coming!' },
    cards: { name: 'A pack of cards', goal: 'You are so big now: knock the four cards over.' },
  },
  told: 'They were only cards, and one long summer dream.',
};

export const JUNGLE_BOOK_FR: Story = {
  title: 'Le Livre de la jungle', from: 'D’après Rudyard Kipling, 1894',
  steps: {
    council: { name: 'Le Rocher du Conseil', goal: 'Présentez-vous aux trois loups.', done: 'La meute vous adopte. Qui rit, là-haut ?' },
    monkeys: { name: 'La cité des singes', goal: 'Les singes vous lancent : Kaa vous ramènera.', done: 'Il vous faut la fleur rouge des hommes.' },
    flower: { name: 'La fleur rouge', goal: ['Prenez une braise dans le pot.', 'Allumez la première torche.', 'Allumez la deuxième.', 'Et la troisième.'], done: 'Deux yeux brillent. C’est Shere Khan.' },
    tiger: { name: 'Shere Khan', goal: 'Il craint le feu : faites-le reculer.' },
  },
  told: 'La jungle connaît votre nom, maintenant.',
};
export const JUNGLE_BOOK_EN: Story = {
  title: 'The Jungle Book', from: 'After Rudyard Kipling, 1894',
  steps: {
    council: { name: 'The Council Rock', goal: 'Show yourself to the three wolves.', done: 'The pack takes you in. Who laughs up there?' },
    monkeys: { name: 'The city of the monkeys', goal: 'The monkeys toss you: Kaa will bring you back.', done: 'You need the red flower of men.' },
    flower: { name: 'The red flower', goal: ['Take an ember from the pot.', 'Light the first torch.', 'Light the second one.', 'And the third.'], done: 'Two eyes shine. It is Shere Khan.' },
    tiger: { name: 'Shere Khan', goal: 'He fears fire: make him step back.' },
  },
  told: 'The jungle knows your name now.',
};

/** For each table: title, source, then for each step of the data its name, its goal and what is said when it is done. */
export const STORIES: Readonly<Record<TableName, Readonly<Record<Lang, Story>>>> = {
  'treasure-island': { fr: TREASURE_ISLAND_FR, en: TREASURE_ISLAND_EN },
  'twenty-thousand-leagues': { fr: TWENTY_THOUSAND_LEAGUES_FR, en: TWENTY_THOUSAND_LEAGUES_EN },
  'eighty-days': { fr: EIGHTY_DAYS_FR, en: EIGHTY_DAYS_EN },
  odyssey: { fr: ODYSSEY_FR, en: ODYSSEY_EN },
  'arabian-nights': { fr: ARABIAN_NIGHTS_FR, en: ARABIAN_NIGHTS_EN },
  tales: { fr: TALES_FR, en: TALES_EN },
  'norse-myths': { fr: NORSE_MYTHS_FR, en: NORSE_MYTHS_EN },
  'earth-to-moon': { fr: EARTH_TO_MOON_FR, en: EARTH_TO_MOON_EN },
  alice: { fr: ALICE_FR, en: ALICE_EN },
  'jungle-book': { fr: JUNGLE_BOOK_FR, en: JUNGLE_BOOK_EN },
};
/** The two languages. The game imports the constants above, one by one: what no player can read yet is not in the build. */
export const COMMON: Readonly<Record<Lang, Common>> = { fr: COMMON_FR, en: COMMON_EN };
