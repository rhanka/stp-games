/** Every text of the game, in two languages with the same keys. A status fits on one line at 360 px: 40 characters or so. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Power } from './rules';
import type { GiantKind, Level, Night, WaveName } from './waves';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { night: string; level: string; view: string };
  nights: Record<Night, string>;
  levels: Record<Level, string>;
  waves: Record<WaveName, string>;
  announce: (wave: number, count: number | null, name: string) => string;
  /** Short form, on the canvas. */
  wave: (wave: number, count: number | null) => string;
  lanterns: (left: number) => string;
  powers: Record<Power, string>;
  caught: Record<Power, string>;
  bouquet: string;
  notFull: (have: number, need: number) => string;
  full: string;
  near: string;
  golden: string;
  goldenHit: string;
  warnings: Record<'diver' | 'dancer', string>;
  lost: Record<'puff' | 'ship' | 'theft', string>;
  last: string;
  clear: string;
  giantOut: Record<GiantKind, string>;
  winning: string;
  losing: string;
  hints: Record<'move' | 'dodge' | 'full' | 'giant', Words>;
  won: (lanterns: number) => string;
  lostRound: (waves: number) => string;
  endless: (waves: number) => string;
  tutorial: Record<'move' | 'shoot' | 'dodge' | 'bouquet' | 'catch', readonly [text: string, keys: string]>;
}

export const fr: Texts = {
  title: 'La nuit des lampions',
  summary: 'Des lampions volants viennent chiper les lumières du port : renvoie-les chez eux en confettis !',
  learning: 'Coordonner le regard et le geste, lire une annonce et anticiper un déplacement.',
  rules: [
    ['Glisse le doigt : ta charrette roule et tire toute seule.', 'Tiens les flèches : ta charrette roule et tire toute seule.'],
    'Un vaisseau touché éclate en confettis, salue et rentre chez lui.',
    'Un vaisseau qui gonfle va souffler : change de couloir, ou un lampion de ta charrette s’éteint.',
    'Les paravents du quai arrêtent les souffles, mais ils s’effritent.',
    'Ombrelle : deux tirs. Hirondelle : elle tremble, puis plonge. Jumeaux : ils se séparent.',
    'Danseur : il se penche, puis change de colonne. Poussah : lent, mais très solide.',
    [
      'Tes bons tirs remplissent la jauge. Pleine, glisse vite vers le haut ou touche le bouton : grand bouquet !',
      'Tes bons tirs remplissent la jauge. Pleine, presse Espace : grand bouquet !',
    ],
    'Attrape les fusées qui tombent : éventail, ricochet ou pluie pendant dix secondes.',
    'Un géant n’a que quelques points faibles : vise ceux qui s’allument.',
  ],
  options: { night: 'Nuit', level: 'Niveau', view: 'Vue' },
  nights: { courte: 'Courte, 4 vagues', fete: 'Fête, 12 vagues', sansfin: 'Sans fin' },
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  waves: {
    scouts: 'les éclaireurs', parasols: 'les ombrelles', swallows: 'les hirondelles', carp: 'la Carpe géante',
    twins: 'les jumeaux', dancers: 'les danseurs', big: 'le poussah', carousel: 'le Grand Manège',
    storm: 'le coup de vent', ball: 'le grand bal', parade: 'la parade', moon: 'la Lune de papier', night: 'des lampions de partout',
  },
  announce: (wave, count, name) => `Vague ${wave}${count === null ? '' : ` sur ${count}`} : ${name}`,
  wave: (wave, count) => (count === null ? `Vague ${wave}` : `Vague ${wave}/${count}`),
  lanterns: (left) => (left > 1 ? `Il te reste ${left} lampions.` : 'Il te reste un lampion.'),
  powers: { fan: 'Éventail', bounce: 'Ricochet', rain: 'Pluie' },
  caught: { fan: 'Éventail : trois fusées à la fois !', bounce: 'Ricochet : la fusée rebondit !', rain: 'Pluie : des étincelles retombent !' },
  bouquet: 'Le grand bouquet !',
  notFull: (have, need) => `Bouquet pas encore prêt : ${have} sur ${need}.`,
  full: 'Jauge pleine : le bouquet est prêt !',
  near: 'Attention, ils approchent du quai !',
  golden: 'Un vaisseau d’or traverse le ciel !',
  goldenHit: 'Le vaisseau d’or ! Quelle pluie d’or !',
  warnings: { diver: 'Une hirondelle va plonger !', dancer: 'Un danseur change de colonne !' },
  lost: { puff: 'Pfff ! Un lampion s’éteint.', ship: 'Froutch ! Un lampion s’envole.', theft: 'Ils décrochent un lampion !' },
  last: 'Dernier lampion : prends garde !',
  clear: 'Ciel dégagé ! La fête continue…',
  giantOut: {
    carp: 'La Carpe éclate en confettis !', carousel: 'Le Manège salue et s’envole !', moon: 'La Lune éclate de rire !',
  },
  winning: 'Le port est tout illuminé !',
  losing: 'Tous les lampions sont partis…',
  hints: {
    move: ['Glisse le doigt pour rouler.', 'Tiens une flèche pour rouler.'],
    dodge: 'Il gonfle ? Change de couloir.',
    full: ['Glisse vite vers le haut : grand bouquet !', 'Presse Espace : grand bouquet !'],
    giant: 'Vise les points qui s’allument.',
  },
  won: (left) => `La fête est sauvée, avec ${left} lampion${left > 1 ? 's' : ''} ! Les visiteurs saluent.`,
  lostRound: (waves) => `Les visiteurs repartent avec tes lampions. ${waves === 0 ? 'La nuit commençait à peine.' : `Tu as tenu ${waves} vague${waves > 1 ? 's' : ''}.`}`,
  endless: (waves) => `Quelle nuit ! Tu as renvoyé ${waves} vague${waves > 1 ? 's' : ''}.`,
  tutorial: {
    move: ['Touche le rond : la charrette roule jusque-là.', 'Avec les flèches, roule jusqu’au rond.'],
    shoot: ['Place-toi sous le vaisseau : la fusée part seule.', 'Flèches : place-toi sous le vaisseau.'],
    dodge: ['Il gonfle, il va souffler : va sur le rond.', 'Il gonfle, il va souffler : roule plus loin.'],
    bouquet: ['Jauge pleine : touche le bouton du grand bouquet.', 'Jauge pleine : presse Espace pour le bouquet.'],
    catch: ['Attrape la fusée qui tombe : tes tirs changent.', 'Flèches : va sous la fusée qui tombe.'],
  },
};

