import type { GameModule } from '../core/contract';
import { canInstall, install, needsManualInstall } from '../pwa/install';
import { readMovedTo } from '../pwa/moved';
import { applyUpdate, updateReady } from '../pwa/update';
import { Button, Tag } from './components';
import { GamePage } from './GamePage';
import { catalogueHref, gameHref, route } from './router';

const players = { 1: '1 joueur', 2: '2 joueurs', '1-2': '1 ou 2 joueurs' } as const;

/** Shown on the catalogue only, never during a round. */
function UpdateNotice() {
  if (!updateReady.value) return null;
  return (
    <div class="notice update" role="status">
      <p>Une nouvelle version est prête. Elle s’appliquera au prochain démarrage.</p>
      <Button onClick={() => applyUpdate(() => route.peek().page === 'catalogue')}>Mettre à jour maintenant</Button>
    </div>
  );
}

/** Shown on the catalogue only, never during a round. The player follows the link when they want: nothing redirects. */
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
        <li>Ouvrez l’application une première fois avec une connexion. Elle fonctionne ensuite sans.</li>
      </ol>
    </details>
  );
}

function Catalogue({ games }: { games: GameModule[] }) {
  const movedTo = readMovedTo(import.meta.env.VITE_MOVED_TO);
  return (
    <main class="page">
      <h1>Jeux en famille</h1>
      <p class="lead">Des jeux libres et gratuits, sans publicité ni compte.</p>
      {movedTo && <MovedNotice address={movedTo} />}
      <UpdateNotice />
      {!movedTo && <Install />}
      {games.length === 0 && <p>Aucun jeu n’est disponible pour le moment.</p>}
      <ul class="cards">
        {games.map(({ meta }) => (
          <li key={meta.id}>
            <a class="card" href={gameHref(meta.id)}>
              <h2>{meta.title}</h2>
              <p>{meta.summary}</p>
              <Tag>{players[meta.players]}</Tag>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function App({ games }: { games: GameModule[] }) {
  const current = route.value;
  if (current.page === 'catalogue') return <Catalogue games={games} />;
  const module = games.find((game) => game.meta.id === current.id);
  if (module) return <GamePage key={module.meta.id} module={module} />;
  return (
    <main class="page">
      <h1>Jeu introuvable</h1>
      <p><a href={catalogueHref}>Voir tous les jeux</a></p>
    </main>
  );
}
