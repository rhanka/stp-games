// What a player reads in the 3D games, measured on the colours of the screen: after the lights and the tone curve.
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, press, testTheme } from '../core/testing';
import { contrast, mix } from '../gl/color';
import type { Color } from '../gl/types';
import type { Material } from '../gl3d/materials';
import { backdropOf, moodOf, shade } from '../gl3d/moods';
import { WOODS } from '../gl3d/places/table';
import { RecordingRenderer3D } from '../gl3d/testing';
import { modules } from './build/modules';

const solid = Object.values(modules).filter(({ meta, create }) =>
  create(createTestContext({ meta, options: { vue: '3d' } })).render3d !== undefined);

it('finds the 3D games', () => {
  expect(solid.map(({ meta }) => meta.id)).toEqual(expect.arrayContaining([
    'asteroides', 'briques', 'bulles', 'dames', 'echecs', 'envahisseurs', 'labyrinthe', 'mahjong', 'mot-mystere', 'petit-saut', 'verger',
  ]));
});

/** A game with a mood of its own has things of its own colours, in a room: it is measured below. */
const inRoom = solid.filter((module) => {
  const game = module.create(createTestContext({ meta: module.meta, options: { vue: '3d' } }));
  return new RecordingRenderer3D(module.meta.view).record(game).look?.mood !== undefined;
});
const plain = solid.filter((module) => !inRoom.includes(module));
const named = (modules: GameModule[]) => modules.map((module): [string, GameModule] => [module.meta.id, module]);

/** Every game in a room is named in one group, which says what measures its colours. */
const ROOMS = {
  /** One table and one set of pieces: measured below. */
  boards: ['aligne-4', 'dames', 'echecs', 'reversi'],
  /** Games of src/boards, each in its own place, with every word on ivory: the view3d.test.ts of each one measures it. */
  yards: ['la-percee', 'le-morpion-gigogne', 'le-roi-s-echappe', 'mare', 'moulin', 'renard'],
  /** Paper and ink of their own on the same table: the view3d.test.ts of each game measures them, and src/patience/testing those of a patience. */
  cards: ['le-grand-demenagement', 'les-collines', 'les-quatre-escaliers', 'paires', 'pyramide-de-treize', 'quatre-cases-libres', 'solitaire'],
  /** Ivory tiles on felt: src/games/mahjong/art.test.ts measures that no two faces look the same. */
  tilesOfTwo: ['mahjong'],
  /** Its own hour, and no text: src/games/flipper/view3d.test.ts measures its ball. */
  pinball: ['flipper'],
  /** Toys on the grass, and no text: its game.test.ts measures the beads of its clouds. */
  garden: ['avant-la-pluie'],
  /** Logic grids, each in its own place: src/grids/family.ts measures what is written over them. */
  grids: ['le-code-des-coquillages', 'les-bassins', 'les-toits-en-vue', 'tableau-cache', 'un-chat-par-jardin', 'une-cabane-par-arbre'],
  /** Islet labels on discs are measured in the game's view3d.test.ts. */
  bridges: ['ponts-et-ilots'],
  /** Boards of tiles, each in its own place: src/tiles/reading.test.ts measures their things and their words. */
  tiles: ['bloc-qui-roule', 'caisses-au-quai', 'dernier-pion', 'la-barque-coincee', 'sur-la-glace'],
  /** Window frames and curtains in the light of the street, in view3d.test.ts. */
  street: ['bonne-nuit-la-maison'],
  /** Numbers on wooden tiles, measured in taquin/view.test.ts. */
  sliding: ['taquin'],
  /** A garden at night with a ray of light: read by the ray, the shape of the flowers and the mirrors. */
  moonlight: ['rayon-de-lune'],
  /** The cards of the family on the cloth: measured with the patiences. */
  lines: ['cinq-fois-cinq'],
  /** A table with a puck on air: read from above, by the shape of the puck and the mallets. */
  airTable: ['le-palet-glissant'],
  /** Small turned pendants on a velvet tray. */
  jewels: ['trois-qui-vont-ensemble'],
  /** An orrery on a slate table: read by the shape of the bodies, the ring and the pins of the last flight. */
  orrery: ['en-orbite'],
  /** A cipher clerk's desk: read by the strokes of 26 signs on cream paper and by letters on ivory keys. */
  cipher: ['le-message-code'],
  /** A hill meadow: read by the rails, the posts and dark numbers on ivory plaques. */
  meadow: ['la-cloture-du-pre'],
  /** Grey dust and craters under a blue planet. */
  moonscape: ['alunissage'],
  /** A slate table in a garden of dry-stone walls. */
  pens: ['enclos-a-calcul'],
  /** A travertine court for flanking stones. */
  sandwich: ['pris-en-sandwich'],
  /** A tray of ivory and walnut word plaques. */
  wordTray: ['quatre-familles-de-mots'],
  /** A fair stall of walnut and brass for the sealed bids. */
  fairStall: ['la-foire-aux-noisettes'],
  /** a car park seen from above and behind the wheel */
  carPark: ['le-creneau'],
  /** stone blocks and three drafting screens in a carver's workshop */
  atelier3d: ['vu-d-en-haut'],
  /** a luthier's workbench with two resonant pads */
  luthier3d: ['tape-en-rythme'],
  /** a slate board with chalk sums */
  ardoise3d: ['sommes-croisees'],
  /** a stone vault with brass lantern plates */
  caveau3d: ['le-labyrinthe-de-memoire'],
  /** Sand markings and glass are checked in bocaux-de-sable/view3d.test.ts. */
  jars: ['bocaux-de-sable'],
  /** Things made of toys: src/gl3d/toys/toys.test.ts measures them. */
  toys: ['a-sa-place', 'balance-du-marche', 'bond-par-bond', 'chacun-sa-part', 'dix-par-boite', 'ecris-et-hop', 'la-corde-a-sauter'],
  /** The race in its town, at night: what must be read on its road is measured in src/games/degringolade/index.test.ts. */
  race: ['degringolade'],
  /** The wet road, steering cues and night lighting are checked in the game's scene.test.ts. */
  docks: ['quai-sillage'],
  /** A slope at four hours of the day, its words on dark panels: src/games/poudre-d-escampette/contrast.test.ts measures both. */
  snow: ['poudre-d-escampette'],
  /** An evening slope whose words have a dark edge or a panel: src/games/par-les-cornes/index.test.ts measures them, and the five riders on the snow. */
  horns: ['par-les-cornes'],
  /** A workshop by night: src/games/grand-ressort/theme.test.ts measures floors, dangers and the toy on what is behind them. */
  workshop: ['grand-ressort'],
  /** Cut stones on a dark tray, each with its shape and its rank: measured in doublons/rules.test.ts. */
  stones: ['doublons'],
  /** A tower in a storm, at night: src/games/nuit-des-huit-bras/storm.test.ts measures what is read on its grounds. */
  storm: ['nuit-des-huit-bras'],
  /** The spring uses the same signs on both views, measured in echo/view3d.test.ts. */
  spring: ['echo'],
};
const boards = inRoom.filter(({ meta }) => ROOMS.boards.includes(meta.id));

