import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { LevelId, TableId } from './rules';

export const fr = {
  title: 'Le palet glissant',
  summary: 'Pousse le palet sur la table et marque sept buts avant l’autre camp.',
  learning: 'Anticiper les rebonds, doser sa frappe et garder sa fente.',
  rules: [
    'Fais glisser ton maillet sans dépasser la ligne du milieu.',
    'Envoie le palet dans la fente d’en face : sept buts gagnent la manche.',
    'Après huit frappes sans but, l’échange chauffe et le palet accélère.',
    [
      'Glisse ton doigt dans ton camp pour guider ton maillet.',
      'Guide ton maillet avec les flèches et lance avec Espace.',
    ],
    [
      'À deux sur un appareil, chacun garde un doigt dans son camp.',
      'À deux, chacun son doigt : au clavier, les flèches guident le maillet proche, un doigt guide celui d’en face.',
    ],
  ] as Words[],
  players: { label: 'Joueurs', solo: 'Seul', duo: 'À deux' },
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  table: { label: 'Plateau', glace: 'Glace', laiton: 'Laiton', neon: 'Néon' } satisfies Record<'label' | TableId, string>,
  view: 'Vue',
  start: 'Premier à sept buts : protège ta fente et attaque !',
  startDuo: [
    'À deux : chacun un doigt dans son camp.',
    'Clavier : flèches pour le proche, un doigt en face.',
  ] as Words,
  resumed: 'Partie reprise au point où tu l’avais laissée.',
  goalYou: (a: number, b: number): string => `But ! ${a} à ${b}.`,
  goalAi: (a: number, b: number): string => `But adverse ! ${a} à ${b}.`,
  goalSide: (side: number, a: number, b: number): string => `But du camp ${side} ! ${a} à ${b}.`,
  hot: (tier: number): string => `Échange chaud ! Palet plus rapide (${tier}).`,
  won: (a: number, b: number, rally: number): string => `Bravo ! Victoire ${a} à ${b}. Meilleur échange : ${rally}.`,
  lost: (a: number, b: number, rally: number): string => `Perdu ${a} à ${b}. Meilleur échange : ${rally}.`,
  wonSide: (side: number, a: number, b: number, rally: number): string => `Le camp ${side} gagne ${a} à ${b}. Échange : ${rally}.`,
  kept: (wins: number, losses: number, rally: number): string =>
    wins + losses > 0 ? `Victoires : ${wins}, défaites : ${losses}, échange : ${rally}.` : '',
  tutorial: [
    { text: 'Glisse ton doigt pour déplacer ton maillet.', keys: 'Déplace ton maillet avec les flèches.' },
    { text: 'Pousse le palet vers le haut pour le frapper.', keys: 'Appuie sur Espace pour frapper le palet.' },
    { text: 'Envoie le palet droit dans la fente d’en face.', keys: 'Vise la fente d’en face et frappe.' },
  ],
};

export const en: typeof fr = {
  title: 'The Gliding Puck',
  summary: 'Push the puck across the table and score seven goals first.',
  learning: 'Reading bounces, timing strikes and guarding your slot.',
  rules: [
    'Slide your mallet without crossing the middle line.',
    'Send the puck into the far slot: seven goals win the match.',
    'After eight hits with no goal, the rally heats up and speeds up.',
    [
      'Drag a finger on your half to steer your mallet.',
      'Steer your mallet with the arrows and lunge with Space.',
    ],
    [
      'With two players on one device, each keeps one finger on their half.',
      'Two players: each uses a finger; with a keyboard, arrows drive the near mallet only and the far one needs a finger.',
    ],
  ],
  players: { label: 'Players', solo: 'Solo', duo: 'Two' },
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  table: { label: 'Table', glace: 'Ice', laiton: 'Brass', neon: 'Neon' },
  view: 'View',
  start: 'First to seven goals: guard your slot and strike!',
  startDuo: [
    'Two players: one finger on each half.',
    'Keyboard: arrows drive near only, far needs a finger.',
  ],
  resumed: 'Match resumed right where you left it.',
  goalYou: (a, b) => `Goal! ${a} to ${b}.`,
  goalAi: (a, b) => `Opponent scores! ${a} to ${b}.`,
  goalSide: (side, a, b) => `Side ${side} scores! ${a} to ${b}.`,
  hot: (tier) => `Hot rally! Faster puck (${tier}).`,
  won: (a, b, rally) => `Well done! Won ${a} to ${b}. Best rally: ${rally}.`,
  lost: (a, b, rally) => `Lost ${a} to ${b}. Best rally: ${rally}.`,
  wonSide: (side, a, b, rally) => `Side ${side} wins ${a} to ${b}. Rally: ${rally}.`,
  kept: (wins, losses, rally) =>
    wins + losses > 0 ? `Wins: ${wins}, losses: ${losses}, rally: ${rally}.` : '',
  tutorial: [
    { text: 'Slide your finger to move your mallet.', keys: 'Move your mallet with the arrows.' },
    { text: 'Push the puck upward to strike it.', keys: 'Press Space to strike the puck.' },
    { text: 'Send the puck straight into the far slot.', keys: 'Aim at the far slot and strike.' },
  ],
};

export const texts = spoken({ fr, en });
