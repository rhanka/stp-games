import type { ComponentChild, ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { GameInstance, GameMeta, GamepadChannel } from '../core/contract';
import { lacksLook, skinOf } from '../core/parts';
import type { Session, SessionState } from '../core/session';
import type { Voice } from '../voice/voice';
import { Capsule } from './Capsule';
import { MESSAGE_ID } from './components';
import { EndPanel } from './EndPanel';
import { GameCanvas } from './GameCanvas';
import { placeOf } from './look';
import { RoundNotice } from './learning/MinutesText';
import { imageControls } from './loadRest';
import { useLateNews } from './loading/HeldView';
import { createRoundMessage, type RoundMessage, toldBy } from './message';
import { expireNews, viewNews } from './openView';
import { PausePanel } from './PausePanel';
import type { RoundRules } from './roundPolicy';
import { texts } from './roundTexts';
import { whenHidden } from './sound/round';
import type { Rank } from './startPlan';
import { Icon } from './theme/Icon';
import { groundOf } from './theme/painted';
import { ListenButton, VoicePaper } from './voice/VoiceControls';

type RoundState = Extract<SessionState, { game: GameInstance }>;

interface PlayScreenProps {
  meta: GameMeta;
  session: Session;
  state: RoundState;
  /** Of a game that speaks. */
  voice?: Voice | null;
  minutes: RoundRules['minutes'];
  rank: Rank | null;
  levelWin?: ComponentChild;
  endActions?: ComponentChildren;
  /** Opt-in controller channel, when the game declares `GameModule.gamepads`. */
  gamepads?: GamepadChannel;
  onHelp(): void;
  /** Starts a round at the level under this one. */
  onEasier(): void;
  /** The player has gone to 2D or to 3D inside the round. */
  onView(view: '2d' | '3d'): void;
}

export function PlayScreen({ meta, session, state, voice, minutes, rank, levelWin, endActions, gamepads, onHelp, onEasier, onView }: PlayScreenProps) {
  const { game, phase } = state;
  const Panel = game.panel;
  const startError = game.startError?.value;
  const retry = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (startError) retry.current?.focus(); }, [startError, phase]);
  const ViewControls = imageControls.value?.ViewControls;
  const told = !!voice?.paper.value;
  const waiting = phase !== 'playing';
  const [padWait, padNotice] = (waiting && gamepads?.panel()) || [];
  // The message waits behind the paper.
  const message = useMessage(game, told || waiting, meta.fingers === 2);

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (game.startError?.peek() || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code !== 'Escape' && event.code !== 'KeyP') return;
      const { phase } = session.state.peek();
      if (phase !== 'playing' && phase !== 'paused') return;
      event.preventDefault();
      if (phase === 'playing') session.pause();
      else session.resume();
    };
    const listeners = new AbortController();
    const { signal } = listeners;
    whenHidden(session.pause, signal);
    window.addEventListener('keydown', toggle, { signal });
    return () => listeners.abort();
  }, [game, session]);

  return (
    <main class={`g-theme play${phase === 'ended' ? ' play-ended' : ''}${Panel ? ' play-told' : ''}`}>
      <div class="play-ground" aria-hidden="true" style={{ '--g-picture': groundOf(`place-${placeOf(meta)}`) }} />
      <div class="play-body" inert={phase === 'paused' || !!startError}>
        <header class="play-bar">
          <h1 class="visually-hidden">{meta.title}</h1>
          {phase !== 'ended' && (
            <>
              <button type="button" class="g-round" onClick={session.pause}><Icon name="pause" /><span class="visually-hidden">{texts.pause}</span></button>
              <Capsule meta={meta} game={game} plain={skinOf({ meta }, session.options()) !== undefined && !lacksLook(game)} onAgain={message.again} />
              {voice && <ListenButton voice={voice} />}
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
          label={game.boardLabel}
          controls={game.view && ViewControls && <ViewControls view={game.view} session={session} turns={meta.fingers !== 2} onView={onView} />}
          onTouch={() => told || message.close()}
          filled={Panel !== undefined}
          message={Panel ? undefined : (
            <>
              <ViewNews paused={phase === 'paused'} view={game.view} />
              {voice && <VoicePaper voice={voice} />}
              {phase !== 'ended' && !viewNews.value && !told && <Toast message={message} />}
            </>
          )}
        />
        {Panel && phase !== 'ended' && <Panel act={session.act} />}
      </div>
      {state.phase === 'ended' && (levelWin ?? <EndPanel actions={[padNotice, endActions]} disabled={padWait} meta={meta} outcome={state.outcome} earnedStars={game.stars?.value} session={session} minutes={minutes} rank={rank} onEasier={onEasier} />)}
      {startError && (
        <>
          <div class="g-veil" />
          <section class="g-sheet" role="dialog" aria-modal="true" aria-labelledby="start-error">
            <div class="g-panel">
              <h2 id="start-error">{startError}</h2>
              <button ref={retry} type="button" class="g-play" onClick={session.restart}><Icon name="again" />{texts.tryAgain}</button>
              <button type="button" class="g-slab" onClick={session.stop}><Icon name="leave" />{texts.goBack}</button>
            </div>
          </section>
        </>
      )}
      {phase === 'paused' && !startError && <PausePanel meta={meta} session={session} minutes={minutes} voice={!!voice} disabled={padWait} onHelp={onHelp}>{padNotice}</PausePanel>}
    </main>
  );
}

/** What the game says, followed for the time of a round. */
function useMessage(game: GameInstance, held: boolean, busy: boolean): RoundMessage {
  const message = useMemo(() => createRoundMessage(busy), [game]);
  useEffect(() => message.stop, [message]);
  useEffect(() => message.hold(held), [message, held]);
  const told = toldBy(game);
  useEffect(() => message.tell(told), [message, told.status, told.hint, told.turn]);
  return message;
}

/** Letters that one line of the toast holds on the narrowest phone, in the writing of the theme. */
const ONE_LINE = 30;

/** The message of the moment. A long one is written smaller, on two lines: a help is always on its own. The status says the same to the screen readers. */
function Toast({ message }: { message: RoundMessage }) {
  const told = message.shown.value;
  if (!told) return null;
  const { status, hint } = told;
  return (
    <div class={hint || status.length > ONE_LINE ? 'g-toast g-long' : 'g-toast'} aria-hidden="true">
      {status && <p>{status}</p>}
      {hint && <p class="g-more">{hint}</p>}
    </div>
  );
}

/** Says once why the game is not in 3D, or not in 2D. */
function ViewNews({ paused, view }: { paused: boolean; view: GameInstance['view'] }) {
  useLateNews(view);
  const news = viewNews.value;
  useEffect(() => expireNews(paused), [news, paused]);
  // Leaving the round is enough: the next one does not say it again.
  useEffect(() => () => void (viewNews.value = null), []);
  return <div class="view-news" role="status">{news && <p class="g-toast g-long">{news}</p>}</div>;
}
