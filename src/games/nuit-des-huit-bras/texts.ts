/** The texts of the game, in both languages. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export const fr = {
  title: 'La nuit des huit bras',
  summary: 'Porte une flamme jusqu’en haut du phare, entre les bras de la pieuvre et les vagues de la tempête.',
  learning: 'Lire un signe avant d’agir, choisir son chemin et doser son risque.',
  rules: [
    'Allume la lampe de chaque étage. Quand elles brûlent toutes, tu passes à l’écran suivant.',
    ['Pouce gauche : tu cours et tu grimpes. Pouce droit : tu sautes.', 'Flèches : tu cours et tu grimpes. Espace : tu sautes.'],
    'Un bras bouge toujours après un signe : la place s’allume et goutte.',
    'Un coup souffle ta flamme. Sans flamme, il te prend une vie. Elle revient peu à peu, ou d’un coup à une lampe allumée.',
    'Reste près d’un bras qui serre une échelle avec ta flamme : il lâche.',
    'Une vague te porte vers le haut, mais elle éteint ta flamme.',
  ] as Words[],
  options: { pace: 'Allure', view: 'Vue' },
  paces: { brise: 'Brise', 'grand-vent': 'Grand vent', tempete: 'Tempête' },
  screens: { scaffold: 'L’échafaudage', stair: 'L’escalier', crane: 'La grue', lantern: 'La lanterne' },
  begin: { scaffold: 'Monte le long de l’échafaudage', stair: 'L’escalier fait le tour de la tour', crane: 'Prends la grue et ses monte-charges', lantern: 'Tourne les miroirs, du plus bas au plus haut' },
  teach: {
    jump: ['Pouce à gauche pour courir, à droite pour sauter', 'Flèches pour courir, Espace pour sauter'] as Words,
    climb: ['Sous l’échelle, glisse le pouce vers le haut', 'Sous l’échelle, flèche du haut'] as Words,
    fire: 'Prends le feu de la lampe qui brûle',
    light: 'Porte ta flamme à la lampe éteinte, plus haut',
  },
  news: {
    lit: (left: number) => (left > 1 ? `Un étage éclairé, encore ${left} lampes` : left === 1 ? 'Un étage éclairé, encore une lampe' : 'Toutes les lampes brûlent'),
    out: 'Ta flamme est soufflée : évite les bras, elle revient',
    flame: 'Tu as le feu',
    life: (left: number) => (left > 1 ? `Aïe ! Il te reste ${left} vies` : left === 1 ? 'Aïe ! C’est ta dernière vie' : 'La tempête t’emporte'),
    loose: 'Le bras a lâché !',
    sign: { sweep: 'Un bras va balayer un étage', wind: 'Un bras va serrer une échelle', tilt: 'Un bras va pencher une passerelle' },
    gust: { left: 'Le vent va souffler vers la gauche', right: 'Le vent va souffler vers la droite' },
    swell: 'Une vague monte',
  },
  night: (count: number) => `Nuit ${count}`,
  shining: 'Le phare brille ! La pieuvre retourne à la mer',
  won: 'Trois nuits, et le phare brille toujours. Les bateaux sont saufs !',
  finished: (nights: number) => (nights > 1 ? `Tu as tenu le phare allumé ${nights} nuits.` : 'Tu as allumé le phare. Les bateaux ont vu la lumière !'),
  lost: (lamps: number) => (lamps > 1 ? `La tempête t’emporte. Tu as allumé ${lamps} lampes.` : lamps === 1 ? 'La tempête t’emporte. Tu as allumé une lampe.' : 'La tempête t’emporte. La lampe attend toujours.'),
  jump: 'Saut',
};
export type Texts = typeof fr;
export const en: Texts = {
  title: 'Night of Eight Arms',
  summary: 'Carry a flame to the top of the lighthouse, past the arms of the octopus and the waves of the storm.',
  learning: 'Read a sign before you act, choose your way and weigh your risk.',
  rules: [
    'Light the lamp of each floor. When they all burn, you go on to the next screen.',
    ['Left thumb: you run and climb. Right thumb: you jump.', 'Arrows: you run and climb. Space: you jump.'],
    'An arm always moves after a sign: the place lights up and drips.',
    'A blow puts out your flame. Without a flame, it takes a life. It comes back bit by bit, or at once at a lit lamp.',
    'Stay near an arm that holds a ladder with your flame: it lets go.',
    'A wave carries you up, but it puts out your flame.',
  ],
  options: { pace: 'Pace', view: 'View' },
  paces: { brise: 'Breeze', 'grand-vent': 'High wind', tempete: 'Storm' },
  screens: { scaffold: 'The scaffold', stair: 'The stair', crane: 'The crane', lantern: 'The lantern' },
  begin: { scaffold: 'Climb up the scaffold', stair: 'The stair goes round the tower', crane: 'Take the crane and its lifts', lantern: 'Turn the mirrors, from the lowest up' },
  teach: {
    jump: ['Left thumb to run, right thumb to jump', 'Arrows to run, Space to jump'],
    climb: ['Under the ladder, slide your thumb up', 'Under the ladder, press the up arrow'],
    fire: 'Take the fire of the burning lamp',
    light: 'Carry your flame to the dark lamp above',
  },
  news: {
    lit: (left) => (left > 1 ? `A floor is lit, ${left} lamps to go` : left === 1 ? 'A floor is lit, one lamp to go' : 'All the lamps burn'),
    out: 'Your flame is out: dodge the arms, it will come back',
    flame: 'You have the fire',
    life: (left) => (left > 1 ? `Ouch! You have ${left} lives left` : left === 1 ? 'Ouch! This is your last life' : 'The storm carries you off'),
    loose: 'The arm has let go!',
    sign: { sweep: 'An arm is about to sweep a floor', wind: 'An arm is about to close a ladder', tilt: 'An arm is about to tilt a gangway' },
    gust: { left: 'The wind is about to blow to the left', right: 'The wind is about to blow to the right' },
    swell: 'A wave is rising',
  },
  night: (count) => `Night ${count}`,
  shining: 'The lighthouse shines! The octopus goes back to sea',
  won: 'Three nights, and the lighthouse still shines. The boats are safe!',
  finished: (nights) => (nights > 1 ? `You kept the lighthouse lit for ${nights} nights.` : 'You lit the lighthouse. The boats saw the light!'),
  lost: (lamps) => (lamps > 1 ? `The storm carries you off. You lit ${lamps} lamps.` : lamps === 1 ? 'The storm carries you off. You lit one lamp.' : 'The storm carries you off. The lamp is still waiting.'),
  jump: 'Jump',
};
export const texts = spoken({ fr, en });
