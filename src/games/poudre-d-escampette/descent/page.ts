import { DescentRenderer } from './render';
import { readTheme } from '../../../gl/theme';
import { createControls } from './controls';
import { LENGTH, snow } from './course';
import { DT, speedOf, start, step, type Craft } from './rules';
import { descentTexts } from './texts';
import { createView } from './view';
import './page.css';

type Phase = 'ready' | 'riding' | 'paused' | 'finished' | 'unavailable';
const buttons = (text: string, label?: string) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  if (label) button.setAttribute('aria-label', label);
  return button;
};

export function openDescent(language: 'fr' | 'en') {
  const words = descentTexts[language];
  const app = document.querySelector<HTMLElement>('#app')!;
  document.title = `${words.title} · ${words.mountain}`;
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex';
  document.head.append(robots);
  document.documentElement.dataset.start = 'draw';
  const main = document.createElement('main');
  main.className = 'descent';
  main.lang = language;
  main.innerHTML = `
    <canvas></canvas>
    <header><div><h1></h1><p></p></div></header>
    <div class="descent-dash" aria-hidden="true"><div class="descent-speed"><strong></strong><span>km/h</span></div><small></small></div>
    <div class="descent-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <section class="descent-panel"><h2></h2><p></p><div class="descent-gear" role="group"></div></section>
    <div class="descent-status" role="status"></div>`;
  app.replaceChildren(main);
  const find = <T extends HTMLElement>(selector: string) => main.querySelector<T>(selector)!;
  const canvas = find<HTMLCanvasElement>('canvas');
  const panel = find('section');
  const title = find('h2');
  const help = find('section p');
  const dash = find('.descent-dash');
  const speed = find('strong');
  const terrain = find('small');
  const progress = find('.descent-progress');
  const bar = find('.descent-progress i');
  const status = find('.descent-status');
  const gear = find('.descent-gear');
  find('h1').textContent = words.title;
  find('header p').textContent = words.mountain;
  canvas.setAttribute('aria-label', words.mountain);
  progress.setAttribute('aria-label', words.progress);
  gear.setAttribute('aria-label', words.gear);
  const pause = buttons('Ⅱ', words.pause);
  find('header').prepend(pause);
  const launch = buttons(words.start);
  launch.className = 'descent-primary';
  panel.append(launch);
  const exit = document.createElement('a');
  exit.className = 'descent-exit';
  const back = new URL(location.href);
  back.searchParams.delete('debug');
  back.hash = '/jeu/poudre-d-escampette';
  exit.href = back.href;
  exit.textContent = words.close;
  panel.append(exit);
  const skis = buttons(words.skis);
  const board = buttons(words.board);
  gear.append(skis, board);

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const theme = readTheme(false);
  let craft: Craft = 'skis';
  let ride = start(craft);
  let phase: Phase = 'ready';
  let accumulator = 0;
  let previous = 0;
  const controls = createControls(canvas, () => phase === 'riding');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (gl) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const renderer = gl && new DescentRenderer(gl, { view: canvas, theme, reducedMotion: calm.matches, name: 'descent-studio', level: 'medium' });
  const view = renderer ? createView() : null;
  view?.reset();
  // Give the choice screen a paint before asking for any descent artwork.
  requestAnimationFrame(() => requestAnimationFrame(() => view?.startAssets()));

  function show(next: Phase) {
    phase = next;
    controls.reset();
    const riding = next === 'riding';
    main.dataset.phase = next;
    panel.hidden = riding;
    pause.hidden = !riding;
    dash.hidden = progress.hidden = next === 'unavailable';
    gear.hidden = next === 'paused' || next === 'unavailable';
    launch.hidden = next === 'unavailable';
    title.hidden = next === 'ready';
    title.textContent = next === 'finished' ? words.finish : next === 'unavailable' ? words.error : words.pause;
    launch.textContent = next === 'paused' ? words.resume : next === 'finished' ? words.restart : words.start;
    help.textContent = next === 'finished'
      ? `${words.time((ride.tick * DT).toLocaleString(language, { maximumFractionDigits: 1 }))} · ${words.falls(ride.falls)}`
      : next === 'unavailable' ? '' : words[controls.device];
    status.textContent = '';
    accumulator = 0;
    if (riding) pause.focus({ preventScroll: true });
    else if (next === 'paused' || next === 'finished') launch.focus({ preventScroll: true });
  }

  function select(next: Craft) {
    craft = next;
    skis.setAttribute('aria-pressed', String(craft === 'skis'));
    board.setAttribute('aria-pressed', String(craft === 'board'));
    if (phase === 'ready') ride = start(craft);
  }
  skis.onclick = () => select('skis');
  board.onclick = () => select('board');
  pause.onclick = () => show('paused');
  launch.onclick = () => {
    if (phase !== 'paused') {
      ride = start(craft);
      view?.reset();
  // Give the choice screen a paint before asking for any descent artwork.
  requestAnimationFrame(() => requestAnimationFrame(() => view?.startAssets()));
      renderer?.newRound();
    }
    show('riding');
  };
  select('skis');
  show(renderer && !renderer.failure ? 'ready' : 'unavailable');
  if (!renderer || !view || renderer.failure) return;

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  addEventListener('keydown', (e) => {
    if (e.repeat && (e.code === 'Escape' || e.code === 'Enter')) return;
    if (e.code === 'Escape' && phase === 'riding') show('paused');
    else if (e.code === 'Escape' && phase === 'paused') show('riding');
    else if (e.code === 'Enter' && e.target === document.body && phase !== 'riding') launch.click();
    else controls.key(e, true);
  }, options);
  addEventListener('keyup', (e) => controls.key(e, false), options);
  addEventListener('blur', () => { if (phase === 'riding') show('paused'); }, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'riding') show('paused');
  }, options);

  let frameId = 0;
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    if (phase === 'riding') show('paused');
  }, options);
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.setup();
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
    lost = !!renderer.failure;
    if (lost) show('unavailable');
  }, options);
  addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    cancelAnimationFrame(frameId);
    listeners.abort();
    renderer.dispose();
  }, options);

  let padSelect = false;
  let primaryReady = true;
  let padPause = false;
  let padMove = 0;
  let oldSpeed = '';
  let oldTerrain = '';
  let oldProgress = -1;
  let pendingPop = false;

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    if (lost) return;
    const elapsed = previous ? Math.min(0.12, (now - previous) / 1000) : 0;
    previous = now;
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.mapping === 'standard') ?? null;
    const enter = !!pad?.buttons[0]?.pressed;
    const menu = !!pad?.buttons[9]?.pressed;
    const move = Math.abs(pad?.axes[0] ?? 0) > 0.6 ? Math.sign(pad!.axes[0]) : Number(!!pad?.buttons[15]?.pressed) - Number(!!pad?.buttons[14]?.pressed);
    if (phase !== 'riding') {
      pendingPop = false;
      if (pad && phase !== 'finished' && phase !== 'paused') help.textContent = words.pad;
      if (move && !padMove && (phase === 'ready' || phase === 'finished')) select(move < 0 ? 'skis' : 'board');
      if (enter && !padSelect || menu && !padPause && phase === 'paused') {
        primaryReady = !enter;
        launch.click();
      }
    } else if (menu && !padPause) show('paused');
    if (!enter) primaryReady = true;
    padSelect = enter;
    padPause = menu;
    padMove = move;

    if (phase === 'riding') {
      const input = controls.read(pad, primaryReady);
      pendingPop ||= input.pop;
      accumulator += elapsed;
      while (accumulator >= DT) {
        ride = step(ride, { ...input, pop: pendingPop });
        pendingPop = false;
        accumulator -= DT;
        view!.step(ride, calm.matches);
        if (ride.event === 'fall') status.textContent = words.fall;
        if (ride.event === 'recover') status.textContent = '';
        if (ride.finished) show('finished');
      }
    }

    const nextSpeed = String(Math.round(speedOf(ride) * 3.6));
    const nextTerrain = ride.air ? words.air : words.ground[snow(ride.x, ride.s)];
    const percent = Math.round(ride.s / LENGTH * 100);
    if (nextSpeed !== oldSpeed) speed.textContent = oldSpeed = nextSpeed;
    if (nextTerrain !== oldTerrain) terrain.textContent = oldTerrain = nextTerrain;
    if (percent !== oldProgress) {
      oldProgress = percent;
      bar.style.transform = `scaleX(${percent / 100})`;
      progress.setAttribute('aria-valuenow', String(percent));
    }
    // The private workshop exposes position for replay captures and performance sampling.
    canvas.dataset.ride = `${ride.s.toFixed(2)},${ride.x.toFixed(2)},${ride.direction.toFixed(3)},${ride.tick},${ride.event},${ride.edge.toFixed(3)}`;
    const [width, height] = [main.clientWidth, main.clientHeight];
    renderer!.measure(now);
    const ratio = renderer!.pixelRatioFor(width, height, 1.5);
    const [pixelWidth, pixelHeight] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    renderer!.setView({ width, height });
    renderer!.record((r) => view!.draw(r, ride, elapsed), theme, calm.matches);
    renderer!.draw(pixelWidth, pixelHeight, now, { left: 0, top: 0, scale: ratio });
    renderer!.finish();
  }
  frameId = requestAnimationFrame(frame);
}
