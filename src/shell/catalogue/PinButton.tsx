import type { GameMeta } from '../../core/contract';
import { preferences } from './preferences';

interface PinButtonProps {
  meta: GameMeta;
  /** Shows a word next to the icon. */
  wide?: boolean;
  onToggle?(pinned: boolean): void;
}

export function PinButton({ meta, wide = false, onToggle }: PinButtonProps) {
  const pinned = preferences.state.value.pinned.includes(meta.id);
  return (
    <button
      type="button"
      class={wide ? 'pin pin-wide' : 'pin'}
      data-pin={meta.id}
      aria-pressed={pinned}
      aria-label={`Épingler ${meta.title}`}
      onClick={() => {
        preferences.togglePin(meta.id);
        onToggle?.(!pinned);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.5 3.5h7l-1 6 3.5 3.5v2H6v-2l3.5-3.5z" />
        <path d="M12 15v6" />
      </svg>
      {wide && <span>{pinned ? 'Épinglé' : 'Épingler'}</span>}
    </button>
  );
}
