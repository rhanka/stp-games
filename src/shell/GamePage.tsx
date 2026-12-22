import { useEffect, useMemo, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { gameLanguage, language, localize, textIn } from '../core/i18n';
import { optionApplies, resolveOptions } from '../core/options';
import { createSession } from '../core/session';
import { Button, Choice } from './components';
import { PlayScreen } from './PlayScreen';
import { catalogueHref } from './router';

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
    return <PlayScreen meta={meta} session={session} state={state} />;
  }

  return (
    <main class="page">
      <p><a class="back" href={catalogueHref}>Tous les jeux</a></p>
      <h1>{meta.title}</h1>
      <p class="lead">{meta.summary}</p>
      {state.phase === 'refused' && <p class="notice" role="alert">{textIn(state.message, language.value)}</p>}
      {state.phase === 'failed' && <p class="notice" role="alert">Ce jeu a rencontré un problème et la partie s’est arrêtée.</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          session.start(options);
        }}
      >
        {meta.options?.filter((option) => optionApplies(option, options)).map((option) => (
          <Choice
            key={option.id}
            name={option.id}
            label={option.label}
            choices={option.choices}
            value={options[option.id]}
            onChange={(value) => setOptions({ ...options, [option.id]: value })}
          />
        ))}
        <Button type="submit" tone="primary">Jouer</Button>
      </form>
      <h2>Règles</h2>
      <ul class="rules">{meta.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
      <h2>Ce que l’on apprend</h2>
      <p>{meta.learning}</p>
    </main>
  );
}
