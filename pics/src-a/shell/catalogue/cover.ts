// Brings a game to the state shown on its picture: no DOM and no WebGL here.
import type { CoverRound, GameCover, GameInstance, GameModule } from '../../core/contract';
import { STEP } from '../../core/loop';
import { resolveOptions } from '../../core/options';
import { createRandom } from '../../core/random';
import { existingGames } from './existingGames';

export interface PreparedCover {
  game: GameInstance;
  area: { x: number; y: number; size: number };
}

/** Suits most games: something moves, and little is lost if nothing does. */
function playAFew({ press, wait }: CoverRound) {
  for (const action of ['right', 'primary', 'left', 'primary'] as const) {
    press(action);
    wait(0.6);
  }
}

export function prepareCover(module: GameModule): PreparedCover {
  const { meta } = module;
  const cover: GameCover = module.cover ?? existingGames[meta.id]?.cover ?? {};
  // The shared renderer of the pictures has no depth buffer: a game with both views shows the 2D one.
  const options = resolveOptions(meta, { ...cover.options, vue: '2d' });
  const create = () => module.create({ random: createRandom(cover.seed ?? 1), options, prepared: cover.prepared });

  let game = create();
  const over = () => game.outcome.peek() !== null;
  const round: CoverRound = {
    press(action) {
      if (!over()) game.input({ type: 'action', action, phase: 'down' });
      if (!over()) game.input({ type: 'action', action, phase: 'up' });
    },
    tap(x, y) {
      if (!over()) game.input({ type: 'pointer', phase: 'down', x, y });
      if (!over()) game.input({ type: 'pointer', phase: 'up', x, y });
    },
    wait(seconds) {
      for (let steps = Math.round(seconds / STEP); steps > 0 && !over(); steps--) game.update(STEP);
    },
  };
  if (cover.play) {
    cover.play(round);
  } else {
    let usable = false;
    try {
      playAFew(round);
      usable = !over();
    } catch (error) {
      console.error(error);
    }
    if (!usable) {
      // The generic inputs do not suit this game: the start of its round is a better picture.
      game.dispose();
      game = create();
    }
  }

  const { width, height } = meta.view;
  const size = Math.min(width, height);
  return { game, area: cover.area ?? { x: (width - size) / 2, y: (height - size) / 2, size } };
}
