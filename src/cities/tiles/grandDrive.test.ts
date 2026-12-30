import { describe, expect, it } from 'vitest';
import audit from '../../../debug/city-data/paris-grand-loop.json';
import { DT } from '../../games/degringolade/maths';
import { isOver } from '../../games/degringolade/rules';
import { placeAt } from '../../games/degringolade/track';
import { CHASE_BACK, CHASE_UP, GrandChase, KART_OPACITY_FLOOR } from './grandChase';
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
        const before = race.karts.map(({ d }) => d);
        const pull = style < 2 ? 100 : style === 2 ? 62 : Math.floor(tick / (style === 3 ? 17 : 169)) % 2 ? 100 : -100;
        advanceGrandRace(race, rivals, { pull: side * pull, slide: style % 2 === 1, held: true, use: style === 4 });
        race.karts.forEach(({ d }, seat) => {
          if (race.events.some(({ type, kart }) => type === 'back' && kart === seat)) return;
          largest = Math.max(largest, Math.abs(d - before[seat]));
        });
      }
      expect(kart.finish, `side ${side}, style ${style}`).not.toBeNull();
      largestSteps.push(largest);
    }
    const distances = largestSteps.map((step) => step.toFixed(3)).join(', ');
    expect(Math.max(...largestSteps), `per style (m) ${distances}`).toBeLessThanOrEqual(0.5900001);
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

  it('collects the circuit pickups and leaves the ramp using shared race physics', () => {
    const enter = (s: number, d: number) => {
      const race = newGrandRace(7);
      race.time = 10;
      const kart = race.karts[GRAND_PLAYER];
      Object.assign(kart, { s: s - 0.4, d, vs: 36 });
      advanceGrandRace(race, grandDrivers(track, line, 7), { pull: 0, slide: false, held: false, use: false });
      return { kart, events: race.events };
    };
    expect(enter(track.boxes[0], 0).events).toContainEqual(expect.objectContaining({ type: 'box', kart: GRAND_PLAYER }));
    const nut = track.nuts[0], pad = track.pads[0];
    expect(enter(nut.s, nut.d).kart.nuts).toBe(1);
    expect(enter(pad.s, pad.d).kart.boosted).toBe('pad');
    expect(track.circuit.ramps).toHaveLength(1);
    const ramp = track.circuit.ramps[0];
    expect(enter(Math.round(ramp.at * track.length) + ramp.long, 0).kart.air).toBe(true);
  });

  it('completes three laps with the entire eight-kart pack', () => {
    const seed = 7, race = newGrandRace(seed), driver = grandDrivers(track, line, seed);
    const camera = new GrandChase();
    const position = { ...camera.player };
    camera.follow(track, race.karts, 10);
    let ticks = 0, blocked = 0, faded = 0;
    do {
      advanceGrandRace(race, driver, null);
      camera.follow(track, race.karts, DT);
      if (race.time < 0 || race.karts[GRAND_PLAYER].finish !== null) continue;
      ticks++;
      if (camera.veils.size) faded++;
      expect(Math.min(1, ...camera.veils.values())).toBeGreaterThanOrEqual(KART_OPACITY_FLOOR);
      const obstruction = race.karts.some((other, seat) => {
        if (seat === GRAND_PLAYER || (camera.veils.get(seat) ?? 1) <= 0.84) return false;
        placeAt(position, track, other.s, other.d, other.y);
        const dx = position.x - camera.player.x, dz = position.z - camera.player.z;
        const along = ((camera.x - camera.player.x) * dx + (camera.z - camera.player.z) * dz) / CHASE_BACK;
        const across = Math.sqrt(Math.max(0, dx * dx + dz * dz - along * along));
        const eyeLine = camera.player.y + 0.88 + (CHASE_UP - 0.88) * along / CHASE_BACK;
        return along > 0.8 && along < CHASE_BACK && across < 1.55 && eyeLine - position.y < 1.69;
      });
      blocked += Number(obstruction);
    } while (race.time < 240 && !isOver(race));
    expect(isOver(race)).toBe(true);
    expect(race.karts.every(({ s }) => s >= 3 * track.length)).toBe(true);
    expect(faded).toBeGreaterThan(0);
    expect(blocked / ticks).toBeLessThan(0.03);
  });

  it('fades only a rival in the sightline and keeps it visible through the full transition', () => {
    const race = newGrandRace(1);
    const karts = race.karts;
    const camera = new GrandChase();
    const rival = GRAND_PLAYER + 1;
    karts.forEach((kart, seat) => Object.assign(kart, { s: 80, d: seat === GRAND_PLAYER ? 0 : 3 }));
    camera.follow(track, karts, 10);
    Object.assign(karts[rival], { s: 78, d: 0 });
    camera.follow(track, karts, 0.1);
    expect(camera.veils.get(rival)).toBeCloseTo(0.64);
    camera.follow(track, karts, 0.1);
    expect(camera.veils.get(rival)).toBeCloseTo(KART_OPACITY_FLOOR);
    karts[rival].d = 2;
    camera.follow(track, karts, 0.1);
    expect(camera.veils.get(rival)).toBeCloseTo(0.64);
    camera.follow(track, karts, 0.11);
    expect(camera.veils.size).toBe(0);
  });
});
