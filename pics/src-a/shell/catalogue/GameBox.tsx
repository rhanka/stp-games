import { useId } from 'preact/hooks';
import { t } from '../learning/texts';
import { library } from '../library';
import { waitOf, WaitSign } from '../limits/Wait';
import { StarsShown } from '../ratings/Stars';
import { ratings } from '../ratings/store';
import { texts as ratingTexts } from '../ratings/texts';
import { gameHref } from '../router';
import { Icon, Pawn, StarIcon } from '../theme/Icon';
import type { CardMeta } from './card';
import { Cover } from './Cover';
import { GameTags } from './GameTags';
import { agesShort } from './age';
import { isEducational, isForTwo } from './organise';
import { PinButton } from './PinButton';
import { texts } from './texts';

/** Letters: beside the two pawns, a longer title would take three lines. The place that is kept for the boxes to come has two. */
const LONG_TITLE = 14;

/**
 * The box of a game, on a shelf or in the search. The pin sits in a corner of its own, wider than its button: a finger that misses the
 * button there does nothing, rather than opening the game.
 */
export function GameBox({ meta, isNew = false, onToggle }: { meta: CardMeta; isNew?: boolean; onToggle(pinned: boolean, button: HTMLElement): void }) {
  const rating = ratings.get(meta.id);
  const id = useId();
  const ages = agesShort(meta);
  const wait = waitOf(meta); // read here: with the same properties, a component is not drawn again when its list is
  const described = wait === null ? `${id}-more` : `${id}-wait ${id}-more`; // that it is closed comes first
  return (
    <li class="g-spot">
      <a class="card g-box" href={gameHref(meta.id)} aria-labelledby={`${id}-title`} aria-describedby={described} style={{ '--g-band': meta.look?.band }}>
        <Cover id={meta.id} print />
        {wait !== null && <WaitSign id={`${id}-wait`} wait={wait} />}
        <h3 id={`${id}-title`} class={isForTwo(meta) && meta.title.length > LONG_TITLE ? 'g-long-title' : undefined}>
          {meta.title}
          {isForTwo(meta) && <span class="g-two" aria-hidden="true"><Pawn size="l" /><Pawn size="m" /></span>}
        </h3>
        <span class="g-badges" aria-hidden="true">
          {isNew && <span class="g-badge g-new">{texts.isNew}</span>}
          {ages && <span class="g-badge">{ages}</span>}
          {rating && <span class="g-badge"><StarIcon />{rating.stars}</span>}
          {isEducational(meta) && <span class="g-badge" title={t().tag}><Icon name="rules" /></span>}
          {library.isLarge(meta.id) && library.state(meta.id).value.phase !== 'ready' && <span class="g-badge"><Icon name="install" /></span>}
        </span>
        <span class="visually-hidden" id={`${id}-more`}>
          {isNew && <span>{texts.isNew}. </span>}
          {rating && <StarsShown stars={rating.stars} label={ratingTexts.mine} />}
          <span>{meta.summary}</span>
          <GameTags meta={meta} />
        </span>
      </a>
      <span class="g-corner"><PinButton meta={meta} onToggle={onToggle} /></span>
    </li>
  );
}
