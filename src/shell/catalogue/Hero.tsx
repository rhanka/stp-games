import { learning } from '../learning/store';
import { closureOf } from '../limits/closure';
import { gameHref, searchHref } from '../router';
import { Icon, Pawn } from '../theme/Icon';
import type { GameCard } from './card';
import { Cover } from './Cover';
import { categoryLabels, FOR_TWO, isEducational, pickFeatured } from './organise';
import { playersOf } from './GameTags';
import { texts } from './texts';

/** The name of the site, the search, and the game of the week with its board on the table. */
export function Hero({ games }: { games: readonly GameCard[] }) {
  // The first game offered is an open one, and while the minutes are counted, one that never needs any.
  const state = learning.state.value;
  const open = games.filter(({ meta }) => (isEducational(meta) || !state.settings.on) && closureOf(state, meta, Date.now()) === null);
  const meta = pickFeatured(open.length > 0 ? open : games, Date.now())?.meta;
  return (
    <header class="g-hero">
      {meta && (
        <div class="g-table" aria-hidden="true">
          <div class="g-tray"><Cover key={meta.id} id={meta.id} large /></div>
        </div>
      )}
      <div class="g-bar">
        <h1 class="g-brand">
          <span class="g-family" aria-hidden="true"><Pawn size="l" face="joy" /><Pawn size="m" /><Pawn size="s" /></span>
          {texts.home}
        </h1>
        <a class="g-round" href={searchHref}><Icon name="search" /><span class="visually-hidden">{texts.search}</span></a>
      </div>
      {meta && (
        <>
          <p class="g-eyebrow">{texts.featured}</p>
          <p class="g-title" style={{ '--g-letters': Math.max(meta.title.length, 10) }}>{meta.title}</p>
          <p class="g-about">{[playersOf(meta), ...categoryLabels(meta).filter((label) => label !== FOR_TWO)].join(' · ')}</p>
          <a class="g-play" href={gameHref(meta.id)}>
            <Icon name="play" />{texts.play}<span class="visually-hidden"> : {meta.title}</span>
          </a>
        </>
      )}
    </header>
  );
}
