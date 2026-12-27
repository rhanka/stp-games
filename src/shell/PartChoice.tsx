import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { GameOption } from '../core/contract';
import { useConnection } from './loading/connection';
import { openings } from './loading/opening';
import { library } from './library';
import { results } from './results/store';
import { texts as roundTexts } from './roundTexts';
import { texts } from './startTexts';
import { Icon, StarIcon } from './theme/Icon';
import { painted, useCutPicture } from './theme/painted';

interface PartChoiceProps {
  /** The game, and its option that names the part. */
  id: string;
  option: GameOption;
  value: string;
  onChange(value: string): void;
  /** The levels, and the one chosen now: the results are those of the player at that level. */
  level: GameOption | null;
  chosen: string;
}

/** The parts of a game, each with its picture, its name and what the player has done there. */
export function PartChoice({ id, option, value, onChange, level, chosen }: PartChoiceProps) {
  const { online } = useConnection(() => {});
  // The chosen one comes to the middle of the row, with its neighbours seen on both sides: at once when the page opens or changes its size, as a
  // phone that turns does, and as the row slides when the player chooses.
  const row = useRef<HTMLFieldSetElement>(null);
  const place = useRef(0);
  place.current = option.choices.findIndex((choice) => choice.value === value);
  const opened = useRef(false);
  const show = (behavior: ScrollBehavior) => {
    const box = row.current;
    const card = box?.querySelectorAll('label')[place.current];
    if (!box || !card) return;
    const [all, one] = [box.getBoundingClientRect(), card.getBoundingClientRect()];
    box.scrollBy({ left: one.left + one.width / 2 - all.left - all.width / 2, behavior });
  };
  useLayoutEffect(() => {
    show(opened.current ? 'auto' : 'instant');
    opened.current = true;
  }, [value]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => show('instant'));
    observer.observe(row.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <fieldset ref={row} class="g-parts">
      <legend class="visually-hidden">{option.label}</legend>
      {option.choices.map(({ value: part, label }) => {
        const phase = library.state(`${id}/${part}`).value.phase;
        const isHere = phase === 'ready' || openings.part(id, part).value === 'open';
        return (
          <label key={part} class="g-choice">
            <input type="radio" name={option.id} value={part} checked={part === value} onChange={() => onChange(part)} />
            <span class={isHere || online ? 'g-plate g-part' : 'g-plate g-part g-away'}>
              <Picture name={`part-${id}-${part}`} />
              <span>{label}</span>
              <small>{isHere || online ? <Done id={id} part={part} level={level} chosen={chosen} /> : texts.needsConnection}</small>
              <span class="g-tick" aria-hidden="true"><Icon name="check" /></span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** One to three stars for the hardest level won, as on the levels themselves, then the best score at the level chosen now. */
function Done({ id, part, level, chosen }: { id: string; part: string } & Pick<PartChoiceProps, 'level' | 'chosen'>) {
  const levels = level?.choices ?? [];
  const won = levels.map(({ value }) => results.of(id, part, value)?.won).lastIndexOf(true);
  const { best, stars = 0 } = results.of(id, part, chosen) ?? {};
  const count = won < 0 ? stars : won + 1;
  if (!count && best === undefined) return <>{texts.untold}</>;
  return (
    <>
      {count > 0 && (
        <>
          <span class="g-rank" aria-hidden="true">{Array.from({ length: count }, (_, index) => <StarIcon key={index} />)}</span>
          <span class="visually-hidden"> {won >= 0 ? texts.wonAt(levels[won].label) : roundTexts.stars(count)} </span>
        </>
      )}
      {best !== undefined && <span>{texts.best(best)}</span>}
    </>
  );
}

/** Its place is kept while it comes, and when it does not. */
function Picture({ name }: { name: string }) {
  const [failed, setFailed] = useState(false);
  const [asked, wasCut] = useCutPicture();
  const address = painted.value?.[name];
  return <span class="g-view">{address && !failed && <img key={asked} alt="" src={address} onError={() => wasCut() || setFailed(true)} />}</span>;
}
