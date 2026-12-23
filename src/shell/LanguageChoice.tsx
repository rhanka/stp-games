import { useState } from 'preact/hooks';
import { type Language, language } from '../core/i18n';
import { Choice } from './components';
import { chooseLanguage } from './language';
import { texts } from './pageTexts';

/** Each language says its own name, and the title says both: whoever cannot read the page finds it. */
const NAMES: readonly { value: Language; label: string }[] = [{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }];

export function LanguageChoice() {
  const [failed, setFailed] = useState(false);
  return (
    <Choice
      name="language"
      label="Langue · Language"
      choices={[...NAMES]}
      value={language}
      note={failed ? texts.notKept : null}
      onChange={(value) => setFailed(!chooseLanguage(value as Language))}
    />
  );
}
