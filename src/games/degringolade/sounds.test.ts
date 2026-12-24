import { afterEach, expect, it, vi } from 'vitest';
import type { HeldSound } from '../../core/contract';
import { createTestContext } from '../../core/testing';
import { withParts } from '../../core/parts';
import game from './index';
import { KEY } from './memory';
import paris from './parts/paris';
import { createRace } from './rules';
import { createHum, soundOf } from './sounds';
import { KARTS, type KartId } from './state';
import './testCircuit';

afterEach(() => { vi.unstubAllGlobals(); });

const module = withParts(game, () => paris);

/** One race of one lap, with a thumb that sways: what it left on the device, and what was heard. */
function race(sounds: boolean) {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  const heard: string[] = [];
  const held: Record<HeldSound, { level: number; rate: number }[]> = { motor: [], tyres: [], wind: [] };
  const instance = module.create(createTestContext({ seed: 5, meta: module.meta, options: { tours: '1', vitesse: 'normal' }, ...(sounds && {
    sound: (name) => { heard.push(name); },
    hold: (name, level, rate = 1) => { held[name].push({ level, rate }); },
  }) }));
  const names = new Set<string>();
  for (let i = 0; i < 60 * 200 && !instance.outcome.value; i++) {
    if (i % 90 === 0) instance.input({ type: 'pointer', phase: 'down', x: 180, y: 400 });
    if (i % 90 === 10) instance.input({ type: 'pointer', phase: 'move', x: i % 180 < 90 ? 250 : 110, y: 400 });
    // The other thumb slides.
    if (i % 90 === 14 || i % 90 === 60) instance.input({ type: 'pointer', phase: i % 90 === 14 ? 'down' : 'up', x: 284, y: 434, finger: 1 });
    if (i % 90 === 70) instance.input({ type: 'pointer', phase: 'up', x: 180, y: 400 });
    instance.update(1 / 60);
    names.add(`${instance.chapter!.value.name}${instance.chapter!.value.count}`);
  }
  return { kept: kept.get(KEY), message: instance.outcome.value?.message, heard, held, names: [...names] };
}

it('changes nothing in a race: same time, same trace, with the sounds and without them', () => {
  const [silent, loud] = [race(false), race(true)];
  expect(silent.kept).toContain('trace');
  expect(loud.kept).toBe(silent.kept);
  expect(loud.message).toBe(silent.message);
  expect(loud.heard).toContain('low');
  for (const list of Object.values(loud.held)) {
    expect(list.length).toBeGreaterThan(60 * 20);
    expect(list.every(({ level, rate }) => level >= 0 && level <= 1 && rate > 0.4 && rate < 3)).toBe(true);
    expect(list.some(({ level }) => level > 0.3)).toBe(true);
  }
  // The name of the game goes once the race has started.
  expect(silent.names).toEqual([module.meta.title, 'Tour 1 sur 1']);
}, 60_000);

it('gives each stage of a slide a higher note', () => {
  expect([1, 2, 3].map((amount) => soundOf({ type: 'stage', kart: 0, amount }))).toEqual(['low', 'middle', 'high']);
});

it('has a motor that rises with the speed, goes back when it is steady, and has a voice for each machine', () => {
  const motorOf = (id: KartId) => {
    const { karts: [kart], level } = createRace({ circuit: 'paris', level: 'normal', seed: 1, karts: [{ kart: id, pilot: 'nox' }] });
    let now = { level: 0, rate: 0 };
    const hum = createHum((name, loud, rate = 1) => { if (name === 'motor') now = { level: loud, rate }; }, level, kart);
    return (speed: number, seconds: number) => {
      kart.vs = speed;
      for (let i = 0; i < seconds * 60; i++) hum(false, 0, 1 / 60);
      return now;
    };
  };
  const motor = motorOf('lame');
  const [slow, pulls, steady] = [motor(5, 1), motor(30, 0.1), motor(30, 8)];
  expect(pulls.rate).toBeGreaterThan(slow.rate);
  expect(pulls.level).toBeGreaterThan(0.8);
  expect(steady.level).toBeLessThan(0.45);
  const rates = (Object.keys(KARTS) as KartId[]).map((id) => motorOf(id)(30, 1).rate);
  expect(new Set(rates.map((rate) => rate.toFixed(2))).size).toBe(rates.length);
});
