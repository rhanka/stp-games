import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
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
};

export const en: Story = {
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
};

export const story = spoken({ fr, en });
