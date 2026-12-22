import type { GameModule } from '../core/contract';
import { gameLanguage, language, localize } from '../core/i18n';
import { Tag } from './components';
import { GamePage } from './GamePage';
import { LanguageSwitch } from './LanguageSwitch';
import { catalogueHref, gameHref, route } from './router';
import { t } from './texts';

function Catalogue({ games }: { games: GameModule[] }) {
  const cards = games
    .map(({ meta }) => {
      const lang = gameLanguage(meta, language.value);
      return { lang, meta: localize(meta, lang) };
    })
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title, language.value));
  return (
    <main class="page">
      <div class="page-top">
        <h1>{t().appTitle}</h1>
        <LanguageSwitch />
      </div>
      <p class="lead">{t().lead}</p>
      {games.length === 0 && <p>{t().noGame}</p>}
      <ul class="cards">
        {cards.map(({ meta, lang }) => (
          <li key={meta.id}>
            <a class="card" href={gameHref(meta.id)}>
              <h2 lang={lang}>{meta.title}</h2>
              <p lang={lang}>{meta.summary}</p>
              <Tag>{t().players[meta.players]}</Tag>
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
      <h1>{t().notFound}</h1>
      <p><a href={catalogueHref}>{t().seeAll}</a></p>
    </main>
  );
}
