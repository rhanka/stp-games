import { describe, expect, it } from 'vitest';
import audit from '../../../debug/city-data/paris-grand-loop.json';
import { DT } from '../../games/degringolade/maths';
import { isOver } from '../../games/degringolade/rules';
import { BOOSTS, KARTS, LEVELS } from '../../games/degringolade/state';
import { placeAt } from '../../games/degringolade/track';
import { CHASE_BACK, CHASE_UP, GrandChase } from './grandChase';
import { GrandContacts } from './grandContacts';
import { advanceGrandRace, GRAND_PLAYER, grandDrivers, installGrandRace, newGrandRace } from './grandRace';
import type { RoadMetre } from './grandRoad';

const metres = audit.driving.metres as unknown as readonly RoadMetre[];
const { track, line } = installGrandRace(metres);

describe('Grands Boulevards driving', () => {
  it('limits sideways motion with ten sustained or erratic steering styles', () => {
    const largestSteps: number[] = [];
    for (const side of [-1, 1]) for (let style = 0; style < 5; style++) {
      const seed = style + 1;
      const race = newGrandRace(seed), rivals = grandDrivers(track, line, seed);
      const kart = race.karts[GRAND_PLAYER];
      let largest = 0;
      for (let tick = 0; tick < 60 * 380 && kart.finish === null; tick++) {
        const before = kart.d;
        const pull = style < 2 ? 100 : style === 2 ? 62 : Math.floor(tick / (style === 3 ? 17 : 169)) % 2 ? 100 : -100;
        advanceGrandRace(race, rivals, { pull: side * pull, slide: style % 2 === 1, held: true, use: style === 4 });
        largest = Math.max(largest, Math.abs(kart.d - before));
      }
      expect(kart.finish, `side ${side}, style ${style}`).not.toBeNull();
      largestSteps.push(largest);
    }
    // Compare a sideways tick with a full-speed tick on this flat course.
    const stepAtFullBoost = LEVELS.normal.top * KARTS.lame.top * BOOSTS.can.top * DT;
    const distances = largestSteps.map((step) => step.toFixed(3)).join(', ');
    expect(Math.max(...largestSteps), `per style (m) ${distances}`).toBeLessThanOrEqual(stepAtFullBoost);
  });

  it('gives a gentle contact a single cue before the shared bump threshold', () => {
    const race = newGrandRace(1), driver = grandDrivers(track, line, 1), effects = new GrandContacts();
    const me = race.karts[GRAND_PLAYER], other = race.karts[GRAND_PLAYER + 1];
    race.time = 2;
    Object.assign(me, { s: 80, d: 0, vs: 10 });
    Object.assign(other, { s: 80, d: 1.85, vs: 10 });
    advanceGrandRace(race, driver, null, (a, b) => effects.touch(race, track, a, b, true));
    expect(race.events.some(({ type }) => type === 'bump')).toBe(false);
    expect(effects.buffer).toHaveLength(1);
    effects.touch(race, track, GRAND_PLAYER, GRAND_PLAYER + 1, true);
    expect(effects.buffer).toHaveLength(1);
  });

  it('completes three laps with the entire eight-kart pack', () => {
    const seed = 7, race = newGrandRace(seed), driver = grandDrivers(track, line, seed);
    const camera = new GrandChase();
    const position = { ...camera.player };
    camera.follow(track, race.karts, 10);
    let ticks = 0, blocked = 0, run = 0, longest = 0, cut = 0;
    do {
      advanceGrandRace(race, driver, null);
      camera.follow(track, race.karts, DT);
      if (race.time < 0 || race.karts[GRAND_PLAYER].finish !== null) continue;
      ticks++;
      if (camera.cuts.size) cut++;
      const obstruction = race.karts.some((other, seat) => {
        if (seat === GRAND_PLAYER || camera.cuts.has(seat)) return false;
        placeAt(position, track, other.s, other.d, other.y);
        const dx = position.x - camera.player.x, dz = position.z - camera.player.z;
        const along = ((camera.x - camera.player.x) * dx + (camera.z - camera.player.z) * dz) / CHASE_BACK;
        const across = Math.sqrt(Math.max(0, dx * dx + dz * dz - along * along));
        const eyeLine = camera.player.y + 0.88 + (CHASE_UP - 0.88) * along / CHASE_BACK;
        return along > 0.8 && along < CHASE_BACK && across < 1.55 && eyeLine - position.y < 1.69;
      });
      run = obstruction ? run + 1 : 0;
      blocked += Number(obstruction);
      longest = Math.max(longest, run);
    } while (race.time < 240 && !isOver(race));
    expect(isOver(race)).toBe(true);
    expect(race.karts.every(({ s }) => s >= 3 * track.length)).toBe(true);
    expect(cut).toBeGreaterThan(0);
    expect(blocked / ticks).toBeLessThan(0.03);
    expect(longest * DT).toBeLessThanOrEqual(1);
  });
});
