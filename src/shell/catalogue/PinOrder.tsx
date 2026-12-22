import { useLayoutEffect, useRef } from 'preact/hooks';
import type { GameModule } from '../../core/contract';
import { preferences } from './preferences';

type Side = 'up' | 'down';

/** One row per pinned game, with two buttons that work the same by touch, mouse and keyboard. */
export function PinOrder({ games, announce }: { games: readonly GameModule[]; announce(text: string): void }) {
  const list = useRef<HTMLOListElement>(null);
  const moved = useRef<string | null>(null);

  // Moving a row in the page can take the focus away from its button.
  useLayoutEffect(() => {
    if (moved.current === null) return;
    list.current?.querySelector<HTMLElement>(`[data-move="${moved.current}"]`)?.focus();
    moved.current = null;
  });

  const move = (index: number, side: Side) => {
    const target = side === 'up' ? index - 1 : index + 1;
    if (!games[target]) return;
    const { id, title } = games[index].meta;
    moved.current = `${id}-${side}`;
    preferences.swapPins(id, games[target].meta.id);
    announce(`${title} : place ${target + 1} sur ${games.length}.`);
  };

  const button = (index: number, side: Side) => {
    const { id, title } = games[index].meta;
    return (
      <button
        type="button"
        class="move"
        data-move={`${id}-${side}`}
        aria-label={`${side === 'up' ? 'Monter' : 'Descendre'} ${title}`}
        // Not `disabled`: the button would lose the focus when the game reaches the end of the list.
        aria-disabled={!games[side === 'up' ? index - 1 : index + 1]}
        onClick={() => move(index, side)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={side === 'up' ? 'M12 20V5M6 11l6-6 6 6' : 'M12 4v15M6 13l6 6 6-6'} />
        </svg>
      </button>
    );
  };

  return (
    <ol class="pin-order" ref={list}>
      {games.map(({ meta }, index) => (
        <li key={meta.id}>
          <span>{meta.title}</span>
          {button(index, 'up')}
          {button(index, 'down')}
        </li>
      ))}
    </ol>
  );
}
