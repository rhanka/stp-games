/** Every text of the game. The site is in French: `en` is ready for the day when it is not alone. */
export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: string[];
  level: string;
  levels: { tranquille: string; normal: string };
  ready(descent: number, count: number): string;
  running(descent: number, count: number): string;
  arrived(time: string): string;
  hints: { start: string; steer: string; slide: string; gold: string; again: string };
  touch: string;
  place(descent: number, count: number): string;
  times: string;
  descent(descent: number): string;
  seconds(time: number): string;
  outcome(times: string[], won: number): string;
}

const decimal = (value: number, comma: string) => value.toFixed(1).replace('.', comma);

export const fr: Texts = {
  title: 'Dégringolade !',
  summary: 'Dévale une ville en pente dans une baignoire à roulettes, et lâche tes glissades au bon moment.',
  learning: 'On apprend à regarder loin devant, à doser son geste et à sentir le bon moment.',
  rules: [
    'Pose le pouce n’importe où, puis tire à gauche ou à droite : la voiture va de ce côté. Elle avance toute seule.',
    'Dans un virage, tire plus loin : l’anneau devient jaune et la voiture glisse.',
    'Quand l’anneau et les roues deviennent dorés, lâche : la voiture est lancée vers l’avant.',
    'Lâcher trop tôt ou trop tard ne coûte rien, mais lance moins fort. Le foin ralentit.',
    'Au clavier : les flèches pour tourner, Espace tenu pour glisser.',
    'Une partie compte cinq descentes. La fin montre le temps de chacune.',
  ],
  level: 'Niveau',
  levels: { tranquille: 'Tranquille', normal: 'Normal' },
  ready: (descent, count) => `Descente ${descent} sur ${count} : touche l’écran pour partir.`,
  running: (descent, count) => `Descente ${descent} sur ${count}`,
  arrived: (time) => `Arrivée en ${time}.`,
  hints: {
    start: 'Pose le pouce, puis tire à gauche ou à droite.',
    steer: 'Tire du côté où tu veux aller.',
    slide: 'Dans un virage, tire plus loin : ça glisse.',
    gold: 'Lâche quand l’anneau devient doré !',
    again: 'Glisse dans les virages, lâche au doré.',
  },
  touch: 'Touche pour partir',
  place: (descent, count) => `${descent} / ${count}`,
  times: 'Tes descentes',
  descent: (descent) => `${descent}`,
  seconds: (time) => `${decimal(time, ',')} s`,
  outcome: (times, won) => `De la première à la dernière : ${times.join(', ')}.${won >= 0.05 ? ` Tu as gagné ${decimal(won, ',')} s.` : ''}`,
};

export const en: Texts = {
  title: 'Dégringolade!',
  summary: 'Race down a town that leans, in a bathtub on wheels, and let your slides go at the right moment.',
  learning: 'You learn to look far ahead, to measure your gesture and to feel the right moment.',
  rules: [
    'Put your thumb anywhere, then pull left or right: the car goes that way. It rolls by itself.',
    'In a bend, pull further: the ring turns yellow and the car slides.',
    'When the ring and the wheels turn gold, let go: the car is thrown forward.',
    'Letting go too early or too late costs nothing, but throws you less. The hay slows you down.',
    'With the keyboard: arrows to steer, hold Space to slide.',
    'A round has five descents. The end shows the time of each one.',
  ],
  level: 'Level',
  levels: { tranquille: 'Easy', normal: 'Normal' },
  ready: (descent, count) => `Descent ${descent} of ${count}: touch the screen to start.`,
  running: (descent, count) => `Descent ${descent} of ${count}`,
  arrived: (time) => `Finished in ${time}.`,
  hints: {
    start: 'Put your thumb down, then pull left or right.',
    steer: 'Pull to the side where you want to go.',
    slide: 'In a bend, pull further: it slides.',
    gold: 'Let go when the ring turns gold!',
    again: 'Slide in the bends, let go on gold.',
  },
  touch: 'Touch to start',
  place: (descent, count) => `${descent} / ${count}`,
  times: 'Your descents',
  descent: (descent) => `${descent}`,
  seconds: (time) => `${decimal(time, '.')} s`,
  outcome: (times, won) => `From the first to the last: ${times.join(', ')}.${won >= 0.05 ? ` You won ${decimal(won, '.')} s.` : ''}`,
};
