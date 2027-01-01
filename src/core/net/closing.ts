import { ends } from './contract';

/** Why a connection does not come back, as a player can understand it. */
export type Closing = 'over' | 'failed' | 'replaced' | 'version' | 'refused';

/** After any other code, the device comes back by itself. */
export const isFinal = (code: number): boolean => code >= 4000 && code <= 4009;

/** For a final code: null for any other one, such as that of a connection that this page closed. */
export function closingOf(code: number): Closing | null {
  if (!isFinal(code)) return null;
  switch (code) {
    case ends.done:
    case ends.over: return 'over';
    case ends.replaced: return 'replaced';
    case ends.refused: return 'refused';
    case ends.version: return 'version';
    default: return 'failed';
  }
}
