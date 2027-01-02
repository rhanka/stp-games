import { batch, signal, type ReadonlySignal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, GameShape, InputEvent, Outcome, Renderer, Renderer3D, ViewEvent } from './contract';
import { createFixedStep, STEP } from './loop';
import { resolveOptions } from './options';
import { createRandom } from './random';

export interface RoundStart {
  type: 'round-start';
  gameId: string;
  /** Milliseconds since the epoch. */
  startedAt: number;
}

export interface RoundEnd {
  type: 'round-end';
  gameId: string;
  startedAt: number;
  endedAt: number;
  /** Seconds actually played, pauses excluded. */
  activeSeconds: number;
  /** Number of different active seconds in which the player did something: a round left to run has few. */
  actedSeconds: number;
  /** Null when the round was abandoned. */
  outcome: Outcome | null;
}

export type RoundEvent = RoundStart | RoundEnd;

/** Why a round stops, in French: at once, or with `atRest` at the next moment of rest of the game. */
export type Stop = string | { readonly message: string; readonly atRest: true };

/**
 * Decides whether a round may start, and go on. Round count and time limits plug in here. The answers are immediate: a policy
 * that depends on a server answers from what it already knows.
 */
export interface SessionPolicy {
  /** Null to allow the round, or a French message that explains the refusal. */
  refusal(gameId: string, now: number): string | null;
  record(event: RoundEvent): void;
  /**
   * Told about the time played: about once per active second, and what is left just before `round-end`. Never during a pause.
   * Null to go on, or why the round stops. Without effect on a round that has just ended.
   */
  spend?(gameId: string, seconds: number, now: number): Stop | null;
}

export const allowAll: SessionPolicy = { refusal: () => null, record: () => {} };

/** Every policy is told everything. The first one that refuses gives the message; a stop at once comes before one that waits. */
export function combinePolicies(...policies: readonly SessionPolicy[]): SessionPolicy {
  const first = (answers: readonly (string | null | undefined)[]) => answers.find((answer) => typeof answer === 'string') ?? null;
  return {
    refusal: (gameId, now) => first(policies.map((policy) => policy.refusal(gameId, now))),
    record: (event) => policies.forEach((policy) => policy.record(event)),
    spend(gameId, seconds, now) {
      const answers = policies.map((policy) => policy.spend?.(gameId, seconds, now) ?? null);
      return first(answers.filter((answer) => typeof answer === 'string')) ?? answers.find((answer) => answer !== null) ?? null;
    },
  };
}

export type SessionState =
  | { phase: 'idle' }
  | { phase: 'refused'; message: string }
  /** The policy stopped the round before its end. */
  | { phase: 'stopped'; message: string; score: number | null; stars?: number }
  | { phase: 'playing' | 'paused'; game: GameInstance }
  | { phase: 'ended'; game: GameInstance; outcome: Outcome }
  | { phase: 'failed' };

export interface SessionInit {
  policy?: SessionPolicy;
  now?: () => number;
  seed?: () => number;
  /** Plays the effects of the game. Never called for the seconds that run unseen. */
  sound?: GameContext['sound'];
  note?: GameContext['note'];
  /** Keeps up the sounds that last, in the same way. */
  hold?: GameContext['hold'];
  /** The beat of the music that is heard. */
  beat?: GameContext['beat'];
  /** What the game kept from earlier rounds. */
  progress?: () => string;
  /** The player has acted on the scene: a finger is down, or a key. */
  acted?(): void;
}

