/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { RiderId } from './riders';

type Said = readonly [touch: string, keys: string];
const clock = (seconds: number, point: string) => {
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-6);
  return `${Math.floor(tenths / 600)}′ ${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}${point}${tenths % 10}″`;
};

export const fr = {
  title: 'Par les cornes',
  summary: 'Dès 11 ans, dévale la montagne à ski ou en surf, à cinq, avec des sauts et des figures.',
  learning: 'Lire la pente de loin, lâcher au bon moment et choisir entre la figure sûre et la figure folle.',
  rules: [
    ['Garde le pouce posé : tu te baisses et tu files. Glisse pour tourner.', 'Tiens Espace : tu te baisses et tu files. Les flèches tournent.'],
    ['Lâche en haut d’une bosse ou d’un mur : tes jambes poussent et tu voles.', 'Lâche Espace en haut d’une bosse ou d’un mur : tu voles.'],
    ['En l’air, glisse sur un côté pour une vrille, vers le haut ou le bas pour un salto.', 'En l’air, appuie sur une flèche : vrille ou salto.'],
    ['En l’air, garde le pouce immobile : tu tiens ta planche.', 'En l’air, appuie sur Espace : tu tiens ta planche.'],
    'Chaque figure posée remplit tes cornes et te donne de la vitesse.',
    ['Sur la neige, un coup sec vers le haut : un tiers de tes cornes te fait bondir. En l’air, le même geste est un salto.', 'Sur la neige, flèche du haut : un tiers de tes cornes te fait bondir. En l’air, c’est un salto.'],
    ['Cornes pleines : un coup bien plus long. Ou tiens ta planche plus longtemps en l’air : la grande figure de ton personnage.', 'Cornes pleines : un coup bien plus long. Ou garde Espace en l’air : la grande figure de ton personnage.'],
  ] as (string | Said)[],
  rider: 'Qui descend ?',
  course: 'Quelle piste ?',
  courses: { 'corne-bleue': 'Corne bleue' },
  selection: 'Choisis ton personnage',
  back: 'Retour au jeu',
  play: 'Jouer',
  changeRider: 'Changer de personnage',
  carousel: { carousel: 'carrousel', item: 'choix', previous: 'Précédent', next: 'Suivant', position: (i: number, total: number) => `${i} sur ${total}` },
  riders: { sacha: 'Sacha', tonnerre: 'Tonnerre', plume: 'Plume', banquise: 'Banquise', tuba: 'Tuba' } as Record<RiderId, string>,
  riderLines: {
    sacha: 'Tourne vite et enchaîne les figures.', tonnerre: 'File droit sur ses skis.', plume: 'Légère en l’air, vive dans les virages.',
    banquise: 'Solide quand ça se bouscule.', tuba: 'Fait des figures à toute vitesse.',
  } as Record<RiderId, string>,
  signatures: {
    sacha: 'Le Grand Nœud', tonnerre: 'L’Express de 8 h 02', plume: 'Le Vol plané', banquise: 'Le Pavé dans la neige', tuba: 'La Fanfare',
  } as Record<RiderId, string>,
  level: 'Niveau',
  levels: { tranquille: 'Tranquille', vif: 'Vif', feroce: 'Féroce' },
  spin: (degrees: string) => `${degrees}°`,
  flips: (count: number, front: boolean) => `${['Salto', 'Double salto', 'Triple salto'][count - 1] ?? `${count} saltos`} ${front ? 'avant' : 'arrière'}`,
  grab: 'Grab',
  places: ['1er', '2e', '3e', '4e', '5e'],
  clock: (seconds: number) => clock(seconds, ','),
  unit: 'km/h',
  ready: 'Prépare-toi.',
  ridersMissing: 'Les personnages ne sont pas arrivés.',
  go: 'C’est parti !',
  fall: 'Ouille !',
  rescue: 'On te ramène sur la piste',
  blast: 'Coup de corne !',
  horns: 'Grandes cornes !',
  revenge: 'À toi !',
  shoulder: 'Coup d’épaule !',
  loop: 'Le tour du tunnel !',
  first: 'Première place !',
  riding: 'en route',
  atFinish: (place: string) => `${place} à l’arrivée`,
  youAre: (place: string) => `Tu es ${place}.`,
  record: 'Ton meilleur temps !',
  best: (time: string) => `Meilleur temps : ${time}`,
  result: (place: string, time: string) => `${place} sur 5, en ${time}.`,
  flight: (seconds: string) => `Ton plus long vol : ${seconds} s.`,
  number: (value: number) => value.toFixed(1).replace('.', ','),
  kept: (time: string) => `Ton meilleur temps sur la Corne bleue : ${time}.`,
  tips: {
    hold: ['Garde le pouce posé : tu files', 'Tiens Espace : tu files'],
    turn: ['Glisse pour tourner', 'Les flèches pour tourner'],
    lip: ['Lâche au bord !', 'Lâche Espace au bord !'],
    figure: ['Glisse : une figure !', 'Une flèche : une figure !'],
    blast: ['Sur la neige, un coup vers le haut !', 'Sur la neige, flèche du haut !'],
    fork: ['Tout droit le U, à gauche le tunnel', 'Tout droit le U, à gauche le tunnel'],
    wall: ['Monte au mur, lâche en haut', 'Monte au mur, lâche Espace en haut'],
    bumps: ['Lâche sur chaque bosse', 'Lâche Espace sur chaque bosse'],
  } as Record<Tip, Said>,
  lessons: [
    { text: 'Garde le pouce posé et glisse pour tourner.', keys: 'Tiens Espace, et tourne avec les flèches.' },
    { text: 'Lâche en haut d’une bosse : tu sautes.', keys: 'Lâche Espace en haut d’une bosse : tu sautes.' },
    { text: 'En l’air, glisse sur un côté : une figure !', keys: 'En l’air, appuie sur une flèche : une figure !' },
    { text: 'Sur la neige, un coup sec vers le haut : coup de corne !', keys: 'Sur la neige, flèche du haut : coup de corne !' },
    { text: 'Glisse vers le mur, et lâche tout en haut.', keys: 'Flèche vers le mur, et lâche Espace tout en haut.' },
  ],
};
export type Tip = 'hold' | 'turn' | 'lip' | 'figure' | 'blast' | 'fork' | 'wall' | 'bumps';

