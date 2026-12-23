import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createEar, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { layoutOf, VIEW } from './layout';
import { LESSONS } from './lessons';
import { type Move, nameOf, scramble, TURNS, undoing } from './rules';
import { STORAGE_KEY } from './store';
import { fr, turnWords } from './texts';
import { LACQUERS, netOf } from './view';
import { createView3D } from './view3d';
import { voice } from './voice';

const { meta } = module;
const PAD = ['L', 'U', 'R', 'F', 'D', 'B'];
const free = { x: 0, y: 0, ...VIEW };
const open = (options: Record<string, string> = {}, seed = 1, more: Parameters<typeof createTestContext>[0] = {}) =>
  module.create(createTestContext({ meta, seed, options: { vue: '2d', ...options }, ...more }));
const middle = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => [x + width / 2, y + height / 2] as const;
const drawn = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r;
};
/** Where a button was drawn, by its words. */
const button = (game: GameInstance, label: string) => {
  const call = drawn(game).calls.find((one) => one.method === 'text' && one.args[0] === label.replace(/ (?=[?!])/g, ' '));
  if (!call) throw new Error(`no button "${label}" among ${drawn(game).texts().join(' | ')}`);
  return [call.args[1] as number, call.args[2] as number] as const;
};
const touch = (game: GameInstance, label: string) => tap(game, ...button(game, label));
function slide(game: GameInstance, x: number, y: number, dx: number, dy: number, leaves = true) {
  game.input({ type: 'pointer', phase: 'down', x, y });
  for (let i = 1; i <= 8; i++) {
    game.input({ type: 'pointer', phase: 'move', x: x + (dx * i) / 8, y: y + (dy * i) / 8 });
    advance(game, 1 / 60);
  }
  if (!leaves) return;
  advance(game, 0.2);
  game.input({ type: 'pointer', phase: 'up', x: x + dx, y: y + dy });
  advance(game, 0.5);
}
/** The colours on the flat drawing, place by place. */
const colorsOf = (game: GameInstance) => drawn(game).calls.filter((call) => call.method === 'rect' && LACQUERS.includes(call.args[4]!)).map((call) => LACQUERS.indexOf(call.args[4] as (typeof LACQUERS)[number])).join('');
const solutionFor = (seed: number, count: number): Move[] => {
  const random = createRandom(seed);
  random();
  return undoing(scramble(random, count));
};
/** One turn, with the buttons of the turns, or with a finger beside the cube. */
function play(game: GameInstance, name: string, learns = false) {
  if (name[1] === '2') { play(game, name[0], learns); return play(game, name[0], learns); }
  if (name[0] === 'y') slide(game, 30, 330, name === 'y' ? -70 : 70, 0);
  else tap(game, ...middle(layoutOf(free, true, learns).pad[PAD.indexOf(name[0]) + (name[1] === '\'' ? 6 : 0)]));
  advance(game, 0.5);
}

afterEach(() => vi.unstubAllGlobals());

