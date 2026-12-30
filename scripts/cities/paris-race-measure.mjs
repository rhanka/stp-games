/** Measures the Paris Grand Loop debug race without a browser or WebGL, and the published Paris lap as a reference.
 * Usage: node scripts/cities/paris-race-measure.mjs <mode> <level> <fromSeed> <toSeed> [--kart=<id>]
 * Modes:
 *   places     an assisted player who touches nothing (empty command through assist(), as the published game helps)
 *              against the seven rivals: final places, share of time with a rival within 60 m, finish times.
 *   speeds     all eight seats driven by the rival AI: lowest speeds by seat group, per braking sector and overall,
 *              jams (a second below 7 m/s), recoveries, finishes.
 *   published  the same assisted player on the published Paris lap with its native rivals, for reference.
 * Debug levels are easy, normal, night and mad. Prints one JSON line on stdout and writes no file. */
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { runnerImport } from 'vite';

const [mode = 'places', requestedLevel = 'normal', fromArg = '1', toArg = '50', reference] = process.argv.slice(2);
const level = ({ night: 'nuit', mad: 'fou' })[requestedLevel] ?? requestedLevel;
const from = Number(fromArg), to = Number(toArg);
if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from > to || to - from >= 50) {
  throw new Error('Specify an inclusive range of at most 50 integer seeds');
}
const machine = reference?.startsWith('--kart=') ? reference.slice(7) : undefined;
const useBaseline = reference === '--baseline';
if (reference !== undefined && !useBaseline && !machine) throw new Error('Unknown option');

// Load the pre-Session 1 physics into the same module graph, with the same audit and sampler.
const baseline = '99d8bb5de3becd8571be6a6bb4d63cf9c36be23a';
const measuredFiles = ['src/cities/tiles/grandRace.ts',
  ...['rules', 'track', 'state', 'things'].map((file) => 'src/games/degringolade/' + file + '.ts')];
const baselineSources = useBaseline ? new Map(measuredFiles.map((file) => [
  file, execFileSync('rtk', ['git', 'show', baseline + ':' + file], { encoding: 'utf8' }),
])) : null;
const plugins = baselineSources ? [{
  name: 'paris-race-baseline', enforce: 'pre',
  load(id) {
    const path = measuredFiles.find((file) => id.endsWith('/' + file));
    return path ? baselineSources.get(path) : null;
  },
}] : [];

// One import, one module graph: the circuit registry must be shared with the rules.
const {
  advanceGrandRace, grandDrivers, grandKart, GRAND_DEFAULT_KART, GRAND_ID, GRAND_PLAYER, GRAND_SEATS, installGrandRace,
  assist, assistGrand = assist, addCircuit, trackOf, PARIS_ROAD, createRace, newGrandRace, step,
} = (await runnerImport('scripts/cities/paris-race-entry', { configFile: false, plugins })).module;

if (!['easy', 'nuit', 'normal', 'fou'].includes(level)) throw new Error('level must be easy, normal, night or mad');
if (level === 'easy' && (useBaseline || mode === 'published')) throw new Error('Easy exists only in the current debug trial');
if (machine && (mode === 'published' || grandKart(machine) !== machine)) throw new Error('Choose a valid machine for the debug race');
const audit = JSON.parse(await readFile('debug/city-data/paris-grand-loop.json', 'utf8'));
const { track, line, racingStation } = installGrandRace(audit.driving.metres);
const previewRace = useBaseline
  ? (seed) => createRace({ circuit: GRAND_ID, level, seed, laps: 3, karts: GRAND_SEATS })
  : (seed) => newGrandRace(seed, level, machine);
const zero = () => ({ pull: 0, slide: false, use: false, held: false });
const kmh = (kart) => Math.hypot(kart.vs, kart.vd) * 3.6;
/** The three braking sectors of the driving reviews, in surveyed stations. */
const SECTORS = { Scribe: [545, 630], Auber: [720, 835], Drouot: [1538, 1645] };
const CAP = 400;

