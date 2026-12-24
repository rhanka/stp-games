import './catalogue.css';
import '../ratings/ratings.css';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../learning/texts';
import { useOpenings } from '../limits/Wait';
import { ratings } from '../ratings/store';
import { texts as ratingTexts } from '../ratings/texts';
import { catalogueHref, route } from '../router';
import { Icon } from '../theme/Icon';
import { groundOf } from '../theme/painted';
import type { GameCard } from './card';
import { GameBox } from './GameBox';
import { EducationalIcon } from './GameTags';
import { ageName, suits } from './age';
import { arrange, hasOrder, inCategory, labelsOf, unseen } from './organise';
import { preferences, type Sort, SORTS } from './preferences';
import { category, educationalOnly, onlyAge, ourOrder, query, resetSearch } from './query';
import { texts } from './texts';

const sortLabels: Record<Sort, string> = { ...texts.sorts, rating: ratingTexts.sort };

/** Every game, by name, by category or by order, two boxes in a row on a phone. */
export function SearchView({ games }: { games: readonly GameCard[] }) {
  const { state } = preferences;
  const label = category.value;
  const age = onlyAge.value;
  const starsOf = (gameId: string) => ratings.get(gameId)?.stars ?? 0;
  // The list goes on from the shelf of the age: the same order, under a word of its own.
  const canOrder = hasOrder(games, age);
  const isOurs = canOrder && ourOrder.value && state.value.sort === 'name';
  const { groups, count } = arrange(games.filter(({ meta }) => inCategory(meta, label) && suits(meta, age)), query.value, state.value, educationalOnly.value, starsOf, isOurs ? age : undefined);
  const marked = unseen(games, state.value, Date.now()); // of all the games, whatever is found
  const [news, setNews] = useState('');
  const page = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const toggled = useRef<string | null>(null);
  const id = useId();
  useOpenings();

  useEffect(() => {
    // Whoever comes for one category, or back from a game, already has a list: the keyboard of the phone would hide it.
    if (query.peek() === '' && category.peek() === null && !onlyAge.peek() && !educationalOnly.peek()) field.current?.focus();
    // A game leads back to this list. The first page starts afresh.
    return () => {
      if (route.peek().page !== 'game') resetSearch();
    };
  }, []);

  // A game that is pinned or unpinned changes places: the focus follows its button, without scrolling.
  useLayoutEffect(() => {
    if (toggled.current === null) return;
    page.current?.querySelector<HTMLElement>(`[data-pin="${toggled.current}"]`)?.focus({ preventScroll: true });
    toggled.current = null;
  });

  return (
    <main class="g-theme g-search" ref={page}>
      <div class="tools" role="search">
        <h1 class="visually-hidden">{texts.search}</h1>
        <div class="g-bar">
          <a class="g-round" href={catalogueHref}><Icon name="back" /><span class="visually-hidden">{texts.allGames}</span></a>
          <input
            ref={field}
            class="g-field"
            type="search"
            aria-label={texts.search}
            placeholder={texts.search}
            autocomplete="off"
            enterkeyhint="search"
            value={query.value}
            onInput={(event) => {
              query.value = event.currentTarget.value;
            }}
          />
        </div>
        <div class="g-strip" role="group" aria-label={texts.filters}>
          <label class="g-choice only">
            <input
              type="checkbox"
              checked={educationalOnly.value}
              onChange={(event) => {
                educationalOnly.value = event.currentTarget.checked;
              }}
            />
            <span class="g-chip"><EducationalIcon />{t().filter}<Tick /></span>
          </label>
          {age && (
            <label class="g-choice only">
              <input type="checkbox" checked onChange={() => void (onlyAge.value = undefined)} />
              <span class="g-chip">{ageName(age)}<Tick /></span>
            </label>
          )}
          {labelsOf(games).map((title) => (
            <label key={title} class="g-choice">
              <input
                type="checkbox"
                checked={title === label}
                onChange={(event) => {
                  category.value = event.currentTarget.checked ? title : null;
                }}
              />
              <span class="g-chip">{title}<Tick /></span>
            </label>
          ))}
        </div>
        <fieldset class="g-strip">
          <legend>{texts.sort}</legend>
          {canOrder && (
            <label class="g-choice">
              <input
                type="radio"
                name={`${id}-sort`}
                value="ours"
                checked={isOurs}
                onChange={() => {
                  ourOrder.value = true;
                  preferences.setSort('name');
                }}
              />
              <span class="g-chip">{texts.ourOrder}<Tick /></span>
            </label>
          )}
          {SORTS.map((sort) => (
            <label key={sort} class="g-choice">
              <input
                type="radio"
                name={`${id}-sort`}
                value={sort}
                checked={state.value.sort === sort && !isOurs}
                onChange={() => {
                  ourOrder.value = false;
                  preferences.setSort(sort);
                }}
              />
              <span class="g-chip">{sortLabels[sort]}<Tick /></span>
            </label>
          ))}
        </fieldset>
      </div>

      <div class="g-found" style={{ '--g-board': groundOf('shelf') }}>
        <p class="count g-label" role="status">{texts.count(count)}</p>
        <p class="visually-hidden" role="status">{news}</p>
        {count === 0 && (
          <div class="nothing g-slab">
            <p>{query.value.trim() ? texts.nothing(query.value.trim()) : educationalOnly.value && label === null && !age ? t().noEducationalGame : texts.nothingHere}</p>
            <button
              type="button"
              class="g-chip"
              onClick={() => {
                resetSearch();
                field.current?.focus();
              }}
            >
              {texts.showAll}
            </button>
          </div>
        )}
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`${id}-${group.id}`}>
            <h2 class={groups.length > 1 || group.id !== 'all' ? 'g-heading' : 'visually-hidden'} id={`${id}-${group.id}`}>{group.title}</h2>
            <ul class="g-grid">
              {group.games.map(({ meta }) => (
                <GameBox
                  key={meta.id}
                  meta={meta}
                  isNew={marked.has(meta.id)}
                  onToggle={(pinned) => {
                    toggled.current = meta.id;
                    setNews((pinned ? texts.isPinned : texts.isUnpinned)(meta.title));
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

const Tick = () => <span class="g-tick" aria-hidden="true"><Icon name="check" /></span>;
