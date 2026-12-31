import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentProps } from 'preact';
import { Carousel } from '../../carousel/Carousel';
import type { GameSelection, RoundOptions } from '../../core/contract';
import { formatNumber, language, locale } from '../../core/i18n';
import { partOf } from '../../core/parts';
import { openings } from '../../shell/loading/opening';
import game from './index';
import { hearsVoice, settings } from '../../shell/sound/settings';
import { ownerOf } from './kartSeats';
import { bestOf } from './memory';
import { SelectionStage, type Pair, type Show } from './SelectionStage';
import { maps } from './selectionMaps';
import { LAPS, type KartId, type Level, type PilotId } from './state';
import { texts } from './texts';
import './selection.css';

const karts = Object.keys(texts.karts) as KartId[];
const pilots = Object.keys(texts.pilots) as PilotId[];
const circuits = Object.keys(texts.circuits) as (keyof typeof texts.circuits)[];
const fr = language === 'fr';
const words = fr ? {
  vehicle: 'Quel kart ?', driver: 'Qui conduit ?', race: 'Quelle course ?', summary: 'Prêt à partir ?',
  choose: 'Choisir', go: 'C’est parti', change: 'Changer', back: 'Retour', listen: 'Écouter le nom',
  lap: 'le tour', loading: 'Chargement…', unavailable: 'Course indisponible. Réessaie ou choisis une autre course.',
} : {
  vehicle: 'Which kart?', driver: 'Who’s driving?', race: 'Which race?', summary: 'Ready to race?',
  choose: 'Choose', go: 'Let’s go', change: 'Change', back: 'Back', listen: 'Hear the name',
  lap: 'per lap', loading: 'Loading…', unavailable: 'Race unavailable. Try again or choose another race.',
};
const english = { carousel: 'carousel', item: 'slide', previous: 'Previous', next: 'Next', position: (n: number, total: number) => `${n} of ${total}` };
const motion = '(prefers-reduced-motion: reduce)';
type Step = 'vehicle' | 'driver' | 'race' | 'summary';
type Circuit = typeof circuits[number];
type MapId = keyof typeof maps;

export async function prepare(options: RoundOptions) {
  const { id } = game.meta;
  const part = partOf(game, options)!;
  const state = openings.part(id, part);
  if (state.peek() !== 'open') await openings.askPart(id, part);
  return state.peek() === 'open';
}

function mapId(circuit: Circuit, options: RoundOptions): MapId {
  return circuit === 'paris' && options.aspect === 'paris1900' ? 'paris1900' : circuit;
}

const scenery: Record<MapId, [string, string, string]> = {
  paris: ['#815b54', '#332840', '#ffcb87'],
  paris1900: ['#8c6e46', '#393027', '#ffe1a1'],
  plage: ['#267b8b', '#164356', '#ffe1a1'],
  jungle: ['#52763d', '#172f30', '#dcf19b'],
  col: ['#7f76a4', '#39304f', '#ffdabd'],
};

function CircuitPicture({ id, active }: { id: MapId; active: boolean }) {
  const { line, start } = maps[id];
  const [light, dark, ink] = scenery[id];
  const [x, y] = start.split(' ');
  return <div class="kart-map" style={{ '--map-light': light, '--map-dark': dark }} aria-hidden="true">
    <svg viewBox="0 0 240 160">
      <polygon points={line} fill={dark} fill-opacity=".52" stroke="#171d30" stroke-opacity=".65" stroke-width="11" stroke-linejoin="round" />
      <polygon points={line} fill="none" stroke={ink} stroke-opacity=".6" stroke-width="5" stroke-linejoin="round" />
      <polygon class={active ? 'kart-map-trace' : undefined} points={line} fill="none" stroke={ink}
        stroke-width="3" pathLength="100" stroke-dasharray="18 82" stroke-linecap="round" />
      <circle cx={x} cy={y} r="4.5" fill="#fff7ec" stroke={dark} stroke-width="2" />
    </svg>
  </div>;
}

