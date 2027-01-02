import type { ComponentProps } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CarouselDots } from '../../carousel/Carousel';
import { createCarousel, type CarouselController } from '../../carousel/core';
import type { GameSelection } from '../../core/contract';
import { language } from '../../core/i18n';
import { canPlayTable, loadFlipperPurchase, mayOpenPurchase } from '../../shell/flipperPurchase';
import { openedPart } from '../../shell/games';
import { openings } from '../../shell/loading/opening';
import { results } from '../../shell/results/store';
import { texts as roundWords } from '../../shell/roundTexts';
import { texts as startWords } from '../../shell/startTexts';
import { StarIcon } from '../../shell/theme/Icon';
import { painted, useCutPicture } from '../../shell/theme/painted';
import type { TablePart } from './part';
import { SelectionStage } from './SelectionStage';
import { chooser as words } from './selection/texts';
import { tableIndex, tableSlots } from './selectionWindow';
import { READY } from './tables/ready';
import { texts } from './texts';
import './selection.css';

const game = 'flipper';
const purchaseWords = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1' ? {
  fr: { locked: 'Cette table est verrouillée dans l’application.', parent: 'Pour les parents', unavailable: 'Google Play est indisponible pour le moment.' },
  en: { locked: 'This table is locked in the app.', parent: 'For parents', unavailable: 'Google Play is unavailable right now.' },
}[language] : undefined;
const tableIds = READY.map(({ value }) => value);
const read = (index: number) => openedPart(game, READY[index].value) as TablePart | undefined;
const load = async (index: number) => {
  await openings.askPart(game, READY[index].value);
  return read(index);
};
const reload = async (index: number) => {
  await openings.askPartAgain(game, READY[index].value);
  return read(index);
};

function FlatPicture({ id }: { id: string }) {
  const [failed, fail] = useState(false);
  const [asked, wasCut] = useCutPicture();
  const address = painted.value?.[`part-${game}-${id}`];
  return <div class="flipper-flat-picture" aria-hidden="true">
    {address && !failed && <img alt="" key={asked} src={address} onError={() => wasCut() || fail(true)} />}
  </div>;
}

