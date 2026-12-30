import type { GameLook } from '../../core/look';

export const look: GameLook = {
  since: '0.2.1',
  ages: ['7-10', '11-14', '15'],
  looksFor: ['11-14'],
  notFor: ['3-6'],
  band: '#25475c',
  music: 'fanfare',
  // Each table with a piece has its own, named as the table, at every age. The fanfare plays when a piece cannot be loaded.
  musicAt: {
    'ile-au-tresor': 'ile-au-tresor',
    'neuf-mondes': 'neuf-mondes',
    odyssee: 'odyssee',
    'tour-du-monde': 'tour-du-monde',
    'vingt-mille-lieues': 'vingt-mille-lieues',
  },
};
