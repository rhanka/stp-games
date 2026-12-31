import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Les Mille et Une Nuits', from: 'D’après Antoine Galland, 1704',
  steps: {
    sesame: { name: 'Les trois signes', goal: ['D’abord la lune.', 'Puis l’étoile.', 'Enfin le soleil.'], done: 'Le rocher a frémi. Dis-lui le mot !' },
    cave: { name: 'Sésame, ouvre-toi', goal: 'Frappe le rocher, entre, puis prends la lampe.', done: 'Frotte la lampe : un tapis se déroule.' },
    carpet: {
      name: 'Le tapis volant',
      goal: ['Terrasse : lâche les flippers jusqu’à la tour du milieu.', 'Terrasse : tiens le flipper gauche pour la tour de gauche.'],
      done: 'Quelle est cette grande coupole blanche ?',
    },
    roc: { name: 'L’œuf de l’oiseau Roc', goal: 'Frappe doucement l’œuf : on répond, dedans.' },
  },
  told: 'La suite ? À la mille et deuxième nuit.',
};

export const en: Story = {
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
};

export const story = spoken({ fr, en });
