import './ratings.css';
import { useId, useRef, useState } from 'preact/hooks';
import type { GameMeta } from '../../core/contract';
import { Button } from '../components';
import { RatingNews, useRatingChanges } from './changes';
import { RatingEditor } from './RatingEditor';
import { StarsShown } from './Stars';
import { ratings } from './store';
import { OpinionSlot } from '../../opinions/load';
import { texts } from './texts';

/** The rating of the player on the page of a game: to give, read, change or delete. It asks nothing. */
export function GameRating({ meta }: { meta: GameMeta }) {
  const rating = ratings.get(meta.id);
  const changes = useRatingChanges(meta.id);
  const [editing, setEditing] = useState(false);
  const section = useRef<HTMLElement>(null);
  const id = useId();

  // The button just used goes away: the focus stays on this section rather than going back to the top of the page.
  const stay = () => section.current?.focus();
  const close = () => {
    setEditing(false);
    stay();
  };

  return (
    <>
      <section class="rating" ref={section} tabIndex={-1} aria-labelledby={id}>
        <h2 id={id}>{texts.mine}</h2>
        {editing ? (
          <RatingEditor
            initial={rating}
            takeFocus
            onSave={(next) => {
              changes.save(next);
              close();
            }}
            onCancel={close}
          />
        ) : (
          <>
            {rating && <p><StarsShown stars={rating.stars} /></p>}
            {rating?.comment && <p class="rating-comment" dir="auto">{rating.comment}</p>}
            <div class="actions">
              <Button
                onClick={() => {
                  changes.settle();
                  setEditing(true);
                }}
              >
                {rating ? texts.change : texts.rate}
              </Button>
              {rating && (
                <Button
                  onClick={() => {
                    changes.remove();
                    stay();
                  }}
                >
                  {texts.remove}
                </Button>
              )}
            </div>
            {rating && <p class="rating-privacy">{texts.privacy}</p>}
          </>
        )}
        <RatingNews last={changes.last} onUndone={stay} />
      </section>
      <OpinionSlot gameId={meta.id} gameTitle={meta.title} localRating={rating} />
    </>
  );
}
