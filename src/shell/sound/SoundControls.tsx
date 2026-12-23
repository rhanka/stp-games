import { Icon } from '../theme/Icon';
import { hearsEffects, hearsMusic, isHeard, settings } from './settings';
import { texts } from './texts';

/** The whole sound in one touch, before the first note. Its drawing and its word say what is there, never the colour alone. */
export function SoundButton() {
  const heard = isHeard(settings.state.value);
  return (
    <button type="button" class="g-round" onClick={settings.toggleAll}>
      <Icon name={heard ? 'sound' : 'mute'} /><span class="visually-hidden">{heard ? texts.mute : texts.unmute}</span>
    </button>
  );
}

const PARTS = [['music', hearsMusic], ['effects', hearsEffects]] as const;

/** Music and effects, each on or off. A tick says which ones are on. */
export function SoundChoice({ hideLegend = false }: { hideLegend?: boolean }) {
  const chosen = settings.state.value;
  return (
    <fieldset class="g-chips">
      <legend class={hideLegend ? 'visually-hidden' : undefined}>{texts.title}</legend>
      {PARTS.map(([name, hears]) => (
        <label key={name} class="g-choice">
          <input type="checkbox" checked={hears(chosen)} onChange={() => settings.toggle(name)} />
          <span class="g-chip"><Icon name={name} />{texts[name]}<span class="g-tick" aria-hidden="true"><Icon name="check" /></span></span>
        </label>
      ))}
    </fieldset>
  );
}
