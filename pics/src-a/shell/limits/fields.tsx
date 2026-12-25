import { useId, useState } from 'preact/hooks';
import { learning } from '../learning/store';
import { t as learningTexts } from '../learning/texts';
import { CHOICES, type LimitSettings } from './limits';
import { t } from './texts';

/** The value of a list for "no limit". */
export const NONE = 'none';
export const valueOf = (minutes: number | null) => (minutes === null ? NONE : String(minutes));
export const minutesOf = (value: string) => (value === NONE ? null : Number(value));

interface SelectProps {
  /** Said before the label by a screen reader only. */
  about?: string;
  label: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
  disabled?: boolean;
  onChange(value: string): void;
}

export function Select({ about, label, value, options, disabled, onChange }: SelectProps) {
  const id = useId();
  return (
    <div>
      <label for={id}>{about && <span class="visually-hidden">{`${about}, `}</span>}{label}</label>
      <select id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map(([choice, text]) => <option key={choice} value={choice}>{text}</option>)}
      </select>
    </div>
  );
}

/** Changes the settings from what the device holds now, and says that it is done. */
export function useLimitSettings() {
  const { settings } = learning.state.value.limits;
  const [news, setNews] = useState('');
  const change = (next: (latest: LimitSettings) => LimitSettings) => {
    learning.limit((limits) => ({ ...limits, settings: next(limits.settings) }));
    setNews(learningTexts().settings.saved);
  };
  return { settings, change, news };
}

type Change = ReturnType<typeof useLimitSettings>['change'];

/** The bedtime, and whether the evening closes the calm games too. */
export function Evening({ settings, change }: { settings: LimitSettings; change: Change }) {
  const texts = t();
  return (
    <>
      <div class="amounts limits-amounts">
        <Select
          label={texts.bed}
          value={valueOf(settings.bed)}
          options={[[NONE, texts.noBed], ...CHOICES.bed.map((time) => [String(time), texts.clock(time)] as const)]}
          onChange={(value) => change((latest) => ({ ...latest, bed: minutesOf(value) }))}
        />
      </div>
      <label class="switch">
        <input
          type="checkbox"
          checked={settings.calmToo}
          disabled={settings.bed === null}
          onChange={(event) => {
            const calmToo = event.currentTarget.checked;
            change((latest) => ({ ...latest, calmToo }));
          }}
        />
        {texts.calmToo}
      </label>
    </>
  );
}
