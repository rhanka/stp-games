/** Sentences shown by the late file when several balls start playing together, and the name of each final. */
import { spoken } from '../../core/i18n';

interface ShowTexts {
  readonly loose: Readonly<Record<string, string>>;
  readonly final: Readonly<Record<string, string>>;
  readonly commonFinal: string;
}

const fr: ShowTexts = {
  loose: {
    'ile-au-tresor': 'À l’abordage, toutes les balles !',
    'vingt-mille-lieues': 'Les balles plongent ensemble !',
    'tour-du-monde': 'Tous les voyageurs en route !',
    odyssee: 'Tout l’équipage aux rames !',
    'neuf-mondes': 'Les balles courent sur le pont !',
  },
  final: {
    'ile-au-tresor': 'Le partage du trésor',
    'vingt-mille-lieues': 'Retour à l’air libre',
    'tour-du-monde': 'Le jour gagné',
    odyssee: 'Le festin d’Ithaque',
    'neuf-mondes': 'La fête des neuf mondes',
  },
  commonFinal: 'Le grand final',
};
const en: ShowTexts = {
  loose: {
    'ile-au-tresor': 'All aboard, every ball!',
    'vingt-mille-lieues': 'The balls dive together!',
    'tour-du-monde': 'All the travellers set off!',
    odyssee: 'The whole crew at the oars!',
    'neuf-mondes': 'The balls run on the bridge!',
  },
  final: {
    'ile-au-tresor': 'Sharing the treasure',
    'vingt-mille-lieues': 'Back to the open air',
    'tour-du-monde': 'The day gained',
    odyssee: 'The feast of Ithaca',
    'neuf-mondes': 'Feast of the nine worlds',
  },
  commonFinal: 'The grand finale',
};

export const texts = spoken({ fr, en });
