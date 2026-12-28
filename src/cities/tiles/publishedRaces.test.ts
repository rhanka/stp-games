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
import { edgeAt, VERGE } from '../../games/degringolade/track';

const parts = { paris, cartoon, paris1900, plage, jungle, col };
const karts = [
  { kart: 'lame', pilot: 'nox' }, { kart: 'frelon', pilot: 'vesper' },
  { kart: 'comete', pilot: 'moka' }, { kart: 'bulldog', pilot: 'bison' },
] as const;

it('matches the published race fingerprints across all six selectable tracks', () => {
  const fingerprints = Object.fromEntries(Object.entries(parts).map(([name, { circuit }]) => {
    addCircuit(circuit);
    const race = createRace({ circuit: circuit.id, level: 'normal', seed: 27, laps: 1, karts });
    const track = trackOf(circuit.id);
    const digest = createHash('sha256');
    const record = (data: unknown) => digest.update(JSON.stringify(data, (_, value) =>
      typeof value === 'number' ? Math.round(value * 100_000) / 100_000 : value));
    // Probe just past the rough threshold before the wall correction runs.
    const shoulder = createRace({ circuit: circuit.id, level: 'normal', seed: 27, karts: [karts[0]] });
    shoulder.time = DT;
    Object.assign(shoulder.karts[0], { s: 10, d: edgeAt(track, 10, 1) + VERGE + 0.05, vs: 32 });
    step(shoulder, [{ pull: 0, slide: false, use: false, held: false }]);
    record(shoulder);
    for (let tick = 0; tick < 240 / DT && !isOver(race); tick++) {
      step(race, []);
      if (tick % 30 === 0 || race.events.length || isOver(race)) record(race);
    }
    expect(isOver(race), name).toBe(true);
    return [name, digest.digest('hex')];
  }));
  expect(fingerprints).toEqual({
    paris: '2d54f82eda02e1b64cd6f0ba70cce9be819f70c7cbde4726eb02c90b6e536335',
    cartoon: '2d54f82eda02e1b64cd6f0ba70cce9be819f70c7cbde4726eb02c90b6e536335',
    paris1900: '7b4a623d40c4e79f6687c93104097d1fdfd683c17671b4bf84d505b0f98b3eef',
    plage: '3832bdeabdf19ecf6ca3b8d15cff091e6dea59f818f06ad5b4ff2639cb304fcb',
    jungle: 'f1fcd14f997d7d53de050dcaa230069b8a8d0c090dd8ce0aee96340c79471195',
    col: 'af38361a84c52eb23e947e9f20b398ec605614b9f1007dc9c6e20273dd3ef4ec',
  });
});
