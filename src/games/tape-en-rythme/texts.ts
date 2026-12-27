import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export type TrackKey = 'atelier' | 'fanfare' | 'neons' | 'phare' | 'canyon' | 'jour';
export type LevelKey = 'facile' | 'moyen' | 'difficile';
export type HandsKey = 'deux' | 'une';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  optionLevel: string;
  levels: Readonly<Record<LevelKey, string>>;
  optionTrack: string;
  tracks: Readonly<Record<TrackKey, string>>;
  optionOffset: string;
  optionHands: string;
  hands: Readonly<Record<HandsKey, string>>;
  optionView: string;
  views: readonly [string, string];
  hudGuide: string;
  hudGuideOn: string;
  hudCalibrate: string;
  hudCalibrating: (done: number, total: number) => string;
  hudLeft: string;
  hudRight: string;
  hudBoth: string;
  hudHold: string;
  hudPoints: string;
  hudStreak: string;
  judgeExact: string;
  judgeCloseEarly: string;
  judgeCloseLate: string;
  judgeMissed: string;
  judgeMash: string;
  judgeHoldOk: string;
  statusReady: (track: string) => string;
  statusCountIn: string;
  statusRecovery: string;
  statusGuideOn: string;
  statusGuideOff: string;
  statusCalStart: string;
  statusCalDone: (ms: number) => string;
  statusCalCancel: string;
  statusResumed: (track: string) => string;
  statusDamaged: string;
  hintPlay: Words;
  hintGuide: Words;
  hintCalibrate: string;
  hintOneHand: Words;
  outcomeWon: (score: string, accuracy: number, stars: number) => string;
  outcomeLost: (score: string, accuracy: number, tip: string) => string;
  tipEarly: (ms: number) => string;
  tipLate: (ms: number) => string;
  tipSteady: string;
  kept: (bestScore: string, stars: number, totalStars: number, offsetMs: number) => string;
  tutorial: readonly { readonly text: string; readonly keys: string }[];
}

