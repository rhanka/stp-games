import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { addCircuit, trackOf } from '../../games/degringolade/circuits';
import { DT } from '../../games/degringolade/maths';
import cartoon from '../../games/degringolade/parts/cartoon';
import col from '../../games/degringolade/parts/col';
import jungle from '../../games/degringolade/parts/jungle';
import paris from '../../games/degringolade/parts/paris';
import paris1900 from '../../games/degringolade/parts/paris1900';
import plage from '../../games/degringolade/parts/plage';
import { createRace, isOver, step } from '../../games/degringolade/rules';
import { LEVELS } from '../../games/degringolade/state';
import { VERGE } from '../../games/degringolade/track';

const parts = { paris, cartoon, paris1900, plage, jungle, col };
const karts = [
  { kart: 'lame', pilot: 'nox' }, { kart: 'frelon', pilot: 'vesper' },
  { kart: 'comete', pilot: 'moka' }, { kart: 'bulldog', pilot: 'bison' },
] as const;

// V8 math differs between Node 22 and 24. Both sets of exact digests come from origin/main at 265055361.
const publishedRaces = {
  paris: 'b44fc30da7b9f5b58b8e167a34bb975c1542013813123ce7e13fbf0ac0d2eeea',
  cartoon: 'b44fc30da7b9f5b58b8e167a34bb975c1542013813123ce7e13fbf0ac0d2eeea',
  paris1900: 'da976083902d0debd0a8ce5f9f42479c13a82ca487946620f59ae174d31c9318',
  plage: '99bb4c5b80123e3c789dc0144b7a6f1827c609539659080d575787394830f73f',
  jungle: '58108ff6f5ebf734ea94386f0b9363da8b9eb92bb98b44f5f14ed2fb6341b6b3',
  col: 'c4f51d3121af263ea81fc0c8c0747074fbfe51371ad96b90a0eb8e6a2892593d',
};
const node22Races = {
  ...publishedRaces,
  paris: '00852de8b6bde08a42b059602c313579a0f3e62bcdab384a8e89808b32a5bfc6',
  cartoon: '00852de8b6bde08a42b059602c313579a0f3e62bcdab384a8e89808b32a5bfc6',
  paris1900: 'bb1db1e7b0462208f4a81d9826d7d3453b406291c7b384cca990f80380f7a6dc',
};

it('matches the published race fingerprints across all six selectable tracks', () => {
  const fingerprints = Object.fromEntries(Object.entries(parts).map(([name, { circuit }]) => {
    addCircuit(circuit);
    const race = createRace({ circuit: circuit.id, level: 'normal', seed: 27, laps: 1, karts });
    const track = trackOf(circuit.id);
    const digest = createHash('sha256');
    const record = (data: unknown) => digest.update(JSON.stringify(data));
    const shoulder = createRace({ circuit: circuit.id, level: 'normal', seed: 27, karts: [karts[0]] });
    shoulder.time = DT;
    Object.assign(shoulder.karts[0], { s: 10, d: track.half[10] + VERGE + 0.05, vs: 32 });
    step(shoulder, [{ pull: 0, slide: false, use: false, held: false }]);
    record(shoulder);
    for (let tick = 0; tick < 240 / DT && !isOver(race); tick++) {
      step(race, []);
      if (tick % 30 === 0 || race.events.length || isOver(race)) record(race);
    }
    expect(isOver(race), name).toBe(true);
    return [name, digest.digest('hex')];
  }));
  expect(fingerprints).toEqual(process.versions.node.split('.')[0] === '22' ? node22Races : publishedRaces);
});

it('matches published handling at both sides of the rough threshold, during recovery and on hard and night bends', () => {
  expect(LEVELS.fou.pace).toBe(0.953061);
  expect(LEVELS.nuit.wet).toBe(1.2);
  const fingerprints = Object.fromEntries(Object.entries(parts).map(([name, { circuit }]) => {
    addCircuit(circuit);
    const track = trackOf(circuit.id);
    const bend = track.bend.findIndex((value, i) => Math.abs(value) > 0.015 && i > 10);
    expect(bend, name).toBeGreaterThan(0);
    const probe = (level: 'normal' | 'fou' | 'nuit', s: number, d: number, helped = 0, pull = 0) => {
      const race = createRace({ circuit: circuit.id, level, seed: 27, karts: [karts[0]] });
      race.time = DT;
      const kart = race.karts[0];
      Object.assign(kart, { s, d, vs: 32, helped });
      step(race, [{ pull, slide: false, use: false, held: false }]);
      return [kart.vs, kart.vd, kart.curve].map((n) => Math.round(n * 100_000));
    };
  const edge = track.half[10] + VERGE;
    return [name, [
      ...probe('normal', 10, edge - 0.04), ...probe('normal', 10, edge + 0.05),
      ...probe('normal', 10, 0, 0.56, 80), ...probe('fou', bend, 0), ...probe('nuit', bend, 0),
    ]];
  }));
  const parisHandling = [3218664, 0, 0, 3136667, 0, 0, 3218591, 1824, 106, 3229625, 26649, -72, 3211190, 23316, -249];
  expect(fingerprints).toEqual({
    paris: parisHandling,
    cartoon: parisHandling,
    paris1900: [3218399, -198, 1, 3136667, -188, 1, 3218329, 1626, 107, 3229562, 26604, -72, 3211101, 23276, -248],
    plage: [3218476, 0, 0, 3136667, 0, 0, 3218402, 1824, 106, 3229641, 30802, -83, 3211153, 26948, -287],
    jungle: [3218664, 0, 0, 3136667, 0, 0, 3218592, 1824, 106, 3229690, 25750, -70, 3211298, 22529, -240],
    col: [3218594, 0, 0, 3136667, 0, 0, 3218521, 1824, 106, 5403766, -45295, 73, 4104631, -30271, 253],
  });
});

it('keeps race rules independent of the city preview build flag', () => {
  for (const path of ['track', 'rules', 'things']) {
    const source = readFileSync(new URL(`../../games/degringolade/${path}.ts`, import.meta.url), 'utf8');
    expect(source).not.toMatch(/(?:DEBUG_CITY_RACE|STP_CITY_DEBUG)/);
  }
});
