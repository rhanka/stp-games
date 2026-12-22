import './loading.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { applyUpdate, lookNow, updateReady } from '../../pwa/update';
import type { GameCard } from '../catalogue/card';
import { GameIntro } from '../catalogue/GameIntro';
import { Button } from '../components';
import { GamePage } from '../GamePage';
import { library } from '../library';
import { catalogueHref } from '../router';
import { openings } from './opening';
import { texts } from './texts';

const connected = () => navigator.onLine !== false;

/** The page of a game: what is known of it, how far its loading is, then the game itself. */
export function GameEntry({ card, games }: { card: GameCard; games: readonly GameCard[] }) {
  const { meta } = card;
  const opening = openings.state(meta.id).value;
  const asked = useRef(false);
  const [online, setOnline] = useState(connected);
  useEffect(() => {
    void openings.enter(card);
    const follow = () => {
      setOnline(connected());
      // A small game that was missing comes by itself. A large one still waits for the player.
      if (connected()) void openings.enter(card);
    };
    window.addEventListener('online', follow);
    window.addEventListener('offline', follow);
    return () => {
      window.removeEventListener('online', follow);
      window.removeEventListener('offline', follow);
    };
  }, [card]);

  if (opening.phase === 'open') return <GamePage module={opening.module} games={games} takeFocus={asked.current} />;
  const ask = () => {
    asked.current = true;
    void openings.ask(card);
  };
  return (
    <main class="page">
      <p><a class="back" href={catalogueHref}>Tous les jeux</a></p>
      <h1>{meta.title}</h1>
      <p class="lead">{meta.summary}</p>
      <GameIntro meta={meta} />
      <div class="loading">
        {opening.phase === 'broken' ? <Reload message={texts.broken} /> : <Progress id={meta.id} waiting={opening.phase === 'waiting'} online={online} onAsk={ask} />}
      </div>
      <h2>Ce que l’on apprend</h2>
      <p>{meta.learning}</p>
    </main>
  );
}

function Progress({ id, waiting, online, onAsk }: { id: string; waiting: boolean; online: boolean; onAsk(): void }) {
  const state = library.state(id).value;
  const total = library.total(id);
  const large = library.isLarge(id);

  if (!waiting) {
    const done = state.phase === 'loading' ? state.done : 0;
    return (
      <>
        <p role="status">{texts.loading}</p>
        {total > 0 && <progress aria-label={texts.loading} max={total} value={done} />}
        {large && state.phase === 'loading' && (
          <>
            <p class="amount">{texts.progress(done, total)}</p>
            <Button onClick={() => void library.stop(id)}>{texts.stop}</Button>
          </>
        )}
      </>
    );
  }

  if (state.phase === 'failed' && state.reason === 'replaced') return <Reload message={texts.replaced} />;
  const missing = state.phase === 'absent' || state.phase === 'failed' ? state.missing : total;
  const label = !large ? texts.retry : missing < total ? texts.resume(missing) : texts.download(total);
  return (
    <>
      {!online && <p class="notice" role="alert">{texts.notHere}</p>}
      {online && state.phase === 'failed' && (
        <p class="notice" role="alert">{state.reason === 'full' ? texts.full(state.missing) : large ? texts.offline : texts.notHere}</p>
      )}
      {large && state.phase !== 'failed' && <p>{texts.largeGame}</p>}
      {/* The browser can be wrong about the connection: the player can always try. */}
      <Button tone="primary" onClick={onAsk}>{label}</Button>
    </>
  );
}

/** Another version is needed, or a new start. The browser is asked for the new version at once. */
function Reload({ message }: { message: string }) {
  useEffect(lookNow, []);
  return (
    <>
      <p class="notice" role="alert">{message}</p>
      <Button tone="primary" onClick={() => applyUpdate(() => true)}>{updateReady.value ? texts.update : texts.reload}</Button>
    </>
  );
}
