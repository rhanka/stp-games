import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { optionApplies } from '../core/options';
import { createSession } from '../core/session';
import { GameIntro } from './catalogue/GameIntro';
import { rememberRounds } from './catalogue/preferences';
import { Button, Choice } from './components';
import { HowToPlay } from './HowToPlay';
import { PlayScreen } from './PlayScreen';
import { GameRating } from './ratings/GameRating';
import { createStartForm } from './startForm';
import { catalogueHref } from './router';

/** Presentation and options of a game, then the round itself. */
export function GamePage({ module }: { module: GameModule }) {
  const { meta } = module;
  const session = useMemo(() => createSession(module, { policy: rememberRounds }), [module]);
  const form = useMemo(() => createStartForm(meta), [meta]);
  const options = form.options.value;
  useEffect(() => () => session.stop(), [session]);

  const [help, setHelp] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  const helpShown = useRef(false);
  useEffect(() => {
    // The focus comes back to the button that opened the help. The pause panel places its own.
    if (!help && helpShown.current) helpButton.current?.focus();
    helpShown.current = help;
  }, [help]);

  const state = session.state.value;
  const inRound = state.phase === 'playing' || state.phase === 'paused' || state.phase === 'ended';
  if (help) {
    return (
      <HowToPlay
        module={module}
        view={options.vue}
        playLabel={inRound ? 'Reprendre' : 'Jouer'}
        onPlay={() => {
          setHelp(false);
          if (inRound) session.resume();
          else session.start(options);
        }}
        onLeave={() => setHelp(false)}
      />
    );
  }
  if (inRound) return <PlayScreen meta={meta} session={session} state={state} onHelp={() => setHelp(true)} />;

  return (
    <main class="page">
      <p><a class="back" href={catalogueHref}>Tous les jeux</a></p>
      <h1>{meta.title}</h1>
      <p class="lead">{meta.summary}</p>
      <GameIntro module={module} />
      {state.phase === 'refused' && <p class="notice" role="alert">{state.message}</p>}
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
            note={option.id === 'vue' ? form.viewNote.value : null}
            onChange={(value) => form.choose(option.id, value)}
          />
        ))}
        <div class="actions">
          <Button type="submit" tone="primary">Jouer</Button>
          <button ref={helpButton} type="button" class="button button-secondary" onClick={() => setHelp(true)}>Comment jouer</button>
        </div>
      </form>
      <h2>Règles</h2>
      <ul class="rules">{meta.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
      <h2>Ce que l’on apprend</h2>
      <p>{meta.learning}</p>
      <GameRating meta={meta} />
    </main>
  );
}
