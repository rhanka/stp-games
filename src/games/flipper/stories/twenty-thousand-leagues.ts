import type { Story } from '../texts';

export const FR: Story = {
  title: 'Vingt mille lieues sous les mers', from: 'D’après Jules Verne, 1870',
  steps: {
    monster: { name: 'Le monstre des mers', goal: ['Frappez ses écailles : est-ce un animal ?', 'C’est du fer ! Entrez par l’écoutille.'], done: 'Le Nautilus plonge. Regardez par la vitre !' },
    wonders: { name: 'Le jardin sous la mer', goal: 'Voyez le corail, l’Atlantide et la perle.', done: 'Une ombre passe devant la lanterne…' },
    squid: { name: 'Les bras du poulpe', goal: 'Repoussez les quatre bras.', done: 'Il lâche prise. Mais la mer se met à tourner.' },
    maelstrom: { name: 'Le Maelstrom', goal: 'Laissez-vous prendre par le tourbillon.' },
  },
  told: 'Revenu à l’air libre, vous seul pouvez tout raconter.',
};

export const EN: Story = {
  title: 'Twenty Thousand Leagues Under the Seas', from: 'After Jules Verne, 1870',
  steps: {
    monster: { name: 'The sea monster', goal: ['Knock on its scales: is it an animal?', 'It is iron! Go in through the hatch.'], done: 'The Nautilus dives. Look through the window!' },
    wonders: { name: 'The garden under the sea', goal: 'See the coral, Atlantis and the pearl.', done: 'A shadow passes in front of the lantern…' },
    squid: { name: 'The arms of the squid', goal: 'Push back the four arms.', done: 'It lets go. But the sea begins to turn.' },
    maelstrom: { name: 'The Maelstrom', goal: 'Let the whirlpool take you.' },
  },
  told: 'Back in the open air, only you can tell it all.',
};