describe('the finger', () => {
  it.each(['2d', '3d'])('turns the row that it touches, and the row follows it: %s', (vue) => {
    const game = open({ vue, boutons: 'oui' });
    const [x, y] = vue === '2d' ? [135, 180] : [130, 260];
    const before = createRecordingRenderer3D(VIEW);
    const look = () => (vue === '3d' ? JSON.stringify(before.record(game).shapes()) : colorsOf(game));
    const start = look();
    slide(game, x, y, 0, -40, false);
    const under = look();
    if (vue === '3d') expect(under).not.toBe(start);
    game.input({ type: 'pointer', phase: 'cancel', x, y });
    advance(game, 1);
    expect(look()).toBe(start);
    slide(game, x, y, 0, -60);
    expect(look()).not.toBe(start);
    touch(game, fr.buttons.undo);
    advance(game, 1);
    expect(look()).toBe(start);
  });

  it.each([[1, 0], [0, 1], [-1, 0], [0, -1]])('takes a quick swipe across the middle for a turn: %d, %d', (dx, dy) => {
    const game = open();
    const before = colorsOf(game);
    const at = (t: number) => ({ x: 180 + dx * 90 * t, y: 260 + dy * 90 * t });
    game.input({ type: 'pointer', phase: 'down', ...at(-1) });
    for (const t of [-0.5, 0, 0.5, 1]) {
      advance(game, 1 / 60);
      game.input({ type: 'pointer', phase: 'move', ...at(t) });
    }
    advance(game, 0.1);
    game.input({ type: 'pointer', phase: 'up', ...at(1) });
    advance(game, 1);
    expect(colorsOf(game)).not.toBe(before);
  });

  it.each(['2d', '3d'])('presses no button that it only ends on, and no other one than where it began: %s', (vue) => {
    const game = open({ vue, melange: 'difficile' }, 3);
    const goal = game.status.value;
    const [x, y] = button(game, fr.buttons.help);
    slide(game, vue === '2d' ? 135 : 130, 300, x - 135, y - 300);
    expect(game.status.value).toBe(goal); // nobody asked for help
    slide(game, 20, 380, x - 20, y - 380);
    expect(game.status.value).toBe(goal);
    const [undoX, undoY] = button(game, fr.buttons.undo);
    const before = colorsOf(open({ melange: 'difficile' }, 3));
    slide(game, vue === '2d' ? 135 : 130, 300, undoX - 135, undoY - 300);
    if (vue === '2d') expect(colorsOf(game)).not.toBe(before);
    tap(game, x, y);
    expect(game.status.value).toMatch(/^Tu en es/);
  });

  it('turns the whole cube beside it, which is not a turn', () => {
    const game = open();
    slide(game, 30, 400, 90, 0);
    expect(drawn(game).texts()).toContain('0 tour');
    slide(game, 135, 200, 0, -60);
    expect(drawn(game).texts()).toContain('1 tour');
    press(game, 'secondary');
    expect(drawn(game).texts()).toContain('0 tour');
  });
});

