import './catalogue.css';
import '../ratings/ratings.css';
import type { TargetedFocusEvent } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../components';
import { t } from '../learning/texts';
import { useOpenings } from '../limits/Wait';
import { ratings } from '../ratings/store';
import { texts as ratingTexts } from '../ratings/texts';
import { searchHref } from '../router';
import { groundOf } from '../theme/painted';
import { chooseAge, chosenAge } from './age';
import type { GameCard } from './card';
import { takeArrival } from './cards';
import { type FirstRow, firstShelves } from './firstPart';
import { GameBox } from './GameBox';
import { shelves, type ShelfRow, unseen } from './organise';
import { PinOrder } from './PinOrder';
import { rowPlace, useFirstPagePlace } from './place';
import { preferences } from './preferences';
import { category, onlyAge, ourOrder, resetSearch } from './query';
import { texts } from './texts';

/** The shelves of the first page, and what is kept on the device. */
export function Shelf({ games, outline = null }: { games: readonly GameCard[]; outline?: readonly FirstRow[] | null }) {
  const rows = outline ? firstShelves(outline, games, preferences.state.value, texts.pinned) : shelves(games, preferences.state.value, (id) => ratings.get(id)?.stars ?? 0, chosenAge.value, ourOrder.value);
  const marked = unseen(games, preferences.state.value, Date.now());
  const [ordering, setOrdering] = useState(false);
  const [news, setNews] = useState('');
  const shelf = useRef<HTMLDivElement>(null);
  const pressed = useRef<{ game: string; button: HTMLElement; top: number } | null>(null);
  const id = useId();
  useFirstPagePlace();
  useOpenings();

  // Also when they came while the player was in a game.
  useEffect(() => {
    if (!outline && takeArrival()) setNews(texts.allHere(games.length));
  }, [outline]);

  // The shelf of the pins comes, grows or goes above the button just pressed: the page follows, so that nothing moves under the finger.
  useLayoutEffect(() => {
    if (pressed.current === null) return;
    const { game, button, top } = pressed.current;
    pressed.current = null;
    if (button.isConnected) window.scrollBy(0, button.getBoundingClientRect().top - top);
    else shelf.current?.querySelector<HTMLElement>(`[data-pin="${game}"]`)?.focus({ preventScroll: true });
  });

  const onToggle = (game: GameCard) => (pinned: boolean, button: HTMLElement) => {
    pressed.current = { game: game.meta.id, button, top: button.getBoundingClientRect().top };
    setNews((pinned ? texts.isPinned : texts.isUnpinned)(game.meta.title));
  };

  return (
    <div class="shelf" ref={shelf} style={{ '--g-board': groundOf('shelf') }}>
      <p class="visually-hidden" role="status">{news}</p>
      {rows.map((row) => {
        const canOrder = row.id === 'pinned' && row.games.length > 1;
        return (
          <section key={row.id} class="g-niche" aria-labelledby={`${id}-${row.id}`}>
            <div class="g-head">
              <h2 class="g-heading" id={`${id}-${row.id}`}>{row.title}</h2>
              {canOrder && <button type="button" class="g-chip" onClick={() => setOrdering(!ordering)}>{ordering ? texts.orderDone : texts.order}</button>}
              {row.more !== null && (
                <a
                  class="g-chip"
                  href={searchHref}
                  onClick={() => {
                    resetSearch();
                    if (row.id === 'age') onlyAge.value = chosenAge.peek();
                    else category.value = row.more;
                  }}
                >
                  {texts.seeAll(row.total)}
                  <span class="visually-hidden"> : {row.title}</span>
                </a>
              )}
            </div>
            {canOrder && ordering ? <PinOrder games={row.games} announce={setNews} /> : <Row key={chosenAge.value} row={row} marked={marked} onToggle={onToggle} />}
          </section>
        );
      })}

      <div class="g-panel g-end">
        <details class="kept">
          <summary>{texts.kept}</summary>
          <p>{texts.keptDetail}</p>
          <p>{t().notErasedHere}</p>
          {ratings.list().length > 0 && <p>{ratingTexts.notErasedHere}</p>}
          <Button
            onClick={() => {
              preferences.erase();
              chooseAge(undefined);
              setOrdering(false);
              setNews(texts.erased);
            }}
          >
            {texts.erase}
          </Button>
        </details>
      </div>
    </div>
  );
}

/**
 * The box that a key has just reached comes whole on the screen, at the start of the shelf, where a push of the finger leaves one too. Browsers leave
 * it cut as soon as 32 px of it are in sight. Not for a finger or a mouse: nothing moves under them.
 */
function showWhole({ target, currentTarget: list }: TargetedFocusEvent<HTMLUListElement>) {
  const box = (target as HTMLElement).closest('li');
  if (!box || !(target as HTMLElement).matches(':focus-visible')) return;
  const [{ left, right }, sight] = [box.getBoundingClientRect(), list.getBoundingClientRect()];
  if (left < sight.left || right > sight.right) list.scrollLeft = box.offsetLeft - (list.firstElementChild as HTMLElement).offsetLeft;
}

/** A shelf, which scrolls sideways and keeps its place. */
function Row({ row, marked, onToggle }: { row: ShelfRow; marked: ReadonlySet<string>; onToggle(game: GameCard): (pinned: boolean, button: HTMLElement) => void }) {
  const list = useRef<HTMLUListElement>(null);
  const place = rowPlace(row.id + (chosenAge.value ?? '')); // another age puts other games first
  useLayoutEffect(() => {
    if (place.get() > 0) list.current!.scrollLeft = place.get();
  }, []);
  return (
    <ul class="g-row" ref={list} aria-busy={row.waiting ? true : undefined} onScroll={(event) => place.note(event.currentTarget)} onFocusIn={showWhole}>
      {row.games.map((game) => <GameBox key={game.meta.id} meta={game.meta} isNew={marked.has(game.meta.id)} onToggle={onToggle(game)} />)}
      {/* The place of the others, at its size: nothing moves when they come. */}
      {Array.from({ length: row.waiting ?? 0 }, (_, index) => <li key={`waiting-${index}`} aria-hidden="true"><span class="g-box" /></li>)}
    </ul>
  );
}
