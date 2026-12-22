import type { GameMeta } from '../../core/contract';
import { Tag } from '../components';
import { t } from '../learning/texts';
import { categoryLabels, FOR_TWO, isEducational } from './organise';

const players = { 1: '1 joueur', 2: '2 joueurs', '1-2': '1 ou 2 joueurs' } as const;

/** An open book. Always next to its word. */
export const EducationalIcon = () => (
  <svg class="educational-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zv13" />
  </svg>
);

/** "À deux" is left out: the number of players already says it. */
export function GameTags({ meta }: { meta: GameMeta }) {
  return (
    <span class="game-tags">
      {isEducational(meta) && <Tag><EducationalIcon />{t().tag}</Tag>}
      <Tag>{players[meta.players]}</Tag>
      {categoryLabels(meta).filter((label) => label !== FOR_TWO).map((label) => <Tag key={label}>{label}</Tag>)}
    </span>
  );
}
