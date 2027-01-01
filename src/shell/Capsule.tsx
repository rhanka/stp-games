import { visualUnits } from '../core/words';
import type { GameInstance, GameMeta, PlayerToken } from '../core/contract';
import { formatNumber } from '../core/i18n';
import { texts } from './roundTexts';
import { sidesOf } from './theme/sides';

interface CapsuleProps {
  meta: Pick<GameMeta, 'id' | 'title'>;
  game: Pick<GameInstance, 'score' | 'turn' | 'robot' | 'chapter' | 'tokens'>;
  /** In a look of its own, the game has plain pieces: they do not smile. */
  plain?: boolean;
  /** Shows the message of the moment again. */
  onAgain(): void;
}

/** At the top of a round: the name of the game, whole, or the step that the round has reached, with who plays or the score. */
export function Capsule({ meta, game, plain, onAgain }: CapsuleProps) {
  const score = game.score.value;
  const turn = game.turn?.value;
  const chapter = game.chapter?.value;
  const words = chapter ? `${chapter.name} ${chapter.count}` : meta.title;
  const name = <span class="g-capsule-name" style={{ '--g-letters': visualUnits(words) }}>{words}</span>;
  return (
    <button type="button" class={turn === undefined ? 'g-capsule' : 'g-capsule g-duel'} onClick={onAgain}>
      {turn === undefined ? (
        <>
          {name}
          {score !== null && meta.id !== 'echo' && <span class="score"><span class="visually-hidden"> {texts.score} : </span>{formatNumber(score)}</span>}
        </>
      ) : (
        <>
          <Token id={meta.id} side={0} now={turn === 0} robot={game.robot === 0} plain={plain} own={game.tokens?.[0]} />
          {name}
          <Token id={meta.id} side={1} now={turn === 1} robot={game.robot === 1} plain={plain} own={game.tokens?.[1]} />
        </>
      )}
      <span class="visually-hidden">. {texts.again}</span>
    </button>
  );
}

/** One of the two players. Who plays has a ring and a dark ground; the hidden status says it in words. */
function Token({ id, side, now, robot, plain, own }: { id: string; side: 0 | 1; now: boolean; robot: boolean; plain?: boolean; own?: PlayerToken }) {
  const [light, shade] = own ? [own.light, own.shade] : sidesOf(id)[side];
  return (
    <span class={now ? 'g-token g-now' : 'g-token'} aria-hidden="true">
      <svg viewBox="0 0 64 84" style={{ '--c': light, '--s': shade }}>
        {own && !robot ? <path d={own.path} fill={light} stroke={shade} stroke-width="4" stroke-linejoin="round" /> : <use href={robot ? '#robot' : '#pawn-l'} />}
        {!robot && !plain && <use href="#f-smile" x="16" y="9" width="32" height="32" />}
      </svg>
    </span>
  );
}
