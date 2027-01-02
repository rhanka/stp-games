import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentProps } from 'preact';
import { Carousel } from '../../carousel/Carousel';
import type { GameSelection, RoundOptions } from '../../core/contract';
import { formatNumber, language, locale } from '../../core/i18n';
import { partOf } from '../../core/parts';
import { openedPart } from '../../shell/games';
import { openings } from '../../shell/loading/opening';
import game from './index';
import { hearsVoice, settings } from '../../shell/sound/settings';
import { ownerOf } from './kartSeats';
import type { Course } from './parts/streets/course';
import { mapCredit, preview } from './preview';
import { bestOf } from './memory';
import { SelectionStage, type Pair, type Show } from './SelectionStage';
import { maps } from './selectionMaps';
import { SPRINT, startSprint } from './sprint';
import { LAPS, type KartId, type Level, type PilotId } from './state';
import { texts } from './texts';
import './selection.css';

const karts = Object.keys(texts.karts) as KartId[];
const pilots = Object.keys(texts.pilots) as PilotId[];
const circuits = Object.keys(texts.circuits) as (keyof typeof texts.circuits)[];
const fr = language === 'fr';
const words = fr ? {
  vehicle: 'Quel kart ?', driver: 'Qui conduit ?', race: 'Quelle course ?', summary: 'Prêt à partir ?',
  choose: 'Choisir', change: 'Changer', back: 'Retour', listen: 'Écouter le nom',
  lap: 'le tour', loading: 'Chargement…', unavailable: 'Course indisponible. Réessaie ou choisis une autre course.',
} : {
  vehicle: 'Which kart?', driver: 'Who’s driving?', race: 'Which race?', summary: 'Ready to race?',
  choose: 'Choose', change: 'Change', back: 'Back', listen: 'Hear the name',
  lap: 'per lap', loading: 'Loading…', unavailable: 'Race unavailable. Try again or choose another race.',
};
const english = { carousel: 'carousel', item: 'slide', previous: 'Previous', next: 'Next', position: (n: number, total: number) => `${n} of ${total}` };
const motion = '(prefers-reduced-motion: reduce)';
// Snap positions can land a fraction of a pixel from the center.
const frontShare = 0.99;
type Step = 'vehicle' | 'driver' | 'race' | 'summary';
type Circuit = typeof circuits[number];
type MapId = keyof typeof maps;

export async function prepare(options: RoundOptions) {
  const { id } = game.meta;
  const part = partOf(game, options)!;
  const state = openings.part(id, part);
  if (state.peek() !== 'open') await openings.askPart(id, part);
  if (state.peek() !== 'open') return false;
  if (part !== preview?.value) return true;
  const course = openedPart(id, part) as Course;
  return !!await course.prepare(async name => {
    await openings.askPart(id, name);
    return openedPart(id, name);
  });
}

function mapId(circuit: Circuit, options: RoundOptions): MapId {
  return circuit === 'paris' && options.aspect === 'paris1900' ? 'paris1900' : circuit;
}

// Miniatures of the circuit scenery, using its road and terrain palette.
const scenery: Record<MapId, [sky: string, horizon: string, ground: string, road: string]> = {
  paris: ['#70b7e8', '#e8f4ef', '#e2c7a5', '#646471'],
  paris1900: ['#e8bc75', '#fff0c1', '#d9ba8d', '#705c50'],
  plage: ['#3eb4e4', '#c2f6f6', '#f6dda6', '#646b78'],
  jungle: ['#519ca0', '#e5e5ad', '#5f8a3a', '#c98352'],
  col: ['#a39fd3', '#ffcba1', '#fff2f6', '#6a6078'],
};

