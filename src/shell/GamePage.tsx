import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule } from '../core/contract';
import { optionApplies } from '../core/options';
import { createSession } from '../core/session';
import { GameIntro } from './catalogue/GameIntro';
import { playedAs } from './catalogue/organise';
import { Button, Choice } from './components';
import { HowToPlay } from './HowToPlay';
import { learning } from './learning/store';
import { TimeUp } from './learning/TimeUp';
import { useClock } from './learning/useClock';
import { closureOf } from './limits/closure';
import { TimeLeft } from './limits/TimeText';
import { PlayScreen } from './PlayScreen';
import { GameRating } from './ratings/GameRating';
import { createRoundRules } from './roundPolicy';
import { catalogueHref } from './router';
import { useSettle } from './settle';
import { createStartForm } from './startForm';

/** Presentation and options of a game, then the round itself. */
export function GamePage({ module, games }: { module: GameModule; games: readonly GameModule[] }) {
  const { meta } = module;
  const form = useMemo(() => createStartForm(meta), [meta]);
  const rules = useMemo(() => createRoundRules(meta, form.options), [meta, form]);
  const session = useMemo(() => createSession(module, { policy: rules.policy }), [module, rules]);
  const options = form.options.value;
  const played = useMemo(() => playedAs(meta, options), [meta, options]);
  useEffect(() => () => session.stop(), [session]);

  const formElement = useRef<HTMLFormElement>(null);
  const given = useRef(false);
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
  const closure = inRound ? null : closureOf(learning.state.value, played, Date.now());
  const timed = !inRound && (learning.state.value.settings.on || learning.state.value.limits.settings.on);
  useClock(timed ? 30_000 : null); // midnight, a break or the evening opens or closes the game
  useEffect(() => {
    if (closure) learning.followClock(Date.now());
  });
  // A round can stop under the finger. The panels of a round have their own guard.
  useSettle(help || inRound ? null : closure ? 'time up' : 'start');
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
  if (inRound) {
    return (
      <PlayScreen
        meta={played}
        session={session}
        state={state}
        minutes={rules.minutes}
        onHelp={() => setHelp(true)}
        onView={(view) => form.choose('vue', view)}
      />
    );
  }
  if (closure) {
    return (
      <TimeUp
        meta={meta}
        games={games}
        closure={closure}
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
      <TimeLeft meta={played} />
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
