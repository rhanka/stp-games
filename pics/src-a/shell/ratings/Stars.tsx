import { useId } from 'preact/hooks';
import { STARS, type Stars } from './store';
import { texts } from './texts';

/** Filled or empty: the shape tells the number without the colour. */
function Star({ on }: { on: boolean }) {
  return (
    <svg class={on ? 'star star-on' : 'star'} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1L7.6 14 3 9.6l6.3-.8z" />
    </svg>
  );
}

/** The stars already given, on a card or on the page of a game. */
export function StarsShown({ stars, label }: { stars: Stars; label?: string }) {
  return (
    <span class="stars-shown">
      {label}
      <span class="visually-hidden">{label && ' : '}{texts.stars(stars)}</span>
      <span class="stars-row">{STARS.map((star) => <Star key={star} on={star <= stars} />)}</span>
    </span>
  );
}

interface StarsInputProps {
  value: Stars | undefined;
  onChange(stars: Stars): void;
  /** Id of the message shown when no star is chosen. */
  errorId?: string;
}

/** Native radio buttons under the stars: one touch, or the arrow keys, and "3 étoiles sur 5" for a screen reader. */
export function StarsInput({ value, onChange, errorId }: StarsInputProps) {
  const name = useId();
  return (
    <fieldset class="choice" aria-describedby={errorId}>
      <legend>{texts.howMany}</legend>
      <div class="stars-input">
        {STARS.map((stars) => (
          <label key={stars}>
            <input type="radio" name={name} value={stars} checked={stars === value} onChange={() => onChange(stars)} />
            <Star on={value !== undefined && stars <= value} />
            <span class="visually-hidden">{texts.stars(stars)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