it('knows what measures each game in a room, and leaves the other games as they were', () => {
  expect(inRoom.map(({ meta }) => meta.id).sort()).toEqual(Object.values(ROOMS).flat().sort());
  const views = import.meta.glob<string>('../games/*/view3d.ts', { query: '?raw', import: 'default', eager: true });
  const withToys = inRoom.filter(({ meta }) => views[`../games/${meta.id}/view3d.ts`]?.includes('gl3d/toys/'));
  expect(withToys.map(({ meta }) => meta.id).sort()).toEqual(ROOMS.toys);
});

/** The boards that write little: every text of their first picture, in order. The others write more than ten. */
const WRITTEN: Readonly<Record<string, readonly string[]>> = {
  'aligne-4': ['Glisse la table pour tourner autour de la grille.'],
  reversi: ['Toi', 'Disque point', '2', 'Ordinateur', 'Disque losange', '2', 'Glisse la table pour tourner autour du plateau.'],
};

describe.each(named(boards))('%s, in its room', (_, module) => {
  describe.each([['light', testTheme], ['dark', darkTestTheme]])('%s theme', (_theme, theme) => {
    const game = () => module.create(createTestContext({ meta: module.meta, options: { vue: '3d' } }));
    const mood = () => moodOf(new RecordingRenderer3D({ ...module.meta.view, theme }).record(game()).look);
    const { maple, walnut, frame, boxwood, ebony } = WOODS;

    it('tells the pieces and the squares apart, in the light and in a shadow', () => {
      for (const lit of [1, 0]) {
        const seen = (color: Color, material: Material) => shade(mood(), [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
        const [light, dark] = [boxwood, ebony].map((color) => seen(color, 'turned'));
        const squares = [maple, walnut].map((color) => seen(color, 'varnish'));
        expect(contrast(light, dark)).toBeGreaterThan(lit ? 4.5 : 3);
        expect(contrast(squares[0], squares[1])).toBeGreaterThan(2);
        // A piece has a belt in the colour of the other side: one of the two stands out on any square.
        for (const square of squares) expect(Math.max(contrast(light, square), contrast(dark, square))).toBeGreaterThan(lit ? 2.9 : 2.4);
      }
    });

    it('writes every text on a ground of the page, or in a colour that stands out on the wood in full light', () => {
      const r = Object.assign(createRecordingRenderer(module.meta.view), { theme });
      game().render(r);
      const grounds: { x: number; y: number; width: number; height: number; color: Color }[] = [];
      const wood = shade(mood(), [0, 1, 0], module.meta.id === 'dames' ? walnut : frame, { material: 'varnish' });
      let burnt: { x: number; y: number; color: Color } | null = null;
      let written = 0;
      for (const call of r.calls) {
        if (call.method === 'circle') burnt = { x: call.args[0], y: call.args[1], color: call.args[3] };
        if (call.method === 'rect' && !call.args[5]?.stroke && call.args[4][3] >= 0.9) {
          const [x, y, width, height, color] = call.args;
          grounds.push({ x, y, width, height, color });
        }
        if (call.method !== 'text') continue;
        written++;
        const [text, x, y, , ink, options] = call.args;
        const width = r.measureText(text, call.args[3], options);
        const align = options?.align ?? 'center';
        const left = align === 'left' ? x : align === 'right' ? x - width : x - width / 2;
        const [from, to] = [Math.max(0, left), Math.min(r.width, left + width)]; // these tests take a text for wider than it is
        const ground = grounds.findLast((g) => from >= g.x - 1 && to <= g.x + g.width + 1 && y >= g.y && y <= g.y + g.height);
        const behind: Color[] = ground
          ? [[0, 0, 0, 1], [1, 1, 1, 1]].map((far) => mix(far as unknown as Color, [ground.color[0], ground.color[1], ground.color[2], 1], ground.color[3]))
          : [burnt && Math.hypot(burnt.x - x, burnt.y - y) < 1 ? mix(wood, burnt.color, burnt.color[3]) : wood];
        // These buttons cannot be pressed yet: they are written lighter.
        const least = text === 'Annuler' ? 3 : 4.5;
        for (const color of behind) expect(contrast(ink, color), text).toBeGreaterThanOrEqual(least);
      }
      const all = WRITTEN[module.meta.id];
      if (all) expect(r.texts()).toEqual(all);
      else expect(written).toBeGreaterThan(10);
    });
  });
});

describe.each(named(plain))('%s', (_, module) => {
  describe.each([['light', testTheme], ['dark', darkTestTheme]])('%s theme', (_theme, theme) => {
    const scene = () => {
      const game = module.create(createTestContext({ meta: module.meta, options: { vue: '3d' } }));
      press(game, 'right');
      press(game, 'primary');
      advance(game, 1);
      return new RecordingRenderer3D({ ...module.meta.view, theme }).record(game);
    };

    it('keeps the contrast of any two things', () => {
      const r3 = scene();
      const colors = new Map<string, Color>();
      for (const { shape, color } of r3.shapes()) if (shape !== 'shadow' && color[3] === 1) colors.set(String(color), color);
      const list = [...colors.values()];
      expect(list.length).toBeGreaterThan(4);
      const mood = moodOf(r3.look);
      const seen = list.map((color) => shade(mood, [0, 1, 0], color));
      list.forEach((a, i) => list.slice(0, i).forEach((b, j) => {
        // The curve brings white down to f1f1f1: a pair with white loses up to 16 %, whatever the other colour.
        expect(contrast(seen[i], seen[j])).toBeGreaterThan(contrast(a, b) * 0.84);
      }));
    });

    it('keeps things apart in a shadow too', () => {
      const r3 = scene();
      const mood = moodOf(r3.look);
      const list = [...new Map(r3.shapes().filter(({ shape, color }) => shape !== 'shadow' && color[3] === 1)
        .map(({ color }) => [String(color), color] as const)).values()];
      const seen = list.map((color) => shade(mood, [0, 1, 0], color, { lit: 0, air: 0.8 }));
      list.forEach((a, i) => list.slice(0, i).forEach((b, j) => {
        const before = contrast(a, b);
        if (before >= 3) expect(contrast(seen[i], seen[j])).toBeGreaterThan(before * 0.5);
      }));
    });

    it('keeps the texts written over what is behind the scene', () => {
      const { look } = scene();
      const { top, middle, bottom, light } = backdropOf(look, theme);
      expect(light).toBe(false);
      for (const [r, g, b] of [top, middle, bottom]) {
        for (const ink of [theme.text, theme.textSecondary]) {
          const before = contrast(ink, look?.background ?? theme.background);
          expect(contrast(ink, [r, g, b, 1])).toBeGreaterThanOrEqual(Math.min(4.5, before * 0.9));
        }
      }
    });
  });
});
