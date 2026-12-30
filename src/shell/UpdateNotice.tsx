import { applyUpdate, updateReady } from '../pwa/update';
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
