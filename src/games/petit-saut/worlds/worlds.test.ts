import { describe, expect, it } from 'vitest';
import { CART_SIZES, type Kind, LOG_SIZES } from '../rules';
import { FIRST } from '../obstacles/first';
import { WORLDS } from '.';
import { WORLD_IDS } from './ids';
import { NAMES } from './names';
import { COMMON_PAINT, LANTERN } from './shared';

describe('worlds as data', () => {
  it('has a file for each name, in the same order', () => {
    expect(WORLDS.map(({ id }) => id)).toEqual([...WORLD_IDS]);
  });

  it.each(WORLDS.map((world) => [world.id, world] as const))('writes texts that fit, in both languages: %s', (_, { id, texts }) => {
    for (const { name, record, ahead, splash, twist, chapters } of [{ ...texts.fr, ...NAMES[id].fr }, { ...texts.en, ...NAMES[id].en }]) {
      for (const status of [...Object.values(ahead), splash]) expect(status.length, status).toBeLessThanOrEqual(38);
      for (const chapter of Object.values(chapters)) expect(chapter.length, chapter).toBeLessThanOrEqual(24);
      expect(name.length, name).toBeLessThanOrEqual(22);
      expect(record.length, record).toBeLessThanOrEqual(16);
      expect(twist.length, twist).toBeLessThanOrEqual(100);
    }
  });

  it.each(WORLDS.map((world) => [world.id, world] as const))('names a colour for each letter of its drawings: %s', (_, world) => {
    const known = new Set([...Object.keys(world.paint), ...Object.keys(COMMON_PAINT)]);
    const kinds: Kind[] = [1, 2, 3];
    const { body, limb } = world.flyer.rig;
    const twins = [
      ...Object.values(world.blocks), ...world.decor, ...world.sides, ...world.behind, ...world.far, ...Object.values(world.traps), ...(world.wall ? [world.wall] : []), world.spring, LANTERN, body,
      ...(limb ? [limb] : []),
      ...CART_SIZES.flatMap((size) => kinds.flatMap((kind) => [world.cart(size, kind, false), world.cart(size, kind, true)])),
      ...LOG_SIZES.flatMap((size) => [world.float(size, false), world.float(size, true)]),
    ];
    for (const { soft, cubes } of twins) {
      const letters = [...soft.map((part) => part[1]), ...cubes.flatMap(([, , rows]) => [...rows.replace(/[\s._]/g, '')])];
      for (const letter of new Set(letters)) expect(known, letter).toContain(letter);
    }
  });

  it('gives each world its own light and grounds', () => {
    for (const read of [(world: (typeof WORLDS)[number]) => world.light.sky, (world: (typeof WORLDS)[number]) => world.ground.meadow.base]) {
      expect(new Set(WORLDS.map(read)).size).toBe(WORLDS.length);
    }
    for (const { light } of WORLDS) {
      // From the top left, behind the scene: fronts are always darker than tops.
      expect(light.sun[0]).toBeLessThan(0);
      expect(light.sun[1]).toBeGreaterThan(0);
      expect(light.sun[2]).toBeLessThan(0);
    }
  });
});

it('draws every obstacle: those of the first worlds from the game, those of a newer world from its own part', async () => {
  const later = (await import('../later')).default;
  // Leaves that are only made of what floats.
  const plain = ['pads'];
  for (const world of WORLDS) {
    const { traps = [] } = world.course;
    for (const kind of traps) if (!plain.includes(kind)) expect((world.obstacles ?? FIRST)[kind], `${world.id}, ${kind}`).toBeDefined();
    const first = world === WORLDS[0] || later.includes(world);
    expect(world.obstacles === undefined, world.id).toBe(first);
    if (!first) for (const kind of traps) expect(FIRST[kind], `${kind} would weigh in the game too`).toBeUndefined();
  }
});
