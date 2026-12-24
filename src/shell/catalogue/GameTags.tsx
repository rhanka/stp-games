import { Tag } from '../components';
import { t } from '../learning/texts';
import { library } from '../library';
import { texts } from '../loading/texts';
import type { CardMeta } from './card';
import { agesOf } from './age';
import { categoryLabels, FOR_TWO, isEducational } from './organise';
import { texts as catalogueTexts } from './texts';

export const playersOf = (meta: CardMeta) => catalogueTexts.players[meta.players];

/** An open book. Always next to its word. */
export const EducationalIcon = () => (
  <svg class="educational-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zv13" />
  </svg>
);

/** "À deux" is left out: the number of players already says it. */
export function GameTags({ meta }: { meta: CardMeta }) {
  const ages = agesOf(meta);
  return (
    <span class="game-tags">
      {ages && <Tag>{ages}</Tag>}
      {isEducational(meta) && <Tag><EducationalIcon />{t().tag}</Tag>}
      <DownloadTag id={meta.id} />
      <Tag>{playersOf(meta)}</Tag>
      {categoryLabels(meta).filter((label) => label !== FOR_TWO).map((label) => <Tag key={label}>{label}</Tag>)}
    </span>
  );
}

/** Only for a large game: whether it is on this device, and its size otherwise. */
function DownloadTag({ id }: { id: string }) {
  if (!library.isLarge(id)) return null;
  const { phase } = library.state(id).value;
  return <Tag>{phase === 'ready' ? texts.here : phase === 'loading' ? texts.coming : texts.toDownload(library.total(id))}</Tag>;
}
