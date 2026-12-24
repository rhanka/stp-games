/** A sleeve that rubs the frost off, until each hidden thing has been seen. The picture draws the frost, and leaves out what `trail` has crossed. */
import { spoken } from '../../core/i18n';
import type { Table } from '../game';
import { type Playing, say, type Search } from '../parts';
import { lead, startOf } from './lead';

const fr = { keys: 'Frotte avec le doigt, ou avec les flèches.', found: (count: number, all: number) => `Sous le givre : ${count} sur ${all}` };
const en: typeof fr = { keys: 'Rub with your finger, or with the arrow keys.', found: (count, all) => `Under the frost: ${count} of ${all}` };
const texts = spoken({ fr, en });

/** How near the sleeve passes to a thing that is seen, and the size of a square that is rubbed once. */
const [NEAR, SQUARE] = [22, 8];

export function wipe(table: Table, gesture: Search): Playing {
  const { light, found } = table;
  light.value = startOf(gesture);
  const rubbed = new Map<string, readonly [number, number]>();
  const rub = (x: number, y: number) => rubbed.set(`${Math.round(x / SQUARE)} ${Math.round(y / SQUARE)}`, [x, y]);
  const moveTo = (x: number, y: number) => {
    const { x: fromX, y: fromY } = light.peek();
    const parts = Math.ceil(Math.hypot(x - fromX, y - fromY) / SQUARE) || 1;
    for (let i = 1; i <= parts; i++) {
      const [a, b] = [fromX + ((x - fromX) * i) / parts, fromY + ((y - fromY) * i) / parts];
      rub(a, b);
      lead(table, gesture, a, b, NEAR);
    }
  };
  return {
    moveTo,
    finger({ phase }, x, y) {
      if (phase === 'down') light.value = { x, y };
      if (phase === 'down' || phase === 'move') moveTo(x, y);
    },
    seen: () => ({ ...light.peek(), trail: [...rubbed.values()], there: found.peek().length === gesture.finds.length }),
    hint: () => texts.keys,
    told: () => `${texts.found(found.value.length, gesture.finds.length)}${found.value.length ? `, ${found.value.map((index) => say(gesture.finds[index].name)).join(', ')}` : ''}`,
  };
}
