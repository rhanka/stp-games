import { useEffect, useMemo, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { gameLanguage, language, localize, textIn } from '../core/i18n';
import { optionApplies, resolveOptions } from '../core/options';
import { createSession } from '../core/session';
import { Button, Choice } from './components';
import { LanguageSwitch } from './LanguageSwitch';
import { PlayScreen } from './PlayScreen';
import { catalogueHref } from './router';
import { t } from './texts';

/** Presentation and options of a game, then the round itself. */
export function GamePage({ module }: { module: GameModule }) {
  // Made once for the game, whatever the language: a change must not replace the round.
  const session = useMemo(() => createSession(module), [module]);
  const [options, setOptions] = useState(() => resolveOptions(module.meta));
  const lang = gameLanguage(module.meta, language.value);
  const meta = useMemo(() => localize(module.meta, lang), [module, lang]);
  useEffect(() => () => session.stop(), [session]);

  const state = session.state.value;
  if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'ended') {
    return <PlayScreen meta={meta} lang={lang} session={session} state={state} />;
  }

  return (
    <main class="page">
      <div class="page-top">
        <a class="back" href={catalogueHref}>{t().allGames}</a>
        <LanguageSwitch />
      </div>
      <h1 lang={lang}>{meta.title}</h1>
      <p class="lead" lang={lang}>{meta.summary}</p>
      {lang !== language.value && <p class="notice">{t().onlyFrench}</p>}
      {state.phase === 'refused' && <p class="notice" role="alert">{textIn(state.message, language.value)}</p>}
      {state.phase === 'failed' && <p class="notice" role="alert">{t().failed}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          session.start(options);
        }}
      >
        {meta.options?.filter((option) => optionApplies(option, options)).map((option) => (
          <Choice
            key={option.id}
            lang={lang}
            name={option.id}
            label={option.label}
            choices={option.choices}
            value={options[option.id]}
            onChange={(value) => setOptions({ ...options, [option.id]: value })}
          />
        ))}
        <Button type="submit" tone="primary">{t().play}</Button>
      </form>
      <h2>{t().rules}</h2>
      <ul class="rules" lang={lang}>{meta.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
      <h2>{t().learning}</h2>
      <p lang={lang}>{meta.learning}</p>
    </main>
  );
}
