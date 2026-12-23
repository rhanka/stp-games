import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { GameInstance, GameMeta, Outcome } from '../core/contract';
import type { Session, SessionState } from '../core/session';
import { Capsule } from './Capsule';
import { Button, ButtonLink, MESSAGE_ID } from './components';
import { GameCanvas } from './GameCanvas';
import { MinutesLeft, RoundNotice, RoundReward } from './learning/MinutesText';
import { NextRound } from './limits/TimeText';
import { createRoundMessage, type RoundMessage } from './message';
import { expireNews, viewNews } from './openView';
import { RatingInvitation } from './ratings/RatingInvitation';
import type { RoundRules } from './roundPolicy';
import { catalogueHref } from './router';
import { texts } from './roundTexts';
import { useSettle } from './settle';
import { Icon } from './theme/Icon';
import { groundOf } from './theme/painted';
import { placeOf } from './theme/places';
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
  const message = useMessage(game, phase !== 'playing');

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
    <main class="g-theme play">
      <div class="play-ground" aria-hidden="true" style={{ '--g-picture': groundOf(`place-${placeOf(meta.id)}`) }} />
      <div class="play-body" inert={phase === 'paused'}>
        <header class="play-bar">
          <h1 class="visually-hidden">{meta.title}</h1>
          {phase !== 'ended' && (
            <>
              <button type="button" class="g-round" onClick={session.pause}><Icon name="pause" /><span class="visually-hidden">{texts.pause}</span></button>
              <Capsule meta={meta} game={game} onAgain={message.again} />
              <button
                type="button"
                class="g-round"
                onClick={() => {
                  session.pause();
                  onHelp();
                }}
              >
                <Icon name="help" /><span class="visually-hidden">{texts.rules}</span>
              </button>
            </>
          )}
        </header>
        {/* All that the game says, for the screen readers. The eyes have the message over the scene. */}
        <div class="visually-hidden" id={MESSAGE_ID}>
          <p class="status" role="status">{game.status}</p>
          {game.hint && <p class="hint">{game.hint}</p>}
        </div>
        <RoundNotice minutes={minutes} />
        <GameCanvas
          meta={meta}
          session={session}
          controls={game.view && phase !== 'ended' && <ViewControls view={game.view} session={session} onView={onView} />}
          onTouch={message.close}
          message={(
            <>
              <ViewNews paused={phase === 'paused'} />
              {phase !== 'ended' && <Toast message={message} />}
            </>
          )}
        />
        {state.phase === 'ended' && <EndPanel meta={meta} outcome={state.outcome} session={session} minutes={minutes} />}
      </div>
      {phase === 'paused' && <PausePanel meta={meta} session={session} minutes={minutes} onHelp={onHelp} />}
    </main>
  );
}

/** What the game says, followed for the time of a round. */
function useMessage(game: GameInstance, held: boolean): RoundMessage {
  const message = useMemo(createRoundMessage, [game]);
  useEffect(() => message.stop, [message]);
  useEffect(() => message.hold(held), [message, held]);
  const { status, hint, turn } = game;
  const told = { status: status.value, hint: hint?.value ?? '', turn: turn?.value };
  useEffect(() => message.tell(told), [message, told.status, told.hint, told.turn]);
  return message;
}

/** The message of the moment. The status says the same to the screen readers. */
function Toast({ message }: { message: RoundMessage }) {
  const told = message.shown.value;
  if (!told) return null;
  return (
    <div class="g-toast" aria-hidden="true">
      {told.status && <p>{told.status}</p>}
      {told.hint && <p class="g-more">{told.hint}</p>}
    </div>
  );
}

/** Says once why the game is not in 3D. */
function ViewNews({ paused }: { paused: boolean }) {
  const news = viewNews.value;
  useEffect(() => expireNews(paused), [news, paused]);
  // Leaving the round is enough: the next one does not say it again.
  useEffect(() => () => void (viewNews.value = null), []);
  return <div class="view-news" role="status">{news && <p class="g-toast">{news}</p>}</div>;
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