function Landmarks({ id }: { id: MapId }) {
  switch (id) {
    case 'paris':
    case 'paris1900':
      return <>
        <path fill="#9dadae" d="M0 98V76h16V64h14v12h18v12h82V73h14V63h19v15h24v-9h22v12h22V69h9v40z" />
        {/* Opéra Garnier and the Vendôme column */}
        <path fill="#487675" d="M12 89h13l9-14h20q3-20 18-20t18 20h16l10 14h13v24H12z" />
        <path fill="#f1d494" d="M17 91h108v39H17zM44 87l27-11 29 11z" />
        <path stroke="#956747" stroke-width="5" d="M30 99v20m13-20v20m14-20v20m14-20v20m14-20v20m14-20v20m13-20v20" />
        <path fill="#527362" d="M178 122h29v-6h-8V69h4v-5h-8v-8h-5v8h-8v5h4v47h-8z" />
        <path fill="#f2dfbc" d="M0 128h240v9H0z" />
      </>;
    case 'plage':
      return <>
        <path fill="#1593b8" d="M0 74h240v62q-51-20-106-4T0 130z" />
        <path fill="#35c9c4" stroke="#f2feee" stroke-width="3" d="M0 112q57 21 127 3t113 8v13q-44-18-106 0T0 132z" />
        {/* The pier and the way into the tunnel */}
        <path fill="#a87952" d="M15 129l71-37h45l-66 37z" />
        <path stroke="#7a533d" stroke-width="4" d="M69 143v-17m25 4v-18m19 5v-15m14 6V96" />
        <path fill="#b57a54" d="M169 131v-18q15-37 43-31l28 13v36z" />
        <path fill="#57566a" d="M189 132v-19a15 15 0 0 1 30 0v19z" />
        <path fill="#e5402f" d="M14 147v-19l-8 1 14-15 18 14-20-1v20z" />
      </>;
    case 'jungle':
      return <>
        <path fill="#4f8f5c" d="M0 85Q43 29 84 76q27-53 63 0 51-51 93 3v88H0z" />
        <path fill="#35a894" d="M240 115q-108-18-128 19T0 164v40q104-14 134-51t106-27z" />
        {/* Giant trees frame the temple and its rope bridge. */}
        <path fill="#7a563a" d="M12 154l8-83h9l8 83zM211 144l8-85h8l7 85z" />
        <path fill="#1f6238" d="M0 81V57q20-24 34-9 23-2 34 27-15 14-31 6-18 17-37 0zm191-8q-6-22 14-29 11-20 35-8v40q-20 12-33 0z" />
        <path fill="#b9ad85" d="M134 116h60v-8h-8V96h-8V84h-8V73h-14v11h-8v12h-7v12h-7z" />
        <path fill="#654030" d="M159 116V95h10v21z" />
        <path fill="none" stroke="#a9794a" stroke-width="6" d="M46 127q29 23 64 5" />
        <path fill="none" stroke="#594630" stroke-width="2" d="M46 117q29 23 64 5m-63 5v-15m15 23v-14m15 17v-13m16 13v-13m16 8v-15" />
      </>;
    case 'col':
      return <>
        <path fill="#827da2" d="M0 126V92l38-42 26 24 27-36 22 28 45-52 35 56 19-19 28 37v42z" />
        <path fill="#fff2f6" d="M17 75l21-25 26 24-16-3-9 5-8-7zm55-13 19-24 22 28-15-8-8 6-7-6zm49-5 37-43 35 56-24-17-9 8-11-13zm72 13 19-19 19 28-17-10-8 4z" />
        <path fill="#e6d6e5" d="M0 119q75-23 125 2t115-16v54H0z" />
        {/* Timber chalets beside the snow road and its tunnel. */}
        <path fill="#9a5f38" d="M13 120h46v21H13zM46 106h36v22H46z" />
        <path fill="#fff8ec" d="M6 121l31-23 29 23zm35-14 23-20 24 20z" />
        <path fill="#ffcb70" d="M21 128h7v7h-7zm23 0h7v7h-7zm22-16h8v7h-8z" />
        <path fill="#82758d" d="M188 141v-17a21 21 0 0 1 42 0v17z" />
        <path fill="#4a3a4a" d="M194 141v-17a15 15 0 0 1 30 0v17z" />
      </>;
  }
}

