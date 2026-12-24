import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Vingt mille lieues sous les mers', from: 'D’après Jules Verne, 1870',
  steps: {
    monster: { name: 'Le monstre des mers', goal: ['Frappe ses écailles : est-ce un animal ?', 'C’est du fer ! Entre par l’écoutille.'], done: 'Le Nautilus plonge. Regarde par la vitre !' },
    wonders: { name: 'Le jardin sous la mer', goal: 'Va voir le corail, l’Atlantide et la perle.', done: 'Une ombre passe devant la lanterne…' },
    squid: { name: 'Les bras du poulpe', goal: 'Repousse les quatre bras.', done: 'Il lâche prise. Mais la mer se met à tourner.' },
    maelstrom: { name: 'Le Maelstrom', goal: 'Laisse-toi prendre par le tourbillon.' },
  },
  told: 'Te revoilà à l’air libre : à toi de tout raconter !',
};

export const en: Story = {
  title: 'Twenty Thousand Leagues Under the Seas', from: 'After Jules Verne, 1870',
  steps: {
    monster: { name: 'The sea monster', goal: ['Knock on its scales: is it an animal?', 'It is iron! Go in through the hatch.'], done: 'The Nautilus dives. Look through the window!' },
    wonders: { name: 'The garden under the sea', goal: 'See the coral, Atlantis and the pearl.', done: 'A shadow passes in front of the lantern…' },
    squid: { name: 'The arms of the squid', goal: 'Push back the four arms.', done: 'It lets go. But the sea begins to turn.' },
    maelstrom: { name: 'The Maelstrom', goal: 'Let the whirlpool take you.' },
  },
  told: 'Back in the open air, only you can tell it all.',
};

export const story = spoken({ fr, en });
