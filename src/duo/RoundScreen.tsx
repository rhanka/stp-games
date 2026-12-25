// A round with a friend who is elsewhere: the usual board, and what the two devices know of one another.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameInstance } from '../core/contract';
import { rulesFor } from '../core/words';
import { Capsule } from '../shell/Capsule';
import { MESSAGE_ID } from '../shell/components';
import { GameCanvas } from '../shell/GameCanvas';
import { placeOf } from '../shell/look';
import { Toast, useMessage } from '../shell/PlayScreen';
import { texts as roundTexts } from '../shell/roundTexts';
import { useSettle } from '../shell/settle';
import { Icon } from '../shell/theme/Icon';
import { groundOf } from '../shell/theme/painted';
import { ViewControls } from '../shell/ViewControls';
import type { Opened } from './DuoPage';
import { PATIENCE } from './players';
import { Alone, Sheet } from './Sheet';
import { texts } from './texts';

interface RoundScreenProps {
  opened: Opened;
  onView(view: '2d' | '3d'): void;
  /** The seat was refused before anything was seen of the round. */
  onRefused(): void;
  onAgain(): void;
  onLeave(): void;
  onAlone(): void;
}

/** Milliseconds before a cut is told: most of them are over before. */
const PATIENT = 1500;
/** Milliseconds that a return is told. */
const RETURN = 3400;

export function RoundScreen({ opened, onView, onRefused, onAgain, onLeave, onAlone }: RoundScreenProps) {
  const { round, session, friend: { nickname } } = opened;
  useEffect(() => {
    const retry = () => {
      if (!document.hidden) round.retry();
    };
    document.addEventListener('visibilitychange', retry);
    window.addEventListener('pageshow', retry);
    window.addEventListener('online', retry);
    return () => {
      document.removeEventListener('visibilitychange', retry);
      window.removeEventListener('pageshow', retry);
      window.removeEventListener('online', retry);
    };
  }, [round]);

  const state = round.state.value;
  const closing = round.closing.value;
  const standing = round.standing.value;
  const played = session.state.value;
  const closed = state === 'closed';
  const doubt = useSilence(!standing && !closed) || opened.doubt.value;
  const unseen = closed && !standing && closing !== 'replaced' && closing !== 'version';
  useEffect(() => {
    if (unseen) onRefused();
  }, [unseen]);
  // The minutes of this player are over, or the game has broken: the round cannot wait for them.
  const stopped = played.phase === 'refused' || played.phase === 'stopped' || played.phase === 'failed';
  useEffect(() => {
    if (stopped) round.leave();
  }, [stopped]);

  if (closing === 'replaced') {
    return (
      <Sheet key="replaced" title={nickname} onBack={onLeave}>
        <p role="alert">{texts.replaced}</p>
        <button type="button" class="g-play" onClick={round.here}><Icon name="play" />{texts.here}</button>
      </Sheet>
    );
  }
  if (closing === 'version') {
    return (
      <Sheet key="version" title={nickname} onBack={onLeave}>
        <p role="alert">{texts.version}</p>
        <button type="button" class="g-play" onClick={() => location.reload()}><Icon name="again" />{texts.reload}</button>
      </Sheet>
    );
  }
  // The same words for every end that the board has not decided: nobody learns why.
  if (stopped || (closed && !standing?.ended)) {
    return (
      <Sheet key="over" title={nickname} onBack={onLeave}>
        <p role="alert">{'message' in played ? played.message : texts.over}</p>
        <button type="button" class="g-play" onClick={onLeave}>{texts.toFriends}</button>
        {!stopped && <Alone onClick={onAlone}>{texts.alone}</Alone>}
      </Sheet>
    );
  }
  // Whether the round goes on is not known here: nobody says that it is over, and nobody plays.
  if (doubt && !('outcome' in played)) {
    return (
      <Sheet key="doubt" title={nickname} onBack={onLeave}>
        <p role="alert">{texts.shut.away}</p>
        <button type="button" class="g-play" onClick={opened.ask}><Icon name="again" />{texts.retry}</button>
        <Alone onClick={onAlone}>{texts.alone}</Alone>
      </Sheet>
    );
  }
  if (!standing || standing.other === 'waiting' || !('game' in played)) {
    return (
      <Sheet key="waiting" title={nickname} onBack={onLeave}>
        <p role="status">{standing ? texts.waiting(nickname) : texts.opening}</p>
        <Alone onClick={onAlone}>{texts.meanwhile}</Alone>
        <button type="button" class="g-chip" onClick={onLeave}><Icon name="close" />{texts.stopWaiting}</button>
      </Sheet>
    );
  }
  return <Board opened={opened} game={played.game} onView={onView} onAgain={onAgain} onLeave={onLeave} />;
}

/** No word of the room for as long as a player waits for an answer. */
function useSilence(waits: boolean): boolean {
  const [isLong, setLong] = useState(false);
  useEffect(() => {
    setLong(false);
    if (!waits) return;
    const timer = setTimeout(() => setLong(true), PATIENCE);
    return () => clearTimeout(timer);
  }, [waits]);
  return waits && isLong;
}

/** What to say of the connections, a little after they change. `false`: all is well. */
function useConnections({ round, friend: { nickname } }: Opened): { told: string; back: string } {
  const standing = round.standing.value;
  const now = round.state.value === 'lost' || round.state.value === 'opening' ? 'lost' : round.state.value !== 'closed' && standing?.other === 'away' ? 'away' : null;
  const [told, setTold] = useState<'lost' | 'away' | null>(null);
  const [back, setBack] = useState('');
  useEffect(() => {
    if (now === told) return;
    if (now === null) {
      setBack(told === 'lost' ? texts.returnedSelf : texts.returned(nickname));
      setTold(null);
      return;
    }
    const timer = setTimeout(() => {
      setBack('');
      setTold(now);
    }, PATIENT);
    return () => clearTimeout(timer);
  }, [now, told]);
  useEffect(() => {
    if (!back) return;
    const timer = setTimeout(() => setBack(''), RETURN);
    return () => clearTimeout(timer);
  }, [back]);
  return { told: told === 'lost' ? texts.lost : told === 'away' ? texts.away(nickname) : '', back };
}

