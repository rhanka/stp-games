import { visualUnits } from '../core/words';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameMeta, Outcome } from '../core/contract';
import { formatNumber } from '../core/i18n';
import type { Session } from '../core/session';
import { RoundReward } from './learning/MinutesText';
import { NextRound } from './limits/TimeText';
import { RatingInvitation } from './ratings/RatingInvitation';
import { resultPlace, results } from './results/store';
import type { RoundRules } from './roundPolicy';
import { catalogueHref } from './router';
import { solo } from './solo';
import { texts } from './roundTexts';
import { useSettle } from './settle';
import { texts as startTexts } from './startTexts';
import type { Rank } from './startPlan';
import { Icon, Pawn, StarIcon } from './theme/Icon';
import { painted, useCutPicture } from './theme/painted';

interface EndPanelProps {
  meta: GameMeta;
  session: Session;
  minutes: RoundRules['minutes'];
  outcome: Outcome;
  earnedStars?: number;
  actions?: ComponentChildren;
  /** The level of the round, if it is easy, medium or hard, or a rung. */
  rank: Rank | null;
  disabled?: boolean;
  /** Starts a round at the level under this one. */
  onEasier(): void;
}

/**
 * Lies over the last picture of the round, which stays in sight between the result and the buttons. What the round brought comes before the
 * invitation to rate.
 */
export function EndPanel({ meta, outcome, session, minutes, rank, earnedStars, actions, disabled, onEasier }: EndPanelProps) {
  useSettle('end');
  // The panel takes the focus, not its first button: a key still pressed must not start a new round. At once, as in the pause.
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => panel.current?.focus(), []);
  const [easier, setEasier] = useState(false);
  const { result, score, message } = outcome;
  const won = result === 'won' && rank !== null;
  const under = result === 'lost' ? rank?.easier : null;
  const lower = easier ? under : null;
  const count = earnedStars ?? (won ? rank.stars : 0);
  const stars = earnedStars !== undefined || count > 0;
  const at = earnedStars !== undefined && resultPlace(meta, session.options());
  const best = at ? results.of(meta.id, at.part, at.level)?.best : undefined;
  const title = texts[meta.endless && result === 'lost' && earnedStars !== undefined ? 'finished' : result];
  const names = [stars && 'end-stars', 'end-title', won && 'end-level', 'end-message', minutes.reward.value && 'end-minutes'].filter(Boolean).join(' ');
  return (
    <section class="end" ref={panel} tabIndex={-1} aria-labelledby={names}>
      <div class={stars ? 'end-head' : 'end-head end-plain'}>
        {stars && <Stars id="end-stars" count={count} />}
        <h2 id="end-title" class="g-result" style={{ '--g-letters': visualUnits(title) }}>{title}</h2>
        {won && <p id="end-level">{rank.rungs ? texts.rung(rank.label, rank.rungs) : texts.level(rank.label)}</p>}
        <p id="end-message">{message}{score !== undefined && <span class="end-score"> {`${texts.score} : ${formatNumber(score)}.`}</span>}{best !== undefined && <span class="end-score"> {startTexts.best(best)}.</span>}</p>
        <div class="end-notes">
          <RoundReward id="end-minutes" minutes={minutes} />
          <NextRound meta={meta} />
        </div>
      </div>
      <div class="end-foot">
        {under && (
          <label class="g-choice">
            <input type="checkbox" checked={easier} onChange={() => setEasier(!easier)} />
            <span class="g-chip"><Pawn size="s" />{rank?.rungs ? texts.easierRung(under.label) : texts.easier(under.label)}<span class="g-tick" aria-hidden="true"><Icon name="check" /></span></span>
          </label>
        )}
        <RatingInvitation meta={meta} />
        {actions}
        <div class="end-dock">
          {/* In an app of one game, home would be the catalogue: there is none. */}
          {!solo.peek() && <a class="g-round g-main" href={catalogueHref}><Icon name="home" /><span class="visually-hidden">{texts.home}</span></a>}
          <button type="button" class="g-round g-main" onClick={session.stop}><Icon name="options" /><span class="visually-hidden">{texts.settings}</span></button>
          <button type="button" class={lower ? 'g-play end-easier' : 'g-play'} disabled={disabled} onClick={lower ? onEasier : session.restart}>
            <Icon name="again" /><span>{lower ? (rank?.rungs ? texts.replayRung : texts.replayEasier)(lower.label) : texts.replay}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

/** One star for each step of the level that was won, out of three. */
function Stars({ id, count }: { id: string; count: number }) {
  return (
    <div class="g-stars">
      {[0, 1, 2].map((index) => <Star key={index} index={index} full={index < count} />)}
      <span id={id} class="visually-hidden">{texts.stars(count)}.</span>
    </div>
  );
}

/** Painted, or drawn when its picture could not be loaded. */
function Star({ index, full }: { index: number; full: boolean }) {
  const [failed, setFailed] = useState(false);
  const [asked, wasCut] = useCutPicture();
  const address = painted.value?.[full ? 'star-full' : 'star-empty'];
  return (
    <span class={full ? 'g-star' : 'g-star g-hollow'} style={{ '--g-n': index }} aria-hidden="true">
      {address && !failed ? <img key={asked} alt="" src={address} onError={() => wasCut() || setFailed(true)} /> : <StarIcon />}
    </span>
  );
}
