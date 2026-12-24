// The pinball draws once what does not move, and keeps it. Here the device slows down and comes back, with the real renderer on a card that takes notes:
// each picture must be the one of a renderer that has known no other level, and nothing may stay behind.
import { afterEach, expect, it, vi } from 'vitest';
import { STEP, testTheme } from '../../core/testing';
import { type Level, QUALITY_KEY } from '../../gl3d/quality';
import { setup } from '../../gl3d/testContext';
import { compile } from './physics';
import { createRound } from './rules';
import { TABLES, type TableName } from './tables';
import { solidView } from './testing/parts';

afterEach(() => vi.unstubAllGlobals());

type Numbers = ArrayLike<number>;
/** A number that two different lists do not share. */
function digest(list: Numbers, length = list.length): number {
  let sum = length;
  for (let i = 0; i < length; i++) sum = (Math.imul(sum, 31) + Math.round(list[i] * 4096)) | 0;
  return sum;
}

/** The number of a shader is the same for every card. */
const shaders: string[] = [];

/** What a graphics card holds, from the calls that it receives. */
function cardOf({ calls, sources }: ReturnType<typeof setup>) {
  const alive = new Set<unknown>();
  /** What each buffer holds, and which buffers each vertex array reads. */
  const held = new Map<unknown, number>();
  const read = new Map<unknown, unknown[]>();
  const bound = new Map<unknown, unknown>();
  /** What each map shows since it was last cleared: models and how many, without their places. */
  const inside = new Map<unknown, string[]>();
  const wrong: string[] = [];
  let sent = 0;
  const use = (thing: unknown, name: string) => {
    if (thing && !alive.has(thing)) wrong.push(name);
  };
  /** Takes the calls since the last time: one line for each thing on the screen, then what the maps show. */
  function look() {
    const picture: string[] = [];
    sent = 0;
    for (const { name, args, made } of calls) {
      if (made) alive.add(made);
      else if (name.startsWith('delete')) {
        alive.delete(args[0]);
        held.delete(args[0]);
        inside.delete(args[0]);
      } else if (name === 'bindVertexArray' || name === 'useProgram') {
        use(args[0], name);
        bound.set(name, args[0]);
      } else if (/^bind(Buffer|Texture|Framebuffer)$/.test(name)) {
        use(args[1], name);
        bound.set(args[0], args[1]);
      } else if (name === 'vertexAttribPointer') {
        const array = bound.get('bindVertexArray');
        read.set(array, [...(read.get(array) ?? []), bound.get('ARRAY_BUFFER'), bound.get('ELEMENT_ARRAY_BUFFER')]);
      } else if (name === 'bufferData' && typeof args[1] !== 'number') {
        held.set(bound.get(args[0]), digest(args[1] as Numbers, args[4] as number | undefined));
        if (args[2] === 'STATIC_DRAW' && args[0] === 'ELEMENT_ARRAY_BUFFER') sent += (args[1] as Numbers).length / 3;
      } else if (name === 'blitFramebuffer') inside.set(bound.get('DRAW_FRAMEBUFFER'), [...inside.get(bound.get('READ_FRAMEBUFFER'))!]);
      else if (name === 'clear' && bound.get('FRAMEBUFFER')) inside.set(bound.get('FRAMEBUFFER'), []);
      else if (name === 'drawElementsInstanced') {
        const buffers = [...new Set(read.get(bound.get('bindVertexArray')))];
        for (const buffer of buffers) use(buffer, name);
        const source = sources.get(bound.get('useProgram'))!;
        if (!shaders.includes(source)) shaders.push(source);
        const map = bound.get('FRAMEBUFFER');
        const [mould, ...places] = buffers.map((buffer) => held.get(buffer));
        if (map) inside.get(map)!.push(`${mould} ${args[4]}`);
        else picture.push([shaders.indexOf(source), args[1], args[4], mould, ...places].join(' '));
      }
    }
    calls.length = 0;
    return { screen: picture, maps: [...inside.values()] };
  }
  return {
    look,
    wrong,
    get sent() { return sent; },
    alive,
  };
}

const VIEW = { width: 360, height: 592 };

