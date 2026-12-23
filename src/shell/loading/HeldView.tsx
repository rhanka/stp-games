import './loading.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameView } from '../../core/contract';
import type { Session } from '../../core/session';
import { viewNews } from '../openView';
import { LATE, useConnection } from './connection';
import { Reload } from './Progress';
import { texts } from './texts';

/** Over the empty board of a round that opens in 2D before its flat view is there: the session holds it meanwhile. `onEnd`: the round goes on. */
export function HeldView({ session, onEnd }: { session: Pick<Session, 'state'>; onEnd(): void }) {
  const state = session.state.value;
  const view = 'game' in state ? state.game.view : undefined;
  const late = view?.late?.value;
  return late?.held ? <Held isFailed={late.phase === 'failed'} onAsk={() => view?.ask?.()} onEnd={onEnd} /> : null;
}

function Held({ isFailed, onAsk, onEnd }: { isFailed: boolean; onAsk(): void; onEnd(): void }) {
  useConnection(onAsk);
  const [isLate, setLate] = useState(false);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), LATE);
    return () => {
      clearTimeout(timer);
      end.current();
    };
  }, []);
  if (!isFailed && !isLate) return null;
  return (
    <div class="held">
      <div class="loading">
        {isFailed ? <Reload message={texts.viewNotCome} onAgain={onAsk} /> : <p role="status">{texts.loadingView}</p>}
      </div>
    </div>
  );
}

/** A round in 3D goes on while the player waits for 2D: the news of the view say that it is on its way, or has not come. */
export function useLateNews(view: GameView | undefined) {
  const late = view?.late?.value;
  useEffect(() => {
    if (!late || late.held) return;
    if (late.phase === 'failed') {
      viewNews.value = texts.stays3D;
      return;
    }
    const timer = setTimeout(() => (viewNews.value = texts.loadingView), LATE);
    return () => {
      clearTimeout(timer);
      if (viewNews.peek() === texts.loadingView) viewNews.value = null;
    };
  }, [late]);
}
