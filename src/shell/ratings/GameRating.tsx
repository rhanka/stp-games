import './ratings.css';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import type { GameMeta } from '../../core/contract';
import { Button } from '../components';
import { account, loadAccount } from '../loadRest';
import { RatingNews, useRatingChanges } from './changes';
import { RatingEditor } from './RatingEditor';
import { StarsShown } from './Stars';
import { ratings, type Rating } from './store';
import { OpinionSlot } from '../../opinions/load';
import { OPINIONS_ON } from '../../opinions/on';
import { slot } from '../../core/storage';
import { texts } from './texts';

function AccountSlot({ gameId, gameTitle, localRating }: { gameId: string; gameTitle: string; localRating?: Rating }) {
  const Panel = account.value?.AccountOpinion;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    if (typeof window === 'undefined' || !window.location?.origin || typeof globalThis.fetch !== 'function') return;
    let alive = true;
    void globalThis.fetch.call(globalThis, '/api/games/v1/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        const type = res.headers?.get?.('content-type') ?? '';
        const mime = type.split(';', 1)[0].trim().toLowerCase();
        if (alive && (res.status === 200 || res.status === 401) && (mime === 'application/json' || mime.endsWith('+json'))) {
          setReady(true);
          void loadAccount().catch(() => {});
        }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [gameId]);

  if (!ready || !Panel) return null;
  return <Panel gameId={gameId} gameTitle={gameTitle} localRating={localRating} />;
}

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
      {!slot && <AccountSlot gameId={meta.id} gameTitle={meta.title} localRating={rating} />}
      {OPINIONS_ON && <OpinionSlot gameId={meta.id} gameTitle={meta.title} localRating={rating} />}
    </>
  );
}