/** One opened view of the pinball. `level`: what the device has proved to need, the best level for a new one. */
function open(name: TableName, level: Level = 'high') {
  let now = 1000;
  vi.stubGlobal('performance', { now: () => now });
  const kept = new Map([[QUALITY_KEY, JSON.stringify({ level, since: Date.now(), last: null, best: null, falls: 0, wait: 0, held: 0 })]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  const page = setup(true, undefined, undefined, VIEW);
  const { renderer } = page;
  const card = cardOf(page);
  const begin = () => {
    now += 20_000; // the end panel
    vi.stubGlobal('performance', { now: () => now });
    renderer.newRound();
    const round = createRound(compile(TABLES[name], 'classic'), 3);
    const view = solidView(round);
    round.sim.launch(1);
    /** One frame, `each` milliseconds after the last one: all that it draws. */
    const frame = (each = 16) => {
      now += each;
      round.update();
      view.see();
      view.update(STEP);
      renderer.frame((r) => r.rect(0, 0, 10, 10, testTheme.accent), (r3) => view.render(r3, null));
      return card.look();
    };
    return frame;
  };
  return { begin, card, renderer };
}

/** Every frame of a round on a device that stays at one level. */
function steady(name: TableName, level: Level, frames: number) {
  const { begin, card, renderer } = open(name, level);
  const frame = begin();
  const pictures = Array.from({ length: frames }, () => frame());
  expect(renderer.level).toBe(level);
  return { pictures, held: card.alive.size };
}

/** Enough for a level that is only tried to be kept. */
const FRAMES = 140;
/** More frames than a table has models to make again, one in a frame. */
const RENEWAL = 40;
const LEVELS = ['high', 'medium', 'low', 'plain'] as const;
const FLUID = () => 16;
const SLOW = () => 30;
const STUCK = (n: number) => (n > 20 && n < 30 ? 400 : 16);

it.each(['treasure-island', 'alice'] as const)('draws what a fresh renderer of the same level draws, in rounds that drop and climb: %s', (name) => {
  const fresh = Object.fromEntries(LEVELS.map((level) => [level, steady(name, level, FRAMES)])) as Record<Level, ReturnType<typeof steady>>;
  /** Plays a round where each frame takes the time that `cost` gives, and returns the levels that it went through. */
  const play = ({ begin, card, renderer }: ReturnType<typeof open>, cost: (n: number) => number) => {
    const levels: Level[] = [];
    const frame = begin();
    /** After another cut: frames that may still have models of the last one. Each of them must bring a new model, those that are seen for the first time as well. */
    let coming = 0;
    /** Models that were made again are drawn after the others: the same things in another order, which the depth of the picture does not show. */
    let moved = false;
    const things = (screen: readonly string[]) => (moved ? [...screen].sort() : screen);
    for (let n = 0; n < FRAMES; n++) {
      const picture = frame(cost(n));
      const level = renderer.level!;
      const changed = levels.at(-1) !== level;
      if (changed) {
        const before = levels.at(-1);
        levels.push(level);
        // The same table is made again for another cut only: high and medium share theirs.
        const other = !(before === 'high' && level === 'medium');
        if (before) expect(card.sent > 0, `${before} to ${level}`).toBe(other);
        if (before && other) [coming, moved] = [RENEWAL, true];
      }
      if (coming > 0 && card.sent > 0) {
        coming--;
        continue;
      }
      const right = fresh[level].pictures[n];
      expect(things(picture.screen), `${level}, frame ${n}`).toEqual(things(right.screen));
      expect(picture.maps, `maps of ${level}, frame ${n}`).toEqual(right.maps);
      expect(picture.maps.length > 0).toBe(level === 'high' || level === 'medium');
    }
    expect(card.wrong).toEqual([]);
    // Less when the first frames of the round, at another level, had things that do not come back.
    expect(card.alive.size, 'what stays on the card').toBeLessThanOrEqual(fresh[renderer.level!].held);
    return levels;
  };

  for (const rounds of [
    // One level after the other, a round at the level that is left, then the best one again: tried in vain, or for good.
    [[SLOW, 'high', 'medium', 'low'], [FLUID, 'low'], [SLOW, 'high', 'low']],
    [[SLOW, 'high', 'medium', 'low'], [FLUID, 'low'], [FLUID, 'high'], [FLUID, 'high']],
    // At once to the last level, for this round only.
    [[STUCK, 'high', 'plain'], [FLUID, 'high'], [STUCK, 'high', 'plain']],
  ] as const) {
    const opened = open(name);
    const held = rounds.map(([cost, ...levels]) => {
      expect(play(opened, cost)).toEqual(levels);
      return opened.card.alive.size;
    });
    // A round that drops as the first one did leaves no more than it.
    if (rounds.at(-1) !== rounds[0] && rounds.at(-1)!.join() === rounds[0].join()) expect(held.at(-1), 'what stays on the card').toBe(held[0]);
  }
});
