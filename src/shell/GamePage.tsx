import { computed, effect } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameModule, GameOption } from '../core/contract';
import { lacksLook, partOf, skinOf } from '../core/parts';
import { createSession } from '../core/session';
import { rulesFor } from '../core/words';
import { chosenAge } from './catalogue/age';
import type { GameCard } from './catalogue/card';
import { GameTags } from './catalogue/GameTags';
import { playedAs } from './catalogue/organise';
import { bindSelection, otherSettings, type SelectionTarget } from './gameSelection';
import { HowToPlay } from './HowToPlay';
import { learning } from './learning/store';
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
import { SettingsLink, SoloUpdateNotice, useStartScreen } from './UpdateNotice';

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
  const { id } = meta;
  const profile = meta.transientRound ? undefined : saved;
  const kept = profile?.of(id) ?? {};
  const { progress = '', round } = kept;
  const age = chosenAge.peek();
  // In an app of one game, the settings that the catalogue usually leads to stay reachable from here.
  const alone = solo.peek();
  // The numbered game opens only once its level controls are ready.
  const levels = useMemo(() => winBar.peek(), [module]);
  const form = useMemo(() => createStartForm(meta, age, round?.options, undefined, levels?.initialLevel(module, kept, age)), [meta, levels]);
  const rules = useMemo(() => createRoundRules(meta, form.options), [meta, form]);
  const spoken = useRef<Voice | null>(null);
  const session = useMemo(() => createSession(module, {
    policy: rules.policy, sound: sound.effect, note: sound.note, hold: sound.hold, beat: sound.beat,
    progress: () => profile?.of(id).progress ?? '', acted: () => spoken.current?.acted(),
  }), [module, rules]);
  const options = form.options.value;
  const state = session.state.value;
  const inRound = 'game' in state;
  const own = inRound ? session.options() : options;
  const played = playedAs(meta, own);
  const heard = isHeardIn(played);
  const recordings = hasRecordedVoice(id);
  const selection = module.selection?.ready?.value;
  const [target, openSelection] = useState<SelectionTarget>();
  const entry = target?.[0] ?? selection?.initial?.(id);
  useEffect(() => {
    const stopSaved = profile && followSaved(session, id, profile);
    const stopResults = followResults(session, meta);
    return () => {
      session.stop();
      stopSaved?.();
      stopResults();
    };
  }, [session, meta]);
  useEffect(() => (heard ? followRound(session, (game) => worldOf(playedAs(meta, session.options()), game.place, chosenAge.peek()), sound) : undefined), [session, meta, heard]);
  useEffect(() => followPage(sound), []);
  useEffect(() => profile && followFailure(meta, profile), [meta]);
  // Before the round: the browser needs time to give its voices.
  useEffect(() => {
    const voice = (spoken.current = module.voice?.create({
      id, start: module.voice.start, session, allowed: speaks, lower: sound.lower,
      recording: recordings ? recordedVoice.peek()?.recordingsForHop() : undefined,
    }) ?? null);
    return () => voice?.dispose();
  }, [module, session, meta]);
  /** The part that these options need. The round starts once it is there. */
  const part = partOf(module, options);
  const isHere = (value: string | undefined) => value === undefined || openings.part(id, value).value === 'open';
  const isReady = isHere(part);
  /** The saved round goes on with its own options, so with its own part, whatever the form shows: only its look can be another one. */
  const keptOptions = round && (module.restoreRound?.(round.options, round.position) ?? round.options);
  const left = keptOptions && form.ofKept(keptOptions);
  const leftPart = left && partOf(module, left);
  const canResume = round ? isHere(leftPart) : isReady;
  const path = meta.levelPaths;
  const plan = planStart(meta, options);
  const levelOption = plan.level;
  const fresh = !!(keptOptions && (!form.matchesRound(keptOptions) || (path && levelOption &&
    (left![path.mode] !== options[path.mode] || left![levelOption.id] !== options[levelOption.id]))));
  /** The look that these options need. No round waits for it. */
  const atStart = fresh ? options : left ?? options;
  const skin = skinOf(module, atStart);
  useEffect(() => void (skin !== undefined && openings.askPart(id, skin)), [meta, skin]);
  useConnection((begun) => skin !== undefined && openings.askPartAgain(id, skin, begun));
  const play = (again = fresh) => {
    if (round && !again) {
      if (canResume) session.start(left!, round.position);
    } else if (isReady) {
      if (round) saved.forgetRound(id);
      session.start(options);
    }
  };
  const submit = fresh ? texts.fromStart : round ? texts.resume : texts.play;
  const opensChooser = !round && selection;
  const launch = () => opensChooser ? openSelection(['vehicle']) : play();
  const { actions, close, start: startSelection } = bindSelection(module.selection, session, form.choose, openSelection);
  const [asksErase, setAsksErase] = useState(false);

  const formElement = useRef<HTMLFormElement>(null);
  const given = useRef(takeFocus);
  useEffect(() => {
    if (!given.current || !formElement.current) return;
    given.current = false;
    toRound();
  });

  /** The notice of a part has gone with the focus: it goes to the round, or to the choice while the round still waits for something else. */
  const toRound = () => {
    const el = formElement.current;
    const play = el?.querySelector<HTMLButtonElement>('button[type="submit"]');
    (play?.disabled ? el!.querySelector<HTMLElement>('input:checked') : play)?.focus();
  };

  const [help, setHelp] = useState(false);
  const askHelp = () => setHelp(true);
  const hideHelp = () => setHelp(false);
  const settings = useRef<HTMLElement>(null);
  const helpButton = useRef<HTMLButtonElement>(null);
  // The focus comes back to the button that opened the help. The pause panel places its own.
  useEffect(() => help ? () => helpButton.current?.focus() : undefined, [help]);

  useEffect(() => effect(() => {
    if (state.phase === 'playing' && state.game.showLevels?.value) session.stop();
  }), [session, state]);
  /** A round on screen without its look says so, however it began, again after the help, and asks for the look again: the next one may have it. */
  const plain = !help && 'game' in state && state.phase !== 'ended' && lacksLook(state.game) ? state.game : null;
  useEffect(() => {
    const noLook = pageTexts.noLook;
    if (!plain) {
      if (viewNews.peek() === noLook) viewNews.value = null; // of the round before
      return;
    }
    void openings.askPart(id, skinOf(module, session.options())!);
    // Said once, after the news that is there already.
    let said = false;
    return effect(() => {
      if (said || (viewNews.value ?? noLook) !== noLook) return;
      said = true;
      viewNews.value = noLook;
    });
  }, [plain]);
  // Not read during a round: the minutes change every second.
  const learn = inRound ? null : learning.state.value;
  const closure = learn && closureOf(learn, played, Date.now());
  useClock(learn && (learn.settings.on || learn.limits.settings.on) ? 30_000 : null); // midnight, a break or the evening opens or closes the game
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
  useStartScreen(!help && !inRound && !closure);
  if (help) {
    const shown = inRound ? own : atStart;
    const explained = partOf(module, shown);
    const look = skinOf(module, shown);
    // The tutorial has its own session, without the rules of a round: it neither uses nor earns minutes.
    return (
      <HowToPlay
        module={{ ...module, meta: playedAs(meta, shown) }}
        view={options.vue}
        part={isHere(explained) ? explained : undefined} // one that is still on its way leaves its place to the first one
        skin={isHere(look) ? look : undefined}
        playLabel={inRound ? texts.resume : submit}
        onPlay={() => {
          hideHelp();
          (inRound ? session.resume : launch)();
        }}
        onLeave={hideHelp}
      />
    );
  }
  if ('game' in state) {
    // Those of the round: a saved one can have others than the form.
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
        endActions={actions}
        onEasier={() => {
          const easier = rank?.easier;
          if (easier) form.choose(easier.option, easier.value);
          session.start({ ...own, ...(easier && { [easier.option]: easier.value }) });
        }}
        onHelp={askHelp}
        onView={(view) => {
          form.choose('vue', view);
          profile?.keepView(id, view);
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

  const beyond = levels?.beyondLevel(module, kept, options);
  const spec = meta.showcase;
  const Showcase = spec && module.createShowcase && exhibit.value?.Showcase;
  if (opensChooser && entry) return (
    <opensChooser.Panel key={entry} entry={entry} options={target?.[1] ?? options} age={age}
      onClose={() => { given.current = true; close(); }} onStart={startSelection} />
  );
  const settingsRows = otherSettings(meta, options, plan, selection && module.selection!.options, Showcase ? spec : undefined);
  const resumeIcon = <span class="g-resume"><Icon name="pause" /><Icon name="play" /></span>;
  const hasSettings = settingsRows.length || heard || module.scene;
  const ImageSetting = module.scene && imageControls.value?.ImageSetting;
  const mode = path ? options[path.mode] : '';
  const won = path && levels?.wonSet(module, kept);
  const choose = (option: GameOption | null) => ({
    value: option ? options[option.id] : '',
    onChange: (value: string) => {
      if (!option) return;
      form.choose(option.id, value);
      if (path?.mode === option.id && levelOption && won && levels) {
        const first = keptOptions?.[option.id] === value ? keptOptions : levels.firstUnwonRung(meta, { ...options, [option.id]: value }, won);
        form.choose(levelOption.id, first?.[levelOption.id] ?? levelOption.default);
      }
    },
  });
  const keptNote = module.kept?.(progress);
  const notice = state.phase === 'refused' || state.phase === 'stopped' ? state.message : state.phase === 'failed' ? texts.failed : null;
  return (
    <main class={Showcase ? 'g-theme g-start g-exhibit' : 'g-theme g-start'}>
      <form
        ref={formElement}
        onSubmit={(event) => {
          event.preventDefault();
          launch();
        }}
      >
        <StartScene
          meta={meta}
          showcase={!!Showcase}
          helpButton={helpButton}
          characters={!selection && plan.pawns}
          voice={module.voice !== undefined}
          onHelp={askHelp}
          notes={(
            <>
              {alone && <SoloUpdateNotice />}
              {notice && <p class="notice" role="alert">{notice}</p>}
              {!selection && plan.part && <PartChoice id={id} option={plan.part} level={levelOption} chosen={levelOption ? options[levelOption.id] : ''} {...choose(plan.part)} />}
              {!selection && plan.variant && <Chips option={plan.variant} {...choose(plan.variant)} />}
              {[leftPart, opensChooser || part === leftPart ? undefined : part].map((value, index) =>
                value !== undefined && <ChosenPart key={index} id={id} value={value} onFreed={toRound} />)}
              {keptNote && <p class="g-kept">{keptNote}</p>}
              <TimeLeft meta={played} />
            </>
          )}
        >
          {Showcase ? <Showcase module={module} age={age ?? '3-6'} options={options} choose={form.choose} />
            : selection ? null
            : levels && path && levelOption && won ? (
              <>
                {plan.row && <Chips option={plan.row} {...choose(plan.row)} />}
                <levels.LevelMap option={levelOption} mode={mode} fixed={path.fixed[mode]} won={won}
                  resumed={left?.[path.mode] === mode ? left?.[levelOption.id] : undefined} {...choose(levelOption)} />
              </>
            ) : (
              <>
                <LevelChoice characters={charactersOf(meta)} plan={plan} beyond={beyond} {...choose(levelOption)} />
                {plan.row && <Chips option={plan.row} {...choose(plan.row)} hideLegend />}
              </>
            )}
        </StartScene>
        {hasSettings && (
          <section ref={settings} class="g-panel g-settings" tabIndex={-1} aria-label={texts.settings}>
            <h2>{texts.settings}</h2>
            {settingsRows.map((option) => (
              <Chips key={option.id} option={option} note={option.id === 'vue' ? form.viewNote.value : null} {...choose(option)} />
            ))}
            {ImageSetting && <ImageSetting game={id} />}
            {heard && <SoundChoice music={worldOf(played) !== undefined} voice={module.voice !== undefined} recordings={recordings} />}
          </section>
        )}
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
            <button type="button" class="g-round g-main" disabled={fresh ? !canResume : !isReady} onClick={() => play(!fresh)}>
              {fresh ? resumeIcon : <Icon name="again" />}
              <span class="visually-hidden">{fresh ? texts.resume : texts.fromStart}</span>
            </button>
          )}
          <button type="submit" class="g-play" disabled={!opensChooser && (fresh ? !isReady : !canResume)}>
            {Showcase && round && !fresh ? resumeIcon : <Icon name="play" />}
            {Showcase ? <span class="visually-hidden">{submit}</span> : submit}
          </button>
        </div>
      </form>
      <div class="g-panel g-about-game">
        <p class="g-summary">{played.summary}</p>
        <GameTags meta={played} />
        <h2>{texts.rules}</h2>
        <ul class="rules">{rulesFor(played.rules).map((rule) => <li key={rule}>{rule}</li>)}</ul>
        {meta.credits && (
          <ul class="rules g-credits">
            {meta.credits.map(({ text, href }) => (
              <li key={href}>{alone ? `${text} · ${href}` : <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>}</li>
            ))}
          </ul>
        )}
        {/* In an app of one game, the catalogue that usually leads to the settings is gone: they stay here. */}
        {alone && <SettingsLink />}
        <h2>{texts.learning}</h2>
        <p>{meta.learning}</p>
        <GameRating meta={meta} />
        {(round || progress || !!kept.rungs?.length) && (
          <button
            type="button"
            class="g-chip g-erase"
            onClick={() => {
              if (asksErase) saved.erase(id);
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