export const en: typeof fr = {
  title: 'By the Horns',
  summary: 'For ages 11 and up. Race down the mountain on skis or a board with four rivals, jumps and tricks.',
  learning: 'Read the slope from afar, let go at the right moment, and choose between the safe trick and the mad one.',
  rules: [
    ['Keep your thumb down: you get low and go fast. Slide to turn.', 'Hold Space: you get low and go fast. The arrow keys turn.'],
    ['Let go at the top of a bump or a wall: your legs push and you fly.', 'Let go of Space at the top of a bump or a wall: you fly.'],
    ['In the air, slide sideways to spin, up or down to flip.', 'In the air, press an arrow key to spin or flip.'],
    ['In the air, keep your thumb still to grab your board.', 'In the air, press Space to grab your board.'],
    'Each trick you land fills your horns and gives you speed.',
    ['On the snow, flick up: a third of your horns throws you forward. In the air, the same move is a flip.', 'On the snow, press the up arrow: a third of your horns throws you forward. In the air, it is a flip.'],
    ['With full horns, the blast is much longer. Or hold your board longer in the air: your rider’s own big trick.', 'With full horns, the blast is much longer. Or hold Space in the air: your rider’s own big trick.'],
  ],
  rider: 'Who rides?',
  course: 'Which slope?',
  courses: { 'corne-bleue': 'Blue Horn' },
  selection: 'Choose your rider',
  back: 'Back to the game',
  play: 'Play',
  changeRider: 'Change rider',
  carousel: { carousel: 'carousel', item: 'choice', previous: 'Previous', next: 'Next', position: (i, total) => `${i} of ${total}` },
  riders: { sacha: 'Sacha', tonnerre: 'Thunder', plume: 'Quill', banquise: 'Floe', tuba: 'Tuba' },
  riderLines: {
    sacha: 'Turns quickly and links tricks.', tonnerre: 'Speeds straight down on skis.', plume: 'Light in the air and quick to turn.',
    banquise: 'Stays steady when riders bump.', tuba: 'Pulls off tricks at top speed.',
  },
  signatures: { sacha: 'The Great Knot', tonnerre: 'The 8:02 Express', plume: 'The Long Glide', banquise: 'The Snow Slab', tuba: 'The Big Parade' },
  level: 'Level',
  levels: { tranquille: 'Easy-going', vif: 'Lively', feroce: 'Fierce' },
  spin: (degrees) => `${degrees}°`,
  flips: (count, front) => `${['', 'Double ', 'Triple '][count - 1] ?? `${count} × `}${front ? 'front flip' : 'back flip'}`.replace(/^(\d+ × )?./, (c) => c.toUpperCase()),
  grab: 'Grab',
  places: ['1st', '2nd', '3rd', '4th', '5th'],
  clock: (seconds) => clock(seconds, '.'),
  unit: 'km/h',
  ready: 'Get ready.',
  ridersMissing: 'The riders didn’t arrive.',
  go: 'Go!',
  fall: 'Ouch!',
  rescue: 'Back to the run you go',
  blast: 'Horn blast!',
  horns: 'Great horns!',
  revenge: 'Your turn!',
  shoulder: 'Shoulder!',
  loop: 'All around the tunnel!',
  first: 'First place!',
  riding: 'still riding',
  atFinish: (place) => `${place} at the finish`,
  youAre: (place) => `You are ${place}.`,
  record: 'Your best time!',
  best: (time) => `Best time: ${time}`,
  result: (place, time) => `${place} of 5, in ${time}.`,
  flight: (seconds) => `Your longest flight: ${seconds} s.`,
  number: (value) => value.toFixed(1),
  kept: (time) => `Your best time on the Blue Horn: ${time}.`,
  tips: {
    hold: ['Keep your thumb down to go fast', 'Hold Space to go fast'],
    turn: ['Slide to turn', 'Arrow keys to turn'],
    lip: ['Let go at the edge!', 'Let go of Space at the edge!'],
    figure: ['Slide for a trick!', 'Press an arrow key for a trick!'],
    blast: ['On the snow, flick up to blast off!', 'On the snow, up arrow to blast off!'],
    fork: ['The U straight on, the tunnel left', 'The U straight on, the tunnel left'],
    wall: ['Up the wall, let go at the top', 'Up the wall, let go of Space on top'],
    bumps: ['Let go on every bump', 'Let go of Space on every bump'],
  },
  lessons: [
    { text: 'Keep your thumb down and slide to turn.', keys: 'Hold Space, and turn with the arrow keys.' },
    { text: 'Let go at the top of a bump: you jump.', keys: 'Let go of Space at the top of a bump: you jump.' },
    { text: 'In the air, slide sideways: a trick!', keys: 'In the air, press an arrow key: a trick!' },
    { text: 'On the snow, flick up: a horn blast!', keys: 'On the snow, press the up arrow: a horn blast!' },
    { text: 'Slide to the wall, and let go at the very top.', keys: 'Arrow key to the wall, let go of Space at the top.' },
  ],
};

export const texts = spoken({ fr, en });

/** The name of a landed figure, from the parts of its key. */
export const figureName = (key: string, rider: RiderId): string => key.split('+').map((part) => {
  const [what, count] = part.split('-');
  return what === 'signature' ? texts.signatures[rider] : what === 'spin' ? texts.spin(count) : what === 'grab' ? texts.grab : texts.flips(Number(count), what === 'front');
}).join(' + ');
