/** The trial of the bench: a line tester that is opened, and a signal lamp that wants its fuse. */
import type { Face, Spot, Thing } from './bench';
import { HALF } from './tester';

export interface Trial { readonly screws: readonly [boolean, boolean]; readonly cover: boolean; readonly fuse: 'tester' | 'hand' | 'lamp' }
export const START: Trial = { screws: [false, false], cover: false, fuse: 'tester' };

const QUARTER = Math.PI / 2;
const TILT = 0.34;
const both = (fr: string, en: string) => ({ fr, en });
const face = (turn: number, fr: string, en: string, tells: Face<Trial>['tells'], pitch = TILT): Face<Trial> => ({ yaw: turn * QUARTER + (turn % 2 ? 0 : 0.2), pitch, name: { fr, en }, tells });
const middle = HALF.y + 0.08;
const look = (id: string, at: number, place: Spot<Trial>['at'], name: Spot<Trial>['name'], says: Spot<Trial>['name']): Spot<Trial> =>
  ({ id, face: at, at: place, name, open: () => true, act: (state) => ({ state, says }) });

const screw = (i: 0 | 1): Spot<Trial> => ({
  id: `screw-${i}`, face: 2, at: [i ? -1.18 : 1.18, middle - 0.27, -HALF.z],
  name: i ? { fr: 'La vis de droite', en: 'The screw on the right' } : { fr: 'La vis de gauche', en: 'The screw on the left' },
  open: ({ screws }) => !screws[i],
  act: (state) => {
    const screws: [boolean, boolean] = [...state.screws];
    screws[i] = true;
    return { state: { ...state, screws }, says: screws[1 - i]
      ? { fr: 'La vis est sortie. Le couvercle ne tient plus.', en: 'The screw is out. Nothing holds the cover now.' }
      : { fr: 'La vis est sortie. Il en reste une.', en: 'The screw is out. One is left.' } };
  },
});

export const things: readonly Thing<Trial>[] = [{
  id: 'tester', name: { fr: 'Le testeur', en: 'The tester' }, size: [HALF.x, HALF.y * 2 + 0.5, HALF.z],
  faces: [
    face(0, 'Face avant', 'Front', () => both('Un cadran rond, deux boutons, une plaque de laiton.', 'A round dial, two knobs, a brass plate.')),
    face(1, 'Côté droit', 'Right side', () => both('Du bois verni. Rien d’autre.', 'Varnished wood. Nothing else.')),
    face(2, 'Face arrière', 'Back', ({ screws, cover, fuse }) => {
      if (cover) return fuse === 'tester' ? both('Le boîtier est ouvert. Un tube de verre tient dans deux pinces.', 'The case is open. A glass tube sits in two clips.')
        : both('Le boîtier est ouvert. Les deux pinces sont vides.', 'The case is open. The two clips are empty.');
      const left = screws.filter((out) => !out).length;
      return left === 2 ? both('Un couvercle de laiton gravé. Deux vis.', 'An engraved brass cover. Two screws.')
        : left ? both('Un couvercle de laiton gravé. Une vis.', 'An engraved brass cover. One screw.') : both('Un couvercle de laiton gravé. Plus de vis.', 'An engraved brass cover. No screws left.');
    }),
    face(3, 'Côté gauche', 'Left side', () => both('Une petite plaque de laiton gravée.', 'A small engraved brass plate.')),
    face(0, 'Dessus', 'Top', () => both('Une poignée de cuir, usée au milieu.', 'A leather handle, worn in the middle.'), 1.15),
  ],
  spots: ([
    look('dial', 0, [-0.72, middle + 0.16, HALF.z], both('Le cadran', 'The dial'), both('L’aiguille est couchée à gauche : pas de courant.', 'The needle lies on the left: no current.')),
    look('plate', 0, [1.28, middle - 0.42, HALF.z], both('La plaque', 'The plate'), both('C’est gravé : L 4.', 'It is engraved: L 4.')),
    look('mark', 3, [-HALF.x, middle - 0.14, 0], both('La petite plaque', 'The small plate'), both('C’est gravé : K2-E4.', 'It is engraved: K2-E4.')),
    look('serial', 2, [0, middle - 0.56, -HALF.z], both('La gravure', 'The engraving'), both('Numéro 0417, 1961.', 'Number 0417, 1961.')),
    screw(0), screw(1),
    {
      id: 'cover', face: 2, at: [0, middle + 0.62, -HALF.z], name: { fr: 'Le couvercle', en: 'The cover' }, open: ({ cover }) => !cover,
      act: (state) => (state.screws.every(Boolean)
        ? { state: { ...state, cover: true }, says: { fr: 'Le couvercle s’enlève. Dedans : un tube de verre dans deux pinces.', en: 'The cover comes off. Inside: a glass tube in two clips.' } }
        : { state, says: { fr: 'Il ne bouge pas. Les vis le tiennent.', en: 'It does not move. The screws hold it.' } }),
    },
    {
      id: 'fuse', face: 2, at: [0, middle + 0.05, -0.24], name: { fr: 'Le tube de verre', en: 'The glass tube' }, open: ({ cover, fuse }) => cover && fuse === 'tester',
      act: (state) => ({ state: { ...state, fuse: 'hand' }, says: { fr: 'Clic. Le fusible est dans ta main.', en: 'Click. The fuse is in your hand.' } }),
    },
  ] satisfies Spot<Trial>[]).map((spot: Spot<Trial>) => (spot.id === 'serial' ? { ...spot, open: ({ cover }: Trial) => !cover } : spot)),
}, {
  id: 'signal', name: { fr: 'Le voyant', en: 'The signal lamp' }, size: [1.25, 1.1, 1.25],
  faces: [
    face(0, 'Face avant', 'Front', ({ fuse }) => (fuse === 'lamp' ? both('Le fusible est en place. La lampe brille.', 'The fuse is in place. The lamp shines.')
      : both('Une lampe éteinte. Devant, deux pinces vides.', 'A lamp that is off. In front, two empty clips.')), 0.62),
    face(1, 'Côté droit', 'Right side', () => both('Un socle rond, cerclé de laiton.', 'A round base with a brass ring.'), 0.5),
    face(2, 'Face arrière', 'Back', () => both('Un socle rond, cerclé de laiton.', 'A round base with a brass ring.'), 0.5),
    face(3, 'Côté gauche', 'Left side', () => both('Un socle rond, cerclé de laiton.', 'A round base with a brass ring.'), 0.5),
    face(0, 'Dessus', 'Top', () => both('La lampe, vue de haut.', 'The lamp, seen from above.'), 1.2),
  ],
  spots: [{
    id: 'clips', face: 0, at: [0, 0.68, 0.55], name: { fr: 'Les deux pinces', en: 'The two clips' }, open: ({ fuse }) => fuse !== 'lamp',
    act: (state) => (state.fuse === 'hand' ? { state: { ...state, fuse: 'lamp' }, says: { fr: 'Clic. Le voyant s’allume : la ligne 4 répond.', en: 'Click. The lamp lights up: line 4 answers.' } }
      : { state, says: { fr: 'Il manque une pièce entre les deux, longue comme un doigt.', en: 'A part is missing between the two, as long as a finger.' } }),
  }],
}];
