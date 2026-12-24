import type { GameLook } from '../../core/look';

export const look: GameLook = {
  since: '0.1.0',
  ages: ['3-6', '7-10'],
  band: '#255a30',
  place: 'garden',
  music: 'sautille',
  // Each world but the garden has its own. The fastest ones are slower in a calm round.
  musicAt: {
    village: 'poudreuse', port: 'abordage', vallee: 'canyon', marche: 'fanfare', midi: 'rivage', toits: 'neons',
    'village calme': 'poudreuse-calme', 'port calme': 'abordage-calme', 'vallee calme': 'canyon-calme', 'marche calme': 'fanfare', 'midi calme': 'rivage', 'toits calme': 'neons',
  },
};
