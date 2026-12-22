import type { CardMeta } from './card';
import { Cover } from './Cover';
import { GameTags } from './GameTags';
import { PinButton } from './PinButton';

/** The large picture and the pin button, at the top of the page of a game. */
export function GameIntro({ meta }: { meta: CardMeta }) {
  return (
    <div class="game-intro">
      <Cover id={meta.id} large />
      <div>
        <PinButton meta={meta} wide />
        <GameTags meta={meta} />
      </div>
    </div>
  );
}