export function Selection({ options, onClose, onStart }: ComponentProps<GameSelection['Panel']>) {
  const initial = useRef(tableIndex(options.table));
  const track = useRef<HTMLDivElement>(null);
  const control = useRef<CarouselController>(null);
  const position = useRef(initial.current);
  const wake = useRef<() => void>(() => {});
  const alive = useRef(true);
  const pending = useRef<symbol | undefined>(undefined);
  const [index, settle] = useState(initial.current);
  const [flatCentre, setFlatCentre] = useState(initial.current);
  const [flat, setFlat] = useState(options.vue === '2d');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [ParentPurchase, showParent] = useState<Awaited<ReturnType<NonNullable<typeof loadFlipperPurchase>>>>();
  const [parentError, setParentError] = useState(false);
  const selected = READY[index];
  const locked = purchaseWords !== undefined && !canPlayTable(selected.value);
  const canOpenParent = locked && mayOpenPurchase.value;
  const result = results.of(game, selected.value, '');

  function cancel() {
    pending.current = undefined;
    setBusy(false);
    setError(false);
    setParentError(false);
  }

  useLayoutEffect(() => {
    const element = track.current!;
    const carousel = createCarousel(element, {
      index: initial.current,
      instant: flat,
      onPosition(at) {
        position.current = at;
        if (flat) setFlatCentre(Math.round(at));
        else wake.current();
      },
      onSettle(next) {
        cancel();
        settle(next);
        wake.current();
      },
    });
    control.current = carousel;
    let lastWidth = element.getBoundingClientRect().width;
    const resize = new ResizeObserver(() => {
      const width = element.getBoundingClientRect().width;
      if (width === lastWidth) return;
      lastWidth = width;
      carousel.refresh();
    });
    resize.observe(element);
    return () => {
      resize.disconnect();
      carousel.destroy();
    };
  }, [flat]);

  useLayoutEffect(() => {
    track.current?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => () => { alive.current = false; }, []);

  async function confirm() {
    const carousel = control.current;
    if ((purchaseWords && !canPlayTable(selected.value)) || pending.current || !carousel || carousel.index !== index) return;
    // Confirm the title the player sees, stopping any scroll that would replace it.
    carousel.go(index, 'instant');
    const at = carousel.position;
    const attempt = Symbol();
    pending.current = attempt;
    setBusy(true);
    setError(false);
    const part = read(index) ?? await load(index).catch(() => undefined);
    if (!alive.current || pending.current !== attempt) return;
    if (carousel !== control.current || carousel.position !== at) return cancel();
    if (purchaseWords && !canPlayTable(selected.value)) return cancel();
    if (part) {
      if (onStart({ ...options, table: selected.value })) return;
      wake.current();
    }
    setError(true);
    setBusy(false);
    pending.current = undefined;
  }

  async function askParent() {
    if (!loadFlipperPurchase || !mayOpenPurchase.peek()) return;
    const panel = await loadFlipperPurchase().catch(() => undefined);
    if (!alive.current || control.current?.index !== index || canPlayTable(selected.value) ||
        !mayOpenPurchase.peek()) return;
    if (panel) showParent(() => panel);
    else setParentError(true);
  }

  const flatSlots = flat ? tableSlots(flatCentre) : [];
  const label = (at: number) => words.position(READY[at].label, at + 1, READY.length);
  return <main class="g-theme flipper-selection" data-table={selected.value} onKeyDown={event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
      onClose();
    } else if (event.key === 'Tab') {
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, [tabindex="0"]');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.target !== (event.shiftKey ? first : last)) return;
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }}>
    <header class="flipper-selection-head">
      <button type="button" onClick={() => { cancel(); onClose(); }} aria-label={words.back}>←</button>
      <h1>{words.title}</h1>
    </header>
    <div class="carousel flipper-carousel" role="group" aria-roledescription={words.carousel} aria-label={texts.options.table}>
      <div class="carousel__stage">
        {!flat && <div class="carousel__background" aria-hidden="true">
          <SelectionStage position={position} settled={index} wake={wake} read={read} load={load} reload={reload}
            fallback={() => {
              initial.current = index;
              setFlatCentre(index);
              setFlat(true);
            }} />
        </div>}
        <div class="carousel__track" ref={track} tabIndex={0} role="group" aria-label={texts.options.table}
          onKeyDownCapture={event => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) cancel();
          }}
          onPointerDown={cancel} onWheel={cancel}>
          {READY.map(({ value }, i) => <div key={value} class="carousel__item" data-table-choice={value} role="group" aria-label={label(i)} inert={index !== i}>
            {flatSlots.includes(i) && <FlatPicture id={value} />}
          </div>)}
        </div>
      </div>
      <div class="carousel__controls">
        <button type="button" aria-label={words.previous} aria-disabled={index === 0}
          onClick={() => { if (index > 0) { cancel(); control.current?.previous(); } }}>←</button>
        <CarouselDots items={tableIds} active={index} label={label}
          onChoose={i => { if (i !== index) cancel(); control.current?.go(i); }} />
        <button type="button" aria-label={words.next} aria-disabled={index === READY.length - 1}
          onClick={() => { if (index < READY.length - 1) { cancel(); control.current?.next(); } }}>→</button>
      </div>
      <div class="carousel__announcement" aria-live="polite" aria-atomic="true">{label(index)}</div>
    </div>
    <footer class="flipper-selection-foot">
      <h2>{selected.label}</h2>
      <p>{purchaseWords && locked ? <><span aria-hidden="true">🔒</span> {purchaseWords.locked}</> : words.descriptions[selected.value]}</p>
      {!locked && result && <p class="flipper-result">
        <span>{startWords.best(result.best)}</span>
        {!!result.stars && <span class="g-rank" role="img" aria-label={roundWords.stars(result.stars)}>
          {Array.from({ length: result.stars }, (_, i) => <StarIcon key={i} />)}
        </span>}
      </p>}
      {purchaseWords && locked
        ? canOpenParent && <>
          <button class="g-chip" type="button" onClick={askParent}>{purchaseWords.parent}</button>
          {parentError && <p role="status">{purchaseWords.unavailable}</p>}
        </>
        : <>
          {error && openings.part(game, selected.value).value !== 'open' && <p role="alert">{words.unavailable}</p>}
          <button class="g-play" type="button" data-round-confirm="table" aria-disabled={busy} onClick={confirm}>{busy ? words.loading : words.play}</button>
        </>}
    </footer>
    {canOpenParent && ParentPurchase && <ParentPurchase table={selected.value} onClose={() => showParent(undefined)} />}
  </main>;
}