export const en: Texts = {
  title: 'Lantern Night',
  summary: 'Flying lanterns come to pinch the lights of the harbour: send them home in confetti!',
  learning: 'Coordinate eye and hand, read a warning and plan a move ahead.',
  rules: [
    ['Slide your finger: your cart rolls, and shoots by itself.', 'Hold the arrows: your cart rolls, and shoots by itself.'],
    'A ship that is hit bursts into confetti, bows and flies home.',
    'A ship that swells is about to blow: change lane, or one lantern of your cart goes out.',
    'The screens on the quay stop the wind, but they crumble.',
    'Parasol: two shots. Swallow: it shakes, then dives. Twins: they split in two.',
    'Dancer: it leans, then changes column. Roly-poly: slow, but very sturdy.',
    ['Good shots fill the gauge. Once full, flick up or touch the button: grand firework!', 'Good shots fill the gauge. Once full, press Space: grand firework!'],
    'Catch the rockets that fall: fan, bounce or rain for ten seconds.',
    'A giant has only a few weak points: aim at those that light up.',
  ],
  options: { night: 'Night', level: 'Level', view: 'View' },
  nights: { courte: 'Short, 4 waves', fete: 'Festival, 12 waves', sansfin: 'Endless' },
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  waves: {
    scouts: 'the scouts', parasols: 'the parasols', swallows: 'the swallows', carp: 'the giant Carp',
    twins: 'the twins', dancers: 'the dancers', big: 'the roly-poly', carousel: 'the Great Carousel',
    storm: 'the gust', ball: 'the grand ball', parade: 'the parade', moon: 'the Paper Moon', night: 'lanterns everywhere',
  },
  announce: (wave, count, name) => `Wave ${wave}${count === null ? '' : ` of ${count}`}: ${name}`,
  wave: (wave, count) => (count === null ? `Wave ${wave}` : `Wave ${wave}/${count}`),
  lanterns: (left) => (left > 1 ? `You have ${left} lanterns left.` : 'You have one lantern left.'),
  powers: { fan: 'Fan', bounce: 'Bounce', rain: 'Rain' },
  caught: { fan: 'Fan: three rockets at once!', bounce: 'Bounce: the rocket hops on!', rain: 'Rain: sparks fall back down!' },
  bouquet: 'The grand firework!',
  notFull: (have, need) => `Firework not ready yet: ${have} of ${need}.`,
  full: 'Gauge full: the firework is ready!',
  near: 'Watch out, they are near the quay!',
  golden: 'A golden ship crosses the sky!',
  goldenHit: 'The golden ship! What a golden rain!',
  warnings: { diver: 'A swallow is about to dive!', dancer: 'A dancer changes column!' },
  lost: { puff: 'Pfff! A lantern goes out.', ship: 'Whoosh! A lantern flies off.', theft: 'They unhook a lantern!' },
  last: 'Last lantern: take care!',
  clear: 'The sky is clear! On with the party…',
  giantOut: {
    carp: 'The Carp bursts into confetti!', carousel: 'The Carousel bows and flies off!', moon: 'The Moon bursts out laughing!',
  },
  winning: 'The whole harbour is alight!',
  losing: 'Every lantern is gone…',
  hints: {
    move: ['Slide your finger to roll.', 'Hold an arrow to roll.'],
    dodge: 'It swells? Change lane.',
    full: ['Flick up: grand firework!', 'Press Space: grand firework!'],
    giant: 'Aim at the points that light up.',
  },
  won: (left) => `The party is saved, with ${left} lantern${left > 1 ? 's' : ''}! The visitors bow.`,
  lostRound: (waves) => `The visitors leave with your lanterns. ${waves === 0 ? 'The night had only just begun.' : `You held for ${waves} wave${waves > 1 ? 's' : ''}.`}`,
  endless: (waves) => `What a night! You sent ${waves} wave${waves > 1 ? 's' : ''} home.`,
  tutorial: {
    move: ['Touch the ring: the cart rolls over there.', 'With the arrows, roll to the ring.'],
    shoot: ['Stand under the ship: the rocket leaves by itself.', 'Arrows: stand under the ship.'],
    dodge: ['It swells, it is going to blow: go to the ring.', 'It swells, it is going to blow: roll away.'],
    bouquet: ['Gauge full: touch the button of the grand firework.', 'Gauge full: press Space for the firework.'],
    catch: ['Catch the falling rocket: your shots change.', 'Arrows: go under the falling rocket.'],
  },
};

export const texts = spoken({ fr, en });
