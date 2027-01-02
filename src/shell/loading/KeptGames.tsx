import './loading.css';
import { useRef, useState } from 'preact/hooks';
import type { GameCard } from '../catalogue/card';
import { library } from '../library';
import { texts } from './texts';

/** What is stored on this device: the small games, which come with the app, then each large one, with a way to remove it. */
export function KeptGames({ games }: { games: readonly GameCard[] }) {
  return library.hasLists ? <KeptList games={games} /> : null; // npm run dev has no lists
}

function KeptList({ games }: { games: readonly GameCard[] }) {
  const [news, setNews] = useState('');
  const title = useRef<HTMLElement>(null);
  const small = library.ids(false);
  const ready = small.filter((id) => library.state(id).value.phase === 'ready').length;
  const large = library.ids(true);
  const stored = large.flatMap((id) => {
    const state = library.state(id).value;
    const total = library.total(id);
    const bytes = state.phase === 'ready' ? total : state.phase === 'loading' ? state.done : total - state.missing;
    const card = games.find(({ meta }) => meta.id === id);
    return card && (bytes > 0 || !card.meta.draft && state.phase === 'loading') ? [{ id, title: card.meta.title, phase: state.phase, bytes, total }] : [];
  });

  // A card that has not come yet: its game may be stored, and has no name to show.
  const isKnown = large.every((id) => games.some(({ meta }) => meta.id === id));

  return (
    <details class="kept">
      <summary ref={title}>{texts.title}</summary>
      {small.length > 0 && <p>{ready === small.length ? texts.small(ready, library.smallTotal.value) : texts.smallMissing(ready, small.length)}</p>}
      <p role="status">{news}</p>
      {large.length > 0 && isKnown && stored.length === 0 && <p>{texts.noLarge}</p>}
      {stored.length > 0 && (
        <ul class="kept-games">
          {stored.map((game) => (
            <li key={game.id}>
              <span>
                {game.title}
                <small>{game.phase === 'loading' ? `${texts.coming} : ` : ''}{game.phase === 'ready' ? texts.size(game.total) : texts.part(game.bytes, game.total)}</small>
              </span>
              <button
                type="button"
                class="button button-secondary"
                aria-label={texts.removeGame(game.title)}
                onClick={async () => {
                  await library.remove(game.id);
                  setNews(texts.removed(game.title));
                  title.current?.focus(); // the button is gone
                }}
              >
                {texts.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
