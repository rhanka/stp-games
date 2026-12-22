import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { optionApplies, resolveOptions } from '../core/options';
import { createSession } from '../core/session';
import { GameIntro } from './catalogue/GameIntro';
import { Button, Choice } from './components';
import { shortage } from './learning/minutes';
import { MinutesLeft } from './learning/MinutesText';
import { learning } from './learning/store';
import { TimeUp } from './learning/TimeUp';
import { useClock } from './learning/useClock';
import { PlayScreen } from './PlayScreen';
import { createRoundRules } from './roundPolicy';
import { catalogueHref } from './router';

/** Presentation and options of a game, then the round itself. */
export function GamePage({ module, games }: { module: GameModule; games: readonly GameModule[] }) {
  const { meta } = module;
  const rules = useMemo(() => createRoundRules(meta), [meta]);
  const session = useMemo(() => createSession(module, { policy: rules.policy }), [module, rules]);
  const [options, setOptions] = useState(() => resolveOptions(meta));
  useEffect(() => () => session.stop(), [session]);

  const form = useRef<HTMLFormElement>(null);
  const given = useRef(false);
  useEffect(() => {
    if (!given.current || !form.current) return;
    given.current = false;
    form.current.querySelector<HTMLElement>('button[type="submit"]')?.focus();
  });

  const state = session.state.value;
  const inRound = state.phase === 'playing' || state.phase === 'paused' || state.phase === 'ended';
  // Not read during a round: the minutes change every second.
  const reason = !inRound && rules.minutes.limited.value ? shortage(learning.state.value, Date.now()) : null;
  useClock(reason ? 30_000 : null); // midnight opens the games again
  if (inRound) return <PlayScreen meta={meta} session={session} state={state} minutes={rules.minutes} />;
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
      <GameIntro module={module} />
      {rules.minutes.limited.value && <MinutesLeft />}
      {(state.phase === 'refused' || state.phase === 'stopped') && <p class="notice" role="alert">{state.message}</p>}
      {state.phase === 'failed' && <p class="notice" role="alert">Ce jeu a rencontré un problème et la partie s’est arrêtée.</p>}
      <form
        ref={form}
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
