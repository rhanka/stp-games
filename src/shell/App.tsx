import { canInstall, install, needsManualInstall } from '../pwa/install';
import { readMovedTo } from '../pwa/moved';
import { applyUpdate, updateReady } from '../pwa/update';
import { versionLine } from '../pwa/version';
import type { GameCard } from './catalogue/card';
import { Shelf } from './catalogue/Shelf';
import { Button } from './components';
import { MinutesLeft } from './learning/MinutesText';
import { ParentsPage } from './learning/ParentsPage';
import { t } from './learning/texts';
import { GameEntry } from './loading/GameEntry';
import { KeptGames } from './loading/KeptGames';
import { catalogueHref, parentsHref, route } from './router';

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

function Catalogue({ games, version }: AppProps) {
  const movedTo = readMovedTo(import.meta.env.VITE_MOVED_TO);
  return (
    <main class="page">
      <h1>Jeux en famille</h1>
      <p class="lead">Des jeux libres et gratuits, sans publicité ni compte.</p>
      {movedTo && <MovedNotice address={movedTo} />}
      <UpdateNotice />
      {!movedTo && <Install />}
      <MinutesLeft />
      {games.length === 0 ? <p>Aucun jeu n’est disponible pour le moment.</p> : <Shelf games={games} />}
      {games.length > 0 && <KeptGames games={games} />}
      <p class="parents-link"><a href={parentsHref}>{t().parents}</a></p>
      <p class="version">{versionLine(version)}</p>
    </main>
  );
}

export function App({ games, version }: AppProps) {
  const current = route.value;
  if (current.page === 'catalogue') return <Catalogue games={games} version={version} />;
  if (current.page === 'parents') return <ParentsPage />;
  const card = games.find((game) => game.meta.id === current.id);
  if (card) return <GameEntry key={card.meta.id} card={card} games={games} />;
  return (
    <main class="page">
      <h1>Jeu introuvable</h1>
      <p><a href={catalogueHref}>Voir tous les jeux</a></p>
    </main>
  );
}