export const fr: Texts = {
  title: 'Tape en rythme',
  summary: 'Frappe les deux résonateurs quand chaque anneau se referme sur son bord.',
  learning: 'Tenir une pulsation régulière, distinguer la gauche et la droite et lire le rythme avec les yeux.',
  rules: [
    ['Tape le résonateur gauche ou droit quand son anneau touche le bord.', 'Utilise les flèches gauche et droite quand un anneau touche le bord.'],
    'Les anneaux fonctionnent sans son : chaque forme indique la main attendue.',
    ['Sur un accord, frappe les deux côtés ensemble.', 'Sur un accord, appuie sur haut, Entrée ou Espace.'],
    ['Sur une tenue, garde ton doigt jusqu’à la fin du ruban.', 'Sur une tenue, garde l’appui jusqu’à la fin du ruban.'],
    'Frapper dans le vide brise la série et déclenche un clic sourd.',
    ['Le bouton Repère éclaire les temps. Calibrer règle le casque sans fil.', 'La flèche du bas active le repère des temps sans pénalité.'],
  ],
  optionLevel: 'Niveau',
  levels: { facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  optionTrack: 'Morceau',
  tracks: {
    atelier: 'L’établi',
    fanfare: 'Cuivres',
    neons: 'Lampes',
    phare: 'Le phare',
    canyon: 'La vallée',
    jour: 'Suite du jour',
  },
  optionOffset: 'Casque',
  optionHands: 'Mains',
  hands: { deux: 'Deux mains', une: 'Une main' },
  optionView: 'Vue',
  views: ['2D', '3D'],
  hudGuide: 'Repère',
  hudGuideOn: 'Repère actif',
  hudCalibrate: 'Calibrer',
  hudCalibrating: (done, total) => `Mesure ${done}/${total}`,
  hudLeft: 'Gauche',
  hudRight: 'Droite',
  hudBoth: 'Accord',
  hudHold: 'Tenue',
  hudPoints: 'Points',
  hudStreak: 'Série',
  judgeExact: 'Juste !',
  judgeCloseEarly: 'Près · tôt',
  judgeCloseLate: 'Près · tard',
  judgeMissed: 'Manqué',
  judgeMash: 'Trop tôt !',
  judgeHoldOk: 'Tenue !',
  statusReady: (track) => `« ${track} » : prépare tes mains.`,
  statusCountIn: 'Écoute la cadence : ça commence !',
  statusRecovery: 'On reprend la cadence ensemble.',
  statusGuideOn: 'Repère visuel activé.',
  statusGuideOff: 'Repère visuel coupé.',
  statusCalStart: 'Frappe sur les 4 battements pour régler le casque.',
  statusCalDone: (ms) => `Casque réglé à ${ms} ms.`,
  statusCalCancel: 'Réglage du casque annulé.',
  statusResumed: (track) => `Reprise de « ${track} » sur un décompte.`,
  statusDamaged: 'Ta sauvegarde était abîmée : nouvelle partie.',
  hintPlay: ['Tape quand l’anneau touche le cercle.', 'Flèche gauche ou droite au bord du cercle.'],
  hintGuide: ['Repère actif : lis les temps sur la règle.', 'Repère actif : flèche du bas pour couper.'],
  hintCalibrate: 'Frappe à chaque éclat pour mesurer ton casque.',
  hintOneHand: ['Une main : tape n’importe quel côté en rythme.', 'Une main : Entrée ou Espace suit le rythme.'],
  outcomeWon: (score, accuracy, stars) => `Bravo ! ${score} points, ${accuracy} % de justesse et ${stars} ${stars <= 1 ? 'étoile' : 'étoiles'}.`,
  outcomeLost: (score, accuracy, tip) => `${score} points (${accuracy} %). ${tip}`,
  tipEarly: (ms) => `Tu frappes tôt (-${ms} ms) : garde le souffle.`,
  tipLate: (ms) => `Tu frappes tard (+${ms} ms) : essaie Calibrer.`,
  tipSteady: 'Relance le morceau avec le repère visuel.',
  kept: (bestScore, stars, totalStars, offsetMs) => `Record : ${bestScore} points · ${stars}/${totalStars} étoiles · casque ${offsetMs} ms.`,
  tutorial: [
    { text: 'Tape le résonateur gauche quand un anneau arrive.', keys: 'Flèche gauche frappe le résonateur gauche.' },
    { text: 'Tape le résonateur droit pour la voix aiguë.', keys: 'Flèche droite frappe le résonateur droit.' },
    { text: 'Active le repère pour voir chaque temps.', keys: 'Flèche du bas active le repère des temps.' },
    { text: 'Utilise calibrer pour régler ton casque sans fil.', keys: 'Le bouton calibrer règle ton casque sans fil.' },
  ],
};

export const en: Texts = {
  title: 'Tap in Time',
  summary: 'Strike each brass bell when its shrinking ring touches the rim.',
  learning: 'Holding a steady pulse, separating both hands, and reading rhythm with your eyes.',
  rules: [
    ['Tap the left or right bell when its ring reaches the rim.', 'Use the left and right arrows when a ring reaches the rim.'],
    'Rings work without sound: each shape shows which hand plays.',
    ['On a chord, strike both sides together.', 'On a chord, press up, Enter, or Space.'],
    ['On a long cue, hold your finger until the ribbon closes.', 'On a long cue, hold the key until the ribbon closes.'],
    'Tapping empty air breaks your streak with a dry wood click.',
    ['Guide lights the beat ticks. Calibrate tunes wireless lag.', 'Down arrow toggles the beat guide with zero penalty.'],
  ],
  optionLevel: 'Level',
  levels: { facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  optionTrack: 'Track',
  tracks: {
    atelier: 'The Bench',
    fanfare: 'Brass Band',
    neons: 'Night Lamps',
    phare: 'The Beacon',
    canyon: 'The Gorge',
    jour: 'Daily Medley',
  },
  optionOffset: 'Headset',
  optionHands: 'Hands',
  hands: { deux: 'Two hands', une: 'One hand' },
  optionView: 'View',
  views: ['2D', '3D'],
  hudGuide: 'Guide',
  hudGuideOn: 'Guide on',
  hudCalibrate: 'Calibrate',
  hudCalibrating: (done, total) => `Tap ${done}/${total}`,
  hudLeft: 'Left',
  hudRight: 'Right',
  hudBoth: 'Chord',
  hudHold: 'Hold',
  hudPoints: 'Score',
  hudStreak: 'Streak',
  judgeExact: 'Exact!',
  judgeCloseEarly: 'Close · early',
  judgeCloseLate: 'Close · late',
  judgeMissed: 'Missed',
  judgeMash: 'Too early!',
  judgeHoldOk: 'Held!',
  statusReady: (track) => `“${track}”: ready your hands.`,
  statusCountIn: 'Follow the count-in: starting now!',
  statusRecovery: 'Pick up the beat again together.',
  statusGuideOn: 'Visual beat guide turned on.',
  statusGuideOff: 'Visual beat guide turned off.',
  statusCalStart: 'Tap on all 4 flashes to measure headset lag.',
  statusCalDone: (ms) => `Headset lag set to ${ms} ms.`,
  statusCalCancel: 'Headset calibration cancelled.',
  statusResumed: (track) => `Resuming “${track}” after one count-in bar.`,
  statusDamaged: 'Your saved round was damaged: starting fresh.',
  hintPlay: ['Tap when the ring meets the rim.', 'Left or right arrow at the rim.'],
  hintGuide: ['Guide on: read ticks on the ruler.', 'Guide on: down arrow turns it off.'],
  hintCalibrate: 'Tap on each flash to tune your headset lag.',
  hintOneHand: ['One hand: tap either side on the beat.', 'One hand: Enter or Space follows the beat.'],
  outcomeWon: (score, accuracy, stars) => `Well done! ${score} points, ${accuracy}% accuracy, ${stars} ${stars === 1 ? 'star' : 'stars'}.`,
  outcomeLost: (score, accuracy, tip) => `${score} points (${accuracy}%). ${tip}`,
  tipEarly: (ms) => `Slightly early (-${ms} ms): relax your pulse.`,
  tipLate: (ms) => `Slightly late (+${ms} ms): try Calibrate.`,
  tipSteady: 'Try again with the visual beat guide on.',
  kept: (bestScore, stars, totalStars, offsetMs) => `Best: ${bestScore} points · ${stars}/${totalStars} stars · lag ${offsetMs} ms.`,
  tutorial: [
    { text: 'Tap the left bell when a ring arrives.', keys: 'Left arrow strikes the left bell.' },
    { text: 'Tap the right bell for the bright string.', keys: 'Right arrow strikes the right bell.' },
    { text: 'Turn on the guide to see each beat tick.', keys: 'Down arrow turns on the beat guide.' },
    { text: 'Use calibrate to adjust wireless headset lag.', keys: 'Use calibrate to adjust wireless headset lag.' },
  ],
};

export const texts = spoken({ fr, en });
