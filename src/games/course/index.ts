import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { SceneRenderer } from '../../gl3d/renderer';
import { createWheel } from './controls';
import { CALM, createEye, followKart, LIVELY } from './eye';
import { createHud, isDriving } from './hud';
import { FIELD_HEIGHT, layoutFor, upright, VIEW } from './layout';
import { createRace, lapOf, LAPS, type Level, LEVELS, type Race, type RaceEvent, stepRace } from './rules';
import { driver, PAINTS, type Paint, was } from './paint';
import { SHAPES } from './vehicles';
import { createShowcase, showcase } from './showcase';
import { createSounds } from './sounds';
import { texts } from './texts';
import { TRACK_IDS, type TrackId } from './tracks';
import { createView } from './view';
import { createView3D } from './view3d';

const choices = <T extends string>(ids: readonly T[], labels: Record<T, string>) => ids.map((value) => ({ value, label: labels[value] }));

const meta: GameMeta = {
  id: 'course',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  fingers: 2,
  view: VIEW,
  wide: { height: VIEW.height, paper: 162 },
  categories: ['adresse'],
  // Speed, with other karts all around.
  energy: 'very-lively',
  showcase,
  options: [
    { id: 'circuit', label: texts.options.track, choices: choices(TRACK_IDS, texts.tracks), default: 'potager' },
    { id: 'niveau', label: texts.options.level, choices: choices(LEVELS, texts.levels), default: 'facile' },
    { id: 'pilote', label: texts.options.pilot, choices: choices(SHAPES, texts.pilots), default: 'sprint', was },
    { id: 'couleur', label: texts.options.paint, choices: choices(PAINTS, texts.paints), default: 'rouge' },
    { id: 'vue', label: texts.options.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
};

/** Seconds during which the status tells what just happened. */
const NOTICE_TIME = 2.2;
/** Seconds of a jump of joy, after a tap once the race is over. */
const CHEER_TIME = 0.5;

/** What an event of the player says, or null. */
function announce(race: Race, event: RaceEvent): string | null {
  if (event.type === 'go') return texts.go;
  if (event.type === 'podium') return texts.podium;
  if (event.type === 'late') return texts.timeUp;
  if (event.type === 'count' || event.kart !== 0) return null;
  switch (event.type) {
    case 'lap': return event.lap === LAPS ? texts.lastLap : null;
    case 'found': return texts.bonuses[event.bonus][1];
    case 'used': return texts.used[event.bonus];
    case 'tricked': return texts.tricked[event.bonus as keyof typeof texts.tricked];
    case 'dash': return event.full ? texts.fullDash : texts.dash;
    case 'empty': return race.phase === 'countdown' ? null : texts.empty;
    case 'straight': return texts.straight;
    case 'edge': return texts.edge;
    case 'finish': return texts.arrived(texts.rank(event.rank));
    default: return null;
  }
}

/** How lively the music is: more at each lap, a little more in the lead, and all of it for the last lap. */
function tensionOf({ phase, karts: [player] }: Race): number {
  if (phase === 'countdown') return 0;
  const lap = lapOf(player);
  return lap === LAPS ? 1 : 0.15 + 0.3 * (lap - 1) + (player.rank === 1 ? 0.1 : 0);
}

function conclude(race: Race): Outcome {
  const { rank, finish } = race.karts[0];
  const place = texts.rank(rank);
  return {
    result: rank === 1 ? 'won' : 'finished',
    message: finish === null ? texts.outcomeLate(place) : texts.outcome(place, rank, texts.time(Math.round(finish))),
  };
}

function create(ctx: GameContext): GameInstance {
  const { circuit, niveau, pilote, vue } = ctx.options;
  const race = createRace(ctx.random, circuit as TrackId, niveau as Level, driver(pilote));
  const player = race.karts[0];
  let layout = upright;
  const wheel = createWheel(() => layout);
  const listen = createSounds(ctx.sound, race);
  const lively = createEye(player);
  const calm = createEye(player);
  const hud = createHud(race, texts);
  const paint = ctx.options.couleur as Paint;
  const flat = createView(race, texts, paint);
  const solid = vue === '3d' ? createView3D(race, texts, paint) : null;
  const written = signal(false);
  const status = signal(texts.ready);
  const hint = signal(worded(texts.hint));
  const outcome = signal<Outcome | null>(null);
  const tension = signal(0);
  let notice = 0;
  let cheer = 0;

  return {
    status,
    written,
    score: signal(null),
    outcome,
    hint,
    tension,
    place: circuit,
    fit(shape) {
      wheel.release();
      layout = layoutFor(shape);
      solid?.fit(layout);
    },
    field() {
      const { boxes, width, height, wide } = layout;
      const left = wide ? boxes[3].x + boxes[3].width : 0;
      const right = wide ? boxes[1].x : width;
      const bottom = wide ? height : FIELD_HEIGHT;
      return [left, 0, right, 0, right, bottom, left, bottom];
    },
    input(event) {
      if (outcome.value) return;
      wheel.input(event);
      if (isDriving(race) || event.type === 'swipe' || event.phase !== 'down') return;
      cheer = CHEER_TIME;
      status.value = texts.hooray;
    },
    update(dt) {
      if (outcome.value) return;
      wheel.step(dt);
      stepRace(race, wheel, dt);
      listen();
      tension.value = tensionOf(race);
      followKart(lively, race, LIVELY, dt);
      followKart(calm, race, CALM, dt);
      notice = Math.max(0, notice - dt);
      cheer = Math.max(0, cheer - dt);
      for (const event of race.events) {
        const text = announce(race, event);
        if (text === null) continue;
        status.value = text;
        notice = NOTICE_TIME;
      }
      written.value = race.phase === 'race' && notice === 0;
      hint.value = race.phase === 'countdown' || written.value ? worded(texts.hint) : '';
      if (written.value) {
        status.value = texts.state(lapOf(player), LAPS, texts.rank(player.rank), race.karts.length);
      }
      if (race.phase === 'over') outcome.value = conclude(race);
    },
    render(r) {
      if (solid) solid.drawOver(r);
      else flat.draw(r, r.reducedMotion ? calm : lively, cheer / CHEER_TIME);
      hud.draw(r, wheel.pressed, cheer / CHEER_TIME, layout);
    },
    render3d: solid ? (r3) => solid.draw(r3, lively, calm, cheer / CHEER_TIME) : undefined,
    dispose() {},
  };
}

const module: GameModule = {
  meta,
  create,
  createShowcase,
  scene: SceneRenderer,
  // Close to the karts: four of them, side by side in front of a row of lanterns.
  cover: {
    seed: 15,
    area: { x: 143, y: 251, size: 138 },
    play: ({ wait }) => wait(7.9),
  },
};
export default module;