describe('a round', () => {
  it('is won once the scramble is taken back, with its time and its turns', () => {
    const ear = createEar();
    const game = open({ boutons: 'oui' }, 5, { sound: ear.sound });
    advance(game, 9);
    expect(drawn(game).texts()).toContain('0 s'); // the clock waits for the first turn
    const heard = ear.of(() => { for (const move of solutionFor(5, TURNS.facile)) play(game, nameOf(move)); });
    expect(heard).toContain('tap');
    expect(heard).toContain('pop');
    advance(game, 3);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(game.outcome.value!.message).toMatch(/^Cube fini en \d+ s, avec \d tours\./);
  });

  it('can be finished with the help alone, one step at a time, always from the cube as it is', () => {
    const game = open({ melange: 'difficile' }, 3);
    touch(game, fr.buttons.help);
    expect(game.status.value).toMatch(/^Tu en es à cette étape/);
    const first = drawn(game).texts().join();
    touch(game, fr.buttons.help);
    expect(drawn(game).calls.length).not.toBe(0);
    touch(game, fr.buttons.help);
    expect(game.hint!.value).toMatch(/^(Tourne|Bascule|Penche|Retourne)/);
    expect(first).toContain('0 tour');
    for (let i = 0; i < 900 && !game.outcome.value; i++) {
      touch(game, fr.buttons.help);
      advance(game, 0.4);
      if (game.status.value.startsWith('Chaque face')) advance(game, 3);
    }
    expect(game.outcome.value).toMatchObject({ result: 'won' });
  });

  it('goes the short way after a light mix, and shows each turn before it plays it', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = open({}, seed);
      let asked = 0;
      for (; asked < 9 && !game.outcome.value; asked++) {
        touch(game, fr.buttons.help);
        if (asked % 2 === 0) expect(game.status.value).toBe(fr.near);
        advance(game, 0.5);
        if (asked > 0 && game.status.value === fr.solved[0]) advance(game, 3);
      }
      expect(asked).toBeLessThanOrEqual(8);
      expect(game.outcome.value).toMatchObject({ result: 'won' });
    }
    // The arrow of the turn is on the cube.
    const game = open();
    const strokes = () => drawn(game).calls.length;
    const before = strokes();
    touch(game, fr.buttons.help);
    expect(strokes()).toBeGreaterThan(before);
  });

  it('gives time to look, during which the whole cube turns, and starts the clock at the first turn', () => {
    const game = open({ observer: 'oui' });
    expect(drawn(game).texts()).toContain('15');
    slide(game, 30, 400, 90, 0);
    advance(game, 5);
    expect(drawn(game).texts().some((text) => /^(9|10)$/.test(text))).toBe(true);
    slide(game, 135, 200, 0, -60);
    advance(game, 2);
    expect(drawn(game).texts().some((text) => /^[23] s$/.test(text))).toBe(true);
    const other = open({ observer: 'oui' });
    advance(other, 17);
    expect(other.status.value).toBe(fr.looked[0]);
  });

  it('comes back to the cube that was left, and gives another one when the player starts again', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) } });
    const game = open({ melange: 'moyen' }, 4);
    slide(game, 135, 200, 0, -60);
    advance(game, 20);
    const left = colorsOf(game);
    game.dispose();
    await Promise.resolve();
    const back = open({ melange: 'moyen' }, 99);
    expect(back.status.value).toBe(fr.back[0]);
    expect(colorsOf(back)).toBe(left);
    expect(drawn(back).texts()).toContain('1 tour');
    expect(drawn(back).texts().some((text) => /^2\d s$/.test(text))).toBe(true);
    // "Recommencer": the page leaves the round and makes the next one at once.
    back.dispose();
    const again = open({ melange: 'moyen' }, 100);
    expect(colorsOf(again)).not.toBe(left);
    expect(open({ melange: 'facile' }, 100).status.value).toBe(voice.start.fr[0]);
    expect(JSON.parse(data.get(STORAGE_KEY)!).saved.moyen).toBeDefined();
  });

  it('keeps no record of a cube that was helped to its end', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) } });
    const helped = open();
    for (let i = 0; i < 9 && !helped.outcome.value; i++) { touch(helped, fr.buttons.help); advance(helped, 2.5); }
    expect(helped.outcome.value).toMatchObject({ result: 'won' });
    expect(JSON.parse(data.get(STORAGE_KEY)!).best ?? {}).toEqual({});
    const alone = open({ boutons: 'oui' }, 5);
    for (const move of solutionFor(5, TURNS.facile)) play(alone, nameOf(move));
    advance(alone, 3);
    expect(JSON.parse(data.get(STORAGE_KEY)!).best.facile.turns).toBeGreaterThan(0);
  });

  it('is played with the keys alone', () => {
    const game = open();
    press(game, 'right');
    expect(game.status.value).toContain(turnWords(fr, 'R'));
    press(game, 'up');
    advance(game, 1);
    expect(drawn(game).texts()).toContain('1 tour');
    press(game, 'down');
    advance(game, 1);
    expect(drawn(game).texts()).toContain('2 tours');
    for (let i = 0; i < 40 && !game.status.value.startsWith('Et maintenant'); i++) press(game, 'right');
    press(game, 'primary');
    expect(game.status.value).toBe(fr.near);
  });
});

describe('puzzles', () => {
  it('ask for a few turns, say when there are none left, and are won one after the other', () => {
    const game = open({ mode: 'defis', boutons: 'oui' }, 6);
    expect(game.status.value).toBe(fr.puzzle(1)[0]);
    let over = 0;
    for (let i = 0; i < 200 && !game.outcome.value; i++) {
      if (game.status.value === fr.puzzleOver[0]) { over++; touch(game, fr.buttons.ready); }
      touch(game, fr.buttons.help);
      const name = Object.keys(fr.turn).flatMap((letter) => ['', '\'', '2'].map((way) => letter + way)).find((one) => turnWords(fr, one) === game.status.value);
      if (name) play(game, name);
      advance(game, 2);
    }
    expect(over).toBe(0);
    expect(game.outcome.value).toEqual({ result: 'won', message: fr.puzzlesWon(7) });

    const other = open({ mode: 'defis', boutons: 'oui' }, 6);
    touch(other, fr.buttons.help);
    const right = Object.keys(fr.turn).find((letter) => fr.turn[letter].includes(other.status.value))!;
    play(other, right === 'R' ? 'U' : 'R');
    expect(other.status.value).toBe(fr.puzzleOver[0]);
    touch(other, fr.buttons.ready);
    expect(other.status.value).toBe(fr.puzzle(1)[0]);
  });
});

