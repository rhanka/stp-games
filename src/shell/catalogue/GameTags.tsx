import type { GameMeta } from '../../core/contract';
import { Tag } from '../components';
import { categoryLabels, FOR_TWO } from './organise';

const players = { 1: '1 joueur', 2: '2 joueurs', '1-2': '1 ou 2 joueurs' } as const;

/** "À deux" is left out: the number of players already says it. */
export function GameTags({ meta }: { meta: GameMeta }) {
  return (
    <span class="game-tags">
      <Tag>{players[meta.players]}</Tag>
      {categoryLabels(meta).filter((label) => label !== FOR_TWO).map((label) => <Tag key={label}>{label}</Tag>)}
    </span>
  );
}
