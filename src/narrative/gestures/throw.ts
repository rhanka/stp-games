/** A thing pulled back like a sling, then let go. A miss is free, and shows the whole way. */
import { type ReadonlySignal, signal } from '@preact/signals';
import { spoken } from '../../core/i18n';
import type { Table } from '../game';
import { type Playing, say, type Search, STEP } from '../parts';
import { VIEW } from '../picture';
import { startOf } from './lead';

const fr = {
  keys: 'Tire en arrière avec le doigt, puis lâche. Au clavier : les flèches règlent ce recul.',
  throwIt: 'Lancer',
  missed: 'Raté, et sans conséquence. Le trajet entier s’affiche maintenant.',
  aim: (right: number, down: number) => `Crans de flèche : ${[right && `${Math.abs(right)} à ${right > 0 ? 'droite' : 'gauche'}`, down && `${Math.abs(down)} en ${down < 0 ? 'haut' : 'bas'}`].filter(Boolean).join(', ') || 0}.`,
  tooFar: (over: boolean): string => (over ? 'Trop haut.' : 'Trop bas.'),
};
const en: typeof fr = {
  keys: 'Pull back with your finger, then let go. With the keyboard: the arrows set the pull.',
  throwIt: 'Throw',
  missed: 'Missed, at no cost. The whole path is shown now.',
  aim: (right, down) => `Arrow steps: ${[right && `${Math.abs(right)} ${right > 0 ? 'right' : 'left'}`, down && `${Math.abs(down)} ${down < 0 ? 'up' : 'down'}`].filter(Boolean).join(', ') || 0}.`,
  tooFar: (over) => (over ? 'Too high.' : 'Too low.'),
};
const texts = spoken({ fr, en });

/** Units per second for one unit pulled back, the weight, the longest pull, how near is there. */
const THROW = { speed: 3.4, fall: 150, pull: 78, near: 13, first: { x: -26, y: 20 } };

export interface Throwing extends Playing {
  /** Throws without success. */
  readonly misses: ReadonlySignal<number>;
  readonly flying: ReadonlySignal<boolean>;
  throwIt(): void;
}

export function throwing({ light: pull, found, sound }: Table, gesture: Search): Throwing {
  const { finds: [find] } = gesture;
  const from = startOf(gesture);
  const to = { x: (find.x / 100) * VIEW.width, y: (find.y / 100) * VIEW.height };
  const misses = signal(0);
  const flying = signal(false);
  let isOver = false; // the last throw went over what it aims at
  let flight = 0; // seconds since the throw
  let gripped: { x: number; y: number } | null = null; // where the finger went down to aim
  pull.value = THROW.first;

  /** Where the thing thrown is after so many seconds. */
  const thrown = (seconds: number): [number, number] => {
    const { x, y } = pull.peek();
    return [from.x - x * THROW.speed * seconds, from.y - y * THROW.speed * seconds + (THROW.fall * seconds ** 2) / 2];
  };
  const moveTo = (x: number, y: number) => {
    if (found.peek().length || flying.peek()) return;
    const far = Math.max(1, Math.hypot(x, y) / THROW.pull);
    pull.value = { x: x / far, y: y / far };
  };
  const throwIt = () => {
    if (flying.peek() || found.peek().length) return;
    flight = 0;
    flying.value = true;
    sound('hop');
  };
  return {
    misses, flying, moveTo, throwIt,
    finger({ phase }, x, y) {
      // Pulled back from anywhere.
      if (phase === 'down') gripped = { x, y };
      else if (gripped && phase === 'move') moveTo(x - gripped.x, y - gripped.y);
      else if (gripped && phase === 'up' && Math.hypot(x - gripped.x, y - gripped.y) > 12) throwIt();
      if (phase !== 'down' && phase !== 'move') gripped = null;
    },
    update(dt) {
      if (!flying.peek()) return;
      flight += dt;
      const [x, y] = thrown(flight);
      if (Math.hypot(to.x - x, to.y - y) < THROW.near) {
        found.value = [0];
        flying.value = false;
        sound('pickup');
      } else if (y > VIEW.height || x < 0 || x > VIEW.width) {
        const when = (to.x - from.x) / (thrown(1)[0] - from.x);
        isOver = when > 0 && thrown(when)[1] < to.y;
        flying.value = false;
        misses.value++;
        sound('error');
      }
    },
    seen() {
      const there = found.peek().length > 0;
      const seconds = flying.peek() || there ? flight : 0;
      const trail = Array.from({ length: 25 }, (_, at) => thrown((seconds * at) / 24));
      return { x: trail[24][0], y: trail[24][1], trail, there };
    },
    draw(r, time) {
      if (found.peek().length) return;
      // The way it will go: its beginning, then all of it after a miss.
      const many = misses.peek() ? 26 : 9;
      for (let i = 2; i < many; i++) r.circle(...thrown(i * 0.06), 1.5, [1, 0.93, 0.75, 0.9 - (i / many) * 0.6]);
      r.circle(to.x, to.y, THROW.near + Math.sin(time * 3), [1, 0.86, 0.5, 0.75], { stroke: 1.6 });
    },
    hint: () => (misses.value > 0 && !found.value.length ? texts.missed : texts.keys),
    /** The pull, and how the last throw went. Empty in the air, so that the same words are said again. */
    told() {
      if (found.value.length) return say(find.name);
      const { x, y } = pull.value;
      return flying.value ? '' : `${misses.value ? `${texts.tooFar(isOver)} ` : ''}${texts.aim(Math.round(x / STEP), Math.round(y / STEP))}`;
    },
    button: { label: texts.throwIt, isBusy: () => flying.value, press: throwIt },
  };
}
