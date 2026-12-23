/** The stories that players can choose, by the value of the option: the only texts of a table that come with the game. */
import { spoken } from '../../core/i18n';

export const fr = {
  'ile-au-tresor': 'L’Île au trésor',
  'vingt-mille-lieues': 'Vingt mille lieues sous les mers',
  'tour-du-monde': 'Le Tour du monde en 80 jours',
};
export const en: typeof fr = {
  'ile-au-tresor': 'Treasure Island',
  'vingt-mille-lieues': 'Twenty Thousand Leagues Under the Seas',
  'tour-du-monde': 'Around the World in Eighty Days',
};

export const names = spoken({ fr, en });
