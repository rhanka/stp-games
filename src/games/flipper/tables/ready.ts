/**
 * The stories that players can choose, by the value of the option: for each one, a file of the same name in `parts/`, which brings the rest.
 * The first one comes with the game. A table comes in when its scenery is done: docs/PINBALL_BUILD.md.
 */
export const READY: readonly { readonly value: string; readonly label: string }[] = [
  { value: 'ile-au-tresor', label: 'L’Île au trésor' },
  { value: 'vingt-mille-lieues', label: 'Vingt mille lieues sous les mers' },
  { value: 'tour-du-monde', label: 'Le Tour du monde en 80 jours' },
  { value: 'odyssee', label: 'L’Odyssée' },
];
