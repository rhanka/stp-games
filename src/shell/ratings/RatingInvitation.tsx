import './ratings.css';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import type { GameMeta } from '../../core/contract';
import { useSettler } from '../settle';
import { Icon } from '../theme/Icon';
import { RatingNews, useRatingChanges } from './changes';
import { RatingEditor } from './RatingEditor';
import { ratings } from './store';
import { texts } from './texts';

/** Games whose invitation was already shown since the page was opened: a player who ignores it is left alone. */
const shown = new Set<string>();

/**
 * Two chips at the end of a round, once per visit, for a game that is neither rated nor refused. It takes no focus,
 * and only the player opens the editor.
 */
export function RatingInvitation({ meta }: { meta: GameMeta }) {
  const [offered] = useState(() => !shown.has(meta.id) && !ratings.get(meta.id) && !ratings.dismissed(meta.id));
  const [refused, setRefused] = useState(false);
  const changes = useRatingChanges(meta.id);
  const line = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const settle = useSettler();
  useEffect(() => {
    if (offered) shown.add(meta.id);
  }, []);
  if (!offered) return null;

  const stay = () => line.current?.focus();
  const openEditor = () => {
    dialog.current?.showModal();
    settle();
  };
  // The end panel is under the finger again. Escape closes the dialog without this: see `onClose`.
  const closeEditor = () => {
    dialog.current?.close();
    settle();
  };
  // Another tab may have answered since.
  const open = !changes.last && !refused && !ratings.get(meta.id) && !ratings.dismissed(meta.id);
  return (
    <div class="rating-invitation" ref={line} tabIndex={-1}>
      {open && (
        <>
          <div class="end-actions">
            <button type="button" class="g-chip" onClick={openEditor}><Icon name="star" />{texts.rate}</button>
            <button
              type="button"
              class="g-chip"
              onClick={() => {
                ratings.dismiss(meta.id);
                setRefused(true);
                stay();
              }}
            >
              {texts.noThanks}
            </button>
          </div>
          {/* Closing it, with Escape too, keeps what is typed until the player leaves this panel. */}
          <dialog class="rating-dialog" ref={dialog} aria-labelledby={id} onClose={settle}>
            <h2 id={id}>{texts.rateTitle(meta.title)}</h2>
            <RatingEditor
              onSave={(rating) => {
                closeEditor();
                changes.save(rating);
                stay();
              }}
              onCancel={closeEditor}
            />
          </dialog>
        </>
      )}
      <RatingNews last={refused ? { news: texts.later } : changes.last} onUndone={stay} />
    </div>
  );
}
