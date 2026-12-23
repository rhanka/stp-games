import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { SceneRenderer } from '../../gl3d/renderer';
import { createControls } from './controls';
import { drawHud } from './hud';
import { flatX, FLAT, VIEW } from './layout';
import { clamp, createGame, type Game, type GameEvent, laneX, sendBouquet, stepGame, steerTo } from './rules';
import { createShow } from './show';
import { createSounds } from './sounds';
import { fr as texts } from './texts';
import { createSteps, MOVE_LANE } from './tutorial';
import { createFlatView } from './view';
import { createView3D } from './view3d';
import { type Level, LEVELS, type Night, NIGHTS, waveCount } from './waves';

const choices = <T extends string>(ids: readonly T[], labels: Record<T, string>) => ids.map((value) => ({ value, label: labels[value] }));

const meta: GameMeta = {
  id: 'envahisseurs',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1, // no `hands`: a finger leads the cart while a key sends the firework
  view: VIEW,
  categories: ['adresse'],
  // The ships come down by themselves, but the night has an end.
  energy: 'lively',
  options: [
    {
      id: 'nuit',
      label: texts.options.night,
      // The endless night is always faster, until the last lantern is lost.
      choices: choices(NIGHTS, texts.nights).map((choice) => (choice.value === 'sansfin' ? { ...choice, energy: 'very-lively' } : choice)),
      default: 'fete',
    },
    { id: 'niveau', label: texts.options.level, choices: choices(LEVELS, texts.levels), default: 'facile' },
    { id: 'vue', label: texts.options.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: createSteps(texts),
};

/** Seconds during which the status tells what just happened. */
const NOTICE_TIME = 2.2;

/** What an event says, with its weight: a lighter one never hides a heavier one that has just been told. */
function announce(game: Game, event: GameEvent): readonly [text: string, weight: number] | null {
  switch (event.type) {
    case 'near': return [texts.near, 3];
    case 'golden': return [texts.golden, 2];
    case 'full': return [texts.full, 2];
    case 'empty': return [texts.notFull(game.gauge, game.rules.gauge), 1];
    case 'bouquet': return [texts.bouquet, 2];
    case 'warn': return event.kind === 'diver' ? [texts.warnings.diver, 2] : [texts.warnings.dancer, 1];
    case 'hit': return event.kind === 'golden' ? [texts.goldenHit, 2] : null;
    case 'giant-out': return [texts.giantOut[event.giant], 4];
    case 'caught': return [texts.caught[event.power], 2];
    case 'lost': return [event.left === 1 ? texts.last : `${texts.lost[event.why]} ${texts.lanterns(event.left)}`, 4];
    case 'clear': return [texts.clear, 5];
    case 'win': return [texts.winning, 6];
    case 'lose': return [texts.losing, 6];
    default: return null;
  }
}

function conclude(game: Game): Outcome {
  const { score, lanterns, waveIndex } = game;
  if (game.phase === 'won') return { result: 'won', score, message: texts.won(lanterns) };
  if (game.night === 'sansfin') return { result: 'finished', score, message: texts.endless(waveIndex) };
  return { result: 'lost', score, message: texts.lostRound(waveIndex) };
}

/** Names of the tutorial for what the player has just achieved. */
const DEEDS: Partial<Record<GameEvent['type'], string>> = { hit: 'shoot', dodged: 'dodge', bouquet: 'bouquet', caught: 'catch' };

function create(ctx: GameContext): GameInstance {
  const { nuit, niveau, vue } = ctx.options;
  const game = createGame({ random: ctx.random, level: niveau as Level, night: nuit as Night, prepared: ctx.prepared });
  const show = createShow(game);
  const listen = createSounds(ctx.sound);
  const flat = createFlatView(game, show);
  const solid = vue === '3d' ? createView3D(game, show) : null;
  const controls = createControls(() => sendBouquet(game));
  const waves = waveCount(game.night);
  const title = () => texts.announce(game.waveIndex + 1, waves, texts.waves[game.wave.name]);
  const status = signal(title());
  const hint = signal(ctx.prepared === undefined ? worded(texts.hints.move) : '');
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);
  let notice = 0;
  let weight = 0;
  /** Last wave whose dancers were announced: they lean very often, and each one can be seen. */
  let danced = -1;

  /** Place on the quay under a finger, in metres. */
  const placeAt = (x: number) => (solid ? solid.cartAt(x) : (x - VIEW.width / 2) / FLAT.across);

  const tell = () => {
    for (const event of game.events) {
      if (ctx.did) {
        const deed = event.type === 'moved' ? (Math.abs(game.cart - laneX(MOVE_LANE)) < 0.8 ? 'move' : undefined) : DEEDS[event.type];
        if (deed) ctx.did(deed);
      }
      if (event.type === 'warn' && event.kind === 'dancer') {
        if (danced === game.waveIndex) continue;
        danced = game.waveIndex;
      }
      const said = announce(game, event);
      if (!said || (notice > 0 && said[1] < weight)) continue;
      status.value = said[0];
      weight = said[1];
      notice = NOTICE_TIME;
    }
    if (game.phase === 'announce') status.value = title();
    else if (game.phase === 'wave' && notice === 0) status.value = `${texts.wave(game.waveIndex + 1, waves)}. ${texts.lanterns(game.lanterns)}`;
  };

  const advise = () => {
    if (ctx.prepared !== undefined) return;
    if (game.phase === 'winning' || game.phase === 'losing') hint.value = '';
    else if (game.gauge === game.rules.gauge) hint.value = worded(texts.hints.full);
    else if (game.giant) hint.value = worded(texts.hints.giant);
    else if (game.waveIndex === 0) hint.value = worded(game.ships.some(({ blow }) => blow > 0) || game.puffs.length > 0 ? texts.hints.dodge : texts.hints.move);
    else hint.value = '';
  };

  return {
    status,
    score,
    outcome,
    hint,
    input(event) {
      if (!outcome.value) controls.input(event);
    },
    update(dt) {
      if (outcome.value) return;
      controls.step(dt);
      game.steer = controls.steer;
      if (controls.finger !== null) {
        steerTo(game, placeAt(controls.finger));
        controls.finger = null;
      }
      stepGame(game, dt);
      show.update(dt);
      notice = Math.max(0, notice - dt);
      tell();
      listen(game.events, dt);
      advise();
      game.events.length = 0;
      score.value = game.score;
      if (game.phase === 'won' || game.phase === 'lost') outcome.value = conclude(game);
    },
    render(r) {
      if (!solid) flat.draw(r);
      const c = flat.palette(r.theme);
      // The place to reach, in the first scene of the tutorial.
      if (ctx.prepared === 'glisse') r.circle(flatX(laneX(MOVE_LANE)), FLAT.quay + 8, 24, c.danger, { stroke: 4 });
      drawHud(r, c, game, texts, controls.pressed);
    },
    render3d: solid ? (r3) => solid.draw(r3) : undefined,
    dispose() {},
  };
}

/** Place on the canvas, along x, that brings the cart to a lane in the flat view. */
const lane = (index: number) => clamp(flatX(laneX(index)), 0, VIEW.width);

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  // Lanterns and parasols close above the cart, with a rocket on its way and confetti in the air.
  cover: {
    seed: 3,
    options: { nuit: 'sansfin', niveau: 'moyen' },
    area: { x: 34, y: 207, size: 236 },
    // The cart waits aside while the rows come down, then goes under them.
    play({ tap, wait }) {
      tap(lane(0), 380);
      wait(16);
      tap(lane(3), 380);
      wait(0.9);
    },
  },
};
export default module;
