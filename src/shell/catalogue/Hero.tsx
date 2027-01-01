import { visualUnits } from '../../core/words';
import { learning } from '../learning/store';
import { closureOf } from '../limits/closure';
import { placeOf } from '../look';
import { gameHref, searchHref } from '../router';
import { Icon, Pawn } from '../theme/Icon';
import { groundOf } from '../theme/painted';
import { chosenAge, suits } from './age';
import type { GameCard } from './card';
import { categoryLabels, FOR_TWO, isEducational, lastArrived, pickFeatured } from './organise';
import { playersOf } from './GameTags';
import { texts } from './texts';

const isPainted = ({ meta }: GameCard) => meta.featured ?? false;

/** On a phone held flat, the least height of the featured game is the one of the screen. Higher than that, with a larger text, it scrolls with the page: held at the top, it would hide
 * its own foot. Preact calls what it returns when the element goes. */
function markTall(header: HTMLElement | null) {
  if (!header || typeof ResizeObserver !== 'function') return undefined;
  const observer = new ResizeObserver(() => header.toggleAttribute('data-tall', header.offsetHeight > parseFloat(getComputedStyle(header).minHeight) + 1));
  observer.observe(header);
  return () => observer.disconnect();
}

/** The name of the site, the search, and the latest game that has a large picture, or the one of the week when several came together. */
export function Hero({ games }: { games: readonly GameCard[] }) {
  // The first game offered is an open one, and while the minutes are counted, one that never needs any.
  const state = learning.state.value;
  const open = games.filter(({ meta }) => (isEducational(meta) || !state.settings.on) && closureOf(state, meta, Date.now()) === null);
  // Best of the age chosen, and with a picture of its own. When all of those wait, an open game comes over the picture of its place.
  const fit = open.filter(({ meta }) => suits(meta, chosenAge.value));
  const choice = [fit.filter(isPainted), fit, open.filter(isPainted), open, games.filter(isPainted), games].find((list) => list.length > 0) ?? [];
  const meta = pickFeatured(lastArrived(choice), Date.now())?.meta;
  const ground = meta && groundOf(meta.featured ? `hero-${meta.id}` : `place-${placeOf(meta)}`);
  return (
    <header ref={markTall} class="g-hero" style={{ '--g-picture': ground }}>
      <div class="g-bar">
        <h1 class="g-brand">
          <span class="g-family" aria-hidden="true"><Pawn size="l" face="joy" /><Pawn size="m" /><Pawn size="s" /></span>
          {texts.home}
        </h1>
      </div>
      <a class="g-find" href={searchHref}><Icon name="search" /><span class="g-field">{texts.search}</span></a>
      {meta && (
        <>
          <p class="g-eyebrow">{texts.featured}</p>
          <p class="g-title" style={{ '--g-letters': Math.max(visualUnits(meta.title), 10) }}>{meta.title}</p>
          <p class="g-about">{[playersOf(meta), ...categoryLabels(meta).filter((label) => label !== FOR_TWO)].join(' · ')}</p>
          <a class="g-play" href={gameHref(meta.id)}>
            <Icon name="play" />{texts.play}<span class="visually-hidden"> : {meta.title}</span>
          </a>
        </>
      )}
    </header>
  );
}
