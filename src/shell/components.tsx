import type { ComponentChildren, JSX } from 'preact';

type ButtonProps = JSX.IntrinsicElements['button'] & { tone?: 'primary' | 'secondary' };

export function Button({ tone = 'secondary', ...props }: ButtonProps) {
  return <button type="button" class={`button button-${tone}`} {...props} />;
}

export function ButtonLink({ href, children }: { href: string; children: ComponentChildren }) {
  return <a class="button button-secondary" href={href}>{children}</a>;
}

export function Tag({ children }: { children: ComponentChildren }) {
  return <span class="tag">{children}</span>;
}

/** Letters of a name that keeps to one line beside a score, on a phone. */
const ONE_LINE = 10;

/** The name of the game above the canvas: whole, a longer one smaller and on two lines. */
export function BarTitle({ title }: { title: string }) {
  return <h1 class={title.length > ONE_LINE ? 'long' : undefined}>{title}</h1>;
}

export const MESSAGE_ID = 'message';

/** The one place for the texts of the moment, above the canvas. Its height never changes. */
export function Message({ children }: { children: ComponentChildren }) {
  return <div class="message" id={MESSAGE_ID}>{children}</div>;
}

interface ChoiceProps {
  name: string;
  label: string;
  choices: { value: string; label: string }[];
  value: string;
  /** One sentence under the choices. */
  note?: string | null;
  onChange(value: string): void;
}

/** One choice of a page for adults: native radio buttons shown side by side. */
export function Choice({ name, label, choices, value, note, onChange }: ChoiceProps) {
  const noteId = `${name}-note`;
  return (
    <fieldset class="choice" aria-describedby={note ? noteId : undefined}>
      <legend>{label}</legend>
      <div class="choice-items">
        {choices.map((choice) => (
          <label key={choice.value} class="choice-item">
            <input type="radio" name={name} value={choice.value} checked={choice.value === value} onChange={() => onChange(choice.value)} />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
      {note && <p class="hint" id={noteId}>{note}</p>}
    </fieldset>
  );
}
