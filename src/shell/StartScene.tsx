import { visualUnits } from '../core/words';
import type { ComponentChildren, Ref } from 'preact';
import { useState } from 'preact/hooks';
import type { GameOption } from '../core/contract';
import type { CardMeta } from './catalogue/card';
import { ageLook } from './ageLook';
import { Cover, Figure } from './catalogue/Cover';
import { PinButton } from './catalogue/PinButton';
import { charactersOf, isHeardIn, placeOf } from './look';
import { listHref } from './router';
import { solo } from './solo';
import { SoundButton } from './sound/SoundControls';
import { needsLines, type StartPlan } from './startPlan';
import { texts } from './startTexts';
import { Icon, Pawn, StarIcon } from './theme/Icon';
import { groundOf, inThisLight, painted, useCutPicture } from './theme/painted';

interface SceneProps {
  meta: CardMeta;
  showcase?: boolean;
  /** Leaves out the button of the rules: the game is not there yet. */
  onHelp?: () => void;
  helpButton?: Ref<HTMLButtonElement>;
  /** Under the name: what has just happened, what is left. */
  notes?: ComponentChildren;
  /** The three characters of the levels are there: their shadows fall on the ground. */
  characters?: boolean;
  /** The game speaks. */
  voice?: boolean;
  children?: ComponentChildren;
}

/** The place of a game: the same while it loads and once it is ready, so that nothing jumps. */
export function StartScene({ meta, onHelp, helpButton, notes, characters = false, voice = false, children, showcase }: SceneProps) {
  const place = placeOf(meta);
  return (
    <div class={showcase ? 'g-display' : 'g-scene'} style={meta.id === 'par-les-cornes'
      ? { '--cornes-box': groundOf('box-par-les-cornes', 'fixed') }
      : undefined}>
      <div
        class="g-place"
        aria-hidden="true"
        style={{ '--g-picture': groundOf(`place-${place}`), '--g-shade': characters ? groundOf(`shade-${place}-${charactersOf(meta)}`) : undefined }}
      />
      <div class="g-bar">
        {/* In an app of one game there is no list to go back to: the system back leaves the app. */}
        {!solo.peek() && <a class="g-round stays" href={listHref.value}><Icon name="back" /><span class="visually-hidden">{texts.back}</span></a>}
        {isHeardIn(meta) && <SoundButton voice={voice} />}
        {!solo.peek() && <PinButton meta={meta} wide />}
        {/* Keep the space of the help button while the game loads. */}
        {onHelp ? (
          <button ref={helpButton} type="button" class="g-round" onClick={onHelp}><Icon name="help" /><span class="visually-hidden">{texts.help}</span></button>
        ) : <span class="g-round" style={{ visibility: 'hidden' }} />}
      </div>
      <div class="g-name">
        <h1 class="g-title" style={{ '--g-letters': Math.max(visualUnits(meta.title), 10) }}>{meta.title}</h1>
        {notes}
      </div>
      {/* Not while the game loads: as the characters, it comes with the choices. */}
      {onHelp && !characters && !showcase && (meta.look?.figure
        ? <Figure id={meta.id} />
        // The horizon of an age has nothing of the game: its box stands on it.
        : ageLook.value && <span class="g-figure g-boxed" aria-hidden="true"><Cover id={meta.id} /></span>)}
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

type Characters = ReturnType<typeof charactersOf>;

const PAWNS = [['s', 'smile'], ['m', 'calm'], ['l', 'wink']] as const;

/** One of the three characters: painted, or drawn when its picture could not be loaded. */
function Character({ kind, index }: { kind: Characters; index: number }) {
  const [failed, setFailed] = useState<string>();
  const [asked, wasCut] = useCutPicture();
  if (painted.value === null) return null;
  const address = inThisLight(`level-${kind}-${index + 1}`);
  return address && address !== failed ? <img key={asked} alt="" src={address} onError={() => wasCut() || setFailed(address)} /> : <Pawn size={PAWNS[index][0]} face={PAWNS[index][1]} />;
}

/** The first choice of a game: three characters standing in its place, or slabs one under the other. */
export function LevelChoice({ characters, plan, beyond = null, ...props }: Omit<ChoiceProps, 'option'> & { characters: Characters; plan: StartPlan; beyond?: number | null }) {
  const { level: option, pawns, ranked, waiting } = plan;
  if (!option) return null;
  if (!pawns) return <Slabs option={option} waiting={waiting} beyond={beyond} {...props} />;
  return (
    <fieldset class="g-level" disabled={waiting}>
      <legend>{waiting ? texts.eachInTurn : option.label}</legend>
      {option.choices.map(({ value, label }, index) => (
        <label key={value} class="g-choice">
          <Radio option={option} choice={value} {...props} />
          <Character kind={characters} index={index} />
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

function Slabs({ option, waiting, beyond, ...props }: ChoiceProps & { waiting: boolean; beyond: number | null }) {
  const lines = option.rungs ? 'g-slabs g-many g-ladder' : option.choices.length > 4 ? 'g-slabs g-many' : 'g-slabs';
  const currentNum = Number(props.value);
  const inBeyond = option.beyond === true && /^[1-9]\d*$/.test(props.value) && currentNum > option.choices.length;
  const nextValue = inBeyond ? props.value : beyond !== null ? String(beyond) : null;
  return (
    <fieldset class={lines} disabled={waiting}>
      <legend>{waiting ? texts.eachInTurn : option.label}</legend>
      {option.choices.map(({ value, label }) => (
        <label key={value} class="g-choice">
          <Radio option={option} choice={value} {...props} />
          <span class="g-plate"><span>{label}</span><Tick /></span>
        </label>
      ))}
      {beyond !== null && nextValue !== null && (
        <label key="suite" class="g-choice g-suite">
          <Radio option={option} choice={nextValue} {...props} />
          <span class="g-plate"><span>{texts.suite} ({nextValue})</span><Tick /></span>
        </label>
      )}
    </fieldset>
  );
}

/** Two or three choices side by side, or more on several lines. */
export function Chips({ option, note: given, hideLegend = false, ...props }: ChoiceProps & { note?: string | null; hideLegend?: boolean }) {
  const note = given ?? option.choices.find(({ value }) => value === props.value)?.says;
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
