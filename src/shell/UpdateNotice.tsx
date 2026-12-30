import { effect } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { applyUpdate, updateReady } from '../pwa/update';
import { soloStartIsIdle, soloStartIsShowing } from './autoUpdate';
import { Button } from './components';
import { texts as pageTexts } from './pageTexts';

/**
 * The notice of a new version, with its button: on the catalogue, and on the start screen of an app
 * of one game. `mayReload` is asked again when the button is pressed, in case something is in use
 * by then — a round that has started, a field being written.
 */
export function UpdateNotice({ mayReload }: { mayReload: () => boolean }) {
  if (!updateReady.value) return null;
  return (
    <div class="notice update" role="status">
      <p>{pageTexts.newVersion}</p>
      <Button onClick={() => applyUpdate(mayReload)}>{pageTexts.update}</Button>
    </div>
  );
}

export function SoloUpdateNotice() {
  return updateReady.value ? <IdleNotice /> : null;
}

function IdleNotice() {
  const [idle, setIdle] = useState(soloStartIsIdle);
  useEffect(() => {
    const refresh = () => setIdle(soloStartIsIdle());
    const stop = effect(refresh);
    const observer = new MutationObserver(refresh);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'role', 'class'] });
    document.addEventListener('focusin', refresh);
    document.addEventListener('focusout', refresh);
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener('focusin', refresh);
      document.removeEventListener('focusout', refresh);
    };
  }, []);
  return idle ? <UpdateNotice mayReload={soloStartIsShowing} /> : null;
}
