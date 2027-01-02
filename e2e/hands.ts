// Two hands on every game, at random: a finger that stays down while keys are pressed, then leaves, and one that is still there when the turn
// has changed. No exception, up to the end of the round: a game that throws closes the round of the player. And no action of a touch that is
// over: a second round, the twin, hears the same without the rest of that touch, and stays the same: its words, its drawing and its scene, while
// the finger is still down and once it has left.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Action, type GameModule, type InputEvent, showsScene } from '../src/core/contract';
import { resolveOptions } from '../src/core/options';
import { prepareChoices, withParts } from '../src/core/parts';
import { createRandom } from '../src/core/random';
import { createSession } from '../src/core/session';
import { createRecordingRenderer, createTestContext, STEP } from '../src/core/testing';
import { dailySeed, encodeSave, gridTopo, LEVELS, type EdgeState, type LevelId } from '../src/games/la-cloture-du-pre/rules';
import { INSTANCE_FLOATS } from '../src/gl3d/scene';
import { RecordingRenderer3D } from '../src/gl3d/testing';
import { uprightFor, VIEW_ROW } from '../src/shell/placeBoard';

const ROUNDS = 12;
/** The alphabetical cut nearest half the measured time of the original hand suite. */
export const LAST_GAME_IN_PART_ONE = 'les-veilleuses';
/** Gestures of a round that has no end before. */
const GESTURES = 400;
/** The drawings are compared for one gesture in so many, at each of its moments, and the words for every one: a drawing takes longer than the rest. */
const LOOKS = 4;
const KEYS: readonly Action[] = ['up', 'down', 'left', 'right', 'primary', 'primary', 'primary', 'primary', 'secondary'];
/** Seconds between two events: a quick hand, then one that waits for what the key has begun. */
const WAITS = [[0, 0, 0, 0, 0.1], [0, 0, 0, 0.05, 0.3, 1, 3]] as const;

/**
 * Chance alone does not bring these rounds to their end. Their end was read in the code; À sa place !, Dix par boîte and Écris, et hop ! play it in
 * their own tests.
 */
const NO_END_BY_CHANCE = ['a-sa-place', 'le-labyrinthe-de-memoire', 'alunissage', 'avis-de-beau-temps', 'bac-endormi', 'balance-du-marche', 'bocaux-de-sable', 'bond-par-bond', 'bonne-nuit-la-maison', 'chacun-sa-part', 'dames', 'dix-par-boite', 'doublons', 'echecs', 'echo', 'ecris-et-hop', 'en-orbite', 'enclos-a-calcul', 'gare-en-retard', 'grand-ressort', 'jardin-des-nombres', 'la-barque-coincee', 'la-cloture-du-pre', 'la-corde-a-sauter', 'la-foire-aux-noisettes', 'la-percee', 'la-suite-en-chemin', 'le-code-des-coquillages', 'le-creneau', 'le-grand-demenagement', 'le-labyrinthe-de-memoire', 'le-message-code', 'le-morpion-gigogne', 'le-palet-glissant', 'le-roi-s-echappe', 'les-bassins', 'les-collines', 'les-quatre-escaliers', 'les-toits-en-vue', 'les-veilleuses', 'mahjong', 'mare', 'moulin', 'ponts-et-ilots', 'pris-en-sandwich', 'pyramide-de-treize', 'quatre-cases-libres', 'quatre-familles-de-mots', 'rayon-de-lune', 'renard', 'six-nombres', 'solitaire', 'sommes-croisees', 'sommes-croisees', 'station-muette', 'sudoku', 'tableau-cache', 'tape-en-rythme', 'taquin', 'theatre-des-ombres', 'trois-qui-vont-ensemble', 'un-chat-par-jardin', 'une-cabane-par-arbre', 'vu-d-en-haut'];

/** The rounds of the games in 3D are long to compute, and two workers share the processor. */
const TIME = 60_000;

/** A game, with the parts that its rounds need. */
async function load(id: string): Promise<GameModule> {
  const { default: module } = (await import(`../src/games/${id}/index.ts`)) as { default: GameModule };
  const { parts, skins, options = [] } = module.meta;
  if (!parts && !skins) return module;
  const values = !parts ? [] : parts.only ?? options.find((option) => option.id === parts.option)?.choices.map(({ value }) => value) ?? (parts.first ? [parts.first] : []);
  const loaded = new Map<string, unknown>();
  for (const value of [...values, ...(parts?.variants?.only ?? []), ...(skins?.only ?? [])]) loaded.set(value, ((await import(`../src/games/${id}/parts/${value}.ts`)) as { default: unknown }).default);
  const read = (value: string) => loaded.get(value);
  await prepareChoices(module, read);
  return withParts(module, read);
}

