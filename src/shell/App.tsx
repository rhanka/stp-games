import type { GameModule } from '../core/contract';
import { Shelf } from './catalogue/Shelf';
import { GamePage } from './GamePage';
import { catalogueHref, route } from './router';

function Catalogue({ games }: { games: GameModule[] }) {
  return (
    <main class="page">
      <h1>Jeux en famille</h1>
      <p class="lead">Des jeux libres et gratuits, sans publicité ni compte.</p>
      {games.length === 0 ? <p>Aucun jeu n’est disponible pour le moment.</p> : <Shelf games={games} />}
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
