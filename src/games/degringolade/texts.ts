/** Every text of the game. A status fits on one line at 360 px: 38 characters at most. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { GadgetId, KartId, Level, PilotId } from './state';

export interface Texts {
  title: string;
  /** Whom the map comes from: a duty of its licence. */
  credit: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { circuit: string; level: string; laps: string; pilot: string; kart: string; side: string; drive: string; help: string };
  drives: Record<'pouce' | 'boutons' | 'expert', string>;
  /** What each one asks for. */
  ways: Record<'pouce' | 'boutons' | 'expert', string>;
  helps: Record<'oui' | 'non', string>;
  /** Where the help is, and where it is not. */
  where: Record<'oui' | 'non', string>;
  alone: Record<'fou', string>;
  sides: Record<'droite' | 'gauche', string>;
  circuits: Record<'paris' | 'plage' | 'jungle' | 'paris1900' | 'cartoon' | 'today', string>;
  levels: Record<Level, string>;
  laps: Record<1 | 3, string>;
  pilots: Record<PilotId, string>;
  /** What the power of each driver does, once its slides have filled it. */
  powers: Record<PilotId, string>;
  /** To who has just been hit, by a gadget or by the power of another driver. */
  struck: Record<'other' | 'bison' | 'moka' | 'remi' | 'croc', string>;
  saved: string;
  splash: string;
  karts: Record<KartId, string>;
  gadgets: Record<GadgetId, string>;
  ready: string;
  go: string;
  last: string;
  turn: string;
  state(lap: number, laps: number): string;
  rank(rank: number): string;
  /** What stands beside the large number of the place. */
  ordinal(rank: number): string;
  hints: { start: Words; steer: Words; slide: Words; release: Words; gadget: Words; trick: Words; power: Words; fork: Words };
  tutorial: { steer: Words; slide: Words; release: Words; gadget: Words };
  /** On the podium. */
  record(helped: boolean): string;
  best(time: string, helped: boolean): string;
  before(time: string): string;
  /** When the device lets nothing be written. */
  unkept: string;
  rival(name: string): string;
  /** At the end: whether the player came before the rival. */
  duel(name: string, won: boolean): string;
  slide: string;
  seconds(time: number): string;
  outcome(rank: string, time: string, passed: number): string;
}

const clock = (time: number, comma: string) => `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, '0').replace('.', comma)}`;