describe('the lessons', () => {
  it.each(LESSONS.slice(1))('%s: shown, done together, then alone three times', (lecon) => {
    const game = open({ mode: 'apprendre', lecon, boutons: 'oui' }, 12);
    const names = Object.keys(fr.turn).flatMap((letter) => ['', '\'', '2'].map((way) => letter + way));
    expect(game.chapter!.value.name).toBe(fr.steps[lecon]);
    expect(drawn(game).texts()).toContain(fr.parts[0]);
    for (let i = 0; i < 200 && !drawn(game).texts().includes(fr.parts[1]); i++) advance(game, 1);
    // Together: a wrong turn is seen, then taken back.
    expect(drawn(game).texts()).toContain(fr.parts[1]);
    play(game, 'B', true);
    expect(game.status.value).toMatch(/^(Ce n’était pas|C’était la bonne)/);
    touch(game, fr.buttons.undo);
    advance(game, 1);
    const seen = new Set<string>();
    for (let i = 0; i < 700 && !game.outcome.value; i++) {
      for (const part of fr.parts) if (drawn(game).texts().includes(part)) seen.add(part);
      touch(game, fr.buttons.help);
      const words = game.status.value;
      const name = names.find((one) => words.endsWith(turnWords(fr, one)));
      if (name && drawn(game).texts().includes(fr.parts[1])) play(game, name, true);
      advance(game, 0.6);
    }
    expect([...seen]).toEqual(fr.parts.slice(1));
    expect(game.outcome.value).toMatchObject({ result: 'finished' });
    expect(game.outcome.value!.message).toContain(fr.steps[lecon].toLowerCase());
  }, 60_000);

  it('answer to a whole cube that is turned the wrong way, and to one that nobody asked for', () => {
    // A position whose first idea is a turn of the whole cube to one side.
    for (let seed = 1, found = 0; found < 2 && seed < 60; seed++) {
      const game = open({ mode: 'apprendre', lecon: 'cross', boutons: 'oui' }, seed);
      touch(game, fr.buttons.next);
      touch(game, fr.buttons.help);
      const words = game.status.value;
      const [left, right] = [turnWords(fr, 'y'), turnWords(fr, 'y\'')];
      if (words.endsWith(left) || words.endsWith(right)) {
        play(game, words.endsWith(left) ? 'y\'' : 'y', true);
        expect(game.status.value).toBe(`${fr.wrongWay} ${turnWords(fr, 'y2')}`);
      } else {
        // The words that named a side are said again for the side that is now there.
        play(game, 'y', true);
        expect(Object.values(fr.see).some((see) => game.status.value.startsWith(see)) || game.status.value.startsWith(fr.around) || game.status.value.endsWith(turnWords(fr, 'y'))).toBe(true);
      }
      found++;
    }
  });

  it('pieces: says each piece that the keys choose, and the turn of the cube', () => {
    const game = open({ mode: 'apprendre' }, 2);
    touch(game, fr.buttons.next);
    const said = new Set<string>();
    for (let i = 0; i < 19; i++) {
      press(game, 'right');
      said.add(game.status.value);
    }
    expect(said.size).toBe(19);
    expect([...said].every((text) => /^(Le centre|L’arête|Le coin) .+ : Entrée\.$/.test(text))).toBe(true);
    press(game, 'up');
    expect(game.status.value).toBe(turnWords(fr, 'y'));
  });

  it('pieces: asks to touch a centre, an edge, a corner, then to find three pieces', () => {
    const game = open({ mode: 'apprendre' }, 2);
    expect(game.chapter!.value).toEqual({ name: fr.steps.pieces, count: '1/7' });
    touch(game, fr.buttons.next);
    expect(game.status.value).toBe(fr.first.touch[0]);
    const { cell, corner } = netOf(layoutOf(free, false, true).cube);
    const front = corner(2);
    const place = (column: number, row: number) => tap(game, front.x + (column + 1.5) * cell, front.y + (row + 1.5) * cell);
    place(-1, -1);
    expect(game.status.value).toMatch(/^Là, c’est le coin/);
    for (const [column, row] of [[0, 0], [1, 0], [1, 1]] as const) {
      place(column, row);
      expect(game.status.value).toBe(fr.first.yes);
      advance(game, 2);
    }
    expect(drawn(game).texts()).toContain(fr.parts[2]);
    // Every place of the flat cube, until it is the right piece.
    for (let i = 0; i < 400 && !game.outcome.value; i++) {
      tap(game, 20 + (i % 13) * 26, 112 + (Math.floor(i / 13) % 14) * 25);
      if (game.status.value === fr.first.yes) advance(game, 2);
    }
    expect(game.outcome.value).toMatchObject({ result: 'finished' });
  });
});

