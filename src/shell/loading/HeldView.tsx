import './loading.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameView } from '../../core/contract';
import type { Session } from '../../core/session';
import { SILENCE } from '../../pwa/library';
import { viewNews } from '../openView';
import { LATE, useConnection } from './connection';
import { useKeptFocus } from './keepFocus';
import { Reload } from './Progress';
import { texts } from './texts';
import { Trying, Waiting } from './Waiting';

/**
 * Over the empty board of a round that opens in 2D before its flat view is there: the session holds it meanwhile. `onFreed`: this very round goes on,
 * and the focus was in the notice.
 */
export function HeldView({ session, onFreed }: { session: Pick<Session, 'state'>; onFreed(): void }) {
  const state = session.state.value;
  const view = 'game' in state ? state.game.view : undefined;
  const late = view?.late?.value;
  const isHeld = late?.held === true;
  const last = useRef<GameView | undefined>(undefined); // the one that was held
  const hadFocus = useRef(false);
  useEffect(() => {
    if (!isHeld && view && last.current === view && hadFocus.current) onFreed();
    last.current = isHeld ? view : undefined;
    hadFocus.current = false;
  }, [view, isHeld]);
  return isHeld ? <Held key={view} isFailed={late.phase === 'failed'} hadFocus={hadFocus} onAsk={() => view?.ask?.()} /> : null;
}

function Held({ isFailed, hadFocus, onAsk }: { isFailed: boolean; hadFocus: { current: boolean }; onAsk(): void }) {
  const { box: slab } = useKeptFocus();
  /** The request on its way, by number: each one has its time. Without an answer, it counts as failed; an answer that still comes is taken. */
  const [request, setRequest] = useState(0);
  const [silent, setSilent] = useState(-1);
  /** The latest one that the page has asked for by itself since the player asked: the words of the failure and their buttons stay meanwhile. */
  const [own, setOwn] = useState(-1);
  const ask = () => {
    setRequest((number) => number + 1);
    onAsk();
  };
  // A request that hangs goes on when the connection blinks, and so does its time. Once that time is over, another one begins.
  const { asked } = useConnection(() => {
    if (!isFailed && silent !== request) return onAsk();
    setOwn(request + 1);
    ask();
  });
  useEffect(() => {
    if (isFailed) return;
    const timer = setTimeout(() => setSilent(request), SILENCE);
    return () => clearTimeout(timer);
  }, [isFailed, request]);

  const [isLate, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(timer);
  }, []);
  useLayoutEffect(() => () => void (hadFocus.current = !!slab.current?.contains(document.activeElement)), []);

  const trying = own === request && !isFailed && silent !== request;
  const failed = isFailed || silent === request || trying;
  const wasSeen = useRef(false); // then the notice stays, whatever it says
  wasSeen.current ||= failed || isLate;
  if (!wasSeen.current) return null;
  const again = () => {
    slab.current?.focus({ preventScroll: true }); // Safari gives no focus to a button that is touched
    asked();
    setOwn(-1);
    ask();
  };
  return (
    <div class="held">
      <div class="loading" ref={slab} tabIndex={-1}>
        {failed ? <Reload message={texts.viewNotCome} onAgain={again} /> : <Waiting message={texts.loadingView} />}
        {failed && own >= 0 && <Trying trying={trying} />}
      </div>
    </div>
  );
}

/** A round in 3D goes on while the player waits for 2D: the news of the view say that it is on its way, or has not come. */
export function useLateNews(view: GameView | undefined) {
  const late = view?.late?.value;
  const shown = view?.shown.value;
  useEffect(() => {
    if (!late || late.held) return;
    if (late.phase === 'failed') {
      viewNews.value = texts.stays3D;
      return;
    }
    const timer = setTimeout(() => (viewNews.value = texts.loadingView), LATE);
    // Without an answer, the player stays in 3D. If it still comes, it is there for the next time.
    const silence = setTimeout(() => {
      view!.show('3d');
      viewNews.value = texts.stays3D;
    }, SILENCE);
    return () => {
      clearTimeout(timer);
      clearTimeout(silence);
      if (viewNews.peek() === texts.loadingView) viewNews.value = null;
    };
  }, [late]);
  // The player has chosen another view: this is no news any more.
  useEffect(() => {
    if (shown !== '3d' && viewNews.peek() === texts.stays3D) viewNews.value = null;
  }, [shown]);
}