const fr: Texts = {
  title: 'Gomme brûlée',
  credit: 'Source : IGN, BD TOPO®, 15 septembre 2026, Licence Ouverte 2.0. Données modifiées, parcours adapté.',
  summary: 'Des bolides dans Paris la nuit, aujourd’hui, en 1900 ou en dessin animé, au bord de la mer ou dans la jungle : glisse, lâche au bon moment et passe devant.',
  learning: 'On apprend à regarder loin devant, à choisir sa ligne et à sentir le bon moment.',
  rules: [
    'Ton bolide accélère tout seul. Pose le pouce et tire du côté où tu veux aller. Un geste vif et court tourne un peu.',
    ['Dans un virage, tiens Glisse avec l’autre pouce, puis lâche : tu es lancé. D’un seul pouce : tape deux fois et garde-le posé, puis lève-le. Toucher Glisse un instant fait une petite glissade.', 'Au clavier : les flèches tournent, Espace tenu fait glisser. Lâche Espace : tu es lancé.'],
    'Plus la glissade est longue, plus elle lance : les étincelles passent du bleu au vert, puis au rose.',
    ['Les cubes donnent un gadget : touche son bouton, ou pousse vite ton pouce vers le haut sans le lever.', 'Les cubes donnent un gadget : la touche X le lance.'],
    'En l’air, demande une glissade : une figure réussie te relance à l’arrivée.',
    'Les chevrons rouges au sol te lancent, et les écrous augmentent ta vitesse.',
    'À la plage et dans la jungle, le tremplin saute par-dessus l’eau si tu vas vite. À sa gauche, les planches passent toujours.',
    'Chaque glissade remplit le pouvoir de ton pilote. Quand il est prêt, son bouton s’allume.',
    'Un parapluie ouvert arrête un coup, même celui d’un pouvoir. Les autres t’attendent un peu, et la chance aide les derniers.',
    'Celui qui part juste devant toi est ton rival. De temps en temps, il te ferme la porte une seconde : passe de l’autre côté.',
    'Ton meilleur temps est gardé, avec aide et sans aide à part : la prochaine fois, tu cours contre ton fantôme.',
    'Au départ, pose le pouce juste avant le feu vert pour partir plus vite. La course fait trois tours, ou un seul.',
  ],
  options: { circuit: 'Circuit', level: 'Vitesse', laps: 'Course', pilot: 'Pilote', kart: 'Bolide', side: 'Boutons', drive: 'Conduite', help: 'Aide' },
  drives: { pouce: 'Pouce', boutons: 'Deux boutons', expert: 'Expert' },
  ways: { pouce: 'Un pouce tourne, l’autre tient Glisse.', boutons: 'Deux boutons sous un pouce, Glisse sous l’autre.', expert: 'Un seul pouce fait tout : tire loin pour glisser, reviens au milieu pour lâcher.' },
  helps: { oui: 'Avec aide', non: 'Sans aide' },
  where: { oui: 'Elle adoucit tes écarts près du bord, à Rapide et à Très rapide. Folle n’a pas d’aide.', non: 'Tes temps sans aide sont gardés à part.' },
  alone: { fou: 'Sans aide : tu tiens la route tout seul.' },
  sides: { droite: 'À droite', gauche: 'À gauche' },
  circuits: { paris: 'Paris', plage: 'La plage', jungle: 'La jungle', paris1900: 'Paris 1900', cartoon: 'Paris en dessin animé', today: 'Paris aujourd’hui' },
  levels: { nuit: 'Rapide', normal: 'Très rapide', fou: 'Folle' },
  laps: { 1: 'Un tour', 3: 'Trois tours' },
  pilots: { nox: 'Nox', vesper: 'Vesper', bison: 'Bison', moka: 'Moka', suie: 'Suie', remi: 'Rémi', croc: 'Croc' },
  powers: {
    nox: 'Fantôme : quatre secondes où rien ne te touche.',
    vesper: 'Étincelles : six secondes où tes glissades chargent deux fois plus vite.',
    bison: 'Bélier : cinq secondes à bousculer tous ceux que tu touches.',
    moka: 'Filou : tu prends le gadget de celui qui est devant.',
    suie: 'Envol : tu passes par-dessus tout le monde.',
    remi: 'Grosse basse : tous ceux qui sont près de toi dérapent.',
    croc: 'Morsure : tu bondis et tu ralentis celui qui est devant.',
  },
  struck: { other: 'Touché !', bison: 'Bousculé !', moka: 'Gadget volé !', remi: 'Ça dérape !', croc: 'Mordu !' },
  saved: 'Paré !',
  splash: 'Plouf !',
  karts: { lame: 'Lame', frelon: 'Frelon', bulldog: 'Bulldog', comete: 'Comète' },
  gadgets: { pneu: 'Pneu', matelas: 'Matelas', mousse: 'Mousse', parapluie: 'Parapluie', gant: 'Gant', canette: 'Canette', piano: 'Piano' },
  ready: 'Prépare-toi…',
  go: 'Fonce !',
  last: 'Dernier tour !',
  turn: 'Demi-tour !',
  state: (lap, laps) => `Tour ${lap} sur ${laps}`,
  rank: (rank) => (rank === 1 ? '1er' : `${rank}e`),
  ordinal: (rank) => (rank === 1 ? 'er' : 'e'),
  hints: {
    start: ['Pose le pouce juste avant le feu vert.', 'Appuie sur une flèche juste avant le feu vert.'],
    steer: ['Tire du côté où tu veux aller.', 'Les flèches gauche et droite tournent.'],
    slide: ['Dans un virage, tiens le bouton Glisse.', 'Dans un virage, tiens Espace : ça glisse.'],
    release: ['Lâche Glisse : tu es lancé !', 'Lâche Espace : tu es lancé !'],
    gadget: ['Touche le gadget, ou pousse ton pouce vers le haut.', 'La touche X lance le gadget.'],
    trick: ['En l’air, touche Glisse : une figure !', 'En l’air, appuie sur Espace : une figure !'],
    fork: 'À gauche, les planches. À droite, le saut : fonce !',
    power: ['Pouvoir prêt : touche-le, ou pousse ton pouce vers le haut.', 'Ton pouvoir est prêt : touche X.'],
  },
  tutorial: {
    steer: ['Pose le pouce et tire à gauche ou à droite.', 'Tourne avec les flèches gauche et droite.'],
    slide: ['Dans un virage, tiens le bouton Glisse.', 'Dans un virage, tiens Espace avec une flèche : ça glisse.'],
    release: ['Tiens Glisse, puis lâche : tu es lancé !', 'Glisse, puis lâche Espace : tu es lancé !'],
    gadget: ['Tu as un gadget : touche son bouton.', 'Tu as un gadget : lance-le avec la touche X.'],
  },
  record: (helped) => `Record ${helped ? 'avec' : 'sans'} aide !`,
  best: (time, helped) => `Record ${helped ? 'avec' : 'sans'} aide : ${time}`,
  before: (time) => `Ancienne course : ${time}`,
  unkept: 'Ce temps ne peut pas être gardé ici.',
  rival: (name) => `${name} te défie !`,
  duel: (name, won) => `${name}, ton rival, est ${won ? 'derrière' : 'devant'} toi.`,
  slide: 'Glisse',
  seconds: (time) => clock(time, ','),
  outcome: (rank, time, passed) => `Tu finis ${rank} en ${time}.${passed > 1 ? ` ${passed} dépassements.` : ''}`,
};

