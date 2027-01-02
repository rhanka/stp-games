/**
 * Every text that a player reads, in French and in English. `node texts.mjs` checks the lengths and that nothing is missing.
 *
 * `goal` is the hint of a step (60 characters at most); a list when the goals of the step come one after the other and need their own sentence.
 * `done` is said when the step is over (60). The status is `<name> : 2 sur 4` (38 in all), so a name has 26 characters at most.
 */
export const COMMON = {
  fr: {
    title: 'Flipper des histoires',
    summary: 'Une histoire à raconter avec deux flippers, une balle, puis plusieurs.',
    learning: 'Viser, attendre le bon moment, suivre une histoire jusqu’au bout.',
    rules: [
      'Tirez le lanceur vers le bas, puis lâchez.',
      'Touchez la moitié gauche ou la moitié droite : le flipper de ce côté se lève.',
      'La flèche ambre montre le but du moment.',
      'Enchaînez des tirs différents : ×2, ×3, jusqu’à ×5.',
      'En haut de la rampe, une balle attend : montez la libérer.',
      'À plusieurs balles, la flèche violette montre le trésor.',
      'Une balle ne se perd qu’entre les deux flippers.',
      'Quatre étapes, et l’histoire est racontée : toutes les balles jouent, et tout compte double.',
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
    status: { ready: 'Balle 2 sur 3. Tirez, puis lâchez !', step: 'Le coffre du marin : 1 sur 3', saved: 'La balle revient !', lost: 'Il reste 2 balles.', last: 'Dernière balle.' },
    won: 'L’histoire est racontée !',
    ended: 'La dernière balle est partie, à l’étape « Le fortin ».',
    loose: {
      'ile-au-tresor': 'À l’abordage, toutes les balles !',
      'vingt-mille-lieues': 'Les balles plongent ensemble !',
      'tour-du-monde': 'Tous les voyageurs en route !',
      odyssee: 'Tout l’équipage aux rames !',
      'neuf-mondes': 'Les balles courent sur le pont !',
    },
    final: {
      'ile-au-tresor': 'Le partage du trésor',
      'vingt-mille-lieues': 'Retour à l’air libre',
      'tour-du-monde': 'Le jour gagné',
      odyssee: 'Le festin d’Ithaque',
      'neuf-mondes': 'La fête des neuf mondes',
    },
    commonFinal: 'Le grand final',
  },
  en: {
    title: 'Storybook Pinball',
    summary: 'A story to tell with two flippers, one ball, then several.',
    learning: 'Aim, wait for the right moment, follow a story to its end.',
    rules: [
      'Pull the launcher down, then let go.',
      'Touch the left half or the right half: the flipper on that side rises.',
      'The amber arrow shows the goal of the moment.',
      'Link different shots: ×2, ×3, up to ×5.',
      'A ball waits at the top of the ramp: go up and free it.',
      'With several balls, the treasure shines violet.',
      'A ball is lost only between the two flippers.',
      'Four steps, and the story is told: every ball plays, and all counts double.',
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
    status: { ready: 'Ball 2 of 3. Pull, then let go!', step: 'The seaman’s chest: 1 of 3', saved: 'The ball comes back!', lost: '2 balls left.', last: 'Last ball.' },
    won: 'The story is told!',
    ended: 'The last ball has gone, at the step “The stockade”.',
    loose: {
      'ile-au-tresor': 'All aboard, every ball!',
      'vingt-mille-lieues': 'The balls dive together!',
      'tour-du-monde': 'All the travellers set off!',
      odyssee: 'The whole crew at the oars!',
      'neuf-mondes': 'The balls run on the bridge!',
    },
    final: {
      'ile-au-tresor': 'Sharing the treasure',
      'vingt-mille-lieues': 'Back to the open air',
      'tour-du-monde': 'The day gained',
      odyssee: 'The feast of Ithaca',
      'neuf-mondes': 'Feast of the nine worlds',
    },
    commonFinal: 'The grand finale',
  },
};

/** For each table: title, source, then for each step of the data its name, its goal and what is said when it is done. */
export const STORIES = {
  'treasure-island': {
    fr: {
      title: 'L’Île au trésor', from: 'D’après Robert Louis Stevenson, 1883',
      steps: {
        chest: { name: 'Le coffre du marin', goal: 'Ouvrez les trois serrures du vieux coffre.', done: 'Une carte ! Elle montre une île et une croix rouge.' },
        ship: { name: 'Le départ', goal: 'Montez par la passerelle : le navire attend.', done: 'Terre ! Mais l’équipage prépare un mauvais coup.' },
        fort: { name: 'Le fortin', goal: 'Couchez les quatre pieux qui barrent la colline.', done: 'La voie est libre. Où est la croix ?' },
        cross: { name: 'La croix rouge', goal: ['Creusez sous la croix rouge.', 'Le trou est vide ! Cherchez dans la grotte.'] },
      },
      told: 'Ben Gunn avait mis le trésor à l’abri. Il est à vous !',
    },
    en: {
      title: 'Treasure Island', from: 'After Robert Louis Stevenson, 1883',
      steps: {
        chest: { name: 'The seaman’s chest', goal: 'Open the three locks of the old chest.', done: 'A map! It shows an island and a red cross.' },
        ship: { name: 'Setting sail', goal: 'Go up the gangplank: the ship is waiting.', done: 'Land! But the crew is up to no good.' },
        fort: { name: 'The stockade', goal: 'Lay down the four stakes that bar the hill.', done: 'The way is clear. Where is the cross?' },
        cross: { name: 'The red cross', goal: ['Dig under the red cross.', 'The hole is empty! Look in the cave.'] },
      },
      told: 'Ben Gunn had moved the treasure to safety. It is yours!',
    },
  },
  'twenty-thousand-leagues': {
    fr: {
      title: 'Vingt mille lieues sous les mers', from: 'D’après Jules Verne, 1870',
      steps: {
        monster: { name: 'Le monstre des mers', goal: ['Frappez ses écailles : est-ce un animal ?', 'C’est du fer ! Entrez par l’écoutille.'], done: 'Le Nautilus plonge. Regardez par la vitre !' },
        wonders: { name: 'Le jardin sous la mer', goal: 'Voyez le corail, l’Atlantide et la perle.', done: 'Une ombre passe devant la lanterne…' },
        squid: { name: 'Les bras du poulpe', goal: 'Repoussez les quatre bras.', done: 'Il lâche prise. Mais la mer se met à tourner.' },
        maelstrom: { name: 'Le Maelstrom', goal: 'Laissez-vous prendre par le tourbillon.' },
      },
      told: 'Revenu à l’air libre, vous seul pouvez tout raconter.',
    },
    en: {
      title: 'Twenty Thousand Leagues Under the Seas', from: 'After Jules Verne, 1870',
      steps: {
        monster: { name: 'The sea monster', goal: ['Knock on its scales: is it an animal?', 'It is iron! Go in through the hatch.'], done: 'The Nautilus dives. Look through the window!' },
        wonders: { name: 'The garden under the sea', goal: 'See the coral, Atlantis and the pearl.', done: 'A shadow passes in front of the lantern…' },
        squid: { name: 'The arms of the squid', goal: 'Push back the four arms.', done: 'It lets go. But the sea begins to turn.' },
        maelstrom: { name: 'The Maelstrom', goal: 'Let the whirlpool take you.' },
      },
      told: 'Back in the open air, only you can tell it all.',
    },
  },
  'eighty-days': {
    fr: {
      title: 'Le Tour du monde en 80 jours', from: 'D’après Jules Verne, 1873',
      steps: {
        wager: { name: 'Le pari', goal: 'Trois tampons sur le passeport, et en route !', done: 'Quatre-vingts jours, pas un de plus.' },
        india: { name: 'L’Inde', goal: 'Prenez le train, sonnez le gong, suivez l’éléphant.', done: 'La voie ferrée s’arrête là : voici la mer.' },
        ocean: { name: 'L’océan et la neige', goal: 'Embarquez sur le vapeur, puis prenez le traîneau.', done: 'Un jour de retard ? Recomptez bien…' },
        london: { name: 'Londres', goal: 'Vite, à la gare ! On vous attend au club.' },
      },
      told: 'En allant vers l’est, ils avaient gagné un jour.',
    },
    en: {
      title: 'Around the World in Eighty Days', from: 'After Jules Verne, 1873',
      steps: {
        wager: { name: 'The wager', goal: 'Three stamps on the passport, and off we go!', done: 'Eighty days, and not one more.' },
        india: { name: 'India', goal: 'Take the train, ring the gong, follow the elephant.', done: 'The railway stops here: this is the sea.' },
        ocean: { name: 'The ocean and the snow', goal: 'Board the steamer, then take the sledge.', done: 'One day late? Count again…' },
        london: { name: 'London', goal: 'Quick, to the station! They wait at the club.' },
      },
      told: 'By going east, they had gained a day.',
    },
  },
  odyssey: {
    fr: {
      title: 'L’Odyssée', from: 'D’après Homère',
      steps: {
        winds: { name: 'Le sac des vents', goal: 'Ouvrez le sac où dorment les vents.', done: 'Les vents sont lâchés ! Ils poussent la balle.' },
        cyclops: { name: 'La grotte du Cyclope', goal: 'Poussez le rocher, entrez, et sortez sous le bélier.', done: 'Libre ! Ne lui dites pas votre nom.' },
        strait: { name: 'Le détroit', goal: 'Montez à bord, puis passez entre les rochers.', done: 'Voici Ithaque. Personne ne vous reconnaît…' },
        axes: { name: 'Les douze haches', goal: 'Une flèche, à travers les douze haches.' },
      },
      told: 'Ulysse est chez lui, et son chien l’a reconnu.',
    },
    en: {
      title: 'The Odyssey', from: 'After Homer',
      steps: {
        winds: { name: 'The bag of winds', goal: 'Open the bag where the winds sleep.', done: 'The winds are loose! They push the ball.' },
        cyclops: { name: 'The Cyclops’ cave', goal: 'Push the rock, go in, and leave under the ram.', done: 'Free! Do not tell him your name.' },
        strait: { name: 'The strait', goal: 'Go aboard, then pass between the rocks.', done: 'Here is Ithaca. Nobody knows you…' },
        axes: { name: 'The twelve axes', goal: 'One arrow, through the twelve axes.' },
      },
      told: 'Odysseus is home, and his dog knew him.',
    },
  },
  'arabian-nights': {
    fr: {
      title: 'Les Mille et Une Nuits', from: 'D’après Antoine Galland, 1704',
      steps: {
        sesame: { name: 'Les trois signes', goal: ['D’abord la lune.', 'Puis l’étoile.', 'Enfin le soleil.'], done: 'Le rocher a frémi. Dites-lui le mot !' },
        cave: { name: 'Sésame, ouvre-toi', goal: 'Frappez le rocher, entrez, puis prenez la lampe.', done: 'Frottez la lampe : un tapis se déroule.' },
        carpet: {
          name: 'Le tapis volant',
          goal: ['Terrasse : lâchez les flippers jusqu’à la tour du milieu.', 'Terrasse : tenez le flipper gauche pour la tour de gauche.'],
          done: 'Quelle est cette grande coupole blanche ?',
        },
        roc: { name: 'L’œuf de l’oiseau Roc', goal: 'Frappez doucement l’œuf : on répond, dedans.' },
      },
      told: 'La suite ? À la mille et deuxième nuit.',
    },
    en: {
      title: 'The Thousand and One Nights', from: 'After Antoine Galland, 1704',
      steps: {
        sesame: { name: 'The three signs', goal: ['First the moon.', 'Then the star.', 'At last the sun.'], done: 'The rock has stirred. Say the word!' },
        cave: { name: 'Open, sesame', goal: 'Knock on the rock, go in, then take the lamp.', done: 'Rub the lamp: a carpet unrolls.' },
        carpet: {
          name: 'The flying carpet',
          goal: ['Terrace: hold neither flipper until the middle tower.', 'Terrace: keep holding the left flipper to the left tower.'],
          done: 'What is this great white dome?',
        },
        roc: { name: 'The egg of the Roc', goal: 'Knock gently on the egg: something answers.' },
      },
      told: 'The rest? On night one thousand and two.',
    },
  },
  tales: {
    fr: {
      title: 'Le Livre des contes', from: 'D’après Charles Perrault et les frères Grimm',
      steps: {
        pebbles: { name: 'Les cailloux blancs', goal: 'Suivez les cinq cailloux du Petit Poucet.', done: 'Le chemin mène à une maison. On tourne la page…' },
        wolf: { name: 'Chez la grand-mère', goal: 'Tirez la chevillette, puis chassez le loup du lit.', done: 'Il court encore. On tourne la page…' },
        ball: { name: 'Le bal', goal: 'Frappez la citrouille, puis montez au palais.', done: 'Minuit ! On tourne la page…' },
        band: { name: 'Les musiciens de Brême', goal: 'Réveillez l’âne, le chien, le chat et le coq.' },
      },
      told: 'Ils chantèrent si fort que le livre se referma.',
    },
    en: {
      title: 'The Book of Tales', from: 'After Charles Perrault and the Brothers Grimm',
      steps: {
        pebbles: { name: 'The white pebbles', goal: 'Follow the five pebbles of Little Thumb.', done: 'The path leads to a house. Turn the page…' },
        wolf: { name: 'At grandmother’s', goal: 'Lift the latch, then chase the wolf from the bed.', done: 'He is still running. Turn the page…' },
        ball: { name: 'The ball', goal: 'Strike the pumpkin, then go up to the palace.', done: 'Midnight! Turn the page…' },
        band: { name: 'The Bremen musicians', goal: 'Wake the donkey, the dog, the cat and the rooster.' },
      },
      told: 'They sang so loud that the book closed itself.',
    },
  },
  'norse-myths': {
    fr: {
      title: 'Les Neuf Mondes', from: 'D’après Snorri Sturluson, vers 1220',
      steps: {
        hammer: { name: 'Le marteau de Thor', goal: 'Le troisième flipper est un marteau : les runes !', done: 'Les runes brillent. L’arc-en-ciel se lève.' },
        rainbow: { name: 'Le pont arc-en-ciel', goal: 'Traversez le pont. Suivez aussi Sleipnir, à huit pattes.', done: 'La mer se soulève : quelque chose s’y retourne…' },
        serpent: { name: 'Le serpent du monde', goal: 'Repoussez ses anneaux dans la mer.', done: 'Il replonge. L’hiver vient, et un loup avec lui.' },
        ash: { name: 'Le puits sous le frêne', goal: 'Semez le loup. Buvez aussi au puits.' },
      },
      told: 'Qui boit au puits connaît les neuf mondes.',
    },
    en: {
      title: 'The Nine Worlds', from: 'After Snorri Sturluson, about 1220',
      steps: {
        hammer: { name: 'Thor’s hammer', goal: 'The third flipper is a hammer: strike the runes!', done: 'The runes glow. The rainbow rises.' },
        rainbow: { name: 'The rainbow bridge', goal: 'Cross the bridge. Follow eight-legged Sleipnir too.', done: 'The sea heaves: something turns over in it…' },
        serpent: { name: 'The world serpent', goal: 'Push its coils back into the sea.', done: 'It dives. Winter comes, and a wolf with it.' },
        ash: { name: 'The well under the ash', goal: 'Outrun the wolf. Drink at the well too.' },
      },
      told: 'Who drinks at the well knows the nine worlds.',
    },
  },
  'earth-to-moon': {
    fr: {
      title: 'De la Terre à la Lune', from: 'D’après Jules Verne, 1865 et 1870',
      steps: {
        club: { name: 'Les quatre fourneaux', goal: 'Coulez le canon : ouvrez les quatre fourneaux.', done: 'Le canon refroidit. Il est long comme une rue.' },
        gun: { name: 'Feu !', goal: ['Réglez la lunette sur la Lune.', 'Entrez dans le canon !'], done: 'Partis ! Tout devient léger.' },
        moon: { name: 'Autour de la Lune', goal: 'Touchez les trois cratères : là-haut, tout flotte.', done: 'La Terre vous rappelle.' },
        return: { name: 'Le retour', goal: 'Suivez la comète, puis la grande tour.' },
      },
      told: 'Tombés dans la mer, ils jouaient aux dominos.',
    },
    en: {
      title: 'From the Earth to the Moon', from: 'After Jules Verne, 1865 and 1870',
      steps: {
        club: { name: 'The four furnaces', goal: 'Cast the great gun: open the four furnaces.', done: 'The gun cools down. It is as long as a street.' },
        gun: { name: 'Fire!', goal: ['Point the telescope at the Moon.', 'Go into the gun!'], done: 'Off they go! Everything turns light.' },
        moon: { name: 'Around the Moon', goal: 'Touch the three craters: up there, all floats.', done: 'The Earth calls you back.' },
        return: { name: 'The return', goal: 'Follow the comet, then the great tower.' },
      },
      told: 'Fallen into the sea, they were playing dominoes.',
    },
  },
  alice: {
    fr: {
      title: 'Alice au pays des merveilles', from: 'D’après Lewis Carroll, 1865',
      steps: {
        burrow: { name: 'Le lapin pressé', goal: 'Suivez le lapin, puis tombez dans le terrier.', done: 'En bas, une porte bien trop petite.' },
        door: { name: 'La petite porte', goal: ['Buvez : vous rapetissez.', 'Passez la petite porte.', 'Mangez : vous grandissez.'], done: 'Vous voilà dans le jardin de la Reine.' },
        croquet: { name: 'Le croquet', goal: 'Passez sous les trois arceaux. Ils bougent un peu.', done: 'La Reine crie. Les cartes arrivent !' },
        cards: { name: 'Un jeu de cartes', goal: 'Vous êtes si grand : renversez les quatre cartes.' },
      },
      told: 'Ce n’étaient que des cartes, et un long rêve d’été.',
    },
    en: {
      title: 'Alice in Wonderland', from: 'After Lewis Carroll, 1865',
      steps: {
        burrow: { name: 'The hurried rabbit', goal: 'Follow the rabbit, then fall down its hole.', done: 'Below, a door that is much too small.' },
        door: { name: 'The little door', goal: ['Drink: you shrink.', 'Go through the little door.', 'Eat: you grow.'], done: 'Here you are, in the Queen’s garden.' },
        croquet: { name: 'Croquet', goal: 'Go under the three hoops. They move a little.', done: 'The Queen shouts. The cards are coming!' },
        cards: { name: 'A pack of cards', goal: 'You are so big now: knock the four cards over.' },
      },
      told: 'They were only cards, and one long summer dream.',
    },
  },
  'jungle-book': {
    fr: {
      title: 'Le Livre de la jungle', from: 'D’après Rudyard Kipling, 1894',
      steps: {
        council: { name: 'Le Rocher du Conseil', goal: 'Présentez-vous aux trois loups.', done: 'La meute vous adopte. Qui rit, là-haut ?' },
        monkeys: {
          name: 'La cité des singes',
          goal: ['Allez dans le puits des singes : ils vous lancent !', 'Montez sur Kaa : suivez sa tête, il vous ramène !'],
          done: 'Il vous faut la fleur rouge des hommes.',
        },
        flower: { name: 'La fleur rouge', goal: ['Prenez une braise dans le pot.', 'Allumez la première torche.', 'Allumez la deuxième.', 'Et la troisième.'], done: 'Deux yeux brillent. C’est Shere Khan.' },
        tiger: { name: 'Shere Khan', goal: 'Il craint le feu : faites-le reculer.' },
      },
      told: 'La jungle connaît votre nom, maintenant.',
    },
    en: {
      title: 'The Jungle Book', from: 'After Rudyard Kipling, 1894',
      steps: {
        council: { name: 'The Council Rock', goal: 'Show yourself to the three wolves.', done: 'The pack takes you in. Who laughs up there?' },
        monkeys: {
          name: 'The city of the monkeys',
          goal: ['Go into the monkeys’ well: they toss you!', 'Climb Kaa: follow his head, he brings you back!'],
          done: 'You need the red flower of men.',
        },
        flower: { name: 'The red flower', goal: ['Take an ember from the pot.', 'Light the first torch.', 'Light the second one.', 'And the third.'], done: 'Two eyes shine. It is Shere Khan.' },
        tiger: { name: 'Shere Khan', goal: 'He fears fire: make him step back.' },
      },
      told: 'The jungle knows your name now.',
    },
  },
  'hansel-and-gretel': {
    fr: {
      title: 'Hansel et Gretel', from: 'D’après Jacob et Wilhelm Grimm, 1857',
      steps: {
        wood: { name: 'Les miettes', goal: 'Vise le pain à gauche pour semer les miettes.', done: 'Les oiseaux ont mangé les miettes.' },
        bread: {
          name: 'Le toit à croquer',
          goal: ['Frappe la croûte du toit.', 'Entre dans la maison sous le toit.'],
          done: 'Hansel est enfermé. Gretel trouve le verrou.',
        },
        free: {
          name: 'Le verrou',
          goal: ['Frappe le verrou de la cage.', 'Vise le creux derrière les barreaux.'],
          done: 'Les enfants sont libres. Voilà un canard !',
        },
        stream: { name: 'La traversée', goal: 'Un enfant par le couloir gauche, un par la rampe droite.' },
      },
      told: 'Hansel et Gretel retrouvent leur père.',
    },
    en: {
      title: 'Hansel & Gretel', from: 'After Jacob and Wilhelm Grimm, 1857',
      steps: {
        wood: { name: 'The crumbs', goal: 'Hit the bread on the left to drop the crumbs.', done: 'The birds ate the crumbs.' },
        bread: {
          name: 'A tasty roof',
          goal: ['Hit the crust on the roof.', 'Shoot into the house under the roof.'],
          done: 'Hansel is locked in. Gretel finds the bolt.',
        },
        free: {
          name: 'The bolt',
          goal: ['Hit the bolt on the cage.', 'Aim into the hollow behind the bars.'],
          done: 'The children are free. Here comes a duck!',
        },
        stream: { name: 'The crossing', goal: 'Take the left lane and the right ramp, one child each.' },
      },
      told: 'Hansel and Gretel are back with their father.',
    },
  },
  'sleeping-beauty': {
    fr: {
      title: 'La Belle au bois dormant', from: 'D’après Jacob et Wilhelm Grimm, 1857',
      steps: {
        sleep: { name: 'Le fuseau', goal: 'Vise la clé de la tour et le fuseau.', done: 'Tout le château s’endort pour cent ans.' },
        flowers: { name: 'La haie en fleurs', goal: 'Monte entre les roses de chaque passage.', done: 'Les roses se referment derrière le prince.' },
        court: { name: 'La cour endormie', goal: 'Trouve le cheval, le chien et la colombe.', done: 'Même les mouches dorment encore.' },
        wake: { name: 'La tour', goal: ['Entre par le couloir de gauche.', 'Monte la rampe droite de la tour.'] },
      },
      told: 'La Belle ouvre les yeux. Le château s’éveille !',
    },
    en: {
      title: 'Sleeping Beauty', from: 'After Jacob and Wilhelm Grimm, 1857',
      steps: {
        sleep: { name: 'The spindle', goal: 'Hit the tower key and the spindle.', done: 'The whole castle sleeps for a hundred years.' },
        flowers: { name: 'A hedge in bloom', goal: 'Shoot up through both gaps in the roses.', done: 'The roses close behind the prince.' },
        court: { name: 'The sleeping court', goal: 'Find the horse, the dog and the dove.', done: 'Even the flies are still asleep.' },
        wake: { name: 'The tower', goal: ['Take the left lane.', 'Climb the tower on the right ramp.'] },
      },
      told: 'She opens her eyes. The castle wakes up!',
    },
  },
  theseus: {
    fr: {
      title: 'Thésée et le Minotaure', from: 'D’après Ovide, Métamorphoses, VIII, vers l’an 8',
      steps: {
        thread: { name: 'Le fil d’Ariane', goal: 'Vise la pelote et le couloir gauche.', done: 'Ariane confie le fil à Thésée.' },
        maze: { name: 'Vers le Minotaure', goal: ['Monte par le premier trait.', 'Passe le deuxième trait en montant.', 'Vise le dernier trait vers la gauche.'], done: 'Le Minotaure s’endort. Suis le fil !' },
        exit: { name: 'La sortie', goal: ['Monte par le premier nœud.', 'Franchis le deuxième nœud en montant.', 'Monte vers la droite au dernier nœud.'], done: 'Le fil mène au port.' },
        sail: { name: 'Le navire', goal: 'Abaisse les trois rames à gauche, gravis la rampe à droite.' },
      },
      told: 'Thésée quitte la Crète avec Ariane.',
    },
    en: {
      title: 'Theseus & the Minotaur', from: 'After Ovid, Metamorphoses VIII, about AD 8',
      steps: {
        thread: { name: 'Ariadne’s thread', goal: 'Hit the ball of thread and the left lane.', done: 'Ariadne gives Theseus the thread.' },
        maze: { name: 'Into the maze', goal: ['Shoot up through the first mark.', 'Cross the second mark on the way up.', 'Aim for the last mark to the left.'], done: 'The Minotaur falls asleep. Follow the thread!' },
        exit: { name: 'The way out', goal: ['Shoot up through the first knot.', 'Cross the second knot on the way up.', 'Aim up to the right for the last knot.'], done: 'The thread leads to the harbour.' },
        sail: { name: 'The ship', goal: 'Lower the oars on the left and climb the ramp on the right.' },
      },
      told: 'Theseus leaves Crete with Ariadne.',
    },
  },
  momotaro: {
    fr: {
      title: 'Momotarō', from: 'Conte japonais, Japanese Fairy Tale Series, nº 1, 1885',
      steps: {
        river: { name: 'La pêche', goal: 'Vise le bambou à gauche et la pêche.', done: 'Momotarō sort de la pêche !' },
        food: {
          name: 'Boulettes de millet',
          goal: ['Vise les kibi dango (millet) du chien.', 'Au milieu, vise les kibi dango (millet) du singe.', 'En haut, vise les kibi dango (millet) du faisan.'],
          done: 'Les amis vont chez les oni, les ogres de ce conte.',
        },
        island: { name: 'L’île des oni', goal: ['Monte par le couloir gauche.', 'Frappe la porte de l’île.'], done: 'Les oni cèdent le trésor.' },
        riches: { name: 'Le trésor', goal: ['Récupère le trésor dans le coffre.', 'Remonte par la rampe de droite.'] },
      },
      told: 'Momotarō rentre grâce à ses trois amis.',
    },
    en: {
      title: 'Momotarō', from: 'Japanese Fairy Tale Series, No. 1, 1885',
      steps: {
        river: { name: 'The peach', goal: 'Hit the bamboo on the left and the peach.', done: 'Momotarō pops out of the peach!' },
        food: {
          name: 'Millet dumplings',
          goal: ['Aim for the dog’s bowl of kibi dango (millet).', 'Aim for the monkey’s kibi dango (millet) in the middle.', 'Aim high for the pheasant’s kibi dango (millet).'],
          done: 'The friends go to the oni, the ogres of this tale.',
        },
        island: { name: 'The island of the oni', goal: ['Shoot up the left lane.', 'Strike the island gate.'], done: 'The oni give up the treasure.' },
        riches: { name: 'The treasure', goal: ['Collect the treasure in the chest.', 'Take the right ramp home.'] },
      },
      told: 'Thanks to his three friends, Momotarō is home.',
    },
  },
  'jack-et-le-haricot': {
    fr: {
      title: 'Jack et le haricot magique', from: 'D’après Joseph Jacobs, English Fairy Tales, 1890',
      steps: {
        beans: { name: 'Les haricots', goal: 'Frappe la cible de gauche et roule sur les graines.', done: 'Le haricot monte jusqu’aux nuages.' },
        gold: { name: 'La bourse', goal: ['Gravis la rampe verte.', 'Fais tomber la bille dans le creux doré.'], done: 'Jack rapporte la bourse d’or.' },
        hen: { name: 'La poule', goal: ['Remonte par la tige.', 'Frappe la plaque en forme d’œuf.'], done: 'La poule pond un œuf d’or.' },
        harp: { name: 'La harpe', goal: ['Grimpe une dernière fois.', 'Traverse les cordes en montant.'] },
      },
      told: 'Jack est rentré. La tige est coupée.',
    },
    en: {
      title: 'Jack and the Beanstalk', from: 'After Joseph Jacobs, English Fairy Tales, 1890',
      steps: {
        beans: { name: 'The beans', goal: 'Hit the left target and roll over the beans.', done: 'The beanstalk reaches the clouds.' },
        gold: { name: 'The purse', goal: ['Climb the green ramp.', 'Drop the ball into the golden hollow.'], done: 'Jack brings back the bag of gold.' },
        hen: { name: 'The hen', goal: ['Climb the stalk again.', 'Strike the egg-shaped plate.'], done: 'The hen lays a golden egg.' },
        harp: { name: 'The harp', goal: ['Make one last climb.', 'Shoot uphill through the strings.'] },
      },
      told: 'Jack is home. The stalk is cut.',
    },
  },
  'magicien-d-oz': {
    fr: {
      title: 'Les Souliers d’argent', from: 'D’après L. Frank Baum, 1900',
      steps: {
        storm: { name: 'Le cyclone', goal: 'Traverse le cœur des trois tourbillons.', done: 'La maison se pose au pays d’Oz.' },
        yellow: { name: 'Les briques jaunes', goal: ['Frappe les souliers d’argent à gauche.', 'Gravis la rampe jaune.'], done: 'Dorothy se met en route avec Toto.' },
        friends: { name: 'Les trois compagnons', goal: ['Vise l’épouvantail à droite.', 'Trouve le bûcheron au centre.', 'Rejoins le lion à gauche.'], done: 'Les amis arrivent à la cité d’Émeraude.' },
        kansas: { name: 'Le Kansas', goal: 'Vise le couloir droit et la maison.' },
      },
      told: 'Trois coups de talon et Dorothy rentre au Kansas !',
    },
    en: {
      title: 'The Silver Shoes', from: 'After L. Frank Baum, 1900',
      steps: {
        storm: { name: 'The cyclone', goal: 'Roll through the eye of each of the three swirls.', done: 'The house lands in Oz.' },
        yellow: { name: 'Yellow bricks', goal: ['Hit the silver shoes on the left.', 'Climb the yellow ramp.'], done: 'Dorothy sets off with Toto.' },
        friends: { name: 'Three companions', goal: ['Aim for the scarecrow on the right.', 'Find the tin woodman in the middle.', 'Join the lion on the left.'], done: 'The friends reach the Emerald City.' },
        kansas: { name: 'Kansas', goal: 'Aim for the right lane and the house.' },
      },
      told: 'Three clicks of the heels take Dorothy back to Kansas!',
    },
  },
};

export async function checkTexts() {
  const { load, TABLES } = await import('./check.mjs');
  const wrong = [];
  const most = (text, limit, where) => {
    if (typeof text !== 'string' || !text) wrong.push(`${where}: missing`);
    else if (text.length > limit) wrong.push(`${where}: ${text.length} characters, ${limit} at most: ${text}`);
  };
  for (const lang of ['fr', 'en']) {
    const c = COMMON[lang];
    c.tutorial.forEach((t, i) => [t.text, t.keys ?? 'none'].forEach((v) => most(v, 60, `${lang} tutorial ${i + 1}`)));
    for (const [key, v] of Object.entries(c.status)) most(v, 38, `${lang} status ${key}`);
    for (const name of TABLES) {
      const story = STORIES[name]?.[lang];
      const table = await load(name);
      if (!story) {
        wrong.push(`${lang} ${name}: missing`);
        continue;
      }
      most(story.title, 40, `${lang} ${name} title`);
      most(story.from, 60, `${lang} ${name} from`);
      most(story.told, 60, `${lang} ${name} told`);
      table.story.forEach((step, i) => {
        const t = story.steps[step.id];
        const where = `${lang} ${name} ${step.id}`;
        if (!t) return void wrong.push(`${where}: missing`);
        most(t.name, 26, `${where} name`);
        if (i < table.story.length - 1) most(t.done, 60, `${where} done`);
        const goals = Array.isArray(t.goal) ? t.goal : [t.goal];
        if (goals.length > 1 && (!step.inOrder || goals.length !== step.goals.length)) wrong.push(`${where}: ${goals.length} sentences for ${step.goals.length} goals`);
        goals.forEach((g) => most(g, 60, `${where} goal`));
      });
      for (const id of Object.keys(story.steps)) if (!table.story.some((s) => s.id === id)) wrong.push(`${lang} ${name}: no step ${id}`);
    }
  }
  return wrong;
}
if (process.argv[1]?.endsWith('texts.mjs')) console.log((await checkTexts()).join('\n') || 'every text is there and short enough');
