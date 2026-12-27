import './theme/levelMap.css';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameOption } from '../core/contract';
import { spoken } from '../core/i18n';
import { openLevels } from './rungs';
import { texts as nav } from './startTexts';
import { Icon } from './theme/Icon';

const texts = spoken({
  fr: { done: 'Réussi', resumed: 'En cours', open: 'Ouvert', locked: 'Verrouillé' },
  en: { done: 'Won', resumed: 'In progress', open: 'Open', locked: 'Locked' },
});
const PER_PAGE = 15;
const pageOf = (n: number) => Math.floor((n - 1) / PER_PAGE);

interface Props {
  option: GameOption;
  value: string;
  mode: string;
  fixed: number;
  won: ReadonlySet<string>;
  resumed?: string;
  onChange(value: string): void;
}

export function LevelMap({ option, value, mode, fixed, won, resumed, onChange }: Props) {
  const current = Number(value);
  const [page, setPage] = useState(pageOf(current));
  const currentTile = useRef<HTMLLabelElement>(null);
  useLayoutEffect(() => {
    setPage(pageOf(current));
    currentTile.current?.scrollIntoView?.({ block: 'nearest' });
  }, [mode, current]);
  useLayoutEffect(() => {
    currentTile.current?.scrollIntoView?.({ block: 'nearest' });
  }, [page]);

  const open = openLevels(mode, won);
  let last = Math.max(current, fixed, ...open);
  const prefix = mode + '/';
  for (const key of won) if (key.startsWith(prefix)) last = Math.max(last, Number(key.slice(prefix.length)));
  const first = page * PER_PAGE + 1;
  return (
    <>
      <fieldset class="g-slabs g-many g-ladder g-level-map">
        <legend>{option.label}</legend>
        {Array.from({ length: Math.min(PER_PAGE, Math.max(0, last - first + 1)) }, (_, i) => {
          const n = first + i;
          const done = won.has(prefix + n);
          const paused = String(n) === resumed;
          const locked = !paused && !done && !open.includes(n);
          const state = paused ? texts.resumed : done ? texts.done : locked ? texts.locked : texts.open;
          return (
            <label key={n} class="g-choice" ref={n === current ? currentTile : undefined}>
              <input type="radio" name={option.id} value={String(n)} checked={n === current} aria-current={n === current ? 'true' : undefined}
                disabled={locked} onChange={() => onChange(String(n))} />
              <span class="g-plate">
                <span>{n}</span>
                <small>{state}</small>
                {done && <span class="g-tick" aria-hidden="true"><Icon name="check" /></span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      <div class="g-chips g-level-map-pages">
        <button type="button" class="g-chip" disabled={page === 0} onClick={() => setPage(page - 1)}>{nav.previous}</button>
        <button type="button" class="g-chip" disabled={page >= pageOf(last)} onClick={() => setPage(page + 1)}>{nav.next}</button>
      </div>
    </>
  );
}
