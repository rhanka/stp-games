/** Sentences shown by the late file when several balls start playing together, and the name of each final. Kept in `flipper, later` rather than the base pack. */
import { spoken } from '../../../core/i18n';

export interface ShowTexts {
  readonly loose: Readonly<Record<string, string>>;
  readonly final: Readonly<Record<string, string>>;
  readonly commonFinal: string;
}

export const fr: ShowTexts = {
  loose: {
    'ile-au-tresor': 'À l’abordage, toutes les balles !',
    'vingt-mille-lieues': 'Les balles plongent ensemble !',
    'tour-du-monde': 'Tous les voyageurs en route !',
    odyssee: 'Tout l’équipage aux rames !',
    'neuf-mondes': 'Les balles courent sur le pont !',
    'mille-et-une-nuits': 'Toutes les balles sur le tapis !',
    'livre-de-la-jungle': 'Toutes les balles dans la jungle !',
    'hansel-et-gretel': 'Les billes filent entre les sapins !',
    'belle-au-bois-dormant': 'Les billes passent la haie !',
    'thesee-et-le-minotaure': 'Plusieurs billes dans le dédale !',
    momotaro: 'Les billes voyagent ensemble !',
    'jack-et-le-haricot': 'Les billes grimpent ensemble !',
    'magicien-d-oz': 'Les billes suivent la route !',
  },
  final: {
    'ile-au-tresor': 'Le partage du trésor',
    'vingt-mille-lieues': 'Retour à l’air libre',
    'tour-du-monde': 'Le jour gagné',
    odyssee: 'Le festin d’Ithaque',
    'neuf-mondes': 'La fête des neuf mondes',
    'mille-et-une-nuits': 'La mille et deuxième nuit',
    'livre-de-la-jungle': 'La loi de la jungle',
    'hansel-et-gretel': 'La maison du père',
    'belle-au-bois-dormant': 'Le château réveillé',
    'thesee-et-le-minotaure': 'La voile au large',
    momotaro: 'Le retour de Momotarō',
    'jack-et-le-haricot': 'Au pied du haricot',
    'magicien-d-oz': 'Les champs du Kansas',
  },
  commonFinal: 'Le grand final',
};

export const en: ShowTexts = {
  loose: {
    'ile-au-tresor': 'All aboard, every ball!',
    'vingt-mille-lieues': 'The balls dive together!',
    'tour-du-monde': 'All the travellers set off!',
    odyssee: 'The whole crew at the oars!',
    'neuf-mondes': 'The balls run on the bridge!',
    'mille-et-une-nuits': 'Every ball onto the carpet!',
    'livre-de-la-jungle': 'Every ball into the jungle!',
    'hansel-et-gretel': 'Balls race through the firs!',
    'belle-au-bois-dormant': 'The balls pass the hedge!',
    'thesee-et-le-minotaure': 'More balls in the maze!',
    momotaro: 'The balls travel together!',
    'jack-et-le-haricot': 'The balls climb together!',
    'magicien-d-oz': 'The balls follow the road!',
  },
  final: {
    'ile-au-tresor': 'Sharing the treasure',
    'vingt-mille-lieues': 'Back to the open air',
    'tour-du-monde': 'The day gained',
    odyssee: 'The feast of Ithaca',
    'neuf-mondes': 'Feast of the nine worlds',
    'mille-et-une-nuits': 'Night one thousand and two',
    'livre-de-la-jungle': 'The law of the jungle',
    'hansel-et-gretel': 'Back with Father',
    'belle-au-bois-dormant': 'The castle wakes',
    'thesee-et-le-minotaure': 'Out to sea',
    momotaro: 'Momotarō comes home',
    'jack-et-le-haricot': 'At the foot of the stalk',
    'magicien-d-oz': 'The fields of Kansas',
  },
  commonFinal: 'The grand finale',
};

export const texts = spoken({ fr, en });
