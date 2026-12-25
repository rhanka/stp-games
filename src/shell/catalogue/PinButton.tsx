import { Icon } from '../theme/Icon';
import type { CardMeta } from './card';
import { preferences } from './preferences';
import { texts } from './texts';

interface PinButtonProps {
  meta: CardMeta;
  /** On the page of a game: a round piece like the others, with its word for screen readers. */
  wide?: boolean;
  onToggle?(pinned: boolean, button: HTMLElement): void;
}

/** The filled pin and the brass tell the state: never the colour alone. */
export function PinButton({ meta, wide = false, onToggle }: PinButtonProps) {
  const pinned = preferences.state.value.pinned.includes(meta.id);
  return (
    <button
      type="button"
      class={wide ? 'g-round pin-wide stays' : 'pin'}
      data-pin={meta.id}
      aria-pressed={pinned}
      aria-label={texts.pinGame(meta.title)}
      onClick={(event) => {
        preferences.togglePin(meta.id);
        onToggle?.(!pinned, event.currentTarget);
      }}
    >
      <Icon name="pin" />
      {wide && <span class="visually-hidden">{pinned ? texts.pinnedNow : texts.pin}</span>}
    </button>
  );
}