export interface Session {
  /** The 3D renderer of the game, if it has one. */
  readonly scene: GameModule['scene'];
  readonly state: ReadonlySignal<SessionState>;
  /** French reason why the game cannot be displayed, or null. No round is played meanwhile. */
  readonly blocked: ReadonlySignal<string | null>;
  /** Number of the round, one more at each `start` that the policy allows. */
  round(): number;
  /** Those of the current round, complete. */
  options(): Readonly<Record<string, string>>;
  /** Starts a round, and ends the current one if needed. `prepared`: from this position. */
  start(options: Readonly<Record<string, string>>, prepared?: string): void;
  /** Starts again with the same options and a new seed. */
  restart(): void;
  /**
   * Creates the game of the round again with other options and the same seed. It is still the same round for the policy:
   * the time already played stays counted, once. With `resume`, goes on from `saves` if the game has one.
   * After the end of a round, the options wait for the next one. Returns all the options.
   */
  change(options: Readonly<Record<string, string>>, resume?: boolean): Readonly<Record<string, string>>;
  /** Changes the options of the next rounds, and leaves the current game alone. */
  keep(options: Readonly<Record<string, string>>): Readonly<Record<string, string>>;
  pause(): void;
  resume(): void;
  /** Pauses the round until `block(null)`, which leaves it paused. */
  block(reason: string | null): void;
  /** Gives its box to the game, and to those that follow: src/shell/GameCanvas.tsx. */
  fit(shape: GameShape): void;
  input(event: InputEvent): void;
  /** Runs what a control of the panel does, as an input: nothing outside the round. */
  act(run: () => void): void;
  /** Turns the view of a game that has one. */
  turn(event: ViewEvent): void;
  /**
   * Registers the release of held keys and pointers. It runs before the round is paused, left or replaced,
   * while the game still receives input. Returns the removal.
   */
  onInterrupt(release: () => void): () => void;
  /**
   * Registers the single owner hook for fixed-step input sources: called with `'poll'` before each frame tick (even while held),
   * with `undefined` before each 60 Hz `update` (return `true` on this phase only when the player acted), and with `'reset'` on pause,
   * block, replacement or stop while playing. Single-slot: a later call replaces the previous owner, and an old removal leaves the newer
   * owner in place. Returns the removal.
   */
  onStep(step: (game: GameInstance, phase?: 'poll' | 'reset') => boolean | void): () => void;
  /** Advances the game by a real duration in seconds. */
  tick(elapsed: number): void;
  render(renderer: Renderer): void;
  /** Draws the scene of a 3D game, before `render`. */
  render3d(renderer: Renderer3D): void;
  /** Leaves the round. */
  stop(): void;
}

