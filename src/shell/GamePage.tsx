import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule, GameOption } from '../core/contract';
import { createSession } from '../core/session';
import type { GameCard } from './catalogue/card';
import { GameTags } from './catalogue/GameTags';
import { HowToPlay } from './HowToPlay';
import { shortage } from './learning/minutes';
import { MinutesLeft } from './learning/MinutesText';
import { learning } from './learning/store';
import { TimeUp } from './learning/TimeUp';
import { useClock } from './learning/useClock';
import { PlayScreen } from './PlayScreen';
import { GameRating } from './ratings/GameRating';
import { createRoundRules } from './roundPolicy';
import { createStartForm } from './startForm';
import { planStart } from './startPlan';
import { Chips, LevelChoice, StartScene } from './StartScene';
import { texts } from './startTexts';
import { Icon } from './theme/Icon';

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
  const settings = useRef<HTMLElement>(null);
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

  const plan = planStart(meta, options);
  const choose = (option: GameOption | null) => ({ value: option ? options[option.id] : '', onChange: (value: string) => option && form.choose(option.id, value) });
  return (
    <main class="g-theme g-start">
      <form
        ref={formElement}
        onSubmit={(event) => {
          event.preventDefault();
          session.start(options);
        }}
      >
        <StartScene
          meta={meta}
          helpButton={helpButton}
          onHelp={() => setHelp(true)}
          notes={(
            <>
              {(state.phase === 'refused' || state.phase === 'stopped') && <p class="notice" role="alert">{state.message}</p>}
              {state.phase === 'failed' && <p class="notice" role="alert">{texts.failed}</p>}
              {rules.minutes.limited.value && <MinutesLeft />}
            </>
          )}
        >
          <LevelChoice plan={plan} {...choose(plan.level)} />
          {plan.row && <Chips option={plan.row} {...choose(plan.row)} hideLegend />}
        </StartScene>
        {plan.settings.length > 0 && (
          <section ref={settings} class="g-panel g-settings" tabIndex={-1} aria-label={texts.settings}>
            <h2>{texts.settings}</h2>
            {plan.settings.map((option) => (
              <Chips key={option.id} option={option} note={option.id === 'vue' ? form.viewNote.value : null} {...choose(option)} />
            ))}
          </section>
        )}
        <div class="g-dock">
          {plan.settings.length > 0 && (
            <button
              type="button"
              class="g-round g-main"
              onClick={() => {
                settings.current?.scrollIntoView({ block: 'center' });
                settings.current?.focus({ preventScroll: true });
              }}
            >
              <Icon name="options" /><span class="visually-hidden">{texts.settings}</span>
            </button>
          )}
          <button type="submit" class="g-play"><Icon name="play" />{texts.play}</button>
        </div>
      </form>
      <div class="g-panel g-about-game">
        <p class="g-summary">{meta.summary}</p>
        <GameTags meta={meta} />
        <h2>{texts.rules}</h2>
        <ul class="rules">{meta.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        <h2>{texts.learning}</h2>
        <p>{meta.learning}</p>
        <GameRating meta={meta} />
      </div>
    </main>
  );
}