/** Runs one race and returns its measures. `human` drives the player seat when set; null lets the rival AI drive all eight. */
function runRace(race, driver, human, { helped = false, sectors = false } = {}) {
  const me = race.karts[GRAND_PLAYER];
  let ticks = 0, near = 0, jams = 0, recoveries = 0;
  const slow = race.karts.map(() => 0);
  const low = { player: Infinity, rivals: Infinity, at: { player: null, rivals: null } };
  const sector = Object.fromEntries(Object.keys(SECTORS).map((name) => [name, { player: Infinity, rivals: Infinity, at: { player: null, rivals: null } }]));
  while (race.time < CAP && race.karts.some((kart) => kart.finish === null)) {
    let command = null;
    if (human && me.finish === null) {
      command = zero();
      if (helped) assistGrand(command, me, track, level);
    }
    advanceGrandRace(race, driver, command);
    for (const { type } of race.events) if (type === 'back') recoveries++;
    if (race.time < 0) continue;
    if (human && me.finish === null) {
      ticks++;
      if (race.karts.some((kart, i) => i !== GRAND_PLAYER && Math.abs(kart.s - me.s) <= 60)) near++;
    }
    if (race.time < 2) continue;
    for (const [i, kart] of race.karts.entries()) {
      if (kart.finish !== null) continue;
      const group = i === GRAND_PLAYER ? 'player' : 'rivals';
      const speed = kmh(kart);
      const station = racingStation(kart.s);
      if (race.time >= 5 && speed < low[group]) { low[group] = speed; low.at[group] = { seat: i, station, time: race.time }; }
      if (sectors) for (const [name, [a, b]] of Object.entries(SECTORS)) {
        if (station < a || station > b) continue;
        if (speed < sector[name][group]) { sector[name][group] = speed; sector[name].at[group] = { seat: i, station, time: race.time }; }
      }
      slow[i] = kart.vs < 7 ? slow[i] + 1 : 0;
      if (slow[i] === 60) jams++;
    }
  }
  const playerFinish = me.finish;
  const place = playerFinish === null ? null : me.rank + 1;
  const rivals = race.karts.filter((_, i) => i !== GRAND_PLAYER).map((kart) => kart.finish);
  return { race, place, playerFinish, rivals, ticks, near, jams, recoveries, low, sector,
    finished: race.karts.filter((kart) => kart.finish !== null).length, elapsed: race.time };
}

const round = (value, digits = 2) => (value === null || value === undefined || !Number.isFinite(value) ? value : Number(value.toFixed(digits)));