/** The options by default, then each other choice alone. */
const waysOf = ({ meta: { options = [] } }: GameModule): Record<string, string>[] => [
  {},
  ...options.flatMap(({ id, choices, default: usual, when }) =>
    choices.filter(({ value }) => value !== usual).map(({ value }) => ({ [id]: value, ...(when && { [when.option]: when.value }) }))),
];

/** What the graphics card would receive: every shape with its place and its colours, the models by their names, and the camera. */
class Scenery extends RecordingRenderer3D {
  private names: string[] = [];
  override still(...args: Parameters<RecordingRenderer3D['still']>) {
    super.still(...args);
    this.names.push(args[0]);
  }
  of(game: Parameters<RecordingRenderer3D['record']>[0]): Buffer {
    this.names = [];
    this.record(game);
    return Buffer.concat([
      Buffer.from(JSON.stringify([this.names, this.camera!.views.map(({ projection, view }) => [[...projection], [...view]])])),
      ...this.batches.flatMap(({ data, count }) => (count > 0 ? [Buffer.from(data.buffer, data.byteOffset, count * INSTANCE_FLOATS * 4)] : [])),
    ]);
  }
}

function open(module: GameModule, seed: number, options: Record<string, string>, prepared?: string) {
  const session = createSession(module, { seed: () => seed });
  session.start(options, prepared);
  // A game that takes the upright stage is told the shape really given on the phone of the checks, with the row of
  // its view buttons at the foot when it has a view — as on the page (GameCanvas). Random fingers then fall in that box.
  const shownNow = session.state.peek();
  const current = 'game' in shownNow ? shownNow.game : undefined;
  const upright = uprightFor({ width: 336, height: 556 }, module.meta, current?.view ? { width: 300, height: VIEW_ROW } : null, true);
  if (upright) session.fit(upright.shape);
  const view = upright ? upright.shape : module.meta.view;
  const r = createRecordingRenderer(view);
  const r3 = new Scenery(view);
  const game = () => {
    const state = session.state.peek();
    return 'game' in state ? state.game : null;
  };
  return {
    hear: session.input,
    wait(seconds: number) {
      for (let left = seconds; left > 0; left -= STEP) session.tick(STEP);
    },
    get phase() { return session.state.peek().phase; },
    get turn() { return game()?.turn?.peek(); },
    get robot() { return game()?.robot !== undefined; },
    /** All that is told of the round. */
    words() {
      const now = game();
      return JSON.stringify([session.state.peek().phase, now && [now.status.peek(), now.hint?.peek(), now.score.peek(), now.turn?.peek(), now.outcome.peek()]]);
    },
    /** What has been played, whatever is said of it. */
    played() {
      const now = game();
      return JSON.stringify([now?.score.peek(), now?.turn?.peek(), now?.outcome.peek()]);
    },
    /** All that is drawn, in 2D and in 3D. */
    drawing(): Buffer {
      r.reset();
      session.render(r);
      const over = Buffer.from(JSON.stringify(r.calls));
      const now = game();
      return now && showsScene(now) ? Buffer.concat([over, r3.of({ render3d: session.render3d })]) : over;
    },
    stop: session.stop,
  };
}

type Round = ReturnType<typeof open>;
/** What tells two rounds apart, or null: first the words, which say more than a drawing. */
function apart(round: Round, twin: Round, looks: boolean): string | null {
  const [said, other] = [round.words(), twin.words()];
  if (said !== other) return `${said} and not ${other}`;
  return !looks || round.drawing().equals(twin.drawing()) ? null : `another drawing, at ${said}`;
}

function chance(module: GameModule, seed: number, options: Record<string, string>) {
  const random = createRandom(seed);
  // The box really given on the phone of the checks for a game that takes the upright stage, else `meta.view`,
  // with the row of its view buttons counted when it has a view — as in `open` above and on the page.
  const probe = module.create(createTestContext({ meta: module.meta, options }));
  const view = uprightFor({ width: 336, height: 556 }, module.meta, probe.view ? { width: 300, height: VIEW_ROW } : null, true)?.shape ?? module.meta.view;
  return {
    random,
    pick: <T>(list: readonly T[]) => list[Math.floor(random() * list.length)],
    place: () => ({ x: random() * view.width, y: random() * view.height }),
    waits: WAITS[seed % 2],
  };
}

