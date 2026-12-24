import { useState } from 'preact/hooks';
import { AGES, type Age } from '../../core/ages';
import { Icon } from '../theme/Icon';
import { ageName, chosenAge, choiceOf, suits } from './age';
import type { GameCard } from './card';
import { texts } from './texts';

const CHOICES: readonly (Age | undefined)[] = [undefined, ...AGES];

/**
 * Whose games come first: one touch for an age, one touch for all of them again. `games`: null while some are still to come. The row then keeps its place
 * without being there: it could do nothing yet, and nothing moves when it comes.
 */
export function AgeChoice({ games }: { games: readonly GameCard[] | null }) {
  const age = chosenAge.value;
  const [touched, setTouched] = useState(false); // then the way back to all of them is said too
  return (
    <>
      <fieldset class={`g-chips g-age${games ? '' : ' g-to-come'}`}>
        <legend class="visually-hidden">{texts.age}</legend>
        {CHOICES.map((band) => {
          const { short, name } = choiceOf(band);
          return (
            <label key={band} class="g-choice">
              <input
                type="radio"
                name="age"
                aria-label={name}
                checked={band === age}
                onChange={() => {
                  chosenAge.value = band;
                  setTouched(true);
                }}
              />
              <span class="g-chip" aria-hidden="true">{short}<span class="g-tick"><Icon name="check" /></span></span>
            </label>
          );
        })}
      </fieldset>
      <p class="visually-hidden" role="status">
        {(age || touched) && games && texts.ageShown(age ? ageName(age) : texts.allAges, texts.count(games.filter(({ meta }) => suits(meta, age)).length))}
      </p>
    </>
  );
}
