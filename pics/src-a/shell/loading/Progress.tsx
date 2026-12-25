import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { applyUpdate, lookNow, updateReady } from '../../pwa/update';
import { Button } from '../components';
import { library } from '../library';
import { texts } from './texts';
import { Waiting } from './Waiting';

/** The page has just been loaded again, or was earlier in this visit: another reload brings the same files, unless a new version is ready. */
const isReloaded = () => (performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';

/** What is said of a game, or of one of its parts. */
type Words = Pick<typeof texts, 'loading' | 'notHere' | 'noAnswer'>;

/** How far the files of a game, or of one of its parts, have come. `id` is that of the library. `trying`: the page tries again by itself, and what was said stays meanwhile. */
export function Progress({ id, waiting, trying, online, onAsk, words = texts }: { id: string; waiting: boolean; trying: boolean; online: boolean; onAsk(): void; words?: Words }) {
  const now = library.state(id).value;
  const told = useRef({ state: now, online });
  if (!trying) told.current = { state: now, online };
  const { state } = told.current;
  const total = library.total(id);
  const large = library.isLarge(id);

  if (!waiting) {
    const done = state.phase === 'loading' ? state.done : 0;
    return (
      <>
        <Waiting message={words.loading} news={done} />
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

  if (state.phase === 'failed' && state.reason === 'replaced') return isReloaded() && !updateReady.value ? <StillAbsent onAsk={onAsk} /> : <Reload message={texts.replaced} />;
  const missing = state.phase === 'absent' || state.phase === 'failed' ? state.missing : total;
  const label = !large ? texts.retry : missing < total ? texts.resume(missing) : texts.download(total);
  return (
    <>
      {!told.current.online && <p class="notice" role="alert">{words.notHere}</p>}
      {told.current.online && state.phase === 'failed' && (
        <p class="notice" role="alert">{state.reason === 'full' ? texts.full(state.missing) : large ? texts.offline : words.noAnswer}</p>
      )}
      {large && state.phase !== 'failed' && <p>{texts.largeGame}</p>}
      {/* The browser can be wrong about the connection: the player can always try. */}
      <Button tone="primary" onClick={onAsk}>{label}</Button>
    </>
  );
}

/** The file is not on the site either after a reload: this is not offered again. A new version that comes meanwhile takes this place. */
function StillAbsent({ onAsk }: { onAsk(): void }) {
  useEffect(lookNow, []);
  return (
    <>
      <p class="notice" role="alert">{texts.stillAbsent}</p>
      <Button tone="primary" onClick={onAsk}>{texts.retry}</Button>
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
