/** A thing that hangs, led by the finger to its place. */
import { spoken } from '../../core/i18n';
import type { Table } from '../game';
import { type Playing, say, type Search } from '../parts';
import { lead, startOf } from './lead';

const texts = spoken({ fr: { keys: 'Glisse avec le doigt, ou avec les flèches.' }, en: { keys: 'Slide with your finger, or with the arrow keys.' } });

/** How near the hand has to bring a thing, and how far over the finger it is, so that the finger does not hide it. */
const REACH = { near: 9, over: 16 };

export function reach(table: Table, gesture: Search): Playing {
  const { light, found } = table;
  light.value = startOf(gesture);
  const moveTo = (x: number, y: number) => {
    if (!found.peek().length) lead(table, gesture, x, y, REACH.near);
  };
  return {
    moveTo,
    finger({ phase }, x, y) {
      if (phase === 'down' || phase === 'move') moveTo(x, y - REACH.over);
    },
    seen: () => ({ ...light.peek(), trail: [], there: found.peek().length > 0 }),
    hint: () => texts.keys,
    told: () => (found.value.length ? say(gesture.finds[0].name) : ''),
  };
}
