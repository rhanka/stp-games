import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { applyUpdate, lookNow, updateReady } from '../../pwa/update';
import { Button } from '../components';
import { library } from '../library';
import { texts } from './texts';

/** What is said of a game, or of one of its parts. */
type Words = Pick<typeof texts, 'loading' | 'notHere' | 'noAnswer'>;

/** How far the files of a game, or of one of its parts, have come. `id` is that of the library. */
export function Progress({ id, waiting, online, onAsk, words = texts }: { id: string; waiting: boolean; online: boolean; onAsk(): void; words?: Words }) {
  const state = library.state(id).value;
  const total = library.total(id);
  const large = library.isLarge(id);

  if (!waiting) {
    const done = state.phase === 'loading' ? state.done : 0;
    return (
      <>
        <p role="status">{words.loading}</p>
        {total > 0 && <progress aria-label={words.loading} max={total} value={done} />}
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
      {!online && <p class="notice" role="alert">{words.notHere}</p>}
      {online && state.phase === 'failed' && (
        <p class="notice" role="alert">{state.reason === 'full' ? texts.full(state.missing) : large ? texts.offline : words.noAnswer}</p>
      )}
      {large && state.phase !== 'failed' && <p>{texts.largeGame}</p>}
      {/* The browser can be wrong about the connection: the player can always try. */}
      <Button tone="primary" onClick={onAsk}>{label}</Button>
    </>
  );
}

/** Another version is needed, or a new start. The browser is asked for the new version at once. `onAgain`: a new try in place comes first, or second with `reloadFirst`. */
export function Reload({ message, onAgain, reloadFirst = !onAgain }: { message: string; onAgain?(): void; reloadFirst?: boolean }) {
  useEffect(lookNow, []);
  // The new version can take over long after the press: the player may be in a round by then.
  const onScreen = useRef(true);
  useLayoutEffect(() => () => {
    onScreen.current = false;
  }, []);
  const buttons = [
    onAgain && <Button key="again" tone={reloadFirst ? 'secondary' : 'primary'} onClick={onAgain}>{texts.retry}</Button>,
    <Button key="reload" tone={reloadFirst ? 'primary' : 'secondary'} onClick={() => applyUpdate(() => onScreen.current)}>{updateReady.value ? texts.update : texts.reload}</Button>,
  ];
  return (
    <>
      <p class="notice" role="alert">{message}</p>
      {reloadFirst ? buttons.reverse() : buttons}
    </>
  );
}