if (mode === 'places' || mode === 'published') {
  let makeRace, makeDriver, seatOf, helped, publishedTrack;
  if (mode === 'places') {
    makeRace = previewRace;
    makeDriver = (seed) => grandDrivers(track, line, seed, level);
    seatOf = GRAND_PLAYER;
    helped = level !== 'fou'; // the published default: the aid holds at Rapide and Très rapide, not at Folle
  } else {
    addCircuit(PARIS_ROAD);
    const published = trackOf(PARIS_ROAD.id);
    const GRID = [
      { kart: 'comete', pilot: 'suie' }, { kart: 'lame', pilot: 'nox' }, { kart: 'frelon', pilot: 'moka' }, { kart: 'bulldog', pilot: 'bison' },
      { kart: 'comete', pilot: 'remi' }, { kart: 'frelon', pilot: 'vesper' }, { kart: 'bulldog', pilot: 'croc' },
    ];
    const mine = { kart: 'lame', pilot: 'nox' };
    const karts = GRID.filter(({ pilot }) => pilot !== mine.pilot);
    karts.splice(5, 0, mine); // START = 5, as the published game places its player
    makeRace = (seed) => createRace({ circuit: PARIS_ROAD.id, level, seed, laps: 3, karts });
    makeDriver = () => undefined; // native minds drive the rivals, as in the published game
    seatOf = 5;
    helped = level !== 'fou';
    publishedTrack = published;
  }
  const runs = [];
  for (let seed = from; seed <= to; seed++) {
    const race = makeRace(seed);
    if (mode === 'published') {
      // The published loop: one command for the player seat, the native step, no rival driver.
      const me = race.karts[seatOf];
      let ticks = 0, near = 0;
      const commands = [];
      while (race.time < CAP && race.karts.some((kart) => kart.finish === null)) {
        const command = zero();
        if (me.finish === null) { if (helped) assist(command, me, publishedTrack); commands[seatOf] = command; }
        step(race, commands);
        if (race.time >= 0 && me.finish === null) {
          ticks++;
          if (race.karts.some((kart, i) => i !== seatOf && Math.abs(kart.s - me.s) <= 60)) near++;
        }
      }
      const playerFinish = me.finish;
      runs.push({ seed, place: playerFinish === null ? null : me.rank + 1,
        playerFinish, bestRival: Math.min(...race.karts.filter((_, i) => i !== seatOf).map((kart) => kart.finish ?? Infinity)),
        nearShare: ticks ? near / ticks : null, ticks, finished: race.karts.filter((kart) => kart.finish !== null).length, elapsed: race.time });
      continue;
    }
    const driver = makeDriver(seed);
    const result = runRace(race, driver, true, { helped });
    runs.push({ seed, place: result.place, playerFinish: result.playerFinish,
      bestRival: Math.min(...result.rivals.map((finish) => finish ?? Infinity)),
      nearShare: result.ticks ? result.near / result.ticks : null, ticks: result.ticks,
      finished: result.finished, elapsed: result.elapsed, jams: result.jams, recoveries: result.recoveries });
  }
  const places = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, runs.filter((run) => run.place === i + 1).length]));
  const shares = runs.map((run) => run.nearShare).filter((share) => share !== null);
  const bestRivals = runs.map((run) => run.bestRival).filter((finish) => Number.isFinite(finish));
  const playerFinishes = runs.map((run) => run.playerFinish).filter((finish) => finish !== null);
  console.log(JSON.stringify({ mode, level, kart: mode === 'published' ? 'lame' : machine ?? GRAND_DEFAULT_KART, seeds: [from, to], count: runs.length, places,
    dnf: runs.filter((run) => run.place === null).length,
    near60: { mean: round(shares.reduce((a, b) => a + b, 0) / shares.length, 4), min: round(Math.min(...shares), 4), below75: shares.filter((s) => s < 0.75).length },
    bestRival: { min: round(Math.min(...bestRivals)), mean: round(bestRivals.reduce((a, b) => a + b, 0) / bestRivals.length), max: round(Math.max(...bestRivals)) },
    playerFinish: { min: round(Math.min(...playerFinishes)), mean: round(playerFinishes.reduce((a, b) => a + b, 0) / playerFinishes.length), max: round(Math.max(...playerFinishes)) },
    allFinished: runs.every((run) => run.finished === (mode === 'published' ? 7 : 8)),
    jams: runs.reduce((sum, run) => sum + (run.jams ?? 0), 0), recoveries: runs.reduce((sum, run) => sum + (run.recoveries ?? 0), 0) }));
} else if (mode === 'speeds') {
  const runs = [];
  for (let seed = from; seed <= to; seed++) {
    const race = previewRace(seed);
    const driver = grandDrivers(track, line, seed, level);
    const result = runRace(race, driver, null, { sectors: true });
    for (const group of ['player', 'rivals']) if (result.low.at[group]) result.low.at[group].seed = seed;
    for (const name of Object.keys(SECTORS)) for (const group of ['player', 'rivals']) if (result.sector[name].at[group]) result.sector[name].at[group].seed = seed;
    runs.push({ seed, finished: result.finished, elapsed: result.elapsed, jams: result.jams, recoveries: result.recoveries,
      low: { player: round(result.low.player), rivals: round(result.low.rivals), at: result.low.at },
      sector: Object.fromEntries(Object.entries(result.sector).map(([name, value]) => [name, { player: round(value.player), rivals: round(value.rivals), at: value.at }])) });
  }
  const sectorWorst = Object.fromEntries(Object.keys(SECTORS).map((name) => [name, ['player', 'rivals'].map((group) => {
    const run = runs.reduce((best, r) => (r.sector[name][group] < best.sector[name][group] ? r : best), runs[0]);
    return { kmh: run.sector[name][group], seed: run.sector[name].at[group]?.seed, seat: run.sector[name].at[group]?.seat, station: run.sector[name].at[group]?.station && round(run.sector[name].at[group].station, 1) };
  })]));
  const lowWorst = ['player', 'rivals'].map((group) => {
    const run = runs.reduce((best, r) => (r.low[group] < best.low[group] ? r : best), runs[0]);
    return { kmh: run.low[group], seed: run.low.at[group]?.seed, seat: run.low.at[group]?.seat, station: run.low.at[group]?.station && round(run.low.at[group].station, 1) };
  });
  console.log(JSON.stringify({ mode, level, kart: machine ?? GRAND_DEFAULT_KART, seeds: [from, to], count: runs.length,
    finished: runs.reduce((sum, run) => sum + run.finished, 0), of: runs.length * 8,
    jams: runs.reduce((sum, run) => sum + run.jams, 0), recoveries: runs.reduce((sum, run) => sum + run.recoveries, 0),
    slowestOverall: Object.fromEntries(['player', 'rivals'].map((group, i) => [group, lowWorst[i]])),
    slowestBySector: sectorWorst,
    lastFinish: round(Math.max(...runs.map((run) => run.elapsed))) }));
} else throw new Error('mode must be places, speeds or published');
