/** What every grid says, in French and in English. */
import { locale, spoken } from '../core/i18n';

const fr = {
  party: { label: 'Grille', path: 'Le chemin', day: 'Du jour' },
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' },
  view: 'Vue',
  undo: 'Annuler',
  hint: 'Indice',
  path: 'Chemin',
  days: 'Jours',
  doIt: 'Fais-le',
  close: 'Fermer',
  pathName: { facile: 'Chemin facile', moyen: 'Chemin moyen', difficile: 'Chemin difficile' },
  dayName: 'Grille du jour',
  daysName: 'Les sept derniers jours',
  gift: (left: number) => (left === 1 ? 'Encore 1 grille avant la prochaine surprise.' : `Encore ${left} grilles avant la prochaine surprise.`),
  allGifts: 'Toutes les surprises sont là.',
  closed: 'Cette grille s’ouvrira un peu plus loin.',
  opened: (name: string) => `Grille ${name}.`,
  stone: (name: string, open: boolean, mark: number, here: boolean) =>
    `Grille ${name}, ${mark === 2 ? 'finie sans indice' : mark ? 'finie' : open ? 'à faire' : 'fermée'}${here ? ', sur la table' : ''}.`,
  undone: 'C’est annulé.',
  nothing: 'Rien à annuler.',
  mistake: 'Regarde ce qui est entouré : quelque chose n’y est pas à sa place.',
  only: 'Ici, tout le reste est écarté : il n’en reste qu’un.',
  left: 'Ce qui est entouré est sûr : tout le reste le dit déjà.',
  notYet: 'Il reste une erreur : l’indice la montre.',
  chosen: (brush: string) => `Choisi : ${brush}.`,
  cross: (on: boolean) => `Croix pour écarter : ${on ? 'active' : 'inactive'}.`,
};

const en: typeof fr = {
  party: { label: 'Grid', path: 'The path', day: 'Today’s' },
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  view: 'View',
  undo: 'Undo',
  hint: 'Hint',
  path: 'Path',
  days: 'Days',
  doIt: 'Do it',
  close: 'Close',
  pathName: { facile: 'Easy path', moyen: 'Medium path', difficile: 'Hard path' },
  dayName: 'Today’s grid',
  daysName: 'The last seven days',
  gift: (left) => (left === 1 ? '1 more grid until the next surprise.' : `${left} more grids until the next surprise.`),
  allGifts: 'Every surprise is here.',
  closed: 'This grid opens a little further on.',
  opened: (name) => `Grid ${name}.`,
  stone: (name, open, mark, here) =>
    `Grid ${name}, ${mark === 2 ? 'done without a hint' : mark ? 'done' : open ? 'to do' : 'closed'}${here ? ', on the table' : ''}.`,
  undone: 'Taken back.',
  nothing: 'Nothing to take back.',
  mistake: 'Look at what is circled: something there is out of place.',
  only: 'Everything else is ruled out here: only one is left.',
  left: 'What is circled is certain: all the rest says so.',
  notYet: 'One mistake is left: the hint shows it.',
  chosen: (brush) => `Chosen: ${brush}.`,
  cross: (on) => `Cross to rule out: ${on ? 'on' : 'off'}.`,
};

export const texts = spoken({ fr, en });

/** "23/12", as the player writes it. */
export const shortDay = (date: Date): string => date.toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
