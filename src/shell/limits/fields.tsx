import { useState } from 'preact/hooks';
import { learning } from '../learning/store';
import { t as learningTexts } from '../learning/texts';
import { Select } from '../Select';
import { CHOICES, type LimitSettings } from './limits';
import { t } from './texts';

/** The value of a list for "no limit". */
export const NONE = 'none';
export const valueOf = (minutes: number | null) => (minutes === null ? NONE : String(minutes));
export const minutesOf = (value: string) => (value === NONE ? null : Number(value));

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
