// The pinball draws once what does not move, and keeps it. Here the device slows down and comes back, with the real renderer on a card that takes notes:
// each picture must be the one of a renderer that has known no other level, and nothing may stay behind.
import { afterEach, expect, it, vi } from 'vitest';
import { STEP, testTheme } from '../../core/testing';
import { type Level, QUALITY_KEY } from '../../gl3d/quality';
import type { Scene } from '../../gl3d/scene';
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
  const stored = new Map([[QUALITY_KEY, JSON.stringify({ level, since: Date.now(), last: null, best: null, falls: 0, wait: 0, held: 0 })]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  const page = setup(true, undefined, undefined, VIEW);
  const { renderer } = page;
  const card = cardOf(page);
  let scene: Scene | null = null;
  /** The models and the shapes that the renderer keeps, by name. */
  const kept = () => {
    const { stills, meshes, batches } = scene as unknown as { stills: Map<string, unknown>; meshes: Map<unknown, unknown>[]; batches: unknown[] };
    return { names: [...stills.keys()], meshes: meshes.reduce((sum, { size }) => sum + size, 0), batches: batches.length };
  };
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
      renderer.frame((r) => r.rect(0, 0, 10, 10, testTheme.accent), (r3) => {
        scene = r3 as Scene;
        view.render(r3, null);
      });
      return card.look();
    };
    return frame;
  };
  return { begin, card, renderer, kept };
}

/** Every frame of a round on a device that stays at one level. */
function steady(name: TableName, level: Level, frames: number) {
  const { begin, card, renderer, kept: keptNow } = open(name, level);
  const frame = begin();
  const pictures = Array.from({ length: frames }, () => frame());
  expect(renderer.level).toBe(level);
  return { pictures, held: card.alive.size, kept: keptNow() };
}

/** Enough for a level that is only tried to be kept. */
const FRAMES = 140;
const LEVELS = ['high', 'medium', 'low', 'plain'] as const;
const FLUID = () => 16;
const SLOW = () => 30;
const STUCK = (n: number) => (n > 20 && n < 30 ? 400 : 16);

it.each(['treasure-island', 'alice'] as const)('draws what a fresh renderer of the same level draws, in rounds that drop and climb: %s', (name) => {
  const fresh = Object.fromEntries(LEVELS.map((level) => [level, steady(name, level, FRAMES)])) as Record<Level, ReturnType<typeof steady>>;
  /** Plays a round where each frame takes the time that `cost` gives, and returns the levels that it went through. */
  const play = ({ begin, card, renderer, kept }: ReturnType<typeof open>, cost: (n: number) => number) => {
    const levels: Level[] = [];
    const frame = begin();
    /** `Scene.still` puts a model that was made again after the others, where a fresh renderer has it in its first place. All of them are opaque, and the depth sorts them. From the shadows on, where things are seen through each other, the order must be the same. */
    const things = (screen: readonly string[]) => {
      const veils = screen.findIndex((line) => line.split(' ')[1] === '6');
      expect(veils).toBeGreaterThan(0);
      return [...screen.slice(0, veils).sort(), ...screen.slice(veils)];
    };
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
        // The clock stands still in a frame, so all the models are made again in this one, the hidden ones too small to be seen.
        if (before && other) continue;
      }
      const right = fresh[level].pictures[n];
      expect(things(picture.screen), `${level}, frame ${n}`).toEqual(things(right.screen));
      expect(picture.maps, `maps of ${level}, frame ${n}`).toEqual(right.maps);
      expect(picture.maps.length > 0).toBe(level === 'high' || level === 'medium');
    }
    expect(card.wrong).toEqual([]);
    // By name: no model is left over, and none is missing. Only the shapes of the balls and of their trail stay, one for each cut that was seen,
    // each with four things on the card at the most.
    const right = fresh[renderer.level!];
    const now = kept();
    const left = now.meshes - right.kept.meshes;
    expect(now.names.toSorted()).toEqual(right.kept.names.toSorted());
    expect(left).toBeLessThanOrEqual(5);
    expect(now.batches - right.kept.batches).toBe(left);
    expect(card.alive.size, 'what stays on the card').toBeLessThanOrEqual(right.held + 4 * left);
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
    for (const [cost, ...levels] of rounds) expect(play(opened, cost)).toEqual(levels);
  }
});