export function Selection({ entry, options, age, onClose, onStart }: ComponentProps<GameSelection['Panel']>) {
  const young = age === '3-6';
  const [step, setStep] = useState<Step>(entry === 'race' || entry === 'summary' ? entry : 'vehicle');
  const [draft, setDraft] = useState(options);
  const listing: readonly string[] = step === 'vehicle' ? karts : step === 'driver' ? pilots : circuits;
  const kart = draft.bolide as KartId;
  const pilot = draft.pilote as PilotId;
  const indexOfDraft = () => Math.max(0, listing.indexOf(step === 'vehicle' ? kart : step === 'driver' ? pilot : draft.circuit));
  const [settled, settle] = useState(indexOfDraft);
  const index = Math.min(settled, listing.length - 1);
  const position = useRef(index);
  const wake = useRef<() => void>(() => {});
  const title = useRef<HTMLHeadingElement>(null);
  const show = useRef<Show | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  const attempt = useRef(0);
  const alive = useRef(true);
  const [holding, hold] = useState(false);
  const [error, setError] = useState(false);
  const [offset, setOffset] = useState(index);
  const [said, setSaid] = useState(false);

  const pair = (id: KartId, rider: PilotId): Pair => ({ kart: id, pilot: rider });
  const riderFor = (id: KartId) => id === kart ? pilot : ownerOf[id];
  const pairs = step === 'vehicle' ? karts.map(id => pair(id, young ? riderFor(id) : ownerOf[id]))
    : step === 'driver' ? pilots.map(id => pair(kart, id)) : [pair(kart, pilot)];
  const labels = step === 'vehicle' ? karts.map(id => young ? `${texts.karts[id]} · ${texts.pilots[riderFor(id)]}` : texts.karts[id])
    : step === 'driver' ? pilots.map(id => texts.pilots[id]) : circuits.map(id => texts.circuits[id]);
  const current = labels[index];
  const circuit = (step === 'race' ? circuits[index] : draft.circuit) as Circuit;
  const map = mapId(circuit, draft);
  const best = !young && circuit && bestOf(map, draft.vitesse as Level, Number(draft.tours) || LAPS, draft.aide !== 'non' && draft.vitesse !== 'fou' ? 'helped' : 'alone');

  const pronounce = (name: string) => {
    if (!hearsVoice(settings.state.peek()) || !window.speechSynthesis || !name) return;
    const line = new SpeechSynthesisUtterance(name);
    line.lang = locale();
    line.rate = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(line);
  };

  function leave() {
    attempt.current++;
    window.clearTimeout(timer.current);
    show.current = null;
    busy.current = false;
    hold(false);
    if (step === 'race' && entry === 'race') onClose();
    else if (step === 'driver') setStep('vehicle');
    else if (step === 'race') setStep(young ? 'vehicle' : 'driver');
    else if (step === 'vehicle' && entry === 'summary') setStep('summary');
    else onClose();
  }

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      leave();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [step]);
  useEffect(() => () => {
    alive.current = false;
    window.clearTimeout(timer.current);
    if (young) window.speechSynthesis?.cancel();
  }, []);
  useLayoutEffect(() => {
    setError(false);
    const next = indexOfDraft();
    settle(next);
    position.current = step === 'summary' ? 0 : next;
    setOffset(next);
    title.current?.focus({ preventScroll: true });
  }, [step]);
  const spokenName = step === 'summary' ? `${texts.karts[kart]}. ${texts.pilots[pilot]}. ${texts.circuits[circuit]}` : current;
  useEffect(() => {
    if (young && said) pronounce(spokenName);
  }, [step, spokenName, said]);

  async function confirm() {
    if (busy.current) return;
    if (step !== 'summary' && Math.abs(position.current - index) > 0.035) return;
    busy.current = true;
    hold(true);
    setSaid(true);
    if (step === 'race' || step === 'summary') {
      setError(false);
      const ticket = ++attempt.current;
      const chosen = { ...draft, circuit };
      const ready = await prepare(chosen).catch(() => false);
      if (!alive.current || attempt.current !== ticket) return;
      if (!ready || !onStart(chosen)) {
        busy.current = false;
        hold(false);
        setError(true);
      }
      return;
    }
    const value = step === 'vehicle' ? karts[index] : pilots[index];
    const next = step === 'vehicle' ? { ...draft, bolide: value, ...(young && { pilote: riderFor(value as KartId) }) } : { ...draft, pilote: value };
    const proceed = () => {
      show.current = null;
      busy.current = false;
      hold(false);
      setDraft(next);
      setStep(step === 'vehicle' && !young ? 'driver' : 'race');
    };
    if (matchMedia(motion).matches) proceed();
    else {
      show.current = { kind: step, at: performance.now() };
      timer.current = window.setTimeout(proceed, step === 'vehicle' ? 1050 : 470);
    }
  }

  const race = step === 'race';
  const summary = step === 'summary';
  const shown = Math.round(offset);
  const mapStage = race && <div class="kart-map-stage">
    {[shown - 1, shown + 1, shown].map(slot => {
      const at = (slot + circuits.length) % circuits.length;
      const delta = slot - offset;
      return <div key={at} class="kart-map-slide" style={{ '--slide': delta, '--edge': Math.min(1, Math.abs(delta)) }}>
        <CircuitPicture id={mapId(circuits[at], draft)} active={at === index} />
      </div>;
    })}
  </div>;
  const stage = <SelectionStage pairs={pairs} index={summary ? 0 : Math.min(index, pairs.length - 1)} position={position} show={show} wake={wake} />;
  const details = (
    <div class="kart-selection-info">
      <h2>{summary ? `${texts.karts[kart]} · ${texts.pilots[pilot]}` : current}</h2>
      {summary ? <p>{texts.circuits[circuit]}{!young && map === 'paris1900' && ' · 1900'}</p>
        : race ? <p>{[!young && map === 'paris1900' && '1900', !young && `${formatNumber(maps[map].length)} m ${words.lap}`, !young && texts.levels[draft.vitesse as Level],
          best && texts.best(texts.seconds(best.time), draft.aide !== 'non' && draft.vitesse !== 'fou')].filter(Boolean).join(' · ')}</p>
        : <p>{step === 'vehicle' ? texts.handling[karts[index]] : texts.powers[pilots[index]]}</p>}
      {race && !young && circuit === 'paris' && <small>{texts.credit}</small>}
    </div>
  );
  return <main class="g-theme kart-selection" data-step={step}>
    <header class="kart-selection-head">
      <button type="button" class="kart-back" onClick={leave} aria-label={words.back}>←</button>
      <h1 tabIndex={-1} ref={title}>{words[step]}</h1>
      {young && <button type="button" class="kart-back" aria-label={words.listen} onClick={() => { if (said) pronounce(spokenName); else setSaid(true); }}>♪</button>}
    </header>
    <div class="kart-selection-stage">
      {summary ? <div class="kart-summary-stage" aria-hidden="true">{stage}</div> : <div inert={holding}>
        <Carousel label={words[step]} listKey={step} index={indexOfDraft()} loop dots labels={fr ? undefined : english}
          items={listing.map((id, i) => ({ id, label: labels[i], content: null }))}
          background={race ? mapStage : stage} details={details}
          onSettle={i => {
            if (i === index) return;
            settle(i);
            setSaid(true);
            if (race && busy.current) {
              attempt.current++;
              busy.current = false;
              hold(false);
            }
          }}
          onPosition={at => {
            position.current = at;
            if (race) setOffset(at);
            else wake.current?.();
          }} />
      </div>}
    </div>
    {summary && details}
    <footer class="kart-selection-foot">
      {error && <p role="alert">{words.unavailable}</p>}
      <button type="button" class="g-play kart-confirm" onClick={confirm} disabled={holding}>
        {holding && (race || summary) ? words.loading : race || summary ? words.go : words.choose}
      </button>
      {summary && <button type="button" class="kart-change" onClick={() => setStep('vehicle')} disabled={holding}>{words.change}</button>}
    </footer>
  </main>;
}
