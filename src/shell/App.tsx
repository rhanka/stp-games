import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { language } from '../core/i18n';
import { canInstall, install, needsManualInstall } from '../pwa/install';
import { licencePages } from '../pwa/licences';
import { versionLine } from '../pwa/version';
import { AgeChoice } from './catalogue/AgeChoice';
import { chosenAge } from './catalogue/age';
import type { GameCard } from './catalogue/card';
import { Cover } from './catalogue/Cover';
import { cardsAsked, cardsMissed, loadCards } from './catalogue/cards';
import type { FirstRow } from './catalogue/firstPart';
import { Hero } from './catalogue/Hero';
import { lastPlayed, offered } from './catalogue/organise';
import { preferences } from './catalogue/preferences';
import { educationalOnly, resetSearch } from './catalogue/query';
import { SearchView } from './catalogue/SearchView';
import { Shelf } from './catalogue/Shelf';
import { texts } from './catalogue/texts';
import { Button } from './components';
import { MinutesLeft } from './learning/MinutesText';
import { forgetAnswer } from './learning/openSettings';
import { t } from './learning/texts';
import { QuietNow } from './limits/TimeText';
import { useOpenings, waitOf } from './limits/Wait';
import { Awaited } from './loading/Awaited';
import { GameEntry } from './loading/GameEntry';
import { KeptGames } from './loading/KeptGames';
import { Reload } from './loading/Progress';
import { texts as loadingTexts } from './loading/texts';
import { loadParents, parents } from './loadRest';
import { texts as pageTexts } from './pageTexts';
import { gameHref, homeHref, parentsHref, route, searchHref, switchViewClick } from './router';
import { solo } from './solo';
import { texts as startTexts } from './startTexts';
import { Icon } from './theme/Icon';
import { UpdateNotice } from './UpdateNotice';

/** The button goes with the answer, whoever has asked, the player or the page: whoever had its focus goes on from the first shelf. */
function toShelves() {
  // A little later: the player can have left the first page.
  if (route.peek().page !== 'catalogue' || document.activeElement !== document.body) return;
  const heading = document.querySelector<HTMLElement>('.shelf h2');
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
}

/** The boxes of the shelves that are not filled stay so without a word otherwise. */
const OthersMissed = () => (cardsMissed.value ? <MissedNotice /> : null);

function MissedNotice() {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => () => {
    if (box.current?.contains(document.activeElement)) setTimeout(toShelves);
  }, []);
  const again = cardsMissed.value > 1;
  return (
    <div class="loading" ref={box}>
      <Reload
        message={again ? loadingTexts.othersStillMissed : loadingTexts.othersMissed}
        reloadFirst={again}
        onAgain={() => {
          cardsAsked.value++;
          void loadCards().then(() => setTimeout(toShelves), console.error); // Safari gives no focus to a button that is touched
        }}
      />
    </div>
  );
}

function Install() {
  if (canInstall()) return <p class="install"><Button onClick={install}>{pageTexts.install}</Button></p>;
  if (!needsManualInstall()) return null;
  return (
    <details class="install">
      <summary>{pageTexts.installThere}</summary>
      <ol class="rules">
        {pageTexts.installSteps.map((step) => <li key={step}>{step}</li>)}
      </ol>
    </details>
  );
}

interface AppProps {
  games: readonly GameCard[];
  /** The shelves to come, while only the first cards are here: src/shell/catalogue/firstPart.ts. */
  outline?: readonly FirstRow[] | null;
  /** Commit and time of the build, as src/pwa/version.ts writes them in the page. */
  version?: string;
}

