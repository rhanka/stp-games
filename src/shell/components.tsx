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

interface ChoiceProps {
  /** Language of the labels. */
  lang: string;
  name: string;
  label: string;
  choices: { value: string; label: string }[];
  value: string;
  onChange(value: string): void;
}

/** One option of a game: native radio buttons shown side by side. */
export function Choice({ lang, name, label, choices, value, onChange }: ChoiceProps) {
  return (
    <fieldset class="choice" lang={lang}>
      <legend>{label}</legend>
      <div class="choice-items">
        {choices.map((choice) => (
          <label key={choice.value} class="choice-item">
            <input type="radio" name={name} value={choice.value} checked={choice.value === value} onChange={() => onChange(choice.value)} />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