/**
 * Plays one round at random. Returns how it ended and, in a game of one hand, the first gesture where the finger has done something after
 * the key: the finger of the twin is taken away before the key.
 */
function play(module: GameModule, seed: number, options: Record<string, string>) {
  const { random, pick, place, waits } = chance(module, seed, options);
  const prepared = prepareMeadow(module, seed, options);
  const round = open(module, seed, options, prepared);
  const twin = module.meta.hands === 'one' ? open(module, seed, options, prepared) : null;
  let acted: string | null = null;
  for (let i = 0; i < GESTURES && round.phase === 'playing' && !acted; i++) {
    let at = place();
    let alone = true;
    const finger = (event: InputEvent) => {
      round.hear(event);
      if (alone) twin?.hear(event);
    };
    const wait = () => {
      const seconds = pick(waits);
      round.wait(seconds);
      twin?.wait(seconds);
    };
    finger({ type: 'pointer', phase: 'down', ...at });
    // It has already begun something when the key comes: a piece in hand, an aim, a turn of the table.
    if (random() < 0.4) {
      at = place();
      finger({ type: 'pointer', phase: 'move', ...at });
    }
    const compare = (when: string) => {
      const other = !acted && twin && apart(round, twin, i % LOOKS === 0);
      if (other) acted = `seed ${seed}, ${JSON.stringify(options)}, gesture ${i}, ${when}: ${other}`;
    };
    for (let keys = random() < 0.3 ? 0 : 1 + Math.floor(random() * 8); keys > 0; keys--) {
      if (alone && twin) {
        const played = twin.played();
        twin.hear({ type: 'pointer', phase: 'cancel', ...at });
        if (twin.played() !== played) acted = `seed ${seed}, gesture ${i}: the end of the touch has played, ${played} is now ${twin.played()}`;
      }
      alone = false;
      const action = pick(KEYS);
      for (const phase of ['down', 'up'] as const) for (const one of [round, twin]) one?.hear({ type: 'action', action, phase });
      wait();
    }
    if (!alone) compare('after the keys');
    const slides = random() < 0.2;
    if (slides) {
      at = place();
      finger({ type: 'pointer', phase: 'move', ...at });
      if (!alone) compare('the finger has moved');
    }
    wait();
    finger({ type: 'pointer', phase: 'up', ...at });
    if (slides) finger({ type: 'swipe', direction: pick(['up', 'down', 'left', 'right']) });
    compare('the finger has left');
  }
  const { phase } = round;
  round.stop();
  twin?.stop();
  return { phase, acted };
}

/** Start both meadows at the first puzzle, whose preparation otherwise depends on wall time. */
function prepareMeadow(module: GameModule, seed: number, options: Record<string, string>): string | undefined {
  if (module.meta.id !== 'la-cloture-du-pre') return undefined;
  const chosen = resolveOptions(module.meta, options);
  const level = chosen.niveau as LevelId;
  const mode = chosen.partie === 'jour' ? 'jour' : 'libre';
  return encodeSave({
    level, mode, seed: mode === 'jour' ? dailySeed() : Math.floor(createRandom(seed)() * 0x7ffffffe) + 1,
    puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0,
    edges: new Array<EdgeState>(gridTopo(LEVELS[level].size).numEdges).fill(0), history: [],
  });
}

/**
 * The same with a finger only, in a game for two: the twin loses the one that was down before the turn has changed. Against the computer, that
 * finger is the one of the same player: it may aim again when it slides, as a mouse that hovers, which is what the twin then hears. Returns the
 * number of these late fingers, and what the first one that has done something has done.
 */
