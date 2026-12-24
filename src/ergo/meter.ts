/**
 * The pace of a game on the device of the player, to be photographed or copied: `?mesure` in the address, before the `#`. A small line at the foot of
 * the screen, then one card at the end of a round or when the line is touched. Nothing is kept and nothing is sent.
 * Types only are imported from the rest of the app: see ergo.ts.
 */
import type { Level } from '../gl3d/quality';
import { createPace, GAPS } from './pace';

interface Size { width: number; height: number }
/** The private parts of a `GLRenderer` that say what it draws. All can be missing. */
interface Seen {
  level?: Level;
  canvas?: Size;
  gl?: WebGL2RenderingContext;
  scene?: { small?: Size | null; meter?: { step?: number } } | null;
}
export interface MeteredSource {
  prototype: { frame(...args: never[]): unknown; ready(): boolean; newRound(): void };
}

const REFRESH = 500; // ms

const WORDS = {
  fr: {
    line: (perSecond: string, level: string, longest: string) => `${perSecond} images/s · ${level} · arrêt ${longest} ms`,
    open: 'Voir la mesure', title: 'Mesure', copy: 'Copier', copied: 'Copié', failed: 'Prends plutôt une photo', close: 'Fermer',
    step: (step: number, level: string) => `palier ${step} (${level})`, level: (level: string) => `niveau ${level}`, flat: '2D',
    seconds: 's', card: 'Carte graphique', unknown: 'inconnue', screen: (page: string, density: string, picture: string) => `Écran : ${page}, densité ${density}, image ${picture}`,
    drawing: 'Dessin', changes: (count: number) => (count > 1 ? `${count} changements` : count ? '1 changement' : 'aucun changement'),
    pace: (middle: string, worst: string) => `Images par seconde : ${middle} au milieu, ${worst} pour les 5 pires sur 100`, none: 'Images par seconde : rien de mesuré',
    gaps: ([a, b, c]: readonly number[]) => `Arrêts : ${a} de plus de ${GAPS[0]} ms, dont ${b} de plus de ${GAPS[1]} et ${c} de plus de ${GAPS[2]}`,
    longest: 'Les plus longs', noGap: 'aucun', gap: (ms: string, at: string, during: string) => `${ms} ms à ${at} s (${during})`, lost: (times: string | number, seconds: string) => `Contexte perdu : ${times} fois, ${seconds} s sans image`,
    work: (mean: string, most: string, step: string) => `Travail de la page : ${mean} ms par image, ${most} au plus ; règles et reste ${step} ms par pas`,
    cost: (ms: string) => `La mesure coûte ${ms} ms par image. Rien ne quitte cet appareil.`,
    causes: { opening: 'ouverture', round: 'nouvelle manche', level: 'autre palier', models: 'modèles', shaders: 'programmes', still: 'image fixe', card: 'carte en retard', sound: 'son', worker: 'calcul à part', file: 'fichier', lost: 'contexte perdu' },
  },
  en: {
    line: (perSecond: string, level: string, longest: string) => `${perSecond} pictures/s · ${level} · gap ${longest} ms`,
    open: 'Show the measure', title: 'Measure', copy: 'Copy', copied: 'Copied', failed: 'Take a photo instead', close: 'Close',
    step: (step: number, level: string) => `step ${step} (${level})`, level: (level: string) => `level ${level}`, flat: '2D',
    seconds: 's', card: 'Graphics card', unknown: 'unknown', screen: (page: string, density: string, picture: string) => `Screen: ${page}, density ${density}, picture ${picture}`,
    drawing: 'Drawing', changes: (count: number) => (count > 1 ? `${count} changes` : count ? '1 change' : 'no change'),
    pace: (middle: string, worst: string) => `Pictures per second: ${middle} in the middle, ${worst} for the worst 5 in 100`, none: 'Pictures per second: nothing measured',
    gaps: ([a, b, c]: readonly number[]) => `Gaps: ${a} over ${GAPS[0]} ms, of which ${b} over ${GAPS[1]} and ${c} over ${GAPS[2]}`,
    longest: 'The longest', noGap: 'none', gap: (ms: string, at: string, during: string) => `${ms} ms at ${at} s (${during})`, lost: (times: string | number, seconds: string) => `Context lost: ${times} times, ${seconds} s without a picture`,
    work: (mean: string, most: string, step: string) => `Work of the page: ${mean} ms per picture, ${most} at most; rules and the rest ${step} ms per step`,
    cost: (ms: string) => `Measuring costs ${ms} ms per picture. Nothing leaves this device.`,
    causes: { opening: 'opening', round: 'new round', level: 'other step', models: 'models', shaders: 'shaders', still: 'still picture', card: 'card is late', sound: 'sound', worker: 'worker', file: 'file', lost: 'context lost' },
  },
} as const;

