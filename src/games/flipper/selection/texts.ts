import { spoken } from '../../../core/i18n';

interface ChooserTexts {
  readonly title: string;
  readonly back: string;
  readonly carousel: string;
  readonly previous: string;
  readonly next: string;
  readonly play: string;
  readonly loading: string;
  readonly unavailable: string;
  readonly another: string;
  position(name: string, number: number, total: number): string;
  readonly descriptions: Readonly<Record<string, string>>;
}

export const fr: ChooserTexts = {
  title: 'Choisis une table', back: 'Retour', carousel: 'carrousel', previous: 'Précédente', next: 'Suivante',
  play: 'C’est parti', loading: 'Un instant…', unavailable: 'Cette table n’est pas prête. Réessaie.', another: 'Autre table',
  position: (name, number, total) => `${name}, ${number} sur ${total}`,
  descriptions: {
    'ile-au-tresor': 'Suis la carte jusqu’au trésor.',
    'vingt-mille-lieues': 'Plonge à bord du Nautilus.',
    'tour-du-monde': 'Fais le tour du monde en 80 jours.',
    odyssee: 'Traverse les mers avec Ulysse.',
    'neuf-mondes': 'Explore les mondes de l’arbre géant.',
    'mille-et-une-nuits': 'Ouvre la caverne et pilote le tapis volant.',
    'livre-de-la-jungle': 'Grimpe sur Kaa et allume la fleur rouge.',
    'hansel-et-gretel': 'Ouvre le verrou et traverse sur le canard.',
    'belle-au-bois-dormant': 'Passe entre les roses et rejoins la tour.',
    'thesee-et-le-minotaure': 'Suis le fil pour sortir du labyrinthe.',
    momotaro: 'Partage le millet avec trois compagnons.',
    'jack-et-le-haricot': 'Grimpe au haricot de Jack et rapporte trois trésors.',
    'magicien-d-oz': 'Passe le cyclone et retrouve le Kansas.',
  },
};

export const en: ChooserTexts = {
  title: 'Choose a table', back: 'Back', carousel: 'carousel', previous: 'Previous', next: 'Next',
  play: 'Let’s go', loading: 'One moment…', unavailable: 'This table isn’t ready. Try again.', another: 'Another table',
  position: (name, number, total) => `${name}, ${number} of ${total}`,
  descriptions: {
    'ile-au-tresor': 'Follow the map to the treasure.',
    'vingt-mille-lieues': 'Dive aboard the Nautilus.',
    'tour-du-monde': 'Travel the world in 80 days.',
    odyssee: 'Cross the seas with Odysseus.',
    'neuf-mondes': 'Explore the worlds of the giant tree.',
    'mille-et-une-nuits': 'Open the cave and steer the flying carpet.',
    'livre-de-la-jungle': 'Climb Kaa and light the red flower.',
    'hansel-et-gretel': 'Free Hansel and cross on the duck.',
    'belle-au-bois-dormant': 'Slip through the roses and reach the tower.',
    'thesee-et-le-minotaure': 'Follow the thread out of the maze.',
    momotaro: 'Share the millet with three friends.',
    'jack-et-le-haricot': 'Climb Jack’s beanstalk and bring home three treasures.',
    'magicien-d-oz': 'Ride out the cyclone and get back to Kansas.',
  },
};

export const chooser = spoken({ fr, en });