const en: Texts = {
  title: 'Burnt Rubber',
  credit: 'Source: IGN, BD TOPO®, 15 September 2026, Open Licence 2.0. Data changed, route adapted.',
  summary: 'Racers through Paris at night, today, in 1900 or as a cartoon, along the sea or through the jungle: slide, let go at the right moment and get ahead.',
  learning: 'You learn to look far ahead, to choose your line and to feel the right moment.',
  rules: [
    'Your racer speeds up by itself. Put your thumb down and pull to the side you want to go. A quick short swipe turns a little.',
    ['In a bend, hold Slide with the other thumb, then let go: off you go. With one thumb: tap twice and keep it down, then lift it. A short touch on Slide gives a small slide.', 'On a keyboard: the arrows steer, hold Space to slide. Let go of Space: off you go.'],
    'The longer the slide, the stronger the boost: the sparks turn from blue to green, then to pink.',
    ['The cubes hold a gadget: touch its button, or push your thumb up quickly without lifting it.', 'The cubes hold a gadget: the X key uses it.'],
    'In the air, ask for a slide: a good trick gives you a boost when you land.',
    'The red chevrons on the ground give a boost, and the nuts raise your speed.',
    'At the beach and in the jungle, the ramp jumps over the water if you are fast. On its left, the planks always get you across.',
    'Each slide fills the power of your driver. When it is ready, its button lights up.',
    'An open umbrella stops one blow, even from a power. The others wait for you a little, and luck helps the last ones.',
    'The one who starts just before you is your rival. Now and then they close the door for a second: pass on the other side.',
    'Your best time is kept, with help and without it apart: next time, you race against your ghost.',
    'At the start, put your thumb down just before the green light to leave faster. A race has three laps, or one.',
  ],
  options: { circuit: 'Track', level: 'Speed', laps: 'Race', pilot: 'Driver', kart: 'Racer', side: 'Buttons', drive: 'Driving', help: 'Help' },
  drives: { pouce: 'Thumb', boutons: 'Two buttons', expert: 'Expert' },
  ways: { pouce: 'One thumb steers, the other one holds Slide.', boutons: 'Two buttons under one thumb, Slide under the other.', expert: 'One thumb does it all: pull far to slide, come back to the middle to let go.' },
  helps: { oui: 'With help', non: 'No help' },
  where: { oui: 'It softens your swerves near the edge, on Fast and Very fast. Crazy has no help.', non: 'Your times without help are kept apart.' },
  alone: { fou: 'No help here: you hold the road by yourself.' },
  sides: { droite: 'On the right', gauche: 'On the left' },
  circuits: { paris: 'Paris', plage: 'The beach', jungle: 'The jungle', paris1900: 'Paris 1900', cartoon: 'Cartoon Paris', today: 'Paris today' },
  levels: { nuit: 'Fast', normal: 'Very fast', fou: 'Crazy' },
  laps: { 1: 'One lap', 3: 'Three laps' },
  pilots: { nox: 'Nox', vesper: 'Vesper', bison: 'Bison', moka: 'Moka', suie: 'Suie', remi: 'Remy', croc: 'Croc' },
  powers: {
    nox: 'Ghost: four seconds when nothing can touch you.',
    vesper: 'Sparks: six seconds when your slides charge twice as fast.',
    bison: 'Ram: five seconds to knock away everyone you touch.',
    moka: 'Rascal: you take the gadget of the one ahead.',
    suie: 'Flight: you go over everybody.',
    remi: 'Big bass: everyone near you skids.',
    croc: 'Bite: you leap, and you slow down the one ahead.',
  },
  struck: { other: 'Hit!', bison: 'Knocked away!', moka: 'Gadget stolen!', remi: 'You skid!', croc: 'Bitten!' },
  saved: 'Blocked!',
  splash: 'Splash!',
  karts: { lame: 'Blade', frelon: 'Hornet', bulldog: 'Bulldog', comete: 'Comet' },
  gadgets: { pneu: 'Tyre', matelas: 'Mattress', mousse: 'Foam', parapluie: 'Umbrella', gant: 'Glove', canette: 'Can', piano: 'Piano' },
  ready: 'Get ready…',
  go: 'Go!',
  last: 'Last lap!',
  turn: 'Turn around!',
  state: (lap, laps) => `Lap ${lap} of ${laps}`,
  rank: (rank) => `${rank}${['st', 'nd', 'rd'][rank - 1] ?? 'th'}`,
  ordinal: (rank) => ['st', 'nd', 'rd'][rank - 1] ?? 'th',
  hints: {
    start: ['Put your thumb down just before the green light.', 'Press an arrow just before the green light.'],
    steer: ['Pull to the side you want to go.', 'The left and right arrows steer.'],
    slide: ['In a bend, hold the Slide button.', 'In a bend, hold Space: you slide.'],
    release: ['Let go of Slide: off you go!', 'Let go of Space: off you go!'],
    gadget: ['Touch the gadget, or push your thumb up.', 'The X key uses the gadget.'],
    trick: ['In the air, touch Slide: a trick!', 'In the air, press Space: a trick!'],
    fork: 'On the left, the planks. On the right, the jump: go fast!',
    power: ['Power ready: touch it, or push your thumb up.', 'Your power is ready: press X.'],
  },
  tutorial: {
    steer: ['Put your thumb down and pull left or right.', 'Steer with the left and right arrows.'],
    slide: ['In a bend, hold the Slide button.', 'In a bend, hold Space with an arrow: you slide.'],
    release: ['Hold Slide, then let go: off you go!', 'Slide, then let go of Space: off you go!'],
    gadget: ['You have a gadget: touch its button.', 'You have a gadget: use it with the X key.'],
  },
  record: (helped) => `Record with${helped ? '' : 'out'} help!`,
  best: (time, helped) => `Best with${helped ? '' : 'out'} help: ${time}`,
  before: (time) => `Race before: ${time}`,
  unkept: 'This time cannot be kept here.',
  rival: (name) => `${name} dares you!`,
  duel: (name, won) => `${name}, your rival, is ${won ? 'behind' : 'ahead of'} you.`,
  slide: 'Slide',
  seconds: (time) => clock(time, '.'),
  outcome: (rank, time, passed) => `You finish ${rank} in ${time}.${passed > 1 ? ` ${passed} overtakes.` : ''}`,
};

export const texts = spoken({ fr, en });
export { en, fr };
