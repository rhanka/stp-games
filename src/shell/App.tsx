import type { GameModule } from '../core/contract';
import { gameLanguage, language, localize } from '../core/i18n';
import { Tag } from './components';
import { GamePage } from './GamePage';
import { catalogueHref, gameHref, route } from './router';

const players = { 1: '1 joueur', 2: '2 joueurs', '1-2': '1 ou 2 joueurs' } as const;

function Catalogue({ games }: { games: GameModule[] }) {
  return (
    <main class="page">
      <h1>Jeux en famille</h1>
      <p class="lead">Des jeux libres et gratuits, sans publicité ni compte.</p>
      {games.length === 0 && <p>Aucun jeu n’est disponible pour le moment.</p>}
      <ul class="cards">
        {games.map(({ meta }) => localize(meta, gameLanguage(meta, language.value))).map((meta) => (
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
