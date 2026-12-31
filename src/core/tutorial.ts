import { batch, signal, type ReadonlySignal } from '@preact/signals';
import type { GameMeta, GameModule, TutorialScene, TutorialStep } from './contract';
import { metaFor } from './options';
import { createSession, type Session } from './session';

/** Milliseconds between the action that completes a step and the next step, so that its effect is seen. */
export const STEP_PAUSE = 900;

export interface Tutorial {
  readonly meta: GameMeta;
  readonly steps: readonly TutorialStep[];
  /** The real game. It has no SessionPolicy: a tutorial is never a round. */
  readonly session: Session;
  /** Position of the current step; `steps.length` once the tutorial is finished. */
  readonly index: ReadonlySignal<number>;
  /** True from the action that completes the step until the next step. */
  readonly completed: ReadonlySignal<boolean>;
  /** Goes to the next step, whether or not this one is completed. */
  next(): void;
  /** Sets the scene of the current step again. */
  retry(): void;
  /** Leaves the tutorial, at any step. */
  stop(): void;
}

/** Starts the tutorial of a game, in the given view if it has several, with this part and in this look, which must be loaded. Null when it has none: its rules are shown instead. */
export function createTutorial(module: GameModule, view?: string, part?: string, skin?: string): Tutorial | null {
  const { parts, skins } = module.meta;
  const chosen = { ...(parts && part !== undefined && { [parts.option]: part }), ...(skins && skin !== undefined && { [skins.option]: skin }) };
  const activeMeta = metaFor(module.meta, chosen);
  const steps = activeMeta.tutorial;
  if (!steps?.length) return null;

  const index = signal(0);
  const completed = signal(false);
  let scene: TutorialScene = {};
  let currentGame = 0; // only the game on screen can complete a step
  let timer: ReturnType<typeof setTimeout> | undefined;

  const check = (action: string) => {
    if (completed.peek() || steps[index.peek()]?.action !== action) return;
    completed.value = true;
    timer = setTimeout(next, STEP_PAUSE);
  };

  const staged: GameModule = {
    meta: activeMeta,
    scene: module.scene, // without it, a game in 3D would go on in 2D, and stay there
    create(ctx) {
      const game = ++currentGame;
      view = ctx.options.vue; // the canvas opens one view and keeps it for every step
      return module.create({
        ...ctx,
        prepared: scene.prepared,
        did: (action) => {
          if (game === currentGame) check(action);
        },
      });
    },
  };
  const session = createSession(staged, { seed: () => scene.seed ?? 1 });

  /** Without a scene of its own, a step uses the latest one before it. */
  const setScene = () => {
    currentGame++; // the game that is leaving no longer counts
    scene = steps.slice(0, index.peek() + 1).findLast((step) => step.start)?.start ?? {};
    session.start({ ...scene.options, ...chosen, ...(view === undefined ? {} : { vue: view }) });
  };

  const next = () => {
    clearTimeout(timer);
    if (index.peek() >= steps.length) return;
    batch(() => {
      completed.value = false;
      index.value++;
      if (index.peek() === steps.length) session.pause();
      else if (steps[index.peek()].start || session.state.peek().phase === 'ended') setScene();
    });
  };

  setScene();

  return {
    meta: activeMeta,
    steps,
    session: {
      ...session,
      round: () => 1, // its steps are one and the same
      change(changes) {
        const options = session.change(changes);
        view = options.vue; // also when the game has ended and is not created again
        return options;
      },
      keep(changes) {
        const options = session.keep(changes);
        view = options.vue;
        return options;
      },
      block(reason) {
        session.block(reason);
        // There is no pause panel here: the game goes on as soon as the display is back.
        if (reason === null && index.peek() < steps.length) session.resume();
      },
    },
    index,
    completed,
    next,
    retry() {
      if (index.peek() >= steps.length) return;
      clearTimeout(timer);
      completed.value = false;
      setScene();
    },
    stop() {
      clearTimeout(timer);
      currentGame++;
      session.stop();
    },
  };
}
