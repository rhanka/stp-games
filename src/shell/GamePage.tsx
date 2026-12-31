import { computed, effect } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule, GameOption } from '../core/contract';
import { optionApplies } from '../core/options';
import { lacksLook, partOf, skinOf } from '../core/parts';
import { createSession } from '../core/session';
import { rulesFor } from '../core/words';
import { startScreen } from './autoUpdate';
import { chosenAge } from './catalogue/age';
import type { GameCard } from './catalogue/card';
import { GameTags } from './catalogue/GameTags';
import { playedAs } from './catalogue/organise';
import { HowToPlay } from './HowToPlay';
import { learning } from './learning/store';
import { t } from './learning/texts';
import { exhibit, hasRecordedVoice, imageControls, recordedVoice, winBar } from './loadRest';
import { TimeUp } from './learning/TimeUp';
import { useClock } from './learning/useClock';
import { closureOf } from './limits/closure';
import { TimeLeft } from './limits/TimeText';
import { ChosenPart } from './loading/ChosenPart';
import { useConnection } from './loading/connection';
import { openings } from './loading/opening';
import { charactersOf, isHeardIn, worldOf } from './look';
import { viewNews } from './openView';
import { texts as pageTexts } from './pageTexts';
import { PartChoice } from './PartChoice';
import { PlayScreen } from './PlayScreen';
import { GameRating } from './ratings/GameRating';
import { followResults } from './results/store';
import { createRoundRules } from './roundPolicy';
import { parentsHref, switchViewClick } from './router';
import { followSaved, saved } from './saved';
import { useSettle } from './settle';
import { followPage, followRound } from './sound/round';
import { hearsVoice, settings as soundSettings } from './sound/settings';
import { sound } from './sound/sound';
import { SoundChoice } from './sound/SoundControls';
import { solo } from './solo';
import type { Voice } from '../voice/voice';
import { createStartForm, followFailure } from './startForm';
import { levelRank, planStart } from './startPlan';
import { Chips, LevelChoice, StartScene } from './StartScene';
import { texts } from './startTexts';
import { Icon } from './theme/Icon';
import { SoloUpdateNotice } from './UpdateNotice';

const speaks = computed(() => hearsVoice(soundSettings.state.value));

interface GamePageProps {
  module: GameModule;
  games: readonly GameCard[];
  /** The player has waited for this page: the focus goes to its first button. */
  takeFocus?: boolean;
}

