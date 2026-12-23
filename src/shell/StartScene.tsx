import type { ComponentChildren, Ref } from 'preact';
import type { GameOption } from '../core/contract';
import { bandOf } from './catalogue/bands';
import type { CardMeta } from './catalogue/card';
import { Cover } from './catalogue/Cover';
import { PinButton } from './catalogue/PinButton';
import { listHref } from './router';
import { needsLines, type StartPlan } from './startPlan';
import { texts } from './startTexts';
import { Icon, Pawn, StarIcon } from './theme/Icon';

interface SceneProps {
  meta: CardMeta;
  /** Leaves out the button of the rules: the game is not there yet. */
  onHelp?: () => void;
  helpButton?: Ref<HTMLButtonElement>;
  /** Under the name: what has just happened, what is left. */
  notes?: ComponentChildren;
  children?: ComponentChildren;
}

/** The table of a game, with its box: the same while it loads and once it is ready, so that nothing jumps. */
export function StartScene({ meta, onHelp, helpButton, notes, children }: SceneProps) {
  return (
    <div class="g-scene" style={{ '--g-band': bandOf(meta.id) }}>
      <div class="g-room" aria-hidden="true">
        <span class="g-window" />
        <span class="g-floor" />
        <span class="g-stand"><Cover id={meta.id} large print /></span>
      </div>
      <div class="g-bar">
        <a class="g-round" href={listHref.value}><Icon name="back" /><span class="visually-hidden">{texts.back}</span></a>
        <PinButton meta={meta} wide />
        {onHelp && (
          <button ref={helpButton} type="button" class="g-round" onClick={onHelp}><Icon name="help" /><span class="visually-hidden">{texts.help}</span></button>
        )}
      </div>
      <div class="g-name">
        <h1 class="g-title" style={{ '--g-letters': Math.max(meta.title.length, 10) }}>{meta.title}</h1>
        {notes}
      </div>
      {children}
    </div>
  );
}

interface ChoiceProps {
  option: GameOption;
  value: string;
  onChange(value: string): void;
}

const Tick = () => <span class="g-tick" aria-hidden="true"><Icon name="check" /></span>;

function Radio({ option, value, choice, onChange }: ChoiceProps & { choice: string }) {
  return <input type="radio" name={option.id} value={choice} checked={choice === value} onChange={() => onChange(choice)} />;
}

const PAWNS = [['s', 'smile'], ['m', 'calm'], ['l', 'wink']] as const;

/** The first choice of a game: three pawns on the table, or slabs one under the other. */
export function LevelChoice({ plan, ...props }: Omit<ChoiceProps, 'option'> & { plan: StartPlan }) {
  const { level: option, pawns, ranked, waiting } = plan;
  if (!option) return null;
  if (!pawns) return <Slabs option={option} {...props} />;
  return (
    <fieldset class="g-level" disabled={waiting !== null}>
      <legend>{waiting ? texts[waiting] : option.label}</legend>
      {option.choices.map(({ value, label }, index) => (
        <label key={value} class="g-choice">
          <Radio option={option} choice={value} {...props} />
          <Pawn size={PAWNS[index][0]} face={PAWNS[index][1]} />
          <span class="g-plate">
            <span>{label}</span>
            {ranked && <span class="g-rank" aria-hidden="true">{Array.from({ length: index + 1 }, (_, star) => <StarIcon key={star} />)}</span>}
            <Tick />
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function Slabs({ option, ...props }: ChoiceProps) {
  return (
    <fieldset class="g-slabs">
      <legend>{option.label}</legend>
      {option.choices.map(({ value, label }) => (
        <label key={value} class="g-choice">
          <Radio option={option} choice={value} {...props} />
          <span class="g-plate"><span>{label}</span><Tick /></span>
        </label>
      ))}
    </fieldset>
  );
}

/** Two or three choices side by side, or more on several lines. */
export function Chips({ option, note, hideLegend = false, ...props }: ChoiceProps & { note?: string | null; hideLegend?: boolean }) {
  const noteId = `${option.id}-note`;
  return (
    <fieldset class={needsLines(option) ? 'g-chips g-many' : 'g-chips'} aria-describedby={note ? noteId : undefined}>
      <legend class={hideLegend ? 'visually-hidden' : undefined}>{option.label}</legend>
      {option.choices.map(({ value, label }) => (
        <label key={value} class="g-choice">
          <Radio option={option} choice={value} {...props} />
          <span class="g-chip">{label}<Tick /></span>
        </label>
      ))}
      {note && <p class="g-note" id={noteId}>{note}</p>}
    </fieldset>
  );
}
