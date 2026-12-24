import { AGES, type Age } from '../../core/ages';
import { Icon } from '../theme/Icon';
import { ageName, agesShort, chosenAge, suits } from './age';
import type { GameCard } from './card';
import { texts } from './texts';

/** Whose games come first: one touch for an age, one touch for all of them again. `games`: those that are here, or null while some are still to come. */
export function AgeChoice({ games }: { games: readonly GameCard[] | null }) {
  const age = chosenAge.value;
  const choices: readonly (Age | undefined)[] = [undefined, ...AGES];
  return (
    <>
      <fieldset class="g-chips g-age">
        <legend class="visually-hidden">{texts.age}</legend>
        {choices.map((band) => (
          <label key={band} class="g-choice">
            <input type="radio" name="age" aria-label={band ? ageName(band) : texts.allAges} checked={band === age} onChange={() => void (chosenAge.value = band)} />
            <span class="g-chip" aria-hidden="true">{!band ? texts.allShort : band === '11-14' ? texts.teens : agesShort({ look: { ages: [band] } })}<span class="g-tick"><Icon name="check" /></span></span>
          </label>
        ))}
      </fieldset>
      <p class="visually-hidden" role="status">{age && games && texts.ageShown(ageName(age), texts.count(games.filter(({ meta }) => suits(meta, age)).length))}</p>
    </>
  );
}