describe('what is seen', () => {
  it('keeps every button at 44 px on the narrowest phone, and apart from the cube', () => {
    // 320 x 568: 296 px for 360 units. 640 x 360: 276 px for 520 units.
    const phone = { x: 0, y: -62, width: 360, height: 596 };
    const side = { x: -400, y: 0, width: 1160, height: 520 };
    const tablet = { x: -334, y: 0, width: 1027, height: 520 };
    for (const [box, px] of [[phone, 296 / 360], [side, 276 / 520], [tablet, 1.2], [free, 296 / 360]] as const) for (const padded of [false, true]) for (const told of [false, true]) {
      const layout = layoutOf(box, padded, told);
      const buttons = [...layout.buttons, ...layout.pad];
      for (const one of buttons) {
        expect(Math.min(one.width, one.height) * px, JSON.stringify([box, padded, told, one])).toBeGreaterThanOrEqual(43.9);
        expect(one.x).toBeGreaterThanOrEqual(box.x);
        expect(one.x + one.width).toBeLessThanOrEqual(box.x + box.width + 0.01);
        expect(one.y + one.height).toBeLessThanOrEqual(box.y + box.height);
        const { cube, panel } = layout;
        for (const other of [cube, panel]) expect(one.x >= other.x + other.width || one.x + one.width <= other.x || one.y >= other.y + other.height || one.y + one.height <= other.y, JSON.stringify([one, other])).toBe(true);
      }
      if (layout.wide) expect(layout.cube.height).toBeGreaterThan(box.height * 0.95);
    }
  });

  it('leaves the top of a phone on its side to the message of the page, and the whole cube on the screen', () => {
    // 740 x 360: 276 px for 520 units, under 72 px. The message ends at 102 px.
    const px = 276 / 520;
    const view = createView3D();
    for (const padded of [false, true]) {
      view.fit(layoutOf({ x: -518, y: 0, width: 1396, height: 520 }, padded, false).cube);
      const heights = [-1.56, 1.56].flatMap((x) => [-1.56, 1.56].flatMap((y) => [-1.56, 1.56].map((z) => {
        const out = { x: 0, y: 0 };
        view.spot(0, [x, y, z], out);
        return 72 + out.y * px;
      })));
      expect(Math.min(...heights)).toBeGreaterThan(102);
      expect(Math.max(...heights)).toBeLessThan(350);
    }
  });

  it('tells two colours apart by their light too, or by their sign', () => {
    const signs = new Set(LACQUERS.map((color) => color.join()));
    expect(signs.size).toBe(6);
    // The three that look alike without red: plum, coral and teal are a dark one and two others that differ by the sign alone.
    expect(contrast(LACQUERS[0], LACQUERS[1])).toBeGreaterThan(1.7);
    expect(contrast(LACQUERS[3], LACQUERS[2])).toBeGreaterThan(1.6);
  });

  it('draws both themes, still or not, without a fault', () => {
    for (const theme of [testTheme, darkTestTheme]) for (const reducedMotion of [false, true]) {
      const game = open({ vue: '3d', mode: 'apprendre', lecon: 'cross', signes: 'forts' }, 3);
      for (let i = 0; i < 20; i++) {
        advance(game, 0.31);
        const r3 = createRecordingRenderer3D({ ...VIEW, theme, reducedMotion }).record(game);
        expect(r3.stats().drawCalls).toBeLessThanOrEqual(30);
        expect(r3.stats().triangles).toBeLessThan(40_000);
        game.render(Object.assign(createRecordingRenderer({ ...VIEW, reducedMotion }), { theme }));
      }
    }
  });
});
