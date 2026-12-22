import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { optionApplies } from '../core/options';
import { createSession } from '../core/session';
import type { GameCard } from './catalogue/card';
import { GameIntro } from './catalogue/GameIntro';
import { Button, Choice } from './components';
import { HowToPlay } from './HowToPlay';
import { shortage } from './learning/minutes';
import { MinutesLeft } from './learning/MinutesText';
import { learning } from './learning/store';
import { TimeUp } from './learning/TimeUp';
import { useClock } from './learning/useClock';
import { PlayScreen } from './PlayScreen';
import { GameRating } from './ratings/GameRating';
import { createRoundRules } from './roundPolicy';
import { catalogueHref } from './router';
import { createStartForm } from './startForm';

interface GamePageProps {
  module: GameModule;
  games: readonly GameCard[];
  /** The player has waited for this page: the focus goes to its first button. */
  takeFocus?: boolean;
}

/** Presentation and options of a game, then the round itself. */
export function GamePage({ module, games, takeFocus = false }: GamePageProps) {
  const { meta } = module;
  const rules = useMemo(() => createRoundRules(meta), [meta]);
  const session = useMemo(() => createSession(module, { policy: rules.policy }), [module, rules]);
  const form = useMemo(() => createStartForm(meta), [meta]);
  const options = form.options.value;
  useEffect(() => () => session.stop(), [session]);

  const formElement = useRef<HTMLFormElement>(null);
  const given = useRef(takeFocus);
  useEffect(() => {
    if (!given.current || !formElement.current) return;
    given.current = false;
    formElement.current.querySelector<HTMLElement>('button[type="submit"]')?.focus();
  });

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
  // Not read during a round: the minutes change every second.
  const reason = !inRound && rules.minutes.limited.value ? shortage(learning.state.value, Date.now()) : null;
  useClock(reason ? 30_000 : null); // midnight opens the games again
  if (help) {
    // The tutorial has its own session, without the rules of a round: it neither uses nor earns minutes.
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
  if (inRound) return <PlayScreen meta={meta} session={session} state={state} minutes={rules.minutes} onHelp={() => setHelp(true)} />;
  if (reason) {
    return (
      <TimeUp
        meta={meta}
        games={games}
        reason={reason}
        stopped={state.phase === 'stopped' ? state : null}
        asked={state.phase !== 'idle'}
        onGiven={() => {
          given.current = true;
        }}
        onLeave={session.stop} // forgets the refusal
      />
    );
  }

  return (
    <main class="page">
      <p><a class="back" href={catalogueHref}>Tous les jeux</a></p>
      <h1>{meta.title}</h1>
      <p class="lead">{meta.summary}</p>
      <GameIntro meta={meta} />
      {rules.minutes.limited.value && <MinutesLeft />}
      {(state.phase === 'refused' || state.phase === 'stopped') && <p class="notice" role="alert">{state.message}</p>}
      {state.phase === 'failed' && <p class="notice" role="alert">Ce jeu a rencontré un problème et la partie s’est arrêtée.</p>}
      <form
        ref={formElement}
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
