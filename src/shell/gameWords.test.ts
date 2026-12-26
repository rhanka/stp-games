// The words that every game shares: it says "tu" to the player, and one button takes a move back.
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, testTheme } from '../core/testing';
import { IVORY } from '../gl/ivory';
import { modules as games } from './build/modules';

const modules = Object.values(games);
const sources = import.meta.glob<string>(['../games/**/*.ts', '!../games/**/*.test.ts', '!../games/**/*.e2e.ts', '!../games/**/testing/**'], { query: '?raw', import: 'default', eager: true });

/** "vous" and its family, and any verb with that ending. */
const FORMAL = /(?<!\p{L})(?:[Vv]ous|[Vv]otre|[Vv]os|(?!(?:[Cc]h|[Aa]ss)ez(?!\p{L}))\p{L}{2,}ez)(?!\p{L})/u;

it('says "tu" in every game, never "vous"', () => {
  expect(Object.keys(sources).length).toBeGreaterThan(60);
  for (const word of ['À vous de jouer', 'Touchez une case', 'Votre couleur']) expect(word).toMatch(FORMAL);
  for (const word of ['chez toi', 'Assez grand', 'À toi de jouer', 'rotateZ']) expect(word).not.toMatch(FORMAL);
  const found = Object.entries(sources).flatMap(([file, text]) => text.split('\n').filter((line) => FORMAL.test(line)).map((line) => `${file}: ${line.trim()}`));
  expect(found).toEqual([]);
});

describe('the button that takes a move back', () => {
  const drawn = (module: GameModule) => {
    const game = module.create(createTestContext({ meta: module.meta, options: { vue: '2d' } }));
    const picture = () => {
      const r = Object.assign(createRecordingRenderer(module.meta.view), { theme: testTheme });
      game.render(r);
      return r;
    };
    // Before any move; some games show the button only once a key was pressed.
    const first = picture();
    if (first.texts().includes('Annuler')) return first;
    press(game, 'right');
    advance(game, 0.5);
    return picture();
  };
  const games = modules.filter((module) => drawn(module).texts().includes('Annuler'));

  it('is in these games', () => {
    expect(games.map(({ meta }) => meta.id).sort()).toEqual(['bloc-qui-roule', 'bocaux-de-sable', 'bond-par-bond', 'bonne-nuit-la-maison', 'caisses-au-quai', 'chacun-sa-part', 'dames', 'dernier-pion', 'dix-par-boite', 'echecs', 'echo', 'enclos-a-calcul', 'jardin-des-nombres', 'la-barque-coincee', 'la-cloture-du-pre', 'la-foire-aux-noisettes', 'la-percee', 'la-suite-en-chemin', 'le-code-des-coquillages', 'le-creneau', 'le-grand-demenagement', 'le-labyrinthe-de-memoire', 'le-message-code', 'le-morpion-gigogne', 'le-roi-s-echappe', 'les-bassins', 'les-collines', 'les-quatre-escaliers', 'les-toits-en-vue', 'les-veilleuses', 'mahjong', 'mare', 'moulin', 'ponts-et-ilots', 'pris-en-sandwich', 'pyramide-de-treize', 'quatre-cases-libres', 'quatre-familles-de-mots', 'rayon-de-lune', 'renard', 'six-nombres', 'solitaire', 'sommes-croisees', 'sudoku', 'sur-la-glace', 'tableau-cache', 'taquin', 'un-chat-par-jardin', 'une-cabane-par-arbre', 'vu-d-en-haut']);
  });

  it.each(games.map((module) => [module.meta.id, module] as const))('is the same piece of ivory with the same arrow in %s', (_, module) => {
    const r = drawn(module);
    const { calls } = r;
    const at = calls.findIndex((call) => call.method === 'text' && call.args[0] === 'Annuler');
    const [, x, y, size] = calls[at].args as unknown as [string, number, number, number];
    const arrow = calls.slice(at - 3, at);
    expect(arrow.map(({ method }) => method)).toEqual(['line', 'line', 'line']);
    const [tail, up, down] = arrow.map(({ args }) => (args as number[]).slice(0, 4));
    // Towards the left, at the height of the word and just before it.
    expect(tail).toEqual([tail[0], y, tail[2], y]);
    expect((x - r.measureText('Annuler', size, { weight: 'bold' }) / 2 - tail[0]) / size).toBeCloseTo(19 / 14, 5);
    expect([up[0], down[0], up[1] - up[3]]).toEqual([tail[0], tail[0], down[3] - down[1]]);
    const face = calls.slice(0, at).findLast((call) => call.method === 'rect' && call.args[5]?.stroke === 2)!;
    const [left, top, width, height] = face.args as number[];
    expect(x > left && x < left + width && y > top && y < top + height).toBe(true);
    // Nothing to take back yet: pale and flat, in no other colour than ivory.
    const ground = calls.slice(0, at).findLast((call) => call.method === 'rect' && !call.args[5]?.stroke)!.args[4] as readonly number[];
    IVORY.day.light.forEach((light, i) => expect(ground[i]).toBeLessThanOrEqual(light + 0.001));
    IVORY.day.dark.forEach((dark, i) => expect(ground[i]).toBeGreaterThanOrEqual(dark - 0.001));
  });
});
