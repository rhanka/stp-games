import { useEffect, useRef } from 'preact/hooks';
import type { GameInstance, GameMeta, Outcome } from '../core/contract';
import type { Session, SessionState } from '../core/session';
import { BarTitle, Button, ButtonLink, Message } from './components';
import { GameCanvas } from './GameCanvas';
import { MinutesLeft, RoundNotice, RoundReward } from './learning/MinutesText';
import { NextRound } from './limits/TimeText';
import { expireNews, viewNews } from './openView';
import { RatingInvitation } from './ratings/RatingInvitation';
import type { RoundRules } from './roundPolicy';
import { catalogueHref } from './router';
import { useSettle } from './settle';
import { ViewControls } from './ViewControls';

type RoundState = Extract<SessionState, { game: GameInstance }>;

interface PlayScreenProps {
  meta: GameMeta;
  session: Session;
  state: RoundState;
  minutes: RoundRules['minutes'];
  onHelp(): void;
  /** The player has gone to 2D or to 3D inside the round. */
  onView(view: '2d' | '3d'): void;
}

export function PlayScreen({ meta, session, state, minutes, onHelp, onView }: PlayScreenProps) {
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
          <BarTitle title={meta.title} />
          {score !== null && <p class="score">Score : {score}</p>}
          {phase !== 'ended' && <Button onClick={session.pause}>Pause</Button>}
        </header>
        <Message>
          <p class="status" role="status">{game.status}</p>
          {game.hint && <p class="hint">{game.hint}</p>}
        </Message>
        <RoundNotice minutes={minutes} />
        <GameCanvas
          meta={meta}
          session={session}
          controls={game.view && phase !== 'ended' && <ViewControls view={game.view} session={session} turns={meta.fingers !== 2} onView={onView} />}
        >
          <ViewNews paused={phase === 'paused'} />
        </GameCanvas>
        {state.phase === 'ended' && <EndPanel meta={meta} outcome={state.outcome} session={session} minutes={minutes} />}
      </div>
      {phase === 'paused' && <PausePanel meta={meta} session={session} minutes={minutes} onHelp={onHelp} />}
    </main>
  );
}

/** Says once why the game is not in 3D. */
function ViewNews({ paused }: { paused: boolean }) {
  const news = viewNews.value;
  useEffect(() => expireNews(paused), [news, paused]);
  // Leaving the round is enough: the next one does not say it again.
  useEffect(() => () => void (viewNews.value = null), []);
  return <div class="view-news" role="status">{news && <p>{news}</p>}</div>;
}

function PausePanel({ meta, session, minutes, onHelp }: Omit<PlayScreenProps, 'state' | 'onView'>) {
  useSettle('pause');
  const blocked = session.blocked.value;
  const panel = useRef<HTMLElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => (first.current ?? panel.current)?.focus(), [blocked]);
  return (
    <div class="overlay">
      <section class="panel" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <h2 id="pause-title">Pause</h2>
        {blocked === null
          ? <button ref={first} type="button" class="button button-primary" onClick={session.resume}>Reprendre</button>
          : <p class="notice" role="alert">{blocked}</p>}
        {minutes.limited.value && <MinutesLeft />}
        <Button onClick={onHelp}>Comment jouer</Button>
        <Button onClick={session.restart}>Recommencer</Button>
        <Button onClick={session.stop}>Quitter la partie</Button>
        <details>
          <summary>Règles</summary>
          <ul class="rules">{meta.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </details>
      </section>
    </div>
  );
}

const titles: Record<Outcome['result'], string> = {
  won: 'Gagné',
  lost: 'Perdu',
  draw: 'Égalité',
  finished: 'Partie terminée',
};

type EndPanelProps = Pick<PlayScreenProps, 'meta' | 'session' | 'minutes'> & { outcome: Outcome };

/** Sits under the canvas, so that the final position stays visible. What the round brought comes before the invitation to rate. */
function EndPanel({ meta, outcome, session, minutes }: EndPanelProps) {
  useSettle('end');
  // The panel takes the focus, not its first button: a key still pressed must not start a new round.
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.focus(), []);
  const names = minutes.reward.value ? 'end-title end-message end-minutes' : 'end-title end-message';
  return (
    <section class="end" ref={panel} tabIndex={-1} aria-labelledby={names}>
      <h2 id="end-title">{titles[outcome.result]}</h2>
      <p id="end-message">{outcome.message}{outcome.score !== undefined && ` Score : ${outcome.score}.`}</p>
      <RoundReward id="end-minutes" minutes={minutes} />
      <NextRound meta={meta} />
      <RatingInvitation meta={meta} />
      <div class="end-actions">
        <Button tone="primary" onClick={session.restart}>Rejouer</Button>
        <Button onClick={session.stop}>Options</Button>
        <ButtonLink href={catalogueHref}>Autres jeux</ButtonLink>
      </div>
    </section>
  );
}
