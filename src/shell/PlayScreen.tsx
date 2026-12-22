import { useEffect, useRef } from 'preact/hooks';
import type { GameInstance, GameMeta, Language, Outcome } from '../core/contract';
import { formats, language, textIn } from '../core/i18n';
import type { Session, SessionState } from '../core/session';
import { Button, ButtonLink } from './components';
import { GameCanvas } from './GameCanvas';
import { LanguageSwitch } from './LanguageSwitch';
import { catalogueHref } from './router';
import { t } from './texts';

type RoundState = Extract<SessionState, { game: GameInstance }>;

const scoreText = (score: number) => t().score(formats[language.value].number(score));

interface PlayScreenProps {
  meta: GameMeta;
  /** Language in which the game speaks. */
  lang: Language;
  session: Session;
  state: RoundState;
}

export function PlayScreen({ meta, lang, session, state }: PlayScreenProps) {
  const { game, phase } = state;
  const score = game.score.value;

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) session.pause();
    };
    const toggle = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code !== 'Escape' && event.code !== 'KeyP') return;
      const { phase } = session.state.peek();
      if (phase !== 'playing' && phase !== 'paused') return;
      event.preventDefault();
      if (phase === 'playing') session.pause();
      else session.resume();
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    window.addEventListener('keydown', toggle);
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      window.removeEventListener('keydown', toggle);
    };
  }, [session]);

  return (
    <main class="play">
      <div class="play-body" inert={phase === 'paused'}>
        <header class="play-bar">
          <h1 lang={lang}>{meta.title}</h1>
          {score !== null && <p class="score">{scoreText(score)}</p>}
          {phase !== 'ended' && <Button onClick={session.pause}>{t().pause}</Button>}
        </header>
        <p class="status" role="status" lang={lang}>{game.status}</p>
        <GameCanvas meta={meta} session={session} />
        {state.phase === 'ended' && <EndPanel lang={lang} outcome={state.outcome} session={session} />}
      </div>
      {phase === 'paused' && <PausePanel meta={meta} lang={lang} session={session} />}
    </main>
  );
}

function PausePanel({ meta, lang, session }: Omit<PlayScreenProps, 'state'>) {
  const blocked = session.blocked.value;
  const panel = useRef<HTMLElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => (first.current ?? panel.current)?.focus(), [blocked]);
  return (
    <div class="overlay">
      <section class="panel" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <h2 id="pause-title">{t().pause}</h2>
        {blocked === null
          ? <button ref={first} type="button" class="button button-primary" onClick={session.resume}>{t().resume}</button>
          : <p class="notice" role="alert">{textIn(blocked, language.value)}</p>}
        <Button onClick={session.restart}>{t().restart}</Button>
        <Button onClick={session.stop}>{t().leave}</Button>
        <details>
          <summary>{t().rules}</summary>
          <ul class="rules" lang={lang}>{meta.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </details>
        <LanguageSwitch />
      </section>
    </div>
  );
}

/** Sits under the canvas, so that the final position stays visible. */
function EndPanel({ lang, outcome, session }: Pick<PlayScreenProps, 'lang' | 'session'> & { outcome: Outcome }) {
  // The panel takes the focus, not its first button: a key still pressed must not start a new round.
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.focus(), []);
  return (
    <section class="end" ref={panel} tabIndex={-1} aria-labelledby="end-title end-message">
      <h2 id="end-title">{t().results[outcome.result]}</h2>
      <p id="end-message">
        <span lang={lang}>{outcome.message}</span>
        {outcome.score !== undefined && ` ${scoreText(outcome.score)}.`}
      </p>
      <div class="end-actions">
        <Button tone="primary" onClick={session.restart}>{t().again}</Button>
        <Button onClick={session.stop}>{t().options}</Button>
        <ButtonLink href={catalogueHref}>{t().otherGames}</ButtonLink>
      </div>
    </section>
  );
}