/** Presentation and options of a game, then the round itself. */
export function GamePage({ module, games, takeFocus = false }: GamePageProps) {
  const { meta } = module;
  // In an app of one game, the settings that the catalogue usually leads to stay reachable from here.
  const alone = solo.peek();
  // The numbered game opens only once its level controls are ready.
  const levels = useMemo(() => winBar.peek(), [module]);
  const form = useMemo(() => {
    const kept = saved.of(meta.id);
    const age = chosenAge.peek();
    return createStartForm(meta, age, kept.round?.options, undefined, levels?.initialLevel(module, kept, age));
  }, [meta, levels]);
  const rules = useMemo(() => createRoundRules(meta, form.options), [meta, form]);
  const spoken = useRef<Voice | null>(null);
  const session = useMemo(() => createSession(module, {
    policy: rules.policy, sound: sound.effect, note: sound.note, hold: sound.hold, beat: sound.beat,
    progress: () => saved.of(meta.id).progress ?? '', acted: () => spoken.current?.acted(),
  }), [module, rules]);
  const options = form.options.value;
  const played = useMemo(() => playedAs(meta, options), [meta, options]);
  useEffect(() => () => session.stop(), [session]);
  useEffect(() => followFailure(meta, saved), [meta]);
  useEffect(() => (isHeardIn(meta) ? followRound(session, (game) => worldOf(meta, game.place, chosenAge.peek()), sound) : undefined), [session, meta]);
  useEffect(() => followPage(sound), []);
  useEffect(() => followSaved(session, meta.id, saved), [session, meta]);
  useEffect(() => followResults(session, meta), [session, meta]);
  const kept = saved.of(meta.id);
  const { round, progress = '' } = kept;
  // Before the round: the browser needs time to give its voices.
  useEffect(() => {
    const voice = (spoken.current = module.voice?.create({
      id: meta.id, start: module.voice.start, session, allowed: speaks, lower: sound.lower,
      recording: hasRecordedVoice(meta.id) ? recordedVoice.peek()?.recordingsForHop() : undefined,
    }) ?? null);
    return () => voice?.dispose();
  }, [module, session, meta]);
  /** The part that these options need. The round starts once it is there. */
  const part = partOf(module, options);
  const isHere = (value: string | undefined) => value === undefined || openings.part(meta.id, value).value === 'open';
  const isReady = isHere(part);
  /** The saved round goes on with its own options, so with its own part, whatever the form shows: only its look can be another one. */
  const keptOptions = round && (module.restoreRound?.(round.options, round.position) ?? round.options);
  const left = keptOptions && form.ofKept(keptOptions);
  const leftPart = left && partOf(module, left);
  const canResume = round ? isHere(leftPart) : isReady;
  const path = meta.levelPaths;
  const levelOption = path && planStart(meta, options).level;
  const fresh = !!keptOptions && (!form.matchesRound(keptOptions) || !!(path && left && levelOption &&
    (left[path.mode] !== options[path.mode] || left[levelOption.id] !== options[levelOption.id])));
  /** The look that these options need. No round waits for it. */
  const skin = skinOf(module, fresh ? options : left ?? options);
  useEffect(() => void (skin !== undefined && openings.askPart(meta.id, skin)), [meta, skin]);
  useConnection((begun) => skin !== undefined && openings.askPartAgain(meta.id, skin, begun));
  const start = () => {
    if (isReady) session.start(options);
  };
  const resume = () => {
    if (!round) start();
    else if (canResume) session.start(left!, round.position);
  };
  const startAgain = () => {
    if (!isReady) return;
    saved.forgetRound(meta.id);
    start();
  };
  const play = fresh ? startAgain : resume;
  const [asksErase, setAsksErase] = useState(false);

  const formElement = useRef<HTMLFormElement>(null);
  const given = useRef(takeFocus);
  useEffect(() => {
    if (!given.current || !formElement.current) return;
    given.current = false;
    formElement.current.querySelector<HTMLElement>('button[type="submit"]')?.focus();
  });

  /** The notice of a part has gone with the focus: it goes to the round, or to the choice while the round still waits for something else. */
  const toRound = () => {
    const play = formElement.current?.querySelector<HTMLButtonElement>('button[type="submit"]');
    (play?.disabled ? formElement.current!.querySelector<HTMLElement>('input:checked') : play)?.focus();
  };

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
  useEffect(() => effect(() => {
    if (state.phase === 'playing' && state.game.showLevels?.value) session.stop();
  }), [session, state]);
  const inRound = state.phase === 'playing' || state.phase === 'paused' || state.phase === 'ended';
  /** A round on screen without its look says so, however it began, again after the help, and asks for the look again: the next one may have it. */
  const plain = !help && (state.phase === 'playing' || state.phase === 'paused') && lacksLook(state.game) ? state.game : null;
  useEffect(() => {
    if (!plain) {
      if (viewNews.peek() === pageTexts.noLook) viewNews.value = null; // of the round before
      return;
    }
    void openings.askPart(meta.id, skinOf(module, session.options())!);
    // Said once, after the news that is there already.
    let said = false;
    return effect(() => {
      if (said || (viewNews.value ?? pageTexts.noLook) !== pageTexts.noLook) return;
      said = true;
      viewNews.value = pageTexts.noLook;
    });
  }, [plain]);
  // Not read during a round: the minutes change every second.
  const closure = inRound ? null : closureOf(learning.state.value, played, Date.now());
  const timed = !inRound && (learning.state.value.settings.on || learning.state.value.limits.settings.on);
  useClock(timed ? 30_000 : null); // midnight, a break or the evening opens or closes the game
  useEffect(() => {
    if (closure) learning.followClock(Date.now());
  });
  // A round can stop under the finger. The panels of a round have their own guard.
  // The first one takes the place of the loading, on the same page: the bar has not moved.
  const isOpened = useRef(false);
  const firstStart = !isOpened.current && !closure;
  useSettle(help || inRound ? null : closure ? 'time up' : 'start', firstStart, firstStart);
  useEffect(() => {
    isOpened.current = true;
  }, []);
  // The start screen is the one idle place of an app of one game where an update can be offered:
  // the catalogue never shows there. The guard is asked again when the player presses the button.
  const onStart = !help && !inRound && !closure;
  useLayoutEffect(() => {
    startScreen.value = onStart;
    return () => {
      startScreen.value = false;
    };
  }, [onStart]);
  if (help) {
    const own = inRound ? session.options() : fresh ? options : left ?? options;
    const [explained, look] = [partOf(module, own), skinOf(module, own)];
    // The tutorial has its own session, without the rules of a round: it neither uses nor earns minutes.
    return (
      <HowToPlay
        module={module}
        view={options.vue}
        part={isHere(explained) ? explained : undefined} // one that is still on its way leaves its place to the first one
        skin={isHere(look) ? look : undefined}
        playLabel={inRound || (round && !fresh) ? texts.resume : fresh ? texts.fromStart : texts.play}
        onPlay={() => {
          setHelp(false);
          if (inRound) session.resume();
          else play();
        }}
        onLeave={() => setHelp(false)}
      />
    );
  }
  if (inRound) {
    // Those of the round: a saved one can have others than the form.
    const own = session.options();
    const rank = levelRank(meta, own);
    const WinBar = state.phase === 'ended' && state.outcome.result === 'won' && levels?.isLevelLadder(meta, own) ? levels.LevelWinBar : null;
    return (
      <PlayScreen
        meta={played}
        session={session}
        state={state}
        voice={spoken.current}
        minutes={rules.minutes}
        rank={rank}
        levelWin={WinBar && rank && (
          <WinBar key={session.round()} module={module} meta={played} session={session} minutes={rules.minutes}
            label={state.game.chapter?.value.count ?? rank.label} choose={form.choose} />
        )}
        onEasier={() => {
          if (rank?.easier) form.choose(rank.easier.option, rank.easier.value);
          session.start({ ...own, ...(rank?.easier && { [rank.easier.option]: rank.easier.value }) });
        }}
        onHelp={() => setHelp(true)}
        onView={(view) => {
          form.choose('vue', view);
          saved.keepView(meta.id, view);
        }}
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

  const plan = planStart(meta, options);
  const beyond = levels?.beyondLevel(module, kept, options);
  const spec = meta.showcase;
  const Showcase = spec && module.createShowcase && exhibit.value?.Showcase;
  const ChoicePanel = module.startChoice?.Panel;
  const choice = ChoicePanel && meta.options?.find(option => option.id === module.startChoice?.option);
  const settingsRows = choice
    ? (meta.options ?? []).filter(o => o !== choice && o !== plan.part && optionApplies(o, options))
    : Showcase && spec
      ? (meta.options ?? []).filter(o => o !== plan.part && o.id !== spec.option && o.id !== spec.paintOption && !spec.rows?.includes(o.id) && optionApplies(o, options))
      : plan.settings;
  const submit = fresh ? texts.fromStart : round ? texts.resume : texts.play;
  const resumeIcon = <span class="g-resume"><Icon name="pause" /><Icon name="play" /></span>;
  const hasSettings = settingsRows.length > 0 || isHeardIn(meta) || module.scene !== undefined;
  const ImageSetting = imageControls.value?.ImageSetting;
  const won = path && levels?.wonSet(module, kept);
  const choose = (option: GameOption | null) => ({
    value: option ? options[option.id] : '',
    onChange: (value: string) => {
      if (!option) return;
      form.choose(option.id, value);
      if (path?.mode === option.id && levelOption && won && levels) {
        const first = keptOptions?.[path.mode] === value ? keptOptions : levels.firstUnwonRung(meta, { ...options, [path.mode]: value }, won);
        form.choose(levelOption.id, first?.[levelOption.id] ?? levelOption.default);
      }
    },
  });
  const LevelMap = path && levels?.LevelMap;
  const parts = plan.part && plan.part !== choice && <PartChoice id={meta.id} option={plan.part} level={plan.level} chosen={plan.level ? options[plan.level.id] : ''} {...choose(plan.part)} />;
  const settingsPanel = hasSettings && (
    <section ref={settings} class="g-panel g-settings" tabIndex={-1} aria-label={texts.settings}>
      <h2>{texts.settings}</h2>
      {settingsRows.map((option) => (
        <Chips key={option.id} option={option} note={option.id === 'vue' ? form.viewNote.value : null} {...choose(option)} />
      ))}
      {module.scene && ImageSetting && <ImageSetting game={meta.id} />}
      {isHeardIn(meta) && <SoundChoice music={worldOf(meta) !== undefined} voice={module.voice !== undefined} recordings={hasRecordedVoice(meta.id)} />}
    </section>
  );
  return (
    <main class={choice ? 'g-theme g-start g-exhibit-details' : Showcase ? 'g-theme g-start g-exhibit' : 'g-theme g-start'}>
      <form
        ref={formElement}
        onSubmit={(event) => {
          event.preventDefault();
          play();
        }}
      >
        <StartScene
          meta={meta}
          showcase={!!Showcase}
          choice={!!choice}
          helpButton={helpButton}
          characters={plan.pawns}
          voice={module.voice !== undefined}
          onHelp={() => setHelp(true)}
          notes={(
            <>
              {alone !== null && <SoloUpdateNotice />}
              {(state.phase === 'refused' || state.phase === 'stopped') && <p class="notice" role="alert">{state.message}</p>}
              {state.phase === 'failed' && <p class="notice" role="alert">{texts.failed}</p>}
              {!choice && parts}
              {!choice && plan.variant && <Chips option={plan.variant} {...choose(plan.variant)} />}
              {leftPart !== undefined && <ChosenPart key="left" id={meta.id} value={leftPart} onFreed={toRound} />}
              {part !== undefined && part !== leftPart && <ChosenPart key="chosen" id={meta.id} value={part} onFreed={toRound} />}
              {module.kept?.(progress) && <p class="g-kept">{module.kept(progress)}</p>}
              <TimeLeft meta={played} />
            </>
          )}
        >
          {ChoicePanel && choice ? <ChoicePanel option={choice} options={options} {...choose(choice)} tick={<Icon name="check" />} /> : Showcase ? <Showcase module={module} age={chosenAge.peek() ?? '3-6'} options={options} choose={form.choose} /> : (
            <>
              {LevelMap && levelOption && won && path ? (
                <>
                  {plan.row && <Chips option={plan.row} {...choose(plan.row)} />}
                  <LevelMap option={levelOption} mode={options[path.mode]} fixed={path.fixed[options[path.mode]]} won={won}
                    resumed={left?.[path.mode] === options[path.mode] ? left?.[levelOption.id] : undefined} {...choose(levelOption)} />
                </>
              ) : (
                <>
                  <LevelChoice characters={charactersOf(meta)} plan={plan} beyond={beyond} {...choose(plan.level)} />
                  {plan.row && <Chips option={plan.row} {...choose(plan.row)} hideLegend />}
                </>
              )}
            </>
          )}
        </StartScene>
        {!choice && settingsPanel}
        <div class="g-dock">
          {hasSettings && (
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
          {round && (
            <button type="button" class="g-round g-main" disabled={fresh ? !canResume : !isReady} onClick={fresh ? resume : startAgain}>
              {fresh ? resumeIcon : <Icon name="again" />}
              <span class="visually-hidden">{fresh ? texts.resume : texts.fromStart}</span>
            </button>
          )}
          <button type="submit" class="g-play" disabled={fresh ? !isReady : !canResume}>
            {Showcase && round && !fresh ? resumeIcon : <Icon name="play" />}
            {Showcase && !choice ? <span class="visually-hidden">{submit}</span> : submit}
          </button>
        </div>
        {choice && parts && <div class="g-panel g-under-dock">{parts}</div>}
        {choice && settingsPanel}
      </form>
      <div class="g-panel g-about-game">
        <p class="g-summary">{meta.summary}</p>
        <GameTags meta={meta} />
        <h2>{texts.rules}</h2>
        <ul class="rules">{rulesFor(meta.rules).map((rule) => <li key={rule}>{rule}</li>)}</ul>
        {meta.credits && (
          <ul class="rules g-credits">
            {meta.credits.map(({ text, href }) => (
              <li key={href}>{alone === null ? <a href={href} target="_blank" rel="noopener noreferrer">{text}</a> : `${text} · ${new URL(href, location.href).href}`}</li>
            ))}
          </ul>
        )}
        {/* In an app of one game, the catalogue that usually leads to the settings is gone: they stay here. */}
        {alone !== null && <p><a href={parentsHref} onClick={switchViewClick}>{t().parents}</a></p>}
        <h2>{texts.learning}</h2>
        <p>{meta.learning}</p>
        <GameRating meta={meta} />
        {(round || progress || !!kept.rungs?.length) && (
          <button
            type="button"
            class="g-chip g-erase"
            onClick={() => {
              if (asksErase) saved.erase(meta.id);
              setAsksErase(!asksErase);
            }}
          >
            {asksErase ? texts.eraseNow : texts.erase}
          </button>
        )}
      </div>
    </main>
  );
}
