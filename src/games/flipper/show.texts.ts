/** Sentences shown by the late file when several balls start playing together. */
import { spoken } from '../../core/i18n';

const fr: Readonly<Record<string, string>> = {
  'ile-au-tresor': 'À l’abordage, toutes les balles !',
  'vingt-mille-lieues': 'Les balles plongent ensemble !',
  'tour-du-monde': 'Tous les voyageurs en route !',
  odyssee: 'Tout l’équipage aux rames !',
  'neuf-mondes': 'Les balles courent sur le pont !',
};
const en: Readonly<Record<string, string>> = {
  'ile-au-tresor': 'All aboard, every ball!',
  'vingt-mille-lieues': 'The balls dive together!',
  'tour-du-monde': 'All the travellers set off!',
  odyssee: 'The whole crew at the oars!',
  'neuf-mondes': 'The balls run on the bridge!',
};

export const texts = spoken({ fr, en });
