/** Run the debug grid and the native race step without a browser or WebGL. */
import { readFile, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';
import { statistics, work } from './city-tiles-browser.mjs';

const load = async (file) => (await runnerImport('src/' + file + '.ts', { configFile: false })).module;
const { advanceGrandRace, grandDrivers, GRAND_PLAYER, installGrandRace, newGrandRace } = await load('cities/tiles/grandRace');
const { CHASE_BACK, CHASE_UP, GrandChase, KART_OPACITY_FLOOR } = await load('cities/tiles/grandChase');
const { DT } = await load('games/degringolade/maths');
const { edgeAt, placeAt } = await load('games/degringolade/track');
const audit = JSON.parse(await readFile('debug/city-data/paris-grand-loop.json', 'utf8'));
const route = audit.routes.find(({ id }) => id === audit.driving.road);
const { track, line, street, racingStation } = installGrandRace(audit.driving.metres);
const roadAt = (s) => route.sourceRoads[street(s)];
const streetName = (s) => roadAt(s).street;
const onWidth = (name, width) => (s) => {
  const road = roadAt(s);
  return road.street === name && road.recordedWidth === width;
};
const count = Number(process.argv[2] ?? 24);
const reviewSeed = 7;
const braking = { Scribe: [545, 630], Auber: [720, 835], Drouot: [1538, 1645] };
const twoWide = {
  Richelieu: (s) => racingStation(s) >= 1561 && racingStation(s) <= 1610,
  Halévy: onWidth('Rue Halévy', 9),
  Haussmann: onWidth('Boulevard Haussmann', 10.5),
};
const overtakeTotals = {};
const runs = [];
const allLaps = [];
for (let seed = 1; seed <= count; seed++) {
  const race = newGrandRace(seed), driver = grandDrivers(track, line, seed);
  const laps = race.karts.map(() => []);
  const splits = race.karts.map(() => 0);
  const off = race.karts.map(() => false);
  const pairPositions = new Map();
  const streetPasses = {};
  const alongside = Object.fromEntries(Object.keys(twoWide).map((key) => [key, { frames: 0, laps: new Set() }]));
  const lastContact = new Map();
  const camera = new GrandChase(), rival = { ...camera.player };
  camera.follow(track, race.karts, 10);
  let viewed = 0, raw = 0, faded = 0, occluded = 0, longest = 0, streak = 0;
  let rawLongest = 0, rawStreak = 0;
  let hiddenHits = 0, playerHits = 0, veiledHits = 0, maxStep = 0, minOpacity = 1;
  const speeds = Object.fromEntries(Object.keys(braking).map((name) => [name, [Infinity, Infinity]]));
  const brakingDetails = Object.fromEntries(Object.keys(braking).map((name) => [name, [null, null]]));
  let contacts = 0, bumps = 0, blocked = 0, recoveries = 0, exits = 0, wheelRuns = 0, wall = 0;
  const wheel = [...off];
  const slowFrames = laps.map(() => 0);
  let deepest = 0, worst = null;
  while (race.karts.some(({ finish }) => finish === null) && race.time < 280) {
    const previous = race.karts.map(({ s, finish, d }) => [s, finish, d]);
    advanceGrandRace(race, driver, null, (a, b) => {
      if (previous[a][1] !== null || previous[b][1] !== null) return;
      const pair = a * 8 + b;
      if (race.time - (lastContact.get(pair) ?? -Infinity) >= 0.12) {
        contacts++;
        if (a === GRAND_PLAYER || b === GRAND_PLAYER) {
          playerHits++;
          const opacity = camera.veils.get(a === GRAND_PLAYER ? b : a) ?? 1;
          veiledHits += Number(opacity < 1);
          hiddenHits += Number(opacity <= 0);
        }
      }
      lastContact.set(pair, race.time);
    });
    camera.follow(track, race.karts, DT);
    if (race.time < 0) continue;
    if (race.karts[GRAND_PLAYER].finish === null) {
      viewed++;
      if (camera.veils.size) faded++;
      let blocked = false, visible = false;
      for (const [seat, kart] of race.karts.entries()) {
        if (seat === GRAND_PLAYER) continue;
        placeAt(rival, track, kart.s, kart.d, kart.y);
        const dx = rival.x - camera.player.x, dz = rival.z - camera.player.z;
        const along = ((camera.x - camera.player.x) * dx + (camera.z - camera.player.z) * dz) / CHASE_BACK;
        const across = Math.sqrt(Math.max(0, dx * dx + dz * dz - along ** 2));
        const y = camera.player.y + 0.88 + (CHASE_UP - 0.88) * along / CHASE_BACK;
        if (along <= 0.8 || along >= CHASE_BACK || across >= 1.55 || y - rival.y >= 1.69) continue;
        blocked = true;
        if ((camera.veils.get(seat) ?? 1) > 0.84) visible = true;
      }
      raw += Number(blocked);
      rawStreak = blocked ? rawStreak + 1 : 0;
      rawLongest = Math.max(rawLongest, rawStreak);
      occluded += Number(visible);
      streak = visible ? streak + 1 : 0;
      longest = Math.max(longest, streak);
    }
    for (const { type, kart: seat } of race.events) {
      if (previous[seat]?.[1] !== null) continue;
      if (type === 'bump') bumps++;
      if (type === 'back') recoveries++;
      if (type === 'wall') wall++;
    }
    const frameWide = new Map();
    for (const [i, kart] of race.karts.entries()) {
      if (previous[i][1] !== null) continue;
      const { s, d } = kart;
      maxStep = Math.max(maxStep, Math.abs(d - previous[i][2]));
      minOpacity = Math.min(minOpacity, camera.veils.get(i) ?? 1);
      const station = racingStation(s);
      if (race.time >= 2) for (const [name, [from, to]] of Object.entries(braking)) {
        if (station < from || station > to) continue;
        const group = i === GRAND_PLAYER ? 0 : 1;
        const speed = Math.hypot(kart.vs, kart.vd) * 3.6;
        if (speed < speeds[name][group]) {
          speeds[name][group] = speed;
          brakingDetails[name][group] = { seat: i + 1, time: race.time, station, d, edge: edgeAt(track, s, d),
            pace: driver(race, track, i).pace, bend: track.bend[Math.floor((s % track.length + track.length) % track.length)] };
        }
      }
      const progress = Math.floor(s / track.length), before = Math.floor(previous[i][0] / track.length);
      if (progress > before && progress === laps[i].length + 1) {
        laps[i].push(race.time - splits[i]);
        splits[i] = race.time;
      } else if (progress === 0 && before < 0) splits[i] = race.time;
      slowFrames[i] = race.time >= 2 && kart.vs < 7 ? slowFrames[i] + 1 : 0;
      if (slowFrames[i] === 60) blocked++;
      const excess = Math.abs(d) - edgeAt(track, s, d);
      if (excess > deepest) { deepest = excess; worst = racingStation(s); }
      if (excess > 0 && !off[i]) exits++;
      off[i] = excess > 0;
      if (excess > -0.85 && !wheel[i]) wheelRuns++;
      wheel[i] = excess > -0.85;
      for (let j = i + 1; j < race.karts.length; j++) {
        if (previous[j][1] !== null) continue;
        const other = race.karts[j], gap = other.s - s, key = i * 8 + j;
        if (race.time >= 4 && Math.abs(gap) > 2.6) {
          const side = Math.sign(gap), prior = pairPositions.get(key);
          if (prior !== undefined && prior !== side) {
            const name = streetName((s + other.s) / 2);
            streetPasses[name] = (streetPasses[name] ?? 0) + 1;
          }
          pairPositions.set(key, side);
        }
        if (progress < 0 || Math.abs(gap) > 3.1 || Math.abs(d - other.d) < 2.14 || excess > -1.07 ||
            Math.abs(other.d) + 1.07 > edgeAt(track, other.s, other.d)) continue;
        const station = (s + other.s) / 2;
        for (const [name, check] of Object.entries(twoWide)) if (check(station)) frameWide.set(name, progress + 1);
      }
    }
    for (const [name, lap] of frameWide) {
      alongside[name].frames++;
      alongside[name].laps.add(lap);
    }
  }
  const finished = race.karts.filter(({ finish }) => finish !== null).length;
  const validLaps = laps.flat();
  allLaps.push(...validLaps);
  for (const [name, passes] of Object.entries(streetPasses)) overtakeTotals[name] = (overtakeTotals[name] ?? 0) + passes;
  runs.push({ seed, finished, elapsed: race.time, laps: validLaps, contacts, bumps, blocked, recoveries, exits, wheelRuns, wall, deepest, worst,
    playerHits, hiddenHits, veiledHits, maxStep, speeds, brakingDetails,
    camera: { viewed, raw, faded, occluded, minOpacity, longest: longest * DT, rawLongest: rawLongest * DT },
    alongside: Object.fromEntries(Object.entries(alongside).map(([name, { frames, laps }]) => [name, { frames, laps: [...laps] }])), overtakes: streetPasses });
}
const total = (key) => runs.reduce((sum, run) => sum + run[key], 0);
const cameraTotal = (key) => runs.reduce((sum, { camera }) => sum + camera[key], 0);
const commanded = newGrandRace(7), drivers = grandDrivers(track, line, 7);
while (commanded.karts.some(({ finish }) => finish === null) && commanded.time < 280) {
  advanceGrandRace(commanded, drivers, drivers(commanded, track, GRAND_PLAYER).command);
}
const report = {
  seeds: count, seats: 8, lapsPerKart: 3, level: 'Normal', finished: total('finished'), laps: statistics(allLaps),
  fastestLap: Math.min(...allLaps), lastFinish: Math.max(...runs.map(({ elapsed }) => elapsed)),
  contacts: total('contacts'), bumps: total('bumps'), blocked: total('blocked'), recoveries: total('recoveries'), exits: total('exits'), wall: total('wall'),
  contactEpisodesPerPackLap: total('contacts') / (count * 3),
  playerHits: total('playerHits'), hiddenHits: total('hiddenHits'), veiledHits: total('veiledHits'),
  maxStep: Math.max(...runs.map(({ maxStep }) => maxStep)),
  braking: Object.fromEntries(Object.keys(braking).map((name) => [name,
    [0, 1].map((i) => Math.min(...runs.map(({ speeds }) => speeds[name][i])))])),
  reviewBraking: runs.find(({ seed }) => seed === reviewSeed)?.speeds,
  camera: { ticks: cameraTotal('viewed'), rawPercent: 100 * cameraTotal('raw') / cameraTotal('viewed'),
    fadedPercent: 100 * cameraTotal('faded') / cameraTotal('viewed'), opaqueObstructionPercent: 100 * cameraTotal('occluded') / cameraTotal('viewed'),
    minOpacity: Math.min(...runs.map(({ camera }) => camera.minOpacity)),
    longest: Math.max(...runs.map(({ camera }) => camera.longest)), rawLongest: Math.max(...runs.map(({ camera }) => camera.rawLongest)) },
  wheelRuns: total('wheelRuns'), deepestExit: Math.max(...runs.map(({ deepest }) => deepest)),
  twoWide: Object.fromEntries(Object.keys(twoWide).map((name) => [name, {
    races: runs.filter(({ alongside }) => alongside[name].frames > 0).length,
    laps: runs.reduce((sum, { alongside }) => sum + alongside[name].laps.length, 0),
    frames: runs.reduce((sum, { alongside }) => sum + alongside[name].frames, 0),
  }])),
  overtakes: overtakeTotals,
  commandControlled: {
    seed: 7, seat: GRAND_PLAYER + 1, finish: commanded.karts[GRAND_PLAYER].finish,
    finished: commanded.karts.filter(({ finish }) => finish !== null).length,
  },
};
console.log(report);
await writeFile(work + '/paris-drive-sim-3.json', JSON.stringify({ ...report, runs }, null, 2) + '\n');
if (report.finished !== count * 8 || report.laps.count !== count * 24 || report.recoveries || report.blocked ||
    report.maxStep >= 0.6 || report.hiddenHits || report.camera.minOpacity < KART_OPACITY_FLOOR ||
    Object.values(report.reviewBraking ?? {}).some(([player, pack]) => Math.min(player, pack) < 43) ||
    report.commandControlled.finished !== 8 || Object.values(report.twoWide).some(({ races }) => races === 0)) {
  throw new Error('Grand Loop finish or pack check failed');
}