interface BoardProps extends Pick<RoundScreenProps, 'opened' | 'onView' | 'onAgain' | 'onLeave'> { game: GameInstance }

function Board({ opened, game, onView, onAgain, onLeave }: BoardProps) {
  const { round, session } = opened;
  const { meta } = round.module;
  const played = session.state.value;
  const [sheet, setSheet] = useState<'leave' | 'rules' | null>(null);
  const ended = played.phase === 'ended';
  const { told, back } = useConnections(opened);
  const news = told || back;
  const message = useMessage(game, sheet !== null || news !== '' || played.phase !== 'playing', false);
  const show = sheet !== null && !ended;

  // Behind a sheet, no key plays. The round itself waits for nobody: what the friend plays meanwhile falls right after.
  useEffect(() => {
    if (show) session.pause();
    else session.resume();
  }, [show, played.phase]);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (event.code !== 'Escape' || event.repeat || session.state.peek().phase === 'ended') return;
      event.preventDefault();
      setSheet((open) => (open ? null : 'leave'));
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, [session]);

  return (
    <main class={`g-theme play${ended ? ' play-ended' : ''}`}>
      <div class="play-ground" aria-hidden="true" style={{ '--g-picture': groundOf(`place-${placeOf(meta)}`) }} />
      <div class="play-body" inert={show}>
        <header class="play-bar">
          <h1 class="visually-hidden">{meta.title}</h1>
          {!ended && (
            <>
              <button type="button" class="g-round" onClick={() => setSheet('leave')}><Icon name="leave" /><span class="visually-hidden">{texts.leave}</span></button>
              <Capsule meta={meta} game={game} onAgain={message.again} />
              <button type="button" class="g-round" onClick={() => setSheet('rules')}><Icon name="rules" /><span class="visually-hidden">{roundTexts.ruleList}</span></button>
            </>
          )}
        </header>
        <div class="visually-hidden" id={MESSAGE_ID}><p class="status" role="status">{game.status}</p></div>
        <p class="visually-hidden" role="status">{news}</p>
        <GameCanvas
          meta={meta}
          session={session}
          controls={game.view && <ViewControls view={game.view} session={session} onView={onView} />}
          onTouch={() => message.close()}
          message={ended ? <></> : news ? <div class="g-toast g-long" aria-hidden="true">{news}</div> : <Toast message={message} />}
        />
      </div>
      {played.phase === 'ended' && <End opened={opened} result={played.outcome.result} message={played.outcome.message} onAgain={onAgain} onLeave={onLeave} />}
      {show && (
        <Ask title={sheet === 'leave' ? texts.leaveAsk : roundTexts.ruleList}>
          {sheet === 'leave' ? <p>{texts.leaveBoth}</p> : <ul class="rules">{rulesFor(meta.rules).map((rule) => <li key={rule}>{rule}</li>)}</ul>}
          <button type="button" class="g-play" onClick={() => setSheet(null)}>{sheet === 'leave' ? texts.stay : roundTexts.resume}</button>
          {sheet === 'leave' && <button type="button" class="g-slab" onClick={onLeave}><Icon name="leave" />{texts.leave}</button>}
        </Ask>
      )}
    </main>
  );
}

function Ask({ title, children }: { title: string; children: ComponentChildren }) {
  useSettle('ask');
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => panel.current?.focus(), []);
  return (
    <>
      <div class="g-veil" />
      <section class="g-sheet" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="duo-ask">
        <div class="g-panel"><h2 id="duo-ask">{title}</h2>{children}</div>
      </section>
    </>
  );
}

interface EndProps extends Pick<RoundScreenProps, 'opened' | 'onAgain' | 'onLeave'> {
  result: 'won' | 'lost' | 'draw' | 'finished';
  message: string;
}

/** Over the last board. The room can have ended since: another round then begins with the same question as the first. */
function End({ opened: { round, doubt, ask, friend: { nickname } }, result, message, onAgain, onLeave }: EndProps) {
  useSettle('end');
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => panel.current?.focus(), []);
  const closed = round.state.value === 'closed';
  const { mine, theirs } = round.standing.value!.again;
  const lost = !closed && doubt.value;
  const news = closed ? texts.over : lost ? texts.shut.away : mine ? texts.againSent(nickname) : theirs ? texts.againAsked(nickname) : '';
  return (
    <section class="end" ref={panel} tabIndex={-1} aria-labelledby="end-title end-message">
      <div class="end-head end-plain">
        <h2 id="end-title" class="g-result" style={{ '--g-letters': roundTexts[result].length }}>{roundTexts[result]}</h2>
        <p id="end-message">{message}</p>
        <div class="end-notes" role="status">{news && <p>{news}</p>}</div>
      </div>
      <div class="end-foot">
        <div class="end-dock">
          <button type="button" class="g-round g-main" onClick={onLeave}><Icon name="back" /><span class="visually-hidden">{texts.toFriends}</span></button>
          <button type="button" class="g-play" disabled={!closed && !lost && mine} onClick={closed ? onAgain : lost ? ask : round.again}><Icon name="again" /><span>{lost ? texts.retry : texts.again}</span></button>
        </div>
      </div>
    </section>
  );
}
