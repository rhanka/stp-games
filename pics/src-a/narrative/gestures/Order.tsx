/** The options in a row, that go up and down. */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { spoken } from '../../core/i18n';
import { type AskProps, Drawing, say } from '../parts';
import './order.css';

const fr = {
  up: 'Monter',
  down: 'Descendre',
};
const en: typeof fr = {
  up: 'Move up',
  down: 'Move down',
};
const texts = spoken({ fr, en });

export function Order({ table, act, ask, answer, change, nameOf }: AskProps) {
  const row = ask.slots.map(({ id }) => answer[id]);
  /** The focus goes with what moves. */
  const list = useRef<HTMLOListElement>(null);
  const moved = useRef<string | null>(null);
  useLayoutEffect(() => {
    const id = moved.current;
    moved.current = null;
    if (id) [...(list.current?.querySelectorAll<HTMLElement>('button') ?? [])].find((button) => button.dataset?.id === id)?.focus();
  });
  // The first one and the last one still take the focus: a disabled button would lose it.
  const move = (at: number, by: number) => {
    if (!row[at + by]) return;
    moved.current = `${row[at]}${by}`;
    const next = [...row];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    change(Object.fromEntries(ask.slots.map(({ id }, index) => [id, next[index]])));
    act(() => table.sound('move'));
  };
  return (
    <ol ref={list} class="n-order">
      {ask.slots.map((slot, at) => (
        <li key={row[at]}>
          <Drawing table={table} id={row[at]} />
          <span>{slot.label && <small>{say(slot.label)}</small>}{nameOf(row[at])}</span>
          <button type="button" data-id={`${row[at]}-1`} aria-disabled={at === 0} aria-label={`${nameOf(row[at])} : ${texts.up}`} onClick={() => move(at, -1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg></button>
          <button type="button" data-id={`${row[at]}1`} aria-disabled={at === row.length - 1} aria-label={`${nameOf(row[at])} : ${texts.down}`} onClick={() => move(at, 1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg></button>
        </li>
      ))}
    </ol>
  );
}