const STYLE = `
.pace-line, .pace-card { position: fixed; z-index: 2147483647; left: 50%; transform: translateX(-50%); box-sizing: border-box; color: #fff; font: 600 14px/1.4 system-ui, sans-serif; }
.pace-line { bottom: 0; padding: 0; border: 0; pointer-events: none; background: none; white-space: nowrap; font-size: 13px; contain: layout; }
.pace-line span { display: block; padding: 4px 10px; pointer-events: auto; border-radius: 6px 6px 0 0; background: #000d; }
.pace-line:focus-visible span, .pace-card button:focus-visible { outline: 3px solid #ffd84d; outline-offset: -3px; }
.pace-card { top: 50%; transform: translate(-50%, -50%); width: min(40rem, calc(100vw - 16px)); max-height: calc(100vh - 16px); overflow: auto; padding: 12px 16px; border-radius: 10px; background: #000; user-select: text; }
.pace-card ol { margin: 0; padding: 0; list-style: none; }
.pace-card li { padding: 2px 0; overflow-wrap: anywhere; }
.pace-card button { min-width: 120px; min-height: 44px; margin: 8px 12px 0 0; padding: 0 16px; border: 2px solid #fff; border-radius: 8px; background: #000; color: #fff; font: inherit; }`;

/** Calls `after` once `name` has been called on every object of this kind. Nothing when the browser has no such method. */
function follow(owner: { prototype: object } | undefined, name: string, after: (args: readonly unknown[]) => void) {
  const prototype = owner?.prototype as Record<string, (...args: unknown[]) => unknown> | undefined;
  const real = prototype?.[name];
  if (!prototype || typeof real !== 'function') return;
  prototype[name] = function (this: unknown, ...args: unknown[]) {
    after(args);
    return real.apply(this, args);
  };
}

