import { LANGUAGES, language, type Translated } from '../core/i18n';
import { chooseLanguage } from './language';
import { t } from './texts';

const names: Translated<string> = { fr: 'Français', en: 'English' };

/** Not on the end panel: `outcome.message` is written once, in the language of that moment. */
export function LanguageSwitch() {
  return (
    <div class="languages" role="group" aria-label={t().language}>
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          class="language"
          lang={code}
          aria-label={names[code]}
          aria-pressed={code === language.value}
          onClick={() => chooseLanguage(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
