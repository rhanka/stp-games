import './catalogue.css';
import '../ratings/ratings.css';
import { signal } from '@preact/signals';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameModule } from '../../core/contract';
import { Button } from '../components';
import { t } from '../learning/texts';
import { StarsShown } from '../ratings/Stars';
import { ratings } from '../ratings/store';
import { texts } from '../ratings/texts';
import { gameHref } from '../router';
import { Cover } from './Cover';
import { EducationalIcon, GameTags } from './GameTags';
import { arrange } from './organise';
import { PinButton } from './PinButton';
import { PinOrder } from './PinOrder';
import { preferences, type Sort } from './preferences';

const sortLabels: Record<Sort, string> = { name: 'Nom', recent: 'Joués récemment', category: 'Catégorie', rating: texts.sort };

/** Kept while the page is open, so that coming back from a game finds the same list. Never stored. */
const query = signal('');
const educationalOnly = signal(false);

/** The games of the catalogue, with the search, the sort, the pins and what is kept on the device. */
export function Shelf({ games }: { games: readonly GameModule[] }) {
  const { state } = preferences;
  const starsOf = (gameId: string) => ratings.get(gameId)?.stars ?? 0;
  const { groups, count } = arrange(games, query.value, state.value, educationalOnly.value, starsOf);
  const searching = query.value.trim() !== '' || educationalOnly.value;
  const [ordering, setOrdering] = useState(false);
  const [news, setNews] = useState('');
  const shelf = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const toggled = useRef<string | null>(null);
  const id = useId();

  // A game that is pinned or unpinned changes places: the focus follows its button, without scrolling.
  useLayoutEffect(() => {
    if (toggled.current === null) return;
    shelf.current?.querySelector<HTMLElement>(`[data-pin="${toggled.current}"]`)?.focus({ preventScroll: true });
    toggled.current = null;
  });

  const card = (module: GameModule) => (
    <GameCard
      key={module.meta.id}
      module={module}
      onToggle={(pinned) => {
        toggled.current = module.meta.id;
        setNews(`${module.meta.title} : ${pinned ? 'épinglé' : 'épingle retirée'}.`);
      }}
    />
  );

  return (
    <div class="shelf" ref={shelf}>
      <div class="tools" role="search">
        <label for={`${id}-search`}>Rechercher</label>
        <input
          ref={search}
          id={`${id}-search`}
          type="search"
          autocomplete="off"
          enterkeyhint="search"
          value={query.value}
          onInput={(event) => {
            query.value = event.currentTarget.value;
          }}
        />
        <label for={`${id}-sort`}>Trier par</label>
        <select id={`${id}-sort`} value={state.value.sort} onChange={(event) => preferences.setSort(event.currentTarget.value as Sort)}>
          {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div class="count-line">
        <p class="count" role="status">
          {count === 0 ? 'Aucun jeu trouvé' : `${count} ${count > 1 ? 'jeux' : 'jeu'}`}
        </p>
        <label class="only">
          <input
            type="checkbox"
            checked={educationalOnly.value}
            onChange={(event) => {
              educationalOnly.value = event.currentTarget.checked;
            }}
          />
          <EducationalIcon />
          {t().filter}
        </label>
      </div>
      <p class="visually-hidden" role="status">{news}</p>

      {count === 0 && (
        <div class="nothing">
          <p>
            {educationalOnly.value
              ? t().noEducationalGame
              : `Aucun jeu ne correspond à « ${query.value.trim()} ». Essayez un mot plus court, ou une catégorie comme « mémoire ».`}
          </p>
          <Button
            onClick={() => {
              query.value = '';
              educationalOnly.value = false;
              search.current?.focus();
            }}
          >
            Voir tous les jeux
          </Button>
        </div>
      )}

      {groups.map((group) => {
        const canOrder = group.id === 'pinned' && group.games.length > 1 && !searching;
        return (
          <section key={group.id} aria-labelledby={`${id}-${group.id}`}>
            <div class={groups.length > 1 || group.id !== 'all' ? 'group-head' : 'group-head visually-hidden'}>
              <h2 id={`${id}-${group.id}`}>{group.title}</h2>
              {canOrder && <Button onClick={() => setOrdering(!ordering)}>{ordering ? 'Terminé' : 'Changer l’ordre'}</Button>}
            </div>
            {canOrder && ordering
              ? <PinOrder games={group.games} announce={setNews} />
              : <ul class="cards">{group.games.map(card)}</ul>}
          </section>
        );
      })}

      <details class="kept">
        <summary>Vos choix restent sur cet appareil</summary>
        <p>Les épingles, leur ordre, le tri et la date de la dernière partie de chaque jeu. Aucun score, aucun envoi.</p>
        <p>{t().notErasedHere}</p>
        {ratings.list().length > 0 && <p>{texts.notErasedHere}</p>}
        <Button
          onClick={() => {
            preferences.erase();
            setOrdering(false);
            setNews('Vos choix sont effacés de cet appareil.');
          }}
        >
          Effacer mes choix
        </Button>
      </details>
    </div>
  );
}

function GameCard({ module, onToggle }: { module: GameModule; onToggle(pinned: boolean): void }) {
  const { meta } = module;
  const rating = ratings.get(meta.id);
  const id = useId();
  return (
    <li>
      <a class="card" href={gameHref(meta.id)} aria-labelledby={`${id}-title`} aria-describedby={`${id}-more`}>
        <Cover module={module} />
        <div class="card-text">
          <h3 id={`${id}-title`}>{meta.title}</h3>
          <div class="card-more" id={`${id}-more`}>
            {rating && <StarsShown stars={rating.stars} label={texts.mine} />}
            <span>{meta.summary}</span>
            <GameTags meta={meta} />
          </div>
        </div>
      </a>
      <PinButton meta={meta} onToggle={onToggle} />
    </li>
  );
}
