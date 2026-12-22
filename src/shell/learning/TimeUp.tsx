import './learning.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameMeta } from '../../core/contract';
import type { GameCard } from '../catalogue/card';
import { Cover } from '../catalogue/Cover';
import { GameTags } from '../catalogue/GameTags';
import { suggestEducational } from '../catalogue/organise';
import { preferences } from '../catalogue/preferences';
import { Button } from '../components';
import { useHold } from '../hold';
import { catalogueHref, gameHref } from '../router';
import { openSettings } from './ParentsPage';
import { learning } from './store';
import { t } from './texts';
import { GiveMinutes, Unlock } from './Unlock';

interface TimeUpProps {
  meta: GameMeta;
  games: readonly GameCard[];
  reason: 'day' | 'stock';
  /** The round that has just been stopped, if any. */
  stopped: { message: string; score: number | null } | null;
  /** True when the player asked for a round: the title then takes the focus, so that it is read. */
  asked: boolean;
  onGiven(): void;
  /** Called when minutes are back, from an adult, another tab or a new day, and when the page is left. */
  onLeave(): void;
}

/** Shown in place of a game that waits for minutes: other games to play, a break, and the way in for an adult. */
export function TimeUp({ meta, games, reason, stopped, asked, onGiven, onLeave }: TimeUpProps) {
  useHold();
  const texts = t().timeUp;
  const { perRound, perDay } = learning.state.value.settings;
  const title = useRef<HTMLHeadingElement>(null);
  const [adult, setAdult] = useState(false);
  // Chosen once: the list does not change under the finger.
  const suggestions = useMemo(() => suggestEducational(games, preferences.state.peek().played), [games]);
  useEffect(() => {
    if (asked) title.current?.focus();
  }, [asked]);
  useEffect(() => onLeave, []);

  return (
    <main class="page">
      <p><a class="back" href={catalogueHref}>Tous les jeux</a></p>
      <h1 ref={title} tabIndex={-1}>{texts.title[reason]}</h1>
      {stopped && (
        <p class="lead">
          {stopped.message}
          {stopped.score !== null && ` ${texts.score(stopped.score)}`}
        </p>
      )}
      <p class="lead">{reason === 'day' ? texts.day(meta.title, perDay) : texts.stock(meta.title, perRound)}</p>
      <p class="lead">{texts.pause}</p>
      {suggestions.length > 0 && (
        <>
          <h2>{texts.games}</h2>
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
