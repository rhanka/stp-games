import { canInstall, install, needsManualInstall } from '../pwa/install';
import { readMovedTo } from '../pwa/moved';
import { applyUpdate, updateReady } from '../pwa/update';
import { versionLine } from '../pwa/version';
import { bandOf } from './catalogue/bands';
import type { GameCard } from './catalogue/card';
import { Cover } from './catalogue/Cover';
import { Hero } from './catalogue/Hero';
import { lastPlayed } from './catalogue/organise';
import { preferences } from './catalogue/preferences';
import { educationalOnly, resetSearch } from './catalogue/query';
import { SearchView } from './catalogue/SearchView';
import { Shelf } from './catalogue/Shelf';
import { texts } from './catalogue/texts';
import { Button } from './components';
import { MinutesLeft } from './learning/MinutesText';
import { ParentsPage } from './learning/ParentsPage';
import { t } from './learning/texts';
import { QuietNow } from './limits/TimeText';
import { useOpenings, waitOf } from './limits/Wait';
import { GameEntry } from './loading/GameEntry';
import { KeptGames } from './loading/KeptGames';
import { catalogueHref, gameHref, parentsHref, route, searchHref } from './router';
import { Icon } from './theme/Icon';

/** Shown on the catalogue only, never during a round. */
function UpdateNotice() {
  if (!updateReady.value) return null;
  return (
    <div class="notice update" role="status">
      <p>Une nouvelle version est prête. Elle s’appliquera au plus tard au prochain démarrage.</p>
      <Button onClick={() => applyUpdate(() => route.peek().page === 'catalogue')}>Mettre à jour maintenant</Button>
    </div>
  );
}

/** Shown on the catalogue only, never during a round or a tutorial. The player follows the link when they want: nothing redirects. */
function MovedNotice({ address }: { address: string }) {
  return (
    <div class="notice">
      <p>Les jeux ont une nouvelle adresse : <a href={address}>{address}</a>. Si vous avez installé l’application, installez-la de nouveau depuis cette adresse.</p>
      <p lang="en">The games have a new address: <a href={address}>{address}</a>. If you installed the app, install it again from there.</p>
    </div>
  );
}

function Install() {
  if (canInstall()) return <p class="install"><Button onClick={install}>Installer</Button></p>;
  if (!needsManualInstall()) return null;
  return (
    <details class="install">
      <summary>Installer sur iPhone ou iPad</summary>
      <ol class="rules">
        <li>Dans Safari, ouvrez le menu Partager.</li>
        <li>Choisissez « Sur l’écran d’accueil », puis « Ajouter ».</li>
        <li>Ouvrez l’application une première fois avec une connexion. Les petits jeux fonctionnent ensuite sans.</li>
      </ol>
    </details>
  );
}

interface AppProps {
  games: readonly GameCard[];
  /** Commit and time of the build, as src/pwa/version.ts writes them in the page. */
  version?: string;
}

/** What there is to say above the shelves, the most urgent first. */
function Notes({ address, games }: { address: string | null; games: readonly GameCard[] }) {
  const last = lastPlayed(games, preferences.state.value.played)?.meta;
  return (
    <div class="g-notes">
      <UpdateNotice />
      {address && <MovedNotice address={address} />}
      <MinutesLeft />
      <QuietNow />
      {!address && <Install />}
      {last && <LastGame key={last.id} meta={last} />}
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
    <a class="g-slab g-last" href={gameHref(meta.id)} style={{ '--g-band': bandOf(meta.id) }}>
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

function Catalogue({ games, version }: AppProps) {
  const movedTo = readMovedTo(import.meta.env.VITE_MOVED_TO);
  return (
    <main class="g-theme g-home">
      <Hero games={games} />
      <Notes address={movedTo} games={games} />
      {games.length > 0 && <Shelf games={games} />}
      <div class="g-panel g-end">
        {games.length === 0 ? <p>{texts.none}</p> : <KeptGames games={games} />}
        <p class="parents-link"><a href={parentsHref}>{t().parents}</a></p>
        <p>{texts.lead}</p>
        <p class="version">{versionLine(version)}</p>
      </div>
    </main>
  );
}

export function App({ games, version }: AppProps) {
  const current = route.value;
  if (current.page === 'catalogue') return <Catalogue games={games} version={version} />;
  if (current.page === 'search') return <SearchView games={games} />;
  if (current.page === 'parents') return <ParentsPage games={games} />;
  const card = games.find((game) => game.meta.id === current.id);
  if (card) return <GameEntry key={card.meta.id} card={card} games={games} />;
  return (
    <main class="page">
      <h1>Jeu introuvable</h1>
      <p><a href={catalogueHref}>Voir tous les jeux</a></p>
    </main>
  );
}
