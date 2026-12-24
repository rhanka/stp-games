/** The weathers of a house: src/narrative/format.ts, `airs`. */
import { spoken } from '../../core/i18n';
import { Drawing, type Props, say } from '../parts';
import { airsOf } from '../rules';
import './airs.css';

const texts = spoken({ fr: { airs: 'Temps à ouvrir' }, en: { airs: 'Weathers to open' } });

/** The weathers that the player has: one is open at a time, in every place. */
export function Airs({ table, act }: Props) {
  const { value: play } = table.play;
  const own = airsOf(play);
  if (!own.length) return null;
  return (
    <div class="n-airs" role="group" aria-label={texts.airs}>
      {own.map((id) => (
        <button key={id} type="button" class="n-air" aria-pressed={play.air === id} onClick={() => act(() => table.air(id))}><Drawing table={table} id={id} />{say(table.scenario.facts[id].name!)}</button>
      ))}
    </div>
  );
}
