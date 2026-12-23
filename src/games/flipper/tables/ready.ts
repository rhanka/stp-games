import { spoken } from '../../../core/i18n';

/**
 * The stories that players can choose, by the value of the option: for each one, a file of the same name in `parts/`, which brings the rest.
 * The first one comes with the game. A table comes in when its scenery is done: docs/PINBALL_BUILD.md.
 */
export const READY: readonly { readonly value: string; readonly label: string }[] = [
  { value: 'ile-au-tresor', label: spoken({ fr: 'L’Île au trésor', en: 'Treasure Island' }) },
  { value: 'vingt-mille-lieues', label: spoken({ fr: 'Vingt mille lieues sous les mers', en: 'Twenty Thousand Leagues Under the Seas' }) },
  { value: 'tour-du-monde', label: spoken({ fr: 'Le Tour du monde en 80 jours', en: 'Around the World in Eighty Days' }) },
];