/** The policy is told about the time played each time this many active seconds have passed. */
const SPEND_EVERY = 1;
/** Longest animation, in fixed steps, that can separate the last move from the outcome of the round: 5 seconds. */
const LATE_END_STEPS = Math.round(5 / STEP);

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function createSession(module: GameModule, { policy = allowAll, now = Date.now, seed = randomSeed, sound, note, hold, beat, progress, acted }: SessionInit = {}): Session {
  const state = signal<SessionState>({ phase: 'idle' });
  const blocked = signal<string | null>(null);
  let options: Readonly<Record<string, string>> = {};
  let roundSeed = 0;
  let round = 0;
  let current: GameInstance | null = null;
  let startedAt = 0;
  let activeSeconds = 0;
  let unspent = 0; // active seconds that the policy does not know yet
  let actedSeconds = 0;
  let lastActed = -1; // latest active second with an input
  let open = false; // a round is under way
  let told = false; // its round-start waits for its round-end
  let interrupt = () => {};
  let restMessage: string | null = null; // the round stops at the next moment of rest
  let unseen = false; // steps that nobody sees make no sound
  /** For a game of one hand: the finger that is down, at its latest place. */
  let finger: { x: number; y: number } | null = null;
  let shape: GameShape | null = null; // the last one that the page gave
  /** A key has ended the touch: nothing more of this finger, nor its swipe, until it is down again. */
  let touchOver = false;
  let beforeStep: ((game: GameInstance, phase?: 'poll' | 'reset') => boolean | void) | null = null;

  const spend = (): Stop | null => {
    const seconds = unspent;
    unspent = 0;
    return seconds > 0 ? policy.spend?.(module.meta.id, seconds, now()) ?? null : null;
  };

  /** The view of the game is not there yet: nothing moves. */
  const held = () => current?.view?.late?.peek()?.held === true;
  /** Tells the policy that the round starts, once, as soon as nothing holds it: one that was held to its end is no round. */
  const begin = (at = now()) => {
    if (!open || told || held()) return;
    told = true;
    startedAt = at;
    policy.record({ type: 'round-start', gameId: module.meta.id, startedAt });
  };

  const closeRound = (outcome: Outcome | null) => {
    if (!open) return;
    begin();
    open = false;
    if (!told) return;
    told = false;
    spend();
    policy.record({ type: 'round-end', gameId: module.meta.id, startedAt, endedAt: now(), activeSeconds, actedSeconds, outcome });
  };

  const disposeGame = () => {
    const game = current;
    current = null;
    try {
      game?.dispose();
    } catch (error) {
      console.error(error);
    }
  };

  /** A faulty game must not take the catalogue down with it. */
  const guard = (run: () => void) => {
    try {
      run();
    } catch (error) {
      console.error(error);
      closeRound(null);
      disposeGame();
      state.value = { phase: 'failed' };
    }
  };

  const settle = () => {
    const outcome = current?.outcome.peek();
    if (!current || !outcome || state.peek().phase !== 'playing') return;
    closeRound(outcome);
    state.value = { phase: 'ended', game: current, outcome };
  };

  const runStep = (phase?: 'poll' | 'reset') => {
    if (!beforeStep || state.peek().phase !== 'playing') return;
    guard(() => {
      if (beforeStep!(current!, phase) && !phase) {
        noteActed();
        acted?.();
      }
      settle();
    });
  };

  const clear = () => {
    interrupt();
    runStep('reset');
  };

  const steps = createFixedStep(() => {
    runStep();
    if (!current || state.peek().phase !== 'playing') return;
    current.update(STEP);
    settle();
    if (restMessage !== null && current.atRest?.()) cut(restMessage, true);
  });

  /**
   * Stops the round for the policy. A game sets its outcome after its last animation, so a round already over may not say so yet:
   * the next seconds run unseen, and an outcome among them counts, whatever it is. A game at rest has nothing to finish.
   */
  const cutRound = (message: string, atRest = false) => {
    clear();
    const game = current;
    if (!game || state.peek().phase !== 'playing') return;
    const score = game.score.peek();
    const stars = module.meta.endless ? game.stars?.peek() ?? 0 : 0;
    unseen = true;
    try {
      for (let left = atRest ? 0 : LATE_END_STEPS; left > 0 && !game.outcome.peek(); left--) game.update(STEP);
    } finally {
      unseen = false;
    }
    if (game.outcome.peek()) {
      settle();
      return;
    }
    closeRound(null);
    disposeGame();
    state.value = { phase: 'stopped', message, score, ...(stars > 0 && { stars }) };
  };
  // Publish the stopped snapshot before result observers can see any unseen steps.
  const cut = module.meta.endless ? (message: string, atRest?: boolean) => batch(() => cutRound(message, atRest)) : cutRound;

  const createGame = (prepared?: string) => {
    const game = module.create({
      random: createRandom(roundSeed),
      options,
      prepared,
      later: module.later,
      progress: progress?.() ?? '',
      sound: sound && ((...heard) => {
        if (!unseen) sound(...heard);
      }),
      note: note && ((...played) => unseen ? undefined : note(...played)),
      hold: hold && ((...heard) => {
        if (!unseen) hold(...heard);
      }),
      beat: beat && (() => (unseen ? null : beat())),
    });
    current = game;
    if (shape) game.fit?.(shape);
    finger = null;
    touchOver = false;
    return game;
  };
  /** Gives an event to a game of one hand. The same hand has left the screen for the keys: what its finger had begun is given up first. */
  const inputOfOneHand = (event: InputEvent) => {
    if (event.type === 'pointer') {
      const lost = touchOver && finger !== null && event.phase !== 'down';
      if (event.phase === 'down') touchOver = false;
      // A mouse also moves without a button.
      finger = event.phase === 'down' || (event.phase === 'move' && finger) ? { x: event.x, y: event.y } : null;
      if (lost) return;
    } else if (event.type === 'swipe') {
      if (touchOver) return;
    } else if (event.phase === 'down' && finger && !touchOver) {
      touchOver = true;
      current?.input({ type: 'pointer', phase: 'cancel', ...finger });
      settle();
      if (state.peek().phase !== 'playing') return;
    }
    current?.input(event);
  };
  const show = (game: GameInstance, paused = false) => {
    state.value = { phase: paused || blocked.peek() !== null ? 'paused' : 'playing', game };
  };

  const start = (chosen: Readonly<Record<string, string>>, prepared?: string) => {
    const next = resolveOptions(module.meta, chosen);
    if (module.canStart?.(next) === false) return;
    clear();
    closeRound(null);
    disposeGame();
    options = next;
    startedAt = now();
    const message = policy.refusal(module.meta.id, startedAt);
    if (message !== null) {
      state.value = { phase: 'refused', message };
      return;
    }
    round++;
    activeSeconds = 0;
    unspent = 0;
    actedSeconds = 0;
    lastActed = -1;
    restMessage = null;
    steps.reset();
    guard(() => {
      roundSeed = seed();
      const game = createGame(prepared);
      open = true;
      begin(startedAt);
      show(game);
    });
  };

  const noteActed = () => {
    const second = Math.floor(activeSeconds);
    if (second !== lastActed) actedSeconds++;
    lastActed = second;
  };

  const pause = () => {
    if (state.peek().phase !== 'playing') return;
    guard(() => current?.pause?.());
    clear();
    // The release itself can end the round.
    if (current && state.peek().phase === 'playing') state.value = { phase: 'paused', game: current };
  };

  return {
    get scene() { return current?.sceneRenderer ?? module.scene; },
    state,
    blocked,
    round: () => round,
    options: () => options,
    start,
    restart: () => start(options),
    change(changes, resume = false) {
      const next = resolveOptions(module.meta, { ...options, ...changes });
      if (module.canStart?.(next) === false) return options;
      clear();
      options = next;
      if (open) { // the release itself can end the round
        const paused = resume && state.peek().phase === 'paused';
        steps.reset();
        guard(() => {
          const prepared = resume ? current?.saves?.peek() || undefined : undefined;
          disposeGame();
          show(createGame(prepared), paused);
        });
      }
      return options;
    },
    keep(changes) {
      const next = resolveOptions(module.meta, { ...options, ...changes });
      if (module.canStart?.(next) !== false) options = next;
      return options;
    },
    pause,
    block(reason) {
      blocked.value = reason;
      if (reason !== null) pause();
    },
    resume() {
      if (current && blocked.peek() === null && state.peek().phase === 'paused') state.value = { phase: 'playing', game: current };
    },
    fit(next) {
      shape = next;
      guard(() => current?.fit?.(next));
    },
    input(event) {
      if (state.peek().phase !== 'playing') return;
      const begins = event.type === 'swipe' || event.phase === 'down';
      if (begins && held()) return; // what was held down before can still be released
      if (begins) noteActed();
      if (event.type !== 'swipe' && event.phase === 'down') acted?.(); // a swipe has begun with a finger down
      guard(() => {
        if (module.meta.hands === 'one') inputOfOneHand(event);
        else current?.input(event);
        settle();
      });
    },
    act(run) {
      if (state.peek().phase !== 'playing' || held()) return;
      noteActed();
      guard(() => {
        run();
        settle();
      });
    },
    turn(event) {
      if (state.peek().phase !== 'playing' || !current?.view) return;
      if (event.phase === 'down' && !held()) noteActed();
      guard(() => current?.view?.turn(event));
    },
    onInterrupt(release) {
      interrupt = release;
      return () => {
        if (interrupt === release) interrupt = () => {};
      };
    },
    onStep(step) {
      beforeStep = step;
      return () => {
        if (beforeStep === step) beforeStep = null;
      };
    },
    tick(elapsed) {
      runStep('poll');
      if (state.peek().phase !== 'playing' || held()) return;
      guard(begin);
      const played = Math.min(Math.max(elapsed, 0), 1);
      activeSeconds += played;
      unspent += played;
      guard(() => {
        steps.advance(elapsed);
        current?.between?.(steps.ahead);
        if (state.peek().phase !== 'playing' || unspent < SPEND_EVERY) return;
        const stop = spend();
        if (typeof stop === 'string') cut(stop);
        else restMessage = stop && stop.message;
      });
    },
    render(renderer) {
      guard(() => current?.render(renderer));
    },
    render3d(renderer) {
      guard(() => current?.render3d?.(renderer));
    },
    stop() {
      clear();
      closeRound(null);
      disposeGame();
      state.value = { phase: 'idle' };
    },
  };
}