function takeTurns(module: GameModule, seed: number, options: Record<string, string>) {
  const { random, pick, place, waits } = chance(module, seed, options);
  const [round, twin] = [open(module, seed, options), open(module, seed, options)];
  let late = 0;
  let acted: string | null = null;
  for (let i = 0; i < GESTURES && round.phase === 'playing' && !acted; i++) {
    let at = place();
    for (const one of [round, twin]) one.hear({ type: 'pointer', phase: 'down', ...at });
    const { turn } = round;
    const seconds = pick(waits);
    for (const one of [round, twin]) one.wait(seconds);
    const isLate = round.turn !== turn;
    if (isLate) twin.hear({ type: 'pointer', phase: 'cancel', ...at });
    const heard = isLate ? [round] : [round, twin];
    const compare = (when: string) => {
      const other = !acted && apart(round, twin, isLate);
      if (other) acted = `${JSON.stringify(options)}, seed ${seed}, gesture ${i}, ${isLate ? 'late, ' : ''}${when}: ${other}`;
    };
    // In 3D, a finger that slides may turn the view, whoever plays.
    if (options.vue === '2d' && random() < 0.5) {
      at = place();
      for (const one of round.robot ? [round, twin] : heard) one.hear({ type: 'pointer', phase: 'move', ...at });
      if (isLate) compare('the finger has moved');
    }
    for (const one of heard) one.hear({ type: 'pointer', phase: 'up', ...at });
    if (isLate) late++;
    compare('the finger has left');
  }
  for (const one of [round, twin]) one.stop();
  return { late, acted };
}

/** The session tells the console about an exception, and closes the round. */
function listenToErrors() {
  const errors: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((error) => void errors.push(String(error)));
  return errors;
}
/**
 * The day of these rounds, whatever the calendar says: the board of the day is another one each day, and takes another time. In Les caisses au quai, the search
 * for its answer, which goes on during the round, made the same test last 1 s on one day and 38 s on another.
 */
const DAY = new Date('2026-12-23T12:00:00Z');

/** Two sides that play in turn, or more. */
const hasSides = (module: GameModule) => waysOf(module).some((options) => module.create(createTestContext({ meta: module.meta, options })).turn !== undefined);
/** All play together, with no side. Their own test says that a late finger plays nothing: a game is added here only with that test. */
const TOGETHER = ['avant-la-pluie', 'le-palet-glissant'];
const hasOpponents = (id: string, module: GameModule) => module.meta.players !== 1 && !TOGETHER.includes(id);

/** Register the same per-game cases for one part. The first part also checks the catalogue-wide sides assertion. */
export async function testHands(games: readonly string[], allGames?: readonly string[]) {
  const modules = new Map<string, GameModule>();
  for (const id of allGames ?? games) modules.set(id, await load(id));

  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: DAY }));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // TEST_GAMES can leave this part empty.
  if (!allGames && games.length === 0) {
    test.skip('no selected games in this part', () => {});
    return;
  }

  describe.each(games)('%s goes on when a finger leaves after a key', (id) => {
    const module = modules.get(id)!;
    const ways = waysOf(module);
    const ends: string[] = [];
    // A test for each round, with its own time: all is computed here, nothing is waited for, and a dozen rounds under one limit measured how busy the machine was.
    test.each(Array.from({ length: Math.max(ROUNDS, ways.length) }, (_, index) => index + 1))('round %i', (seed) => {
      const errors = listenToErrors();
      const { phase, acted } = play(module, seed, ways[(seed - 1) % ways.length]);
      ends.push(phase);
      expect(errors).toEqual([]);
      expect(acted, 'the finger has played after the key').toBeNull();
      expect(phase).not.toBe('failed');
    }, TIME);
    if (!NO_END_BY_CHANCE.includes(id)) test('one of them came to its end', () => expect(ends, 'no round came to its end').toContain('ended'));
  });

  if (allGames) {
    test('finds the sides of every game for two or more', () => {
      expect(allGames.filter((id) => hasOpponents(id, modules.get(id)!) && !hasSides(modules.get(id)!))).toEqual([]);
      expect(TOGETHER.filter((id) => allGames.includes(id) && hasSides(modules.get(id)!))).toEqual([]);
    });
  }

  const sided = games.filter((id) => hasOpponents(id, modules.get(id)!));
  test.each(sided)('%s forgets a finger that was down before the turn has changed', (id) => {
    const module = modules.get(id)!;
    const errors = listenToErrors();
    const ways = waysOf(module).flatMap((way) => ('vue' in way ? [] : [{ ...way, vue: '2d' }, { ...way, vue: '3d' }]));
    const rounds = Array.from({ length: Math.max(ROUNDS, ways.length) }, (_, seed) => takeTurns(module, seed + 1, ways[seed % ways.length]));
    expect(errors).toEqual([]);
    expect(rounds.flatMap(({ acted }) => acted ?? [])).toEqual([]);
    expect(rounds.reduce((sum, { late }) => sum + late, 0), 'no finger was late').toBeGreaterThan(0);
  }, TIME);
}