/** What there is to say above the shelves, the most urgent first. */
function Notes({ games, outline }: Pick<AppProps, 'games' | 'outline'>) {
  // With the first cards only, it could name an older game.
  const last = outline ? undefined : lastPlayed(offered(games, preferences.state.value, chosenAge.value), preferences.state.value.played)?.meta;
  return (
    <div class="g-notes">
      <UpdateNotice mayReload={() => route.peek().page === 'catalogue'} />
      {outline && <OthersMissed />}
      <MinutesLeft />
      <QuietNow />
      <Install />
      {last && <LastGame key={last.id} meta={last} />}
      {games.length > 0 && <AgeChoice games={outline ? null : games} />}
      {games.length > 0 && (
        <div class="g-quick">
          <a class="g-chip" href={searchHref} onClick={showEducational}><Icon name="rules" />{t().filter}</a>
          <a class="g-chip" href={parentsHref}><Icon name="adult" />{texts.parents}</a>
        </div>
      )}
    </div>
  );
}

function LastGame({ meta }: GameCard) {
  useOpenings();
  return (
    <a class="g-slab g-last" href={gameHref(meta.id)} style={{ '--g-band': meta.look?.band }}>
      <Cover id={meta.id} print />
      <span><small>{waitOf(meta) ?? texts.last}</small><strong>{meta.title}</strong></span>
      <span class="g-round g-go" aria-hidden="true"><Icon name="play" /></span>
    </a>
  );
}

function showEducational() {
  resetSearch();
  educationalOnly.value = true;
}

function Catalogue({ games, keptGames, outline, version }: AppProps & { keptGames: AppProps['games'] }) {
  const here = offered(games, preferences.state.value, chosenAge.value);
  const licences = licencePages[language];
  return (
    <main class="g-theme g-home">
      {/* On a phone held flat, the featured game stays on the screen inside this box, as high as the first shelf. */}
      <div class="g-side"><Hero games={here} /></div>
      <Notes games={games} outline={outline} />
      {games.length > 0 && <Shelf games={here} outline={outline} />}
      <div class="g-panel g-end">
        {games.length === 0 && <p>{texts.none}</p>}
        <KeptGames games={keptGames} />
        <p class="parents-link"><a href={parentsHref}>{t().parents}</a></p>
        <p class="parents-link">
          <a href={`./${licences.file}#${licences.gamesAnchor}`}>{licences.gamesLabel}</a>
          {' · '}
          <a href={`./${licences.file}#${licences.noticesAnchor}`}>{licences.noticesLabel}</a>
        </p>
        <p>{texts.lead}</p>
        <p class="version">{versionLine(version)}</p>
      </div>
    </main>
  );
}

/** Its script comes when it is opened. */
function Parents({ games }: Pick<AppProps, 'games'>) {
  const waited = useRef(parents.peek() === null);
  // An answer opens the settings once, even when their script has not come.
  useEffect(() => forgetAnswer, []);
  if (parents.value) return <parents.value.ParentsPage games={games} waited={waited.current} />;
  return <Awaited load={loadParents}><Back /></Awaited>;
}

const Back = () => <p><a class="back" href={homeHref()} onClick={switchViewClick}>{solo.value === null ? startTexts.back : pageTexts.backToGame}</a></p>;

export function App({ games, outline = null, version }: AppProps) {
  const current = route.value;
  /** A draft opens by its address only. */
  const listed = games.filter(({ meta }) => !meta.draft);
  if (current.page === 'catalogue') return <Catalogue games={listed} keptGames={games} outline={outline} version={version} />;
  const card = current.page === 'game' ? games.find((game) => game.meta.id === current.id) : undefined;
  // Every other page needs all the cards, except that of a game whose card is here.
  if (outline && !card) return <Awaited load={loadCards}><Back /></Awaited>;
  if (current.page === 'search') return <SearchView games={listed} />;
  if (current.page === 'parents') return <Parents games={listed} />;
  if (card) return <GameEntry key={card.meta.id} card={card} games={listed} />;
  return (
    <main class="page">
      <h1>{pageTexts.unknown}</h1>
      <p><a href={homeHref()} onClick={switchViewClick}>{solo.value === null ? pageTexts.showAll : pageTexts.backToGame}</a></p>
    </main>
  );
}
