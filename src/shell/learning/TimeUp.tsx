import './learning.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CardMeta, GameCard } from '../catalogue/card';
import { Cover } from '../catalogue/Cover';
import { GameTags } from '../catalogue/GameTags';
import { isEducational, suggest } from '../catalogue/organise';
import { preferences } from '../catalogue/preferences';
import { Button } from '../components';
import { useHold } from '../hold';
import { closedTitle, closureOf, isFromLimits, type Closure } from '../limits/closure';
import { levelOf } from '../limits/limits';
import { t as limitTexts } from '../limits/texts';
import { gameHref, homeHref } from '../router';
import { solo } from '../solo';
import { texts as startTexts } from '../startTexts';
import { openSettings } from './openSettings';
import { learning } from './store';
import { t } from './texts';
import { GiveMinutes, Unlock } from './Unlock';
import { clockOf, dayOf } from './values';

interface TimeUpProps {
  meta: CardMeta;
  games: readonly GameCard[];
  closure: Closure;
  /** The round that has just been stopped, if any. */
  stopped: { message: string; score: number | null } | null;
  /** True when the player asked for a round: the title then takes the focus, so that it is read. */
  asked: boolean;
  onGiven(): void;
  /** Called when the game is open again, thanks to an adult, another tab or the clock, and when the page is left. */
  onLeave(): void;
}

/** What the page says for the reason that closes the game. The times are those of the clock: nothing counts down. */
function textsOf({ reason, at, needsMinutes }: Closure, game: string) {
  const { perRound, perDay } = learning.state.value.settings;
  if (!isFromLimits(reason)) {
    const { title, day, stock, pause, games, openGames } = t().timeUp;
    return {
      title: title[reason],
      lines: [reason === 'day' ? day(game, perDay) : stock(game, perRound), pause],
      games: learning.state.value.limits.settings.on ? openGames : games,
    };
  }
  const { idea, minutes, games, ...why } = limitTexts().closed;
  const time = at ?? 0;
  return {
    title: closedTitle(learning.state.value, reason),
    lines: [
      why[reason](game, clockOf(time), dayOf(time) !== dayOf(Date.now())),
      ...(needsMinutes ? [minutes(perRound)] : []),
      idea[reason],
    ],
    games,
  };
}

/** Shown in place of a game that waits: other games to play, a break, and the way in for an adult. */
export function TimeUp({ meta, games, closure, stopped, asked, onGiven, onLeave }: TimeUpProps) {
  useHold();
  const texts = t().timeUp;
  const { title: said, lines, games: heading } = textsOf(closure, meta.title);
  const title = useRef<HTMLHeadingElement>(null);
  const [adult, setAdult] = useState(false);
  // Chosen once: the list does not change under the finger. In an app of one game, no other game is offered.
  const calm = isFromLimits(closure.reason);
  const alone = solo.peek();
  const suggestions = useMemo(() => {
    if (alone !== null) return [];
    const state = learning.state.peek();
    const suits = (other: CardMeta) => (calm ? levelOf(state.limits.settings, other) === 'calm' : isEducational(other));
    return suggest(games, preferences.state.peek().played, (other) => suits(other) && closureOf(state, other, Date.now()) === null);
  }, [games, calm, alone]);
  useEffect(() => {
    if (asked) title.current?.focus();
  }, [asked]);
  useEffect(() => onLeave, []);

  return (
    <main class="page">
      {/* In an app of one game this link would point at the game itself: the back button of the system leaves the app. */}
      {alone === null && <p><a class="back" href={homeHref()}>{startTexts.back}</a></p>}
      <h1 ref={title} tabIndex={-1}>{said}</h1>
      {stopped && (
        <p class="lead">
          {stopped.message}
          {stopped.score !== null && ` ${texts.score(stopped.score)}`}
        </p>
      )}
      {lines.map((line) => <p key={line} class="lead">{line}</p>)}
      {suggestions.length > 0 && (
        <>
          <h2>{heading}</h2>
          <ul class="cards">
            {suggestions.map(({ meta: other }) => (
              <li key={other.id}>
                <a class="card" href={gameHref(other.id)}>
                  <Cover id={other.id} />
                  <div class="card-text">
                    <h3>{other.title}</h3>
                    <GameTags meta={other} />
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      <details class="adult">
        <summary>{texts.adult}</summary>
        {adult
          ? (
            <>
              <GiveMinutes onGiven={onGiven} />
              <Button onClick={openSettings}>{t().adult.settings}</Button>
            </>
          )
          : <Unlock onUnlock={() => setAdult(true)} />}
      </details>
    </main>
  );
}