function lapFrames(line: string) {
  const points = line.split(' ').map(point => point.split(',').map(Number));
  let distance = 0;
  const frames = points.flatMap(([x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    const turn = Math.atan2(nextY - y, nextX - x);
    const start = distance;
    distance += Math.hypot(nextX - x, nextY - y);
    return [
      { offset: start, transform: `translate(${x}px, ${y}px) rotate(${turn}rad)` },
      { offset: distance, transform: `translate(${nextX}px, ${nextY}px) rotate(${turn}rad)` },
    ];
  });
  for (const frame of frames) frame.offset /= distance;
  return frames;
}

function CircuitPicture({ id, moving = false }: { id: MapId; moving?: boolean }) {
  const { line, start } = maps[id];
  const [sky, horizon, ground, road] = scenery[id];
  const path = `M${line.replaceAll(' ', 'L')}Z`;
  const paris = id === 'paris' || id === 'paris1900';
  const picture = useRef<HTMLDivElement>(null);
  const route = useRef<SVGGElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const kart = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!moving) return;
    const map = picture.current!, overlay = plane.current!, marker = kart.current!;
    const reduced = matchMedia(motion);
    let front = false;
    let lap: Animation | undefined;
    let frames: Keyframe[] | undefined;
    const fit = () => {
      const matrix = route.current?.getCTM();
      if (matrix) overlay.style.transform = `matrix(${matrix.a},${matrix.b},${matrix.c},${matrix.d},${matrix.e},${matrix.f})`;
    };
    const sync = () => {
      if (front && !reduced.matches) {
        if (lap) return;
        fit();
        lap = marker.animate(frames ??= lapFrames(line), { duration: paris ? 9000 : 13000, iterations: Infinity });
        map.setAttribute('data-moving', '');
      } else {
        lap?.cancel();
        lap = undefined;
        map.removeAttribute('data-moving');
      }
    };
    const intersection = new IntersectionObserver(([entry]) => {
      front = entry.intersectionRatio >= frontShare;
      sync();
    }, { root: map.closest('.kart-map-stage'), threshold: frontShare });
    const resize = new ResizeObserver(() => { if (lap) fit(); });
    intersection.observe(map);
    resize.observe(map);
    reduced.addEventListener('change', sync);
    return () => {
      intersection.disconnect();
      resize.disconnect();
      reduced.removeEventListener('change', sync);
      front = false;
      sync();
    };
  }, [id, moving]);
  const marker = <g stroke="#342732" stroke-width="1.1">
    <path fill="#342732" d="M-4-4h3v8h-3zm5 0h3v8H1z" />
    <path fill="#ffb22d" d="M-5-2h8l3 2-3 2h-8z" />
    <circle cx="-1" cy="0" r="1.8" fill="#fff5bc" />
  </g>;
  return <div ref={picture} class="kart-map" style={{ background: `linear-gradient(${sky}, ${horizon} 35%, ${ground} 64%)` }} aria-hidden="true">
    <svg class="kart-landmarks" viewBox="0 0 240 204" preserveAspectRatio="none">
      <ellipse class="kart-map-sun" cx="43" cy="41" rx="15" ry="10" fill="#fff0b1" />
      <path fill="#fff9e5" fill-opacity=".76" d="M106 47q2-10 15-8 6-14 18-6 12-1 17 14zm69 7q2-7 11-6 5-9 13-4 9-1 13 10z" />
      <Landmarks id={id} />
    </svg>
    <svg class="kart-route" viewBox={paris ? '24 7 192 146' : '0 0 240 160'}>
      <g ref={route} transform={paris ? 'rotate(33 120 80) translate(-63 -3) scale(1.52 1.04)' : undefined}>
        <path d={path} fill="none" stroke="#3c3032" stroke-opacity=".24" stroke-width="10" stroke-linejoin="round" />
        <path d={path} fill="none" stroke="#fff5d9" stroke-width="7.6" stroke-linejoin="round" />
        <path d={path} fill="none" stroke={road} stroke-width="5.1" stroke-linejoin="round" />
        <path d={path} fill="none" stroke="#fff5d9" stroke-opacity=".82" stroke-width=".75" stroke-dasharray="3 4" />
        <g class="kart-marker-rest" transform={`translate(${start})`}>{marker}</g>
      </g>
    </svg>
    {moving && <div ref={plane} class="kart-marker-plane">
      <div ref={kart} class="kart-marker-moving">
        <svg viewBox="-7 -7 14 14">{marker}</svg>
      </div>
    </div>}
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
  const raceStage = useRef<HTMLDivElement>(null);
  const show = useRef<Show | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const busy = useRef(false as false | 'classic' | 'sprint');
  const attempt = useRef(0);
  const alive = useRef(true);
  const [holding, hold] = useState(false);
  const [error, setError] = useState(false);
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

  function release() {
    attempt.current++;
    busy.current = false;
    hold(false);
  }

  function leave() {
    release();
    window.clearTimeout(timer.current);
    show.current = null;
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
    title.current?.focus({ preventScroll: true });
  }, [step]);
  const spokenName = step === 'summary' ? `${texts.karts[kart]}. ${texts.pilots[pilot]}. ${texts.circuits[circuit]}` : current;
  useEffect(() => {
    if (young && said) pronounce(spokenName);
  }, [step, spokenName, said]);

  async function confirm(sprint = false, review?: string) {
    if (busy.current) return;
    if (!sprint && step !== 'summary' && Math.abs(position.current - index) > 0.035) return;
    busy.current = sprint ? 'sprint' : 'classic';
    hold(true);
    setSaid(true);
    if (sprint || step === 'race' || step === 'summary') {
      setError(false);
      const ticket = ++attempt.current;
      const classic = { ...draft, circuit: review ?? circuit, mode: 'classic' };
      const chosen = sprint ? { ...classic, ...SPRINT } : classic;
      const ready = await prepare(chosen).catch(() => false);
      if (!alive.current || attempt.current !== ticket) return;
      if (!ready || !(sprint ? startSprint({ classic, entry: step }, () => onStart(chosen)) : onStart(chosen))) {
        release();
        setError(true);
      }
      return;
    }
    const value = step === 'vehicle' ? karts[index] : pilots[index];
    const next = step === 'vehicle' ? { ...draft, bolide: value, ...(young && { pilote: riderFor(value as KartId) }) } : { ...draft, pilote: value };
    const proceed = () => {
      show.current = null;
      release();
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
  const mapStage = race && <div ref={raceStage} class="kart-map-stage" style={{ '--offset': indexOfDraft() }}>
    {circuits.map((id, at) => <div key={id} class="kart-map-slide" style={{ '--slide': at }}>
      <CircuitPicture id={mapId(id, draft)} moving />
    </div>)}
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
            if (race) setError(false);
            if (race && busy.current === 'classic') release();
          }}
          onPosition={at => {
            position.current = at;
            if (race) raceStage.current?.style.setProperty('--offset', String(at));
            else wake.current?.();
          }} />
      </div>}
    </div>
    {summary && <div class="kart-summary-info">
      <CircuitPicture id={map} />
      {details}
    </div>}
    <footer class="kart-selection-foot">
      {error && <p role="alert">{words.unavailable}</p>}
      {summary && <button type="button" class="kart-change" onClick={() => setStep('vehicle')} disabled={holding}>{words.change}</button>}
      <button type="button" class="g-play kart-confirm" data-round-confirm={step} onClick={() => confirm()} disabled={holding}>
        {holding && (race || summary) ? words.loading : race || summary ? texts.sprint.modes.classic : words.choose}
      </button>
      {(race || summary) && (preview ? <button type="button" class="g-chip kart-sprint-choice" aria-label={preview.label} onClick={() => confirm(false, preview?.value)} disabled={holding}>
        <strong>{preview.label}</strong>
        <span>{mapCredit}</span>
      </button> : <button type="button" class="g-chip kart-sprint-choice" onClick={() => confirm(true)} disabled={holding}>
        <strong>{texts.sprint.modes.sprint}</strong>
        <span>{texts.sprint.duel}</span>
      </button>)}
    </footer>
  </main>;
}
