import './limits.css';
import { useEffect, useRef } from 'preact/hooks';
import { Choice } from '../components';
import { useHold } from '../hold';
import { Evening, useLimitSettings } from './fields';
import { BEFORE_BED, PRESETS, presetOf, type LimitSettings, type Preset } from './limits';
import { t } from './texts';

/** The rules in force, in sentences. */
function summaryOf({ bed, morning, calmToo, games, ...amounts }: LimitSettings): string[] {
  const texts = t().summary;
  const { goVery, goLively, rest, very, lively, together } = amounts;
  const rules = [
    goVery !== null && texts.goVery(goVery),
    goLively !== null && texts.goLively(goLively),
    (goVery !== null || goLively !== null) && texts.rest(rest),
    very !== null && texts.very(very),
    lively !== null && texts.lively(lively),
    together !== null && texts.together(together),
    bed !== null && texts[calmToo ? 'night' : 'evening'](bed - BEFORE_BED, morning),
  ].filter((rule) => rule !== false);
  const own = Object.keys(games).length;
  return [...(rules.length > 0 ? rules : [texts.none]), texts.calm, ...(own > 0 ? [texts.own(own)] : [])];
}

/** The time limits in the settings of the parents: on or off, three ready choices, the bedtime, and the way to the page that adjusts. */
export function LimitsPanel({ back, onAdjust }: { back: boolean; onAdjust(): void }) {
  useHold();
  const { settings, change, news } = useLimitSettings();
  const texts = t();
  const adjust = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (back) adjust.current?.focus();
  }, []);
  const preset = presetOf(settings);

  return (
    <>
      <h2>{texts.title}</h2>
      <p>{texts.intro}</p>
      <label class="switch">
        <input
          type="checkbox"
          checked={settings.on}
          onChange={(event) => {
            const on = event.currentTarget.checked;
            change((latest) => ({ ...latest, on }));
          }}
        />
        {texts.on}
      </label>
      {settings.on && (
        <>
          <Choice
            name="limits"
            label={texts.presets}
            choices={(Object.keys(PRESETS) as Preset[]).map((value) => ({ value, label: texts.preset[value] }))}
            value={preset ?? ''}
            note={preset ? null : texts.custom}
            onChange={(value) => change((latest) => ({ ...latest, ...PRESETS[value as Preset] }))}
          />
          <Evening settings={settings} change={change} />
          <ul class="rules">{summaryOf(settings).map((rule) => <li key={rule}>{rule}</li>)}</ul>
          <p>{texts.proposals}</p>
          <p class="help">{texts.guide}</p>
          <p><button ref={adjust} type="button" class="button button-secondary" onClick={onAdjust}>{texts.adjust}</button></p>
        </>
      )}
      <p class="saved" role="status">{news}</p>
    </>
  );
}
