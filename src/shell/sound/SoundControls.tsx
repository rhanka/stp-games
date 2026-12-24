import { Icon } from '../theme/Icon';
import { hearsEffects, hearsMusic, hearsVoice, isHeard, settings } from './settings';
import { texts } from './texts';

/** The whole sound in one touch, before the first note. Its drawing and its word say what is there, never the colour alone. */
export function SoundButton({ voice }: { voice: boolean }) {
  const heard = isHeard(settings.state.value, voice);
  return (
    <button type="button" class="g-round" onClick={() => settings.toggleAll(voice)}>
      <Icon name={heard ? 'sound' : 'mute'} /><span class="visually-hidden">{heard ? texts.mute : texts.unmute}</span>
    </button>
  );
}

const PARTS = [['music', hearsMusic], ['effects', hearsEffects], ['voice', hearsVoice]] as const;

/** Music and effects, and the voice of a game that speaks, each on or off. A tick says which ones are on. */
export function SoundChoice({ hideLegend = false, music = true, voice }: { hideLegend?: boolean; music?: boolean; voice: boolean }) {
  const chosen = settings.state.value;
  return (
    <fieldset class="g-chips">
      <legend class={hideLegend ? 'visually-hidden' : undefined}>{texts.title}</legend>
      {PARTS.filter(([name]) => (voice || name !== 'voice') && (music || name !== 'music')).map(([name, hears]) => (
        <label key={name} class="g-choice">
          <input type="checkbox" checked={hears(chosen)} onChange={() => settings.toggle(name)} />
          <span class="g-chip"><Icon name={name} />{texts[name]}<span class="g-tick" aria-hidden="true"><Icon name="check" /></span></span>
        </label>
      ))}
      {voice && <small class="g-made">{texts.made}</small>}
    </fieldset>
  );
}