export function startMeter(source: MeteredSource): void {
  const words = WORDS[document.documentElement.lang === 'en' ? 'en' : 'fr'];
  const locale = document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR';
  const say = (value: number, digits = 0) => value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const pace = createPace();
  const real = window.requestAnimationFrame.bind(window);
  let seen: Seen | null = null;
  /** In a turn of the screen: a picture asked for elsewhere, by a change of size or the end of the round, is not one of the pace. */
  let inside = false;
  /** Milliseconds of the measure itself, and the pictures that they are shared by. */
  const own = { ms: 0, pictures: 0 };
  const levelOf = () => {
    if (!seen?.level) return words.flat;
    const step = seen.scene?.meter?.step;
    return step === undefined ? words.level(seen.level) : words.step(step, seen.level);
  };

  window.requestAnimationFrame = (call) => real((time) => {
    const begin = performance.now();
    pace.turn(time, begin);
    const from = performance.now();
    inside = true;
    try {
      call(time);
    } finally {
      inside = false;
      const to = performance.now();
      pace.worked(to - from);
      own.ms += from - begin + performance.now() - to;
    }
  });
  // A turn without the round, for a pause is not a gap.
  real(function idle(time) {
    const begin = performance.now();
    pace.turn(time, begin);
    own.ms += performance.now() - begin;
    real(idle);
  });
  document.addEventListener('visibilitychange', pace.away);

  const { prototype } = source;
  const { frame, ready, newRound } = prototype;
  prototype.frame = function (this: Seen, ...args: never[]) {
    const from = performance.now();
    const drawn = frame.apply(this as never, args);
    const to = performance.now();
    seen = this;
    if (inside) {
      if (drawn === false) pace.lost();
      else pace.drew(to - from);
    }
    pace.level(levelOf());
    own.pictures++;
    own.ms += performance.now() - to;
    return drawn;
  };
  prototype.ready = function (this: Seen) {
    pace.live();
    return ready.call(this);
  };
  prototype.newRound = function (this: Seen) {
    pace.round();
    pace.note('round');
    if (byItself) hide();
    newRound.call(this);
  };

  const STATIC_DRAW = 0x88e4;
  const { WebGL2RenderingContext: Context, BaseAudioContext: Sound, Worker: Apart } = window as Partial<typeof window>;
  follow(Context, 'linkProgram', () => pace.note('shaders'));
  follow(Context, 'blitFramebuffer', () => pace.note('still'));
  follow(Context, 'bufferData', (args) => {
    if (args[2] === STATIC_DRAW) pace.note('models');
  });
  follow(Sound, 'decodeAudioData', () => pace.note('sound'));
  follow(Sound, 'createBuffer', () => pace.note('sound'));
  follow(Apart, 'postMessage', () => pace.note('worker'));
  if (typeof PerformanceObserver === 'function') {
    const watch = (type: string, read: (entry: PerformanceEntry) => void) => {
      if (PerformanceObserver.supportedEntryTypes?.includes(type)) new PerformanceObserver((list) => list.getEntries().forEach(read)).observe({ type });
    };
    watch('longtask', ({ startTime, duration }) => pace.task(startTime, duration));
    watch('resource', () => pace.note('file'));
  }

  /** The choices of the round, such as the table of a pinball: they are gone from the page once it is played. */
  let choices = '';
  const readChoices = () => {
    if (!location.hash.startsWith('#/jeu/')) return;
    const chosen = [...document.querySelectorAll<HTMLInputElement>('input[type=radio]:checked')].map(({ name, value }) => `${name} ${value}`);
    if (chosen.length > 0) choices = chosen.join(', ');
  };
  for (const type of ['click', 'change']) document.addEventListener(type, readChoices, true);
  document.addEventListener('click', ({ timeStamp }) => pace.ask(timeStamp), true);

  const nameOfCard = () => {
    const gl = seen?.gl;
    if (!gl) return words.unknown;
    const names = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(names?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? words.unknown);
  };
  const by = ({ width, height }: Size) => `${Math.round(width)} x ${Math.round(height)}`;
  const lines = (): string[] => {
    const { seconds, perSecond, over, gaps, work, step, levels, changes: count, lost } = pace.read();
    const version = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content;
    const game = /^#\/jeu\/([^/?]+)/.exec(location.hash)?.[1];
    const canvas = seen?.canvas;
    const small = seen?.scene?.small;
    const changes = levels.slice(1).map(({ at, level }) => `${level} ${say(at, 1)} ${words.seconds}`);
    return [
      [words.title, game, choices, `${say(seconds)} ${words.seconds}`, version].filter(Boolean).join(' · '),
      `${words.card} : ${nameOfCard()}`,
      words.screen(by({ width: innerWidth, height: innerHeight }), say(devicePixelRatio, 2), canvas ? by(small ?? canvas) : '-'),
      `${words.drawing} : ${levels[0]?.level ?? '-'}, ${words.changes(count)}${changes.length ? ` (${changes.join(', ')})` : ''}${lost.times ? `. ${words.lost(lost.times, say(lost.seconds, 1))}` : ''}`,
      perSecond ? words.pace(say(perSecond.middle), say(perSecond.worst)) : words.none,
      words.gaps(over),
      `${words.longest} : ${gaps.map(({ ms, at, page, causes }) => words.gap(say(ms), say(at, 1), [`page ${say(page)} ms`, ...causes.map((cause) => words.causes[cause])].join(', '))).join(' ; ') || words.noGap}`,
      words.work(say(work.mean, 1), say(work.most), say(step, 2)),
      words.cost(say(own.ms / Math.max(1, own.pictures), 3)),
    ];
  };

  const add = <K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text = '') => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  };
  // Not a style element: the Content-Security-Policy of the site refuses inline styles.
  const style = new CSSStyleSheet();
  style.replaceSync(STYLE);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];

  const line = add(document.body, 'button');
  line.type = 'button';
  line.className = 'pace-line';
  line.setAttribute('aria-label', words.open);
  line.hidden = true;
  const small = add(line, 'span');
  let card: HTMLElement | null = null;
  /** The end of a round has shown the card, not the player: the next round takes it away. */
  let byItself = false;
  function hide() {
    card?.remove();
    card = null;
    byItself = false;
  }
  /** The player closes it. */
  const leave = () => {
    hide();
    line.focus({ preventScroll: true });
  };
  const show = () => {
    hide();
    const told = lines();
    card = add(document.body, 'section');
    card.className = 'pace-card';
    card.setAttribute('aria-label', words.title);
    const list = add(card, 'ol');
    for (const text of told) add(list, 'li', text);
    const copy = add(card, 'button', words.copy);
    const close = add(card, 'button', words.close);
    copy.type = close.type = 'button';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(told.join('\n'));
        copy.textContent = words.copied;
      } catch {
        copy.textContent = words.failed;
      }
    });
    close.addEventListener('click', leave);
    return copy;
  };
  line.addEventListener('click', () => {
    if (card) hide();
    else show().focus({ preventScroll: true });
  });
  // The keys of the card are not those of the game.
  for (const type of ['keydown', 'keyup'] as const) document.addEventListener(type, (event) => {
    if (card && type === 'keydown' && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      leave();
      return;
    }
    if (event.target instanceof Element && event.target.closest('.pace-line, .pace-card')) event.stopPropagation();
  }, true);

  let ended = false;
  setInterval(() => {
    const begin = performance.now();
    line.hidden = document.querySelector('.stage canvas') === null;
    if (line.hidden && byItself) hide();
    const end = document.querySelector('#end-message') !== null;
    if (end && !ended) {
      show();
      byItself = true;
    }
    ended = end;
    if (!line.hidden) {
      const { perSecond, longest } = pace.now();
      const text = words.line(say(perSecond), levelOf(), say(longest));
      if (small.textContent !== text) small.textContent = text;
    }
    own.ms += performance.now() - begin;
  }, REFRESH);
}
