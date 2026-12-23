/** A scenario made up for the tests: a cellar, a yard and a tower, with one of each thing that the engine knows. */
import type { Paragraph, Scenario, Text } from './format';

const t = (fr: string, en: string): Text => ({ fr, en });

export const SAMPLE: Scenario = {
  format: 1,
  id: 'exemple',
  version: 1,
  kind: 'escape',
  title: t('La tour muette', 'The Silent Tower'),
  goal: t('Fais sonner la tour.', 'Make the tower ring.'),
  age: 9,
  minutes: 15,
  players: '1-2',
  roles: [
    { id: 'guet', name: t('Le guet', 'The watch'), text: t('Tu regardes.', 'You look.') },
    { id: 'main', name: t('La main', 'The hand'), text: t('Tu fais.', 'You do.') },
  ],
  people: [{ id: 'nour', name: t('Nour', 'Nour'), text: t('Elle garde la cour.', 'She looks after the yard.'), says: [
    t('La tour dort.', 'The tower is asleep.'), { ...t('La porte est ouverte !', 'The door is open!'), when: ['porte'] }] }],
  quests: [{ id: 'reveil', name: t('Le réveil', 'The awakening'), text: t('Ouvre la porte.', 'Open the door.'), start: ['cour'], done: ['porte'] }],
  chapters: [{ id: 'nuit', title: t('La nuit', 'The night') }, { id: 'dehors', title: t('Dehors', 'Outside'), roam: true }, { id: 'fin', title: t('Le matin', 'The morning') }],
  start: 'reveil-page',
  facts: {
    manche: { type: 'thing', name: t('Un manche', 'A handle'), text: t('Il est long.', 'It is long.') },
    fer: { type: 'thing', name: t('Un fer', 'An iron'), text: t('Il est plat.', 'It is flat.') },
    levier: { type: 'thing', name: t('Un levier', 'A lever'), text: t('Il est solide.', 'It is strong.') },
    'trois-lunes': { type: 'clue', name: t('Trois lunes', 'Three moons'), text: t('Trois lunes sont peintes.', 'Three moons are painted.'), role: 'guet' },
    'deux-coups': { type: 'clue', name: t('Deux coups', 'Two strokes'), text: t('La cloche a sonné deux fois.', 'The bell rang twice.'), role: 'main', sound: 'cloche' },
    poli: { type: 'memory' },
  },
  bag: [{
    id: 'assembler', label: t('Faire un levier', 'Make a lever'), uses: ['manche', 'fer'], gives: ['levier'],
    reply: [t('Cela tient bien.', 'It holds well.')], wrong: t('Cela glisse.', 'It slips.'),
    hints: [t('Il faut deux choses.', 'You need two things.'), t('L’une est longue.', 'One is long.'), t('Mets le fer sur le manche.', 'Put the iron on the handle.')],
  }],
  scenes: [
    { id: 'reveil-page', chapter: 'nuit', text: [t('Tu te réveilles.', 'You wake up.')], steps: [{ id: 'sortir', label: t('Sortir', 'Go out'), to: 'cour' }] },
    {
      id: 'cour', chapter: 'dehors', name: t('La cour', 'The yard'), picture: 'cour', alt: t('Une cour.', 'A yard.'),
      text: [{ ...t('La porte est fermée.', 'The door is shut.'), unless: ['porte'] }, { ...t('La porte est ouverte.', 'The door is open.'), when: ['porte'] }],
      steps: [
        { id: 'bois', label: t('Le bois', 'The wood'), gives: ['manche'] },
        { id: 'mur', label: t('Le mur', 'The wall'), gives: ['trois-lunes'], },
        { id: 'saluer', label: t('Saluer Nour', 'Greet Nour'), with: 'nour', choice: 'salut', gives: ['poli'], reply: [t('Elle sourit.', 'She smiles.')] },
        { id: 'se-taire', label: t('Ne rien dire', 'Say nothing'), with: 'nour', choice: 'salut', reply: [t('Elle attend.', 'She waits.')] },
        { id: 'porte', label: t('La porte', 'The door'), uses: ['levier'],
          reply: [t('La porte cède.', 'The door gives way.')], wrong: t('Il faut un levier.', 'You need a lever.'),
          hints: [t('Il faut un levier.', 'You need a lever.'), t('Regarde ton sac.', 'Look in your bag.'), t('Assemble le fer et le manche.', 'Put the iron and the handle together.')] },
        { id: 'monter', label: t('Monter', 'Go up'), needs: ['code'], locked: t('La grille est fermée.', 'The gate is shut.'), to: 'sommet' },
      ],
    },
    {
      id: 'cave', chapter: 'dehors', name: t('La cave', 'The cellar'), needs: ['porte'], text: [t('Il fait noir.', 'It is dark.')],
      steps: [
        { id: 'ecouter', label: t('Écouter', 'Listen'), gives: ['deux-coups'] },
        { id: 'code', label: t('La serrure', 'The lock'), reply: [t('Clac.', 'Clack.')], wrong: t('Rien ne bouge.', 'Nothing moves.'),
          hints: [t('Il faut deux nombres.', 'You need two numbers.'), t('Des lunes et des coups.', 'Moons and strokes.'), t('Mets 3 et 2.', 'Set 3 and 2.')],
          ask: {
            look: 'dials', text: t('Des lunes, des coups.', 'Moons, strokes.'), slots: [{ id: 'nb-lunes', label: t('Lunes', 'Moons') }, { id: 'nb-coups', label: t('Coups', 'Strokes') }],
            options: ['1', '2', '3', '4'], answer: { 'nb-lunes': '3', 'nb-coups': '2' }, from: ['trois-lunes', 'deux-coups'],
            rules: [
              { clues: ['trois-lunes'], is: { 'nb-lunes': '3' }, text: t('Compte les lunes.', 'Count the moons.') },
              { clues: ['deux-coups'], is: { 'nb-coups': '2' }, text: t('Compte les coups.', 'Count the strokes.') },
            ],
          } },
      ],
    },
    { id: 'coffre-vide', chapter: 'dehors', name: t('Le grenier', 'The attic'), text: [t('Une caisse.', 'A crate.')], steps: [{ id: 'caisse', label: t('La caisse', 'The crate'), gives: ['fer'] }] },
    { id: 'sommet', chapter: 'fin', name: t('Le sommet', 'The top'), picture: 'cour', alt: t('Le ciel.', 'The sky.'),
      text: [t('La cloche sonne.', 'The bell rings.'), { ...t('Nour te salue.', 'Nour waves at you.'), when: ['poli'] } as Paragraph], ending: 'success' },
  ],
  play: {
    format: 1,
    clock: { start: 'countdown', minutes: 15, penalty: { answer: 2, object: 1, pair: 1 }, hint: [0, 1, 3], most: 5 },
    rest: { scene: 'cave', text: t('Un bon moment pour une pause.', 'A good moment for a break.') },
    moves: {
      mur: { kind: 'move', text: t('Cherche dans le noir.', 'Search in the dark.'), picture: 'cour', alt: t('Un mur.', 'A wall.'), finds: [{ x: 20, y: 50, name: t('Une lune', 'A moon') }] },
      porte: { kind: 'set', text: t('Pousse le levier.', 'Push the lever.'), right: { turns: 2 } },
      ecouter: { kind: 'listen', text: t('Écoute.', 'Listen.'), notes: ['long', 'long'] },
      code: { kind: 'code', gesture: 'turn two wheels', parts: ['2 wheels'], right: 'answer' },
    },
  },
};
