import type { GameModule } from '../../core/contract';
import { Cover } from './Cover';
import { GameTags } from './GameTags';
import { PinButton } from './PinButton';

/** The large picture and the pin button, at the top of the page of a game. */
export function GameIntro({ module }: { module: GameModule }) {
  return (
    <div class="game-intro">
      <Cover module={module} large />
      <div>
        <PinButton meta={module.meta} wide />
        <GameTags meta={module.meta} />
      </div>
    </div>
  );
}
