import { useState } from 'preact/hooks';
import { learning } from '../learning/store';
import { t as learningTexts } from '../learning/texts';
import { Select } from '../Select';
import { CHOICES, parseGame, PRESETS, type Amount, type Amounts, type GameChoice, type LimitSettings, type Preset } from './limits';
import { t } from './texts';

/** The value of a list for "no limit". */
export const NONE = 'none';
export const valueOf = (minutes: number | null) => (minutes === null ? NONE : String(minutes));
export const minutesOf = (value: string) => (value === NONE ? null : Number(value));

/** The ready choice that has exactly these amounts, or null for amounts chosen one by one. */
export const presetOf = (amounts: Amounts): Preset | null =>
  (Object.keys(PRESETS) as Preset[]).find((name) =>
    Object.entries(PRESETS[name]).every(([amount, value]) => amounts[amount as Amount] === value)) ?? null;

/** An undefined field goes back to the game or to its level. */
export function chooseGame(settings: LimitSettings, id: string, part: GameChoice): LimitSettings {
  const { [id]: before, ...others } = settings.games;
  const choice = parseGame({ ...before, ...part });
  return { ...settings, games: Object.keys(choice).length > 0 ? { ...others, [id]: choice } : others };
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
