/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import { createRandom } from '../../core/random';
import { layoutOf, type Target, UPRIGHT, VIEW } from './layout';
import { check, clear, type Level, leans, makeRound, proofOf, put, startRound, type State, tag, type Thing, told } from './rules';
import { texts } from './texts';
import { fruitOf } from './view';

export interface Tap {
  /** Shares of the canvas. */
  x: number;
  y: number;
  /** Status once the tap has done its work, and the one to wait for before the next tap. */
  says: string;
  then?: string;
}

/** Weighs each fruit as the proof does, then writes its number. */
export function fullRound(seed: number, level: Level): Tap[] {
  const taps: Tap[] = [];
  const stalls = makeRound(createRandom(seed), level);
  stalls.forEach((stall, at) => {
    const { targets, pad } = layoutOf(UPRIGHT, stall.fruits.length, stall.weights.length);
    const touch = (target: Target, says: string, then?: string) => {
      const { x, y, width, height } = (targets.get(target) ?? pad.get(target))!;
      taps.push({ x: (x + width / 2) / VIEW.width, y: (y + height / 2) / VIEW.height, says, then });
    };
    const fruitName = (index: number) => texts.fruits[fruitOf(stall, index)];
    const nameOf = ({ kind, index }: Thing) => (kind === 'fruit' ? fruitName(index) : texts.weight(stall.weights[index]));
    const proof = proofOf(stall)!;
    let isEmpty = true;
    let state: State = startRound([stall]);
    proof.forEach((weighing, step) => {
      if (!isEmpty) touch('clear', texts.empty);
      isEmpty = false;
      state = clear(state);
      for (const side of ['left', 'right'] as const) {
        for (const thing of weighing[side]) {
          touch(`${thing.kind === 'fruit' ? 'f' : 'w'}${thing.index}`, texts.chosen(nameOf(thing)));
          state = put(state, thing, side)!;
          const heavier = leans(stall, state.pans);
          const fruit = told(state);
          touch(side, heavier ? texts[heavier] : fruit === null ? texts.balanced : texts.told(fruitName(fruit)));
        }
      }
      const name = fruitName(weighing.fruit);
      const value = stall.fruits[weighing.fruit];
      touch(`t${weighing.fruit}`, texts.ask(name));
      state = check(tag(state, weighing.fruit, value)!, weighing.fruit)!.state;
      const isLast = step === proof.length - 1;
      touch(`n${value}`, isLast ? texts.stallDone(true) : texts.exact(name, value), isLast && at < stalls.length - 1 ? texts.stall(at + 2, stalls.length) : undefined);
    });
  });
  return taps;
}
