/** The texts and the controls of a round, over its picture on a wide screen and under it on an upright one. */
import type { ComponentChildren, ComponentType, TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PanelProps } from '../core/contract';
import { tied } from '../core/words';
import { clockOf } from './clock';
import type { SoundEffect } from '../core/contract';
import type { Answer, Move, Question, Step, Tone } from './format';
import { latest, type Sheet, type Table } from './game';
import { type Gesture, gestureOf } from './moves';
import './narrative.css';
import { VIEW } from './picture';
import { joins, known, offers, type Offer, optionsOf, places, type Play, priceOf, quests, ready, sceneOf, shownOf, truths, isPuzzle } from './rules';
import { spokenText, texts } from './texts';

const say = (text: Parameters<typeof spokenText>[0]) => tied(spokenText(text));

interface Props extends PanelProps { table: Table }

export const panelOf = (table: Table): ComponentType<PanelProps> => ({ act }) => <Panel table={table} act={act} />;

const BACK = ['ArrowUp', 'ArrowLeft'];
const ON = ['ArrowDown', 'ArrowRight'];
/** Units of the picture for one arrow key. */
const STEP = 12;

function Panel({ table, act }: Props) {
  const { play: { value: play }, sheet: { value: sheet }, ended } = table;
  const root = useRef<HTMLDivElement>(null);
  /** The button that opened the sheet, to come back to. */
  const opener = useRef<string | null>(null);
  const search = sheet?.kind === 'gesture' && sheet.gesture.kind === 'search';
  /** Once all is found, the arrows go to the button again. */
  const searching = search && sheet.gesture.kind === 'search' && table.found.value.length < sheet.gesture.finds.length;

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
    if (id) [...(root.current?.querySelectorAll<HTMLElement>('button') ?? [])].find((button) => button.dataset?.id === id)?.focus();
  }, [opened]);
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
      return act(() => table.moveLight(x + dx, y + dy));
    }
    const within = (sheet && root.current!.querySelector('.n-sheet')) || root.current!;
    const controls = [...within.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')];
    const at = controls.indexOf(document.activeElement as HTMLElement);
    controls[(at + step + controls.length) % controls.length]?.focus();
  };

  const waits = table.waits.value;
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
        <Told table={table} />
        <Steps table={table} act={act} open={open} />
        {ended.value && <button type="button" class="n-button n-main" onClick={() => act(table.finish)}>{texts.ending}</button>}
      </div>
      {!ended.value && (
        <div class="n-foot" inert={opened}>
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
function Told({ table }: { table: Table }) {
  const { said: { value: { kind, paragraphs, gained, turn, penalty } }, play: { value: play }, scenario } = table;
  const scene = sceneOf(play);
  const page = shownOf(scene.text, truths(play));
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
      {table.lacks.value === 'failed' && <p class="n-hint">{texts.notCome}</p>}
      {kind === 'scene' && scenario.play?.rest?.scene === scene.id && <p class="n-hint">{say(scenario.play.rest.text)}</p>}
      <p class="n-goal">{goalOf(play)}</p>
    </section>
  );
}

/** What is to be done now: the first open quest, or the goal of the story. */
const goalOf = (play: Play) => say(quests(play).find(({ state }) => state === 'open')?.quest.name ?? play.scenario.goal);

function Drawing({ table, id }: { table: Table; id: string }) {
  const path = table.icons[id];
  return path ? <svg class="n-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg> : null;
}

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
  const part = (value: number, whole: number) => `${(value / whole) * 100}%`;
  return (
    <>
      {placed.length > 0 && (
        <ul class="n-spots" aria-label={texts.spots} style={frame && { '--left': frame[0], '--top': frame[1], '--wide': frame[2] }}>
          {placed.map((offer) => {
            const { x, y, width, height } = spots[offer.step.id];
            return (
              <li key={offer.step.id} class={y + height > LOW || crowded(spots[offer.step.id]) ? 'n-low' : undefined} style={{ '--x': part(x, VIEW.width), '--y': part(y, VIEW.height), '--w': part(width, VIEW.width), '--h': part(height, VIEW.height) }}>{button(offer)}</li>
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
  const isOrder = ask.look === 'order' && ask.once === true && ask.options?.length === ask.slots.length && ask.slots.every(({ options }) => !options);
  const [answer, setAnswer] = useState<Answer>(() => drafts.get(step.id) ?? firstOf());
  const [tried, setTried] = useState(false);
  function firstOf(): Answer {
    if (ask.look === 'dials') return Object.fromEntries(ask.slots.map((slot, at) => [slot.id, optionsOf(play, ask, slot)[ask.once ? at : 0]]));
    return isOrder ? Object.fromEntries(ask.slots.map(({ id }, at) => [id, ask.options![at]])) : {};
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
  const move = scenario.play?.moves?.[step.id];
  const twice = ask.once === true && new Set(Object.values(answer)).size < Object.values(answer).length;
  const parts: AskProps = { table, act, move, ask, answer, change, nameOf };
  return (
    <>
      {ask.look !== 'sentence' && <p>{say(ask.text)}</p>}
      {ask.look === 'dials' ? (move?.control ? <Discs {...parts} control={move.control} /> : <Dials {...parts} />) : isOrder ? <Order {...parts} /> : ask.look === 'beats' ? <Beats {...parts} /> : <Slots {...parts} />}
      {move?.weighs && ready(play, step) && <Level weighs={move.weighs} ask={ask} answer={answer} />}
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

interface AskProps extends Props { move?: Move; ask: Question; answer: Answer; change(answer: Answer): void; nameOf(option: string): string }

/** Units of a finger, in CSS px, for one notch of a dial. */
const NOTCH = 26;

/** One more is up, as on a counter: the next value comes from above. */
function Dials({ table, act, ask, answer, change, nameOf }: AskProps) {
  const grip = useRef<{ id: number; y: number } | null>(null);
  return (
    <div class="n-dials">
      {ask.slots.map((slot) => {
        const options = optionsOf(table.play.peek(), ask, slot);
        const at = options.indexOf(answer[slot.id]);
        const near = (by: number) => options[(at + by + options.length) % options.length];
        const turn = (by: number) => {
          change({ ...answer, [slot.id]: near(by) });
          act(() => table.sound('tap'));
        };
        const name = slot.label ? say(slot.label) : '';
        return (
          <div key={slot.id} class="n-dial">
            <span class="n-slot">{table.icons[slot.id] ? <Drawing table={table} id={slot.id} /> : null}{name}</span>
            <button type="button" aria-label={`${name} : ${texts.more}`} onClick={() => turn(1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg></button>
            <div
              class="n-wheel"
              role="spinbutton"
              tabIndex={0}
              aria-label={name}
              aria-valuemin={1}
              aria-valuemax={options.length}
              aria-valuenow={at + 1}
              aria-valuetext={nameOf(answer[slot.id])}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.stopPropagation();
                event.preventDefault();
                turn(event.key === 'ArrowUp' ? 1 : -1);
              }}
              onPointerDown={(event) => {
                grip.current = { id: event.pointerId, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (grip.current?.id !== event.pointerId) return;
                const way = event.clientY - grip.current.y;
                if (Math.abs(way) < NOTCH) return;
                grip.current.y = event.clientY;
                turn(way > 0 ? 1 : -1);
              }}
              onPointerUp={() => { grip.current = null; }}
            >
              <span aria-hidden="true">{nameOf(near(1))}</span><strong>{nameOf(answer[slot.id])}</strong><span aria-hidden="true">{nameOf(near(-1))}</span>
            </div>
            <button type="button" aria-label={`${name} : ${texts.less}`} onClick={() => turn(-1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg></button>
          </div>
        );
      })}
    </div>
  );
}

/** Degrees that a finger turns a handle for its next state, or a disc for its next picture. */
const FULL = 360;

/** Discs with a picture for each option, the chosen one under the mark; or the handles of taps, a quarter of a turn from shut to open. */
function Discs({ table, act, ask, answer, change, nameOf, control }: AskProps & { control: 'discs' | 'taps' }) {
  const grip = useRef<{ slot: string; angle: number } | null>(null);
  const [slip, setSlip] = useState(0); // of the disc under the finger, in degrees
  const moved = useRef(false); // since the finger is down
  const angleOf = (event: TargetedPointerEvent<HTMLElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return (Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2) * 180) / Math.PI;
  };
  return (
    <div class={`n-discs n-${control}`}>
      {ask.slots.map((slot) => {
        const options = optionsOf(table.play.peek(), ask, slot);
        const at = options.indexOf(answer[slot.id]);
        const isTap = control === 'taps';
        const step = isTap ? 90 : FULL / options.length;
        const turn = (by: number) => {
          const next = isTap ? Math.min(options.length - 1, Math.max(0, at + by)) : (at + by + options.length) % options.length;
          if (next === at) return;
          change({ ...answer, [slot.id]: options[next] });
          act(() => table.sound('flip'));
        };
        const name = slot.label ? say(slot.label) : '';
        const shown = (isTap ? at : -at) * step + (grip.current?.slot === slot.id ? slip : 0);
        return (
          <div key={slot.id} class="n-disc">
            <span class="n-slot">{name}</span>
            <div
              class="n-face"
              role="spinbutton"
              tabIndex={0}
              aria-label={name}
              aria-valuenow={at}
              aria-valuetext={nameOf(answer[slot.id])}
              onKeyDown={(event) => {
                const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : isTap && (event.key === 'Enter' || event.key === ' ') ? (at ? -1 : 1) : 0;
                if (!by) return;
                event.stopPropagation();
                event.preventDefault();
                turn(by);
              }}
              onPointerDown={(event) => {
                grip.current = { slot: slot.id, angle: angleOf(event) };
                moved.current = false;
                setSlip(0);
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (grip.current?.slot !== slot.id) return;
                const by = ((angleOf(event) - grip.current.angle + 540) % FULL) - 180;
                if (Math.abs(by) > 8) moved.current = true;
                if (Math.abs(by) < step / 2) return setSlip(by);
                grip.current.angle += Math.sign(by) * step;
                setSlip(by - Math.sign(by) * step);
                turn(isTap ? Math.sign(by) : -Math.sign(by));
              }}
              onPointerUp={() => {
                grip.current = null;
                setSlip(0);
                if (!moved.current) turn(isTap && at ? -1 : 1); // a touch does the next thing
              }}
              onPointerCancel={() => {
                grip.current = null;
                setSlip(0);
              }}
            >
              <svg viewBox="-60 -60 120 120" aria-hidden="true">
                <circle r="56" class="n-rim" />
                <g transform={`rotate(${shown})`} class={grip.current?.slot === slot.id ? undefined : 'n-settles'}>
                  <circle r="50" class="n-drum" />
                  {isTap
                    ? <g transform="translate(-36 -36) scale(3)"><path d={table.icons[slot.id]} class="n-handle" /></g>
                    : options.map((option, index) => (
                      <g key={option} transform={`rotate(${index * step}) translate(-12 -46)`}><path d={table.icons[option]} class="n-mark" /></g>
                    ))}
                </g>
                {!isTap && <path d="M-7 -60H7L0 -50Z" class="n-pin" />}
              </svg>
            </div>
            <strong>{nameOf(answer[slot.id])}</strong>
          </div>
        );
      })}
    </div>
  );
}

/** What the open taps leave, in tonnes. */
function Level({ weighs, ask, answer }: { weighs: NonNullable<Move['weighs']>; ask: Question; answer: Answer }) {
  const left = ask.slots.reduce((sum, { id, options }) => (answer[id] === (options ?? ask.options)?.[0] ? sum : sum - weighs.of[id]), weighs.full);
  return (
    <p class="n-level" role="status">
      <span aria-hidden="true">{Array.from({ length: weighs.full }, (_, index) => <i key={index} class={index < left ? 'n-full' : undefined} />)}</span>
      {left} t
    </p>
  );
}

function Order({ table, act, ask, answer, change, nameOf }: AskProps) {
  const row = ask.slots.map(({ id }) => answer[id]);
  /** The focus goes with what moves. */
  const list = useRef<HTMLOListElement>(null);
  const moved = useRef<string | null>(null);
  useLayoutEffect(() => {
    const id = moved.current;
    moved.current = null;
    if (id) [...(list.current?.querySelectorAll<HTMLElement>('button') ?? [])].find((button) => button.dataset?.id === id)?.focus();
  });
  // The first one and the last one still take the focus: a disabled button would lose it.
  const move = (at: number, by: number) => {
    if (!row[at + by]) return;
    moved.current = `${row[at]}${by}`;
    const next = [...row];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    change(Object.fromEntries(ask.slots.map(({ id }, index) => [id, next[index]])));
    act(() => table.sound('move'));
  };
  return (
    <ol ref={list} class="n-order">
      {ask.slots.map((slot, at) => (
        <li key={row[at]}>
          <Drawing table={table} id={row[at]} />
          <span>{slot.label && <small>{say(slot.label)}</small>}{nameOf(row[at])}</span>
          <button type="button" data-id={`${row[at]}-1`} aria-disabled={at === 0} aria-label={`${nameOf(row[at])} : ${texts.up}`} onClick={() => move(at, -1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg></button>
          <button type="button" data-id={`${row[at]}1`} aria-disabled={at === row.length - 1} aria-label={`${nameOf(row[at])} : ${texts.down}`} onClick={() => move(at, 1)}><svg class="n-icon" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg></button>
        </li>
      ))}
    </ol>
  );
}

const HEARD: Readonly<Record<Tone, SoundEffect>> = { long: 'bump', short: 'tap', low: 'low', middle: 'middle', high: 'high' };

/** Each stroke is seen and heard at once. */
function Beats({ table, act, move, ask, answer, change, nameOf }: AskProps) {
  const tones = move?.tones ?? ['long', 'short'];
  const next = ask.slots.find(({ id }) => answer[id] === undefined);
  const options = ask.options ?? [];
  return (
    <div class="n-beats">
      <ol>{ask.slots.map(({ id }) => <li key={id} class={answer[id] === undefined ? '' : `n-tone n-${tones[options.indexOf(answer[id])]}`}><span class="visually-hidden">{answer[id] === undefined ? texts.choose : nameOf(answer[id])}</span></li>)}</ol>
      <div class="n-options">
        {options.map((option, index) => (
          <button
            key={option}
            type="button"
            class="n-button n-ring"
            aria-disabled={!next}
            onClick={() => {
              if (!next) return;
              change({ ...answer, [next.id]: option });
              act(() => table.sound(HEARD[tones[index]]));
            }}
          >
            <i class={`n-tone n-${tones[index]}`} aria-hidden="true" />{nameOf(option)}
          </button>
        ))}
        <button type="button" class="n-button" onClick={() => change({})}>{texts.erase}</button>
      </div>
    </div>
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
  if (lacks && gesture.kind === 'search') {
    return (
      <>
        <p role="status">{lacks === 'coming' ? texts.coming : texts.notCome}</p>
        {lacks === 'failed' && (
          <>
            {/* Without a connection, the words tell what there was to find, and the story goes on. */}
            <p>{say(gesture.alt)}</p>
            <button type="button" class="n-button n-main" onClick={table.bring}>{texts.tryIt}</button>
            <button type="button" class="n-button" onClick={() => act(table.complete)}>{texts.goOn}</button>
          </>
        )}
      </>
    );
  }
  if (gesture.kind === 'turn') return <Turn table={table} act={act} gesture={gesture} />;
  if (gesture.kind === 'listen') return <Listen table={table} act={act} gesture={gesture} />;
  if (gesture.kind === 'search') return <Search table={table} act={act} gesture={gesture} />;
  const { paragraphs, gained } = table.said.value;
  return (
    <>
      <p class={lacks ? undefined : 'visually-hidden'}>{say(gesture.alt)}</p>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <div aria-live="polite">{paragraphs.map((paragraph) => <p key={paragraph.fr} class="n-read">{say(paragraph)}</p>)}</div>
      {gained.length > 0 && <div class="n-gains">{gained.map((id) => <p key={id} class="n-gained"><span><small>{texts.gotClue}</small>{say(table.scenario.facts[id].name!)}</span></p>)}</div>}
      <button type="button" class="n-button n-main" onClick={() => act(table.complete)}>{texts.goOn}</button>
    </>
  );
}

const QUARTER = Math.PI / 2;

function Turn({ table, act, gesture }: Props & { gesture: Extract<Gesture, { kind: 'turn' }> }) {
  const [angle, setAngle] = useState(0);
  const grip = useRef<number | null>(null);
  const goal = gesture.turns * Math.PI * 2;
  const done = useRef(false);
  const latest = useRef(0);
  const add = (by: number) => {
    if (done.current) return;
    const before = latest.current;
    const next = Math.min(goal, Math.max(0, before + by));
    latest.current = next;
    setAngle(next);
    if (Math.floor(next / QUARTER) > Math.floor(before / QUARTER)) act(() => table.sound('tap'));
    if (next < goal - 0.01) return;
    done.current = true;
    act(table.complete);
  };
  const angleOf = (event: TargetedPointerEvent<HTMLElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return Math.atan2(event.clientY - top - height / 2, event.clientX - left - width / 2);
  };
  const degrees = (angle * 180) / Math.PI;
  return (
    <>
      <p>{gesture.text ? say(gesture.text) : texts.turnText}</p>
      <div
        class="n-crank"
        onPointerDown={(event) => {
          grip.current = angleOf(event);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (grip.current === null) return;
          const now = angleOf(event);
          const by = Math.atan2(Math.sin(now - grip.current), Math.cos(now - grip.current));
          grip.current = now;
          add(by);
        }}
        onPointerUp={() => { grip.current = null; }}
        onPointerCancel={() => { grip.current = null; }}
      >
        <svg viewBox="-60 -60 120 120" aria-hidden="true">
          <circle r="54" class="n-rim" />
          <circle r="54" class="n-way" pathLength={1} stroke-dasharray={`${angle / goal} 1`} transform="rotate(-90)" />
          <g transform={`rotate(${degrees})`}>
            <circle r="34" class="n-drum" />
            <path d="M0 0H38" class="n-arm" />
            <rect x="-7" y="-7" width="14" height="14" class="n-square" />
            <circle cx="38" r="10" class="n-knob" />
          </g>
        </svg>
      </div>
      <p class="n-count" role="status">{texts.turned(Math.floor(angle / (Math.PI * 2)), gesture.turns)}</p>
      <button type="button" class="n-button n-main" onClick={() => add(QUARTER)}>{texts.turnMore}</button>
    </>
  );
}

/** Milliseconds of each note, silence included. */
const LASTS = { long: 900, short: 450, rest: 500, low: 600, middle: 600, high: 600 } as const;

function Listen({ table, act, gesture }: Props & { gesture: Extract<Gesture, { kind: 'listen' }> }) {
  const [at, setAt] = useState(-1);
  const [heard, setHeard] = useState(false);
  const { notes } = gesture;
  useEffect(() => {
    if (at < 0) return;
    if (at >= notes.length) {
      setAt(-1);
      setHeard(true);
      return;
    }
    const note = notes[at];
    if (note !== 'rest') table.sound(gesture.watch ? 'flip' : HEARD[note]);
    const timer = setTimeout(() => setAt(at + 1), LASTS[note]);
    return () => clearTimeout(timer);
  }, [at]);
  return (
    <>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <ol class={gesture.watch ? 'n-notes n-watch' : 'n-notes'}>{notes.map((note, index) => <li key={index} class={`n-tone n-${note}${index === at ? ' n-now' : ''}`}>{note !== 'rest' && <span class="visually-hidden">{texts.tones[note]}</span>}</li>)}</ol>
      <div class="n-options">
        <button type="button" class={heard ? 'n-button' : 'n-button n-main'} onClick={() => setAt(0)}>{gesture.watch ? texts.watch : texts.listen}</button>
        {heard && <button type="button" class="n-button n-main" onClick={() => act(table.complete)}>{texts.goOn}</button>}
      </div>
    </>
  );
}

function Search({ table, act, gesture }: Props & { gesture: Extract<Gesture, { kind: 'search' }> }) {
  const found = table.found.value;
  const all = found.length === gesture.finds.length;
  const { how } = gesture;
  const keys = how === 'throw' ? texts.throwKeys : how ? texts.reachKeys : texts.searchKeys;
  /** The pull of a throw, for who does not see it, and how the last one went. Empty in the air, so that the same words are said again. */
  const { x, y } = table.light.value;
  const pull = how === 'throw' && !table.flying.value && `${table.misses.value ? texts.tooFar(table.over.value) : ''} ${texts.aim(Math.round(x / STEP), Math.round(y / STEP))}`;
  const next = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (all) next.current?.focus();
  }, [all]);
  return (
    <>
      <p class="visually-hidden">{say(gesture.alt)}</p>
      {gesture.text && <p>{say(gesture.text)}</p>}
      <p class="n-hint">{how === 'throw' && table.misses.value > 0 && !all ? texts.missed : keys}</p>
      <p class="n-count" role="status">{how ? (all ? say(gesture.finds[0].name) : pull) : <>{texts.found(found.length, gesture.finds.length)}{found.length > 0 && ` : ${found.map((index) => say(gesture.finds[index].name)).join(', ')}`}</>}</p>
      {all ? <button ref={next} type="button" class="n-button n-main" onClick={() => act(table.complete)}>{texts.goOn}</button> : how === 'throw'
        ? <button type="button" class="n-button n-main n-guide" disabled={table.flying.value} onClick={() => act(table.throwIt)}>{texts.throwIt}</button>
        : <div tabIndex={0} class="n-guide" aria-label={keys} />}
    </>
  );
}
