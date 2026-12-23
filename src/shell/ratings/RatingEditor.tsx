import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Button } from '../components';
import { useHold } from '../hold';
import { StarsInput } from './Stars';
import { MAX_COMMENT, type Rating, type Stars } from './store';
import { texts } from './texts';

interface RatingEditorProps {
  initial?: Rating;
  /** For an editor that appears in the page. A dialog places the focus itself. */
  takeFocus?: boolean;
  onSave(rating: Rating): void;
  onCancel(): void;
}

/** Stars, which are needed, and a comment, which is not. Nothing is kept before "Enregistrer". */
export function RatingEditor({ initial, takeFocus = false, onSave, onCancel }: RatingEditorProps) {
  useHold();
  const [stars, setStars] = useState<Stars | undefined>(initial?.stars);
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [missing, setMissing] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();

  const focusStars = () => {
    const choices = [...form.current!.querySelectorAll('input')];
    (choices.find((choice) => choice.checked) ?? choices[0]).focus();
  };
  useEffect(() => {
    if (takeFocus) focusStars();
  }, []);

  return (
    <form
      ref={form}
      class="rating-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (stars) {
          onSave({ stars, comment });
          return;
        }
        setMissing(true);
        focusStars();
      }}
    >
      <StarsInput
        value={stars}
        errorId={missing ? `${id}-missing` : undefined}
        onChange={(chosen) => {
          setStars(chosen);
          setMissing(false);
        }}
      />
      {missing && <p class="rating-missing" id={`${id}-missing`} role="alert">{texts.missing}</p>}
      <div class="rating-comment-field">
        <label for={`${id}-comment`}>{texts.comment}</label>
        <p class="rating-privacy" id={`${id}-personal`}>{texts.personal}</p>
        <textarea
          id={`${id}-comment`}
          rows={4}
          maxLength={MAX_COMMENT}
          aria-describedby={`${id}-personal ${id}-counter`}
          value={comment}
          onInput={(event) => setComment(event.currentTarget.value)}
        />
        <p class="rating-counter" id={`${id}-counter`}>{texts.counter(comment.length, MAX_COMMENT)}</p>
        {/* The counter is not announced at each key, only its end. */}
        <p class="visually-hidden" role="status">{comment.length >= MAX_COMMENT && texts.full(MAX_COMMENT)}</p>
      </div>
      <p class="rating-privacy">{texts.privacy}</p>
      <div class="actions">
        <Button type="submit" tone="primary">{texts.save}</Button>
        <Button onClick={onCancel}>{texts.cancel}</Button>
      </div>
    </form>
  );
}
