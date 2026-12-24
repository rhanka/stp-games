/** The texts and the controls of a round, over its picture on a wide screen and under it on an upright one. */
import type { ComponentChildren, ComponentType, TargetedKeyboardEvent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PanelProps } from '../core/contract';
import { tied } from '../core/words';
import { clockOf } from './clock';
import type { Answer, Paragraph, Question, Step } from './format';
import { latest, type Sheet, type Table } from './game';
import { controlOf, type Gesture, gestureOf } from './moves';
import './narrative.css';
import { type AskProps, Drawing, leftOf, type Playing, type Props, say, type SheetProps, STEP } from './parts';
import { LITTLE, VIEW } from './picture';
import { joins, known, offers, type Offer, optionsOf, places, type Play, priceOf, quests, ready, sceneOf, shownOf, truths, isPuzzle } from './rules';
import { texts } from './texts';

export const panelOf = (table: Table): ComponentType<PanelProps> => ({ act }) => <Panel table={table} act={act} />;

const isLittle = () => globalThis.matchMedia?.(LITTLE).matches;

const BACK = ['ArrowUp', 'ArrowLeft'];
const ON = ['ArrowDown', 'ArrowRight'];

function Panel({ table, act }: Props) {
  const { play: { value: play }, sheet: { value: sheet }, ended } = table;
  const { airs: Airs } = table.gestures;
  void table.arrived.value; // without the bench, its place has its text and the names of its steps
  const Bench = table.scenario.play?.benches?.[play.at] && table.gestures.bench;
  const root = useRef<HTMLDivElement>(null);
  /** The button that opened the sheet, to come back to. */
  const opener = useRef<string | null>(null);
  const search = sheet?.kind === 'gesture' && sheet.gesture.kind === 'search';
  /** Once all is found, the arrows go to the button again. */
  const searching = search && table.playing() !== undefined && sheet.gesture.kind === 'search' && table.found.value.length < sheet.gesture.finds.length;

  // The keyboard goes from the scene to the panel.
  const called = table.called.value;
  useEffect(() => {
    if (called > 0 && !root.current?.contains(document.activeElement)) root.current?.querySelector<HTMLElement>('button')?.focus();
  }, [called]);
  // A new page starts at its top.
  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = 0;
  }, [play.at, table.hand.value]);
  const opened = sheet !== null;
  useLayoutEffect(() => {
    if (opened) return root.current?.querySelector<HTMLElement>('.n-sheet')?.focus();
    const id = opener.current;
    opener.current = null;
    // A part of a bench can leave once it is done: the thing has the keyboard then, and its arrows.
    if (id) ([...(root.current?.querySelectorAll<HTMLElement>('button') ?? [])].find((button) => button.dataset?.id === id) ?? root.current?.querySelector<HTMLElement>('.g-bench-view'))?.focus();
  }, [opened]);
  // The picture ends above the foot, whatever the foot holds and however large its words are.
  const waits = table.waits.value;
  useLayoutEffect(() => {
    const foot = root.current?.querySelector('.n-foot');
    const bar = root.current?.closest('.play-body')?.querySelector('.play-bar');
    if (!foot || !bar) return;
    const measure = () => {
      if (!isLittle()) return;
      const { top, height } = root.current!.getBoundingClientRect();
      // The buttons go lower than the bar that holds them.
      table.measured((Math.max(...[...bar.children].map((one) => one.getBoundingClientRect().bottom)) - top) / height, (foot.getBoundingClientRect().top - top) / height);
    };
    measure(); // before the first picture is seen
    const watch = new ResizeObserver(measure);
    for (const one of [root.current!, foot, bar]) watch.observe(one);
    return () => watch.disconnect();
  }, [ended.value, waits]);
  // The row of the places may be longer than the screen.
  useLayoutEffect(() => {
    root.current?.querySelector('.n-places [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [play.at, waits, table.frame.value]);
  // A new text is read from its first line, whatever button was pressed under it.
  const read = useRef(-1);
  const { turn } = table.said.value;
  useLayoutEffect(() => {
    if (opened || read.current === turn) return;
    read.current = turn;
    const body = root.current?.querySelector('.n-body');
    if (body) body.scrollTop = 0;
  });
  // The button that was pressed can leave with its place: the keyboard stays in the panel.
  const inside = useRef(false);
  useLayoutEffect(() => {
    if (!inside.current || (document.activeElement && document.activeElement !== document.body)) return;
    root.current?.querySelector<HTMLElement>(opened ? '.n-sheet' : 'button')?.focus();
  });
  const open = (id: string, run: () => void) => act(() => {
    if (!table.sheet.peek()) opener.current = id;
    run();
  });
  const close = () => act(table.close);

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>) => {
    // Escape belongs to the shell: it pauses.
    if (event.key === 'Backspace' && (sheet || table.hand.peek())) {
      event.preventDefault();
      if (sheet) close();
      else act(() => { table.hand.value = null; });
      return;
    }
    const step = ON.includes(event.key) ? 1 : BACK.includes(event.key) ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    if (searching) {
      const { x, y } = table.light.peek();
      const [dx, dy] = [event.key === 'ArrowLeft' ? -STEP : event.key === 'ArrowRight' ? STEP : 0, event.key === 'ArrowUp' ? -STEP : event.key === 'ArrowDown' ? STEP : 0];
      return act(() => table.playing()?.moveTo(x + dx, y + dy));
    }
    const within = (sheet && root.current!.querySelector('.n-sheet')) || root.current!;
    const controls = [...within.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')];
    const at = controls.indexOf(document.activeElement as HTMLElement);
    controls[(at + step + controls.length) % controls.length]?.focus();
  };

  if (waits) {
    return (
      <div class="n-panel n-coming" style={table.colours} data-own-keys>
        <p role="status">{waits === 'coming' ? texts.nextComing : texts.nextNotCome}</p>
        {waits === 'failed' && <button type="button" class="n-button n-main" onClick={table.bring}>{texts.tryIt}</button>}
      </div>
    );
  }
  return (
    <div ref={root} style={table.colours} class={`n-panel${table.hand.value ? ' n-holding' : ''}${sheet ? ' n-covered' : ''}${search || (sheet?.kind === 'gesture' && sheet.gesture.kind === 'look') ? ' n-closer' : ''}`} data-own-keys onKeyDown={onKeyDown} onFocusIn={() => { inside.current = true; }} onFocusOut={({ relatedTarget }) => { if (relatedTarget) inside.current = false; }}>
      <div class="n-body" inert={opened}>
        {Bench ? <Bench key={play.at} table={table} act={act} open={open} Told={Told} /> : <><Told table={table} /><Steps table={table} act={act} open={open} /></>}
        {ended.value && <button type="button" class="n-button n-main" onClick={() => act(table.finish)}>{texts.ending}</button>}
      </div>
      {!ended.value && (
        <div class="n-foot" inert={opened}>
          {Airs && <Airs table={table} act={act} />}
          <Places table={table} act={act} />
          <div class="n-row">
            <Bag table={table} act={act} />
            <Tools table={table} open={open} />
          </div>
        </div>
      )}
      <Penalty table={table} />
      {sheet && <SheetOf key={sheet.kind === 'ask' || sheet.kind === 'gesture' ? sheet.step.id : sheet.kind} table={table} act={act} sheet={sheet} close={close} />}
    </div>
  );
}

/** The text of the place, or what has just been answered. */
function Told({ table, page: seen }: { table: Table; page?: readonly Paragraph[] }) {
  const { said: { value: { kind, paragraphs, gained, turn, penalty } }, play: { value: play }, scenario } = table;
  const scene = sceneOf(play);
  const page = seen ?? shownOf(scene.text, truths(play), play.air);
  const shown = kind === 'scene' || !paragraphs.length ? [...(kind === 'scene' ? paragraphs : []), ...page] : paragraphs;
  return (
    <section class={`n-told n-is-${kind}`}>
      <h2>{scene.name ? say(scene.name) : say(scenario.title)}</h2>
      <div aria-live="polite" key={turn} class="n-words">
        {shown.map((paragraph) => {
          const by = paragraph.by && scenario.people?.find(({ id }) => id === paragraph.by);
          return <p key={paragraph.fr}>{by && <strong>{say(by.name)} : </strong>}{say(paragraph)}</p>;
        })}
        {penalty > 0 && <p class="n-cost">{tied(texts.penaltyTold(penalty))}</p>}
        {gained.map((id) => (
          <p key={id} class="n-gained">
            <Drawing table={table} id={id} />
            <span><small>{scenario.facts[id].type === 'thing' ? texts.gotThing : texts.gotClue}</small>{say(scenario.facts[id].name!)}</span>
          </p>
        ))}
      </div>
      {table.lacks.value === 'failed' && <><p class="n-hint">{texts.notCome}</p><button type="button" class="n-button" onClick={table.bring}>{texts.tryIt}</button></>}
      {kind === 'scene' && scenario.play?.rest?.scene === scene.id && <p class="n-hint">{say(scenario.play.rest.text)}</p>}
      {!scene.ending && <p class="n-goal">{goalOf(play)}</p>}
    </section>
  );
}

/** What is to be done now: the first open quest, or the goal of the story. */
const goalOf = (play: Play) => say(quests(play).find(({ state }) => state === 'open')?.quest.name ?? play.scenario.goal);

/** Below this line of the picture, a wide screen shows the text: a name goes to the top of its place. */
const LOW = 158;

type Open = (id: string, run: () => void) => void;

/** Over what they name in the picture, or one under the other. */
function Steps({ table, act, open }: Props & { open: Open }) {
  const { play: { value: play }, hand: { value: hand } } = table;
  void table.lacks.value; // the picture that comes brings the places of its steps
  const spots = table.pictures[sceneOf(play).picture ?? '']?.spots ?? {};
  const all = latest(offers(play), spots);
  // In the order of the picture.
  const order = Object.keys(spots);
  const placed = all.filter(({ step }) => spots[step.id]).sort((a, b) => order.indexOf(a.step.id) - order.indexOf(b.step.id));
  const others = all.filter(({ step }) => !spots[step.id]);
  if (!all.length) return null;
  const frame = table.frame.value ?? undefined;
  const button = ({ step, state }: Offer) => {
    const label = (
      <>
        <i class="n-dot" aria-hidden="true" />
        <span class="n-label">{say(step.label)}{state !== 'open' && <span class="visually-hidden"> ({state === 'done' ? texts.done : texts.locked})</span>}</span>
      </>
    );
    return (
      <button
        type="button"
        data-id={step.id}
        class={`n-step n-${state}${state === 'done' && gestureOf(table.scenario, step)?.kind !== 'look' ? ' n-past' : ''}${hand && state === 'open' && step.uses ? ' n-waits' : ''}`}
        onFocus={(event) => { table.focus.value = event.currentTarget.matches?.(':focus-visible') ? step.id : null; }}
        onBlur={() => { table.focus.value = null; }}
        onClick={() => (step.ask || gestureOf(table.scenario, step) ? open(step.id, () => table.touch({ step, state })) : act(() => table.touch({ step, state })))}
      >
        {label}
      </button>
    );
  };
  /** Its name would lie over the one of the place just below, which is written at the top. */
  const crowded = (spot: (typeof spots)[string]) => placed.some(({ step: { id } }) => {
    const { x, y, width, height } = spots[id];
    const gap = y - spot.y - spot.height;
    return y + height > LOW && gap > -4 && gap < 14 && x < spot.x + spot.width && spot.x < x + width;
  });
  /** A share of the width of the picture. */
  const part = (value: number) => `${(value / VIEW.width) * 100}cqw`;
  return (
    <>
      {placed.length > 0 && (
        <ul class="n-spots" aria-label={texts.spots} style={frame && { '--left': frame[0], '--top': frame[1], '--wide': frame[2] }}>
          {placed.map((offer) => {
            const { x, y, width, height } = spots[offer.step.id];
            return (
              <li key={offer.step.id} class={y + height > LOW || crowded(spots[offer.step.id]) ? 'n-low' : undefined} style={{ '--x': part(x), '--y': part(y), '--w': part(width), '--h': part(height) }}>{button(offer)}</li>
            );
          })}
        </ul>
      )}
      {others.length > 0 && <ul class="n-steps">{others.map((offer) => <li key={offer.step.id}>{button(offer)}</li>)}</ul>}
    </>
  );
}

function Places({ table, act }: Props) {
  const { value: play } = table.play;
  const open = places(play);
  if (open.length < 2) return null;
  return (
    <nav class="n-places" aria-label={texts.places}>
      {open.map((scene) => (
        <button key={scene.id} type="button" class="n-place" aria-current={scene.id === play.at ? 'location' : undefined} onClick={() => act(() => table.go(scene.id))}>{say(scene.name!)}</button>
      ))}
    </nav>
  );
}

function Bag({ table, act }: Props) {
  const things = known(table.play.value, 'thing');
  const { value: play } = table.play;
  const { value: hand } = table.hand;
  const { facts } = table.scenario;
  const { penalty } = clockOf(table.scenario);
  // The highest price of a wrong gesture here, before it is made.
  const price = hand ? Math.max(0, ...offers(play).filter(({ step, state }) => state === 'open' && step.uses).map(({ step }) => priceOf(play, step.id, penalty.object)),
    joins(play).length ? priceOf(play, 'bag', penalty.pair) : 0) : 0;
  return (
    <div class="n-bag" role="group" aria-label={texts.things}>
      {things.length === 0 && <p class="n-empty">{texts.emptyBag}</p>}
      {things.map((id) => (
        <button key={id} type="button" class="n-thing" aria-pressed={hand === id} onClick={() => act(() => table.hold(id))}>
          <Drawing table={table} id={id} /><span>{say(facts[id].name!)}</span>
        </button>
      ))}
      {hand && <p class="n-hand" role="status"><strong>{say(facts[hand].name!)}</strong> {say(facts[hand].text!)} {texts.joinWith}{price > 0 && <small> {tied(texts.costs(price))}</small>}</p>}
    </div>
  );
}

const BOOK = 'M5 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5zM8 3v18M11 8h5M11 12h5';
const LAMP = 'M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0c-.6.5-.9 1.2-.9 2h-5.2c0-.8-.3-1.5-.9-2z';

function Tools({ table, open }: { table: Table; open: Open }) {
  const clues = known(table.play.value, 'clue').length;
  const tool = (id: string, label: string, path: string, sheet: Sheet, count?: number) => (
    <button type="button" data-id={id} class="n-tool" onClick={() => open(id, () => { table.sheet.value = sheet; })}>
      <svg class="n-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
      <span>{label}{count ? <b> {count}</b> : null}</span>
    </button>
  );
  return (
    <div class="n-tools">
      {tool('n-book', texts.notebook, BOOK, { kind: 'book' }, clues)}
      {tool('n-help', texts.help, LAMP, { kind: 'help', step: null })}
    </div>
  );
}

/** The minutes, at the moment when they are added. */
function Penalty({ table }: { table: Table }) {
  const { penalty, turn } = table.said.value;
  return penalty > 0 ? <p key={turn} class="n-penalty" aria-hidden="true">{texts.penalty(penalty)}</p> : null;
}

// Sheets

function SheetOf({ table, act, sheet, close }: Props & { sheet: Sheet; close(): void }) {
  const title = sheet.kind === 'book' ? texts.notebook : sheet.kind === 'help' ? texts.help : say(sheet.step.label);
  return (
    <section class={`n-sheet n-sheet-${sheet.kind}${sheet.kind === 'gesture' ? ` n-${sheet.gesture.kind}` : ''}`} role="dialog" aria-label={title} tabIndex={-1}>
      <header>
        <h2>{title}</h2>
        <button type="button" class="n-close" onClick={close}><svg class="n-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg><span class="visually-hidden">{texts.close}</span></button>
      </header>
      {sheet.kind === 'book' && <Book table={table} />}
      {sheet.kind === 'help' && <Help table={table} act={act} step={sheet.step} />}
      {sheet.kind === 'ask' && <Ask table={table} act={act} step={sheet.step} ask={sheet.step.ask!} />}
      {sheet.kind === 'gesture' && <GestureOf table={table} act={act} gesture={sheet.gesture} />}
    </section>
  );
}

function Book({ table }: { table: Table }) {
  const { play: { value: play }, scenario } = table;
  const clues = known(play, 'clue');
  const goal = <p class="n-aim">{goalOf(play)}</p>;
  if (!clues.length) return <>{goal}<p>{texts.emptyBook}</p></>;
  return (
    <>{goal}<dl class="n-clues">
      {clues.map((id) => {
        const { name, text, until, by } = scenario.facts[id];
        const over = until !== undefined && truths(play).has(until);
        const who = by && scenario.people?.find((one) => one.id === by);
        return <div key={id} class={over ? 'n-over' : undefined}><dt>{say(name!)}{who && ` (${say(who.name)})`}</dt><dd>{over ? <s>{say(text!)}</s> : say(text!)}</dd></div>;
      })}
    </dl></>
  );
}

/** The open puzzles, those of this place first. Then the rungs of one of them. */
function Help({ table, act, step }: Props & { step: Step | null }) {
  const { play: { value: play }, scenario } = table;
  const [sure, setSure] = useState(false);
  const { hint: prices } = clockOf(scenario);
  if (!step) {
    const seen = truths(play);
    const here = offers(play);
    const elsewhere = places(play).filter(({ id }) => id !== play.at && seen.has(id)).flatMap((scene) => offers({ ...play, at: scene.id }));
    const stuck = [...new Map([...here, ...elsewhere].filter(({ step: one, state }) => state !== 'done' && isPuzzle(one) && one.hints).map(({ step: one }) => [one.id, one])).values()];
    const doing = (scenario.bag ?? []).filter((one) => !seen.has(one.id) && one.uses!.every((id) => seen.has(id)));
    const list = [...doing, ...stuck];
    return (
      <>
        <p>{list.length ? texts.stuck : texts.nothingStuck}</p>
        <ul class="n-list">
          {list.map((one) => <li key={one.id}><button type="button" class="n-button" onClick={() => act(() => { table.sheet.value = { kind: 'help', step: one }; })}>{say(one.label)}</button></li>)}
        </ul>
      </>
    );
  }
  const rung = play.rungs[step.id] ?? 0;
  const next = step.hints!.length > rung;
  const last = rung === step.hints!.length - 1;
  const price = priceOf(play, step.id, prices[rung] ?? 0);
  const take = () => {
    if (last && !sure) return setSure(true);
    setSure(false);
    act(() => table.rung(step));
  };
  return (
    <>
      <h3>{say(step.label)}</h3>
      <ol class="n-rungs">{step.hints!.slice(0, rung).map((hint, at) => <li key={at}><small>{texts.rungs[at]}</small>{say(hint)}</li>)}</ol>
      {next && (
        <button type="button" class="n-button n-main" onClick={take}>
          {last && sure ? texts.showAnswer : texts.rungs[rung]}{play.timed && <em>{price ? texts.penalty(price) : texts.free}</em>}
        </button>
      )}
    </>
  );
}

// Questions

function Ask({ table, act, step, ask }: Props & { step: Step; ask: Question }) {
  const { play: { value: play }, said: { value: { kind, paragraphs, penalty } }, drafts, scenario } = table;
  const move = scenario.play?.moves?.[step.id];
  const control = controlOf(ask, move);
  void table.arrived.value; // a control can come later; until then, the plain one does the same
  const Control = (control && table.gestures[control]) || Slots;
  const [answer, setAnswer] = useState<Answer>(() => drafts.get(step.id) ?? firstOf());
  const [tried, setTried] = useState(false);
  function firstOf(): Answer {
    if (ask.look === 'dials' || ask.look === 'overlay') return Object.fromEntries(ask.slots.map((slot, at) => [slot.id, optionsOf(play, ask, slot)[ask.once ? at : 0]]));
    return control === 'order' ? Object.fromEntries(ask.slots.map(({ id }, at) => [id, ask.options![at]])) : {};
  }
  const change = (next: Answer) => {
    setTried(false);
    drafts.set(step.id, next);
    setAnswer(next);
  };
  const nameOf = (option: string) => {
    const text = ask.words?.[option] ?? scenario.facts[option]?.name ?? scenario.people?.find(({ id }) => id === option)?.name ?? scenario.scenes.find(({ id }) => id === option)?.name;
    return text ? say(text) : option;
  };
  const full = ask.slots.every(({ id }) => answer[id] !== undefined);
  const price = priceOf(play, step.id, clockOf(scenario).penalty.answer);
  const { value: pause } = table.pause;
  const waited = useRef(false);
  if (pause > 0) waited.current = true;
  const twice = ask.once === true && new Set(Object.values(answer)).size < Object.values(answer).length;
  return (
    <>
      {ask.look !== 'sentence' && <p>{say(ask.text)}</p>}
      <Control {...{ table, act, move, step, ask, answer, change, nameOf }} />
      {Control === Slots && move?.weighs && ready(play, step) && <p class="n-count" role="status">{leftOf(move.weighs, ask, answer)} t</p>}
      <p class="n-reply" aria-live="polite">{tried && kind === 'wrong' && <>{paragraphs.map(say).join(' ')}{penalty > 0 && <strong> {tied(texts.penaltyTold(penalty))}</strong>}</>}{twice && texts.twice}</p>
      {/* The wait of the button, for who does not see it: every ten seconds, then its end. */}
      <p class="visually-hidden" role="status">{pause > 0 ? texts.waits(Math.ceil(pause / 10) * 10) : waited.current && texts.tryIt}</p>
      <footer>
        <p class={ready(play, step) ? 'n-ready' : 'n-missing'}>{ready(play, step) ? texts.ready : texts.notReady}{play.timed && <small> {!ready(play, step) ? texts.freeTry : price ? texts.costs(price) : texts.limit}</small>}</p>
        <button
          type="button"
          class="n-button n-main"
          disabled={!full || twice}
          aria-disabled={pause > 0}
          onClick={() => {
            if (pause > 0) return;
            setTried(true);
            act(() => table.answer(step, answer));
          }}
        >
          {pause > 0 ? texts.waits(pause) : texts.tryIt}
        </button>
      </footer>
    </>
  );
}

/** A slot, then its option. With one slot, the options alone. */
function Slots({ table, act, ask, answer, change, nameOf }: AskProps) {
  const [chosen, setChosen] = useState(ask.slots[0].id);
  const slot = ask.slots.find(({ id }) => id === chosen)!;
  const piece = ({ id }: Question['slots'][number]) => (
    <button key={id} type="button" class="n-piece" aria-pressed={chosen === id} onClick={() => setChosen(id)}>{answer[id] === undefined ? '…' : nameOf(answer[id])}</button>
  );
  const choose = (option: string) => {
    const others = Object.entries(answer).filter(([, value]) => !ask.once || value !== option);
    const next = { ...Object.fromEntries(others), [slot.id]: option };
    change(next);
    act(() => table.sound('tap'));
    const empty = ask.slots.find(({ id }) => next[id] === undefined);
    if (empty) setChosen(empty.id);
  };
  return (
    <>
      {ask.look === 'sentence'
        ? <p class="n-sentence">{say(ask.text).split(/\{([^}]+)\}/).map((part, at): ComponentChildren => (at % 2 ? piece(ask.slots.find(({ id }) => id === part)!) : part))}</p>
        : ask.slots.length > 1 && <ul class="n-pieces">{ask.slots.map((one) => <li key={one.id}>{one.label && <small>{say(one.label)}</small>}{piece(one)}</li>)}</ul>}
      <div class="n-options" role="group" aria-label={slot.label ? say(slot.label) : texts.answer}>
        {optionsOf(table.play.value, ask, slot).map((option) => (
          <button key={option} type="button" class="n-option" aria-pressed={answer[slot.id] === option} onClick={() => choose(option)}><Drawing table={table} id={option} />{nameOf(option)}</button>
        ))}
      </div>
    </>
  );
}

// Gestures

function GestureOf({ table, act, gesture }: Props & { gesture: Gesture }) {
  const { value: lacks } = table.lacks;
  void table.arrived.value;
  const { turn: Turn, listen: Listen } = table.gestures;
  const Shadow = gesture.kind === 'shadow' && table.gestures[gesture.by];
  const playing = table.playing();
  if (gesture.kind === 'turn' && Turn) return <Turn table={table} act={act} gesture={gesture} />;
  if (gesture.kind === 'listen' && Listen) return <Listen table={table} act={act} gesture={gesture} />;
  if (gesture.kind === 'shadow' && Shadow) return <Shadow table={table} act={act} gesture={gesture} />;
  if (gesture.kind !== 'look') {
    if (gesture.kind === 'search' && playing && !lacks) return <InPicture table={table} act={act} gesture={gesture} playing={playing} />;
    const isSearch = gesture.kind === 'search';
    return (
      <>
        {/* On its way, or not come: it is asked for again. In no file at all: nobody could ever solve it, and the story goes on without it. */}
        <p role="status">{!lacks ? texts.noGesture : lacks === 'coming' ? (isSearch ? texts.coming : texts.nextComing) : isSearch ? texts.notCome : texts.nextNotCome}</p>
        {lacks !== 'coming' && (
          <>
            {/* The words tell what there was to find, and the story goes on. What the hand has to solve waits for its file: the sheet closes, and the round is kept. */}
            {isSearch ? <p>{say(gesture.alt)}</p> : gesture.text && <p>{say(gesture.text)}</p>}
            {lacks && <button type="button" class="n-button n-main" onClick={table.bring}>{texts.tryIt}</button>}
            {(isSearch || !lacks) && <button type="button" class="n-button" onClick={() => act(table.complete)}>{texts.goOn}</button>}
          </>
        )}
      </>
    );
  }
  // To look closer.
  const { paragraphs, gained } = table.said.value;
  return (
    <>
      <p class={lacks || !table.picture() ? undefined : 'visually-hidden'}>{say(gesture.alt)}</p>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <div aria-live="polite">{paragraphs.map((paragraph) => <p key={paragraph.fr} class="n-read">{say(paragraph)}</p>)}</div>
      {gained.length > 0 && <div class="n-gains">{gained.map((id) => <p key={id} class="n-gained"><span><small>{texts.gotClue}</small>{say(table.scenario.facts[id].name!)}</span></p>)}</div>}
      <button type="button" class="n-button n-main" onClick={() => act(table.complete)}>{texts.goOn}</button>
    </>
  );
}

/** The sheet of a gesture made in the picture: the words, and the button of its end. */
function InPicture({ table, act, gesture, playing }: SheetProps<'search'> & { playing: Playing }) {
  const all = table.found.value.length === gesture.finds.length;
  const next = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (all) next.current?.focus();
  }, [all]);
  const { button } = playing;
  const hint = playing.hint();
  return (
    <>
      <p class="visually-hidden">{say(gesture.alt)}</p>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <p class="n-hint">{hint}</p>
      <p class="n-count" role="status">{playing.told()}</p>
      {all ? <button ref={next} type="button" class="n-button n-main" onClick={() => act(table.complete)}>{texts.goOn}</button> : button
        ? <button type="button" class="n-button n-main n-guide" disabled={button.isBusy()} onClick={() => act(button.press)}>{button.label}</button>
        : <div tabIndex={0} class="n-guide" aria-label={hint} />}
    </>
  );
}
