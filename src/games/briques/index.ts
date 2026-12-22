/**
 * "Briques du jardin": a calm paddle-and-ball game over six garden motifs.
 * The instance owns input and rendering; all simulation lives in rules.ts.
 * Colour is never the only cue: one-hit bricks carry dots, two-hit bricks
 * carry stripes, and the remaining balls are drawn as filled or empty slots.
 */
import { computed, signal } from '@preact/signals';
import type { GameInstance, GameMeta, GameModule, InputEvent, Outcome, Text } from '../../core/contract';
import type { Color, Renderer } from '../../gl/types';
import { mix, withAlpha } from '../../gl/color';
import {
  BALL_RADIUS,
  HEIGHT,
  LEVELS,
  PADDLE_HEIGHT,
  PADDLE_KEY_SPEED,
  PADDLE_TOP,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  START_BALLS,
  WIDTH,
  clampPaddleX,
  createGame,
  launchBall,
  paddleCenter,
  stepGame,
  stickBallToPaddle,
  type GameState,
} from './rules';
import { texts, type Texts } from './texts';

const meta: GameMeta<Text> = {
  id: 'briques',
  title: { fr: 'Briques du jardin', en: 'Garden Bricks' },
  summary: {
    fr: 'Un casse-briques paisible : suivez la balle, cassez six motifs du jardin et ne perdez pas vos trois balles.',
    en: 'A calm game of ball and bricks: clear six garden pictures and look after your three balls.',
  },
  learning: {
    fr: 'Estimer un angle de rebond selon le point d’impact pour viser les briques.',
    en: 'Guessing how a ball will bounce, to aim at the bricks you want.',
  },
  rules: [
    {
      fr: 'Déplacez la raquette avec le doigt, la souris ou les flèches gauche et droite.',
      en: 'Move the paddle with your finger, the mouse or the left and right arrow keys.',
    },
    {
      fr: 'Pour lancer, relâchez le doigt ou appuyez sur Espace.',
      en: 'To launch the ball, lift your finger or press Space.',
    },
    {
      fr: 'Le point d’impact oriente la balle : au centre elle monte tout droit, sur les côtés elle part en diagonale.',
      en: 'Hit the ball with the middle of the paddle to send it straight up, or with a side to send it at an angle.',
    },
    {
      fr: 'Les briques à pois se cassent en un coup ; les briques rayées demandent deux coups.',
      en: 'Dotted bricks break in one hit. Striped bricks need two.',
    },
    {
      fr: 'Vous avez trois balles par partie. Terminez les six motifs de jardin pour gagner.',
      en: 'You have three balls. Clear all six garden pictures to win.',
    },
  ],
  players: 1,
  view: { width: WIDTH, height: HEIGHT },
  options: [
    {
      id: 'paddle',
      label: { fr: 'Raquette', en: 'Paddle' },
      choices: [
        { value: 'classique', label: { fr: 'Classique', en: 'Classic' } },
        { value: 'large', label: { fr: 'Large (plus facile)', en: 'Wide (easier)' } },
      ],
      default: 'classique',
    },
  ],
};

/** Max paddle-centre speed when following the pointer, in units per second. */
const POINTER_FOLLOW_SPEED = 2600;
/** Launch button geometry: 220 x 52, so the target stays above 44 CSS px. */
const LAUNCH_BUTTON = { x: 70, y: 584, w: 220, h: 52 };

const levelText = (levelIndex: number, t: Texts) => t.level(levelIndex + 1, t.gardens[LEVELS[levelIndex].garden]);

/** The part of the state that the status speaks about. */
type Facts = Pick<GameState, 'notice' | 'levelIndex' | 'ballsLeft'>;

export function statusText({ notice, levelIndex, ballsLeft }: Facts, t: Texts): string {
  switch (notice) {
    case 'intro': return t.status.intro(levelText(levelIndex, t));
    case 'level': return levelText(levelIndex, t);
    case 'ball-lost': return t.status.ballLost(ballsLeft);
    case 'no-ball': return t.status.noBall;
    case 'level-clear': return t.status.levelClear;
    case 'all-clear': return t.status.allClear;
  }
}

function drawBrick(r: Renderer, state: GameState, brick: GameState['bricks'][number]): void {
  const theme = r.theme;
  const base = theme.pieces[brick.tone];
  const flash = brick.id === state.flashBrickId && state.flashTimer > 0;
  const fill: Color =
    brick.hits >= 2 ? base : mix(base, theme.background, 0.38);
  const shown = flash ? mix(fill, theme.raised, 0.55) : fill;
  r.rect(brick.x, brick.y, brick.w, brick.h, shown, { radius: 5 });
  r.rect(brick.x, brick.y, brick.w, brick.h, mix(base, theme.text, 0.3), {
    radius: 5,
    stroke: 1.5,
  });
  if (brick.hits >= 2) {
    const stripe = mix(base, theme.text, 0.8);
    r.line(brick.x + 4, brick.y + brick.h * 0.38, brick.x + brick.w - 4, brick.y + brick.h * 0.38, 3, stripe);
    r.line(brick.x + 4, brick.y + brick.h * 0.66, brick.x + brick.w - 4, brick.y + brick.h * 0.66, 3, stripe);
  } else {
    const dot = withAlpha(theme.text, 0.55);
    r.circle(brick.x + brick.w * 0.32, brick.y + brick.h / 2, 2.3, dot);
    r.circle(brick.x + brick.w * 0.68, brick.y + brick.h / 2, 2.3, dot);
  }
}

function drawFlower(r: Renderer, cx: number, cy: number, petal: Color, centre: Color): void {
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
    r.circle(cx + Math.cos(angle) * 6.5, cy + Math.sin(angle) * 6.5, 5, petal);
  }
  r.circle(cx, cy, 3.5, centre);
}

function drawDecor(r: Renderer): void {
  const theme = r.theme;
  const grass = withAlpha(mix(theme.pieces[4], theme.surface, 0.35), 0.75);
  const groundY = HEIGHT - 8;
  r.rect(PLAY_LEFT + 2, groundY - 5, PLAY_RIGHT - PLAY_LEFT - 4, 5, grass);
  for (let x = PLAY_LEFT + 12; x < PLAY_RIGHT - 8; x += 18) {
    r.line(x, groundY - 4, x + 3, groundY - 15, 2, grass);
    r.line(x + 9, groundY - 4, x + 7, groundY - 12, 2, grass);
  }
  drawFlower(r, PLAY_LEFT + 22, HEIGHT - 32, theme.pieces[7], theme.pieces[5]);
  drawFlower(r, PLAY_RIGHT - 22, HEIGHT - 32, theme.pieces[1], theme.pieces[5]);
  drawFlower(r, PLAY_LEFT + 44, HEIGHT - 20, theme.pieces[6], theme.pieces[5]);
  drawFlower(r, PLAY_RIGHT - 44, HEIGHT - 20, theme.pieces[0], theme.pieces[5]);
}

function drawHud(r: Renderer, state: GameState, t: Texts): void {
  const theme = r.theme;
  r.text(t.score(state.score), PLAY_LEFT, 25, 18, theme.text, { align: 'left', weight: 'bold' });
  r.text(levelText(state.levelIndex, t), WIDTH / 2, 49, 14, theme.textSecondary);

  const slotR = 6;
  const firstX = PLAY_RIGHT - (START_BALLS - 1) * 20;
  for (let i = 0; i < START_BALLS; i++) {
    const cx = firstX + i * 20;
    if (i < state.ballsLeft) {
      r.circle(cx, 25, slotR, theme.raised, { stroke: 2.5 });
      r.circle(cx, 25, 5, theme.accent);
    } else {
      r.circle(cx, 25, slotR, theme.raised, { stroke: 2 });
      r.line(cx - 4, 21, cx + 4, 29, 2, theme.textMuted);
      r.line(cx + 4, 21, cx - 4, 29, 2, theme.textMuted);
    }
  }
}

function drawPaddle(r: Renderer, state: GameState): void {
  const theme = r.theme;
  const { paddleX, paddleWidth } = state;
  r.rect(paddleX, PADDLE_TOP, paddleWidth, PADDLE_HEIGHT, theme.accent, { radius: 7 });
  r.rect(paddleX, PADDLE_TOP, paddleWidth, PADDLE_HEIGHT, theme.borderStrong, {
    radius: 7,
    stroke: 1.5,
  });
  r.line(paddleX + 9, PADDLE_TOP + 4, paddleX + paddleWidth - 9, PADDLE_TOP + 4, 3, withAlpha(theme.accentText, 0.85));
  const cx = paddleCenter(state);
  const cy = PADDLE_TOP + PADDLE_HEIGHT / 2 + 1;
  r.poly([cx, cy - 4.5, cx + 5, cy, cx, cy + 4.5, cx - 5, cy], theme.accentText);
}

function drawBall(r: Renderer, state: GameState, reducedMotion: boolean): void {
  const theme = r.theme;
  const { ball } = state;
  if (state.phase === 'playing' && !reducedMotion) {
    const length = Math.hypot(ball.vx, ball.vy) || 1;
    for (let k = 3; k >= 1; k--) {
      const back = k * 11;
      r.circle(
        ball.x - (ball.vx / length) * back,
        ball.y - (ball.vy / length) * back,
        BALL_RADIUS * (1 - k * 0.16),
        withAlpha(theme.accent, 0.3 / k),
      );
    }
  }
  r.circle(ball.x, ball.y, BALL_RADIUS, theme.raised);
  r.circle(ball.x, ball.y, 3, theme.accent);
  r.circle(ball.x, ball.y, BALL_RADIUS, withAlpha(theme.text, 0.9), { stroke: 1.5 });
}

function drawLaunchButton(r: Renderer, t: Texts): void {
  const theme = r.theme;
  const b = LAUNCH_BUTTON;
  r.rect(b.x, b.y, b.w, b.h, theme.accent, { radius: 12 });
  r.rect(b.x, b.y, b.w, b.h, theme.borderStrong, { radius: 12, stroke: 1.5 });
  const triX = b.x + 26;
  const midY = b.y + b.h / 2;
  r.poly([triX - 7, midY - 9, triX + 10, midY, triX - 7, midY + 9], theme.accentText);
  r.text(t.launch, b.x + b.w / 2 + 12, midY + 1, 18, theme.accentText, { weight: 'bold' });
}

function drawOverlay(r: Renderer, title: string, subtitle: string): void {
  const theme = r.theme;
  const x = 40;
  const y = 384;
  const w = WIDTH - 80;
  const h = 88;
  r.rect(x, y, w, h, withAlpha(theme.inverse, 0.9), { radius: 14 });
  r.text(title, WIDTH / 2, y + 32, 22, theme.textInverse, { weight: 'bold' });
  r.text(subtitle, WIDTH / 2, y + 60, 15, theme.textInverse);
}

function renderGame(r: Renderer, state: GameState, t: Texts): void {
  const theme = r.theme;
  r.clear(theme.background);

  drawHud(r, state, t);

  // Playfield panel behind the bricks.
  r.rect(PLAY_LEFT - 6, PLAY_TOP - 6, PLAY_RIGHT - PLAY_LEFT + 12, HEIGHT - PLAY_TOP - 2, theme.surface, {
    radius: 14,
  });
  r.rect(PLAY_LEFT - 6, PLAY_TOP - 6, PLAY_RIGHT - PLAY_LEFT + 12, HEIGHT - PLAY_TOP - 2, theme.border, {
    radius: 14,
    stroke: 1.5,
  });

  drawDecor(r);
  for (const brick of state.bricks) {
    if (brick.alive) drawBrick(r, state, brick);
  }

  if (!r.reducedMotion) {
    for (const particle of state.particles) {
      const ratio = Math.max(0, particle.life / particle.maxLife);
      r.circle(particle.x, particle.y, 3 * ratio + 0.5, withAlpha(theme.pieces[particle.tone], ratio));
    }
  }

  drawBall(r, state, r.reducedMotion);
  drawPaddle(r, state);

  if (state.phase === 'ready') {
    drawLaunchButton(r, t);
    // A short aiming hint above the waiting ball, along its real launch angle.
    const cx = paddleCenter(state);
    const cy = PADDLE_TOP - BALL_RADIUS - 1;
    const dx = Math.sin(state.launchAngle);
    const dy = -Math.cos(state.launchAngle);
    const tipX = cx + dx * 34;
    const tipY = cy + dy * 34;
    const px = -dy;
    const py = dx;
    const colour = withAlpha(theme.accent, 0.7);
    r.line(cx + dx * 13, cy + dy * 13, tipX, tipY, 3, colour);
    r.poly([
      tipX, tipY,
      tipX - dx * 10 + px * 6, tipY - dy * 10 + py * 6,
      tipX - dx * 10 - px * 6, tipY - dy * 10 - py * 6,
    ], colour);
  }

  if (state.phase === 'level-clear') {
    drawOverlay(r, t.clearTitle, `${levelText(state.levelIndex + 1, t)}…`);
  } else if (state.phase === 'won-pending' || state.phase === 'won') {
    drawOverlay(r, t.wonTitle, t.wonDetail);
  } else if (state.phase === 'lost-pending' || state.phase === 'lost') {
    drawOverlay(r, t.lostTitle, t.lostDetail);
  }
}

function createInstance(
  ctx: Parameters<GameModule['create']>[0],
): GameInstance {
  const state = createGame({ widePaddle: ctx.options.paddle === 'large' });
  const facts = signal<Facts>({ notice: state.notice, levelIndex: state.levelIndex, ballsLeft: state.ballsLeft });
  const status = computed(() => statusText(facts.value, texts[ctx.language.value]));
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);

  const keys = { left: false, right: false };
  let pointerTargetX: number | null = null;

  const sync = (): void => {
    const { notice, levelIndex, ballsLeft } = state;
    const last = facts.peek();
    if (notice !== last.notice || levelIndex !== last.levelIndex || ballsLeft !== last.ballsLeft) {
      facts.value = { notice, levelIndex, ballsLeft };
    }
    score.value = state.score;
    if (outcome.value) return;
    if (state.phase === 'won') {
      outcome.value = { result: 'won', score: state.score, message: texts[ctx.language.value].won };
    } else if (state.phase === 'lost') {
      outcome.value = { result: 'lost', score: state.score, message: texts[ctx.language.value].lost };
    }
  };

  const tryLaunch = (): void => {
    if (launchBall(state, ctx.random)) sync();
  };

  return {
    status,
    score,
    outcome,
    input(event: InputEvent): void {
      if (outcome.value) return;
      if (event.type === 'action') {
        if (event.action === 'left' || event.action === 'right') {
          keys[event.action] = event.phase === 'down';
        } else if (event.phase === 'down' && (event.action === 'primary' || event.action === 'secondary')) {
          tryLaunch();
        }
        return;
      }
      if (event.type === 'pointer') {
        if (event.phase === 'cancel') {
          pointerTargetX = null;
          return;
        }
        pointerTargetX = event.x;
        // Pressing only places the paddle: the ball launches on release, from
        // the placed position, so a touch can aim before launching.
        if (event.phase === 'up' && state.phase === 'ready') {
          state.paddleX = clampPaddleX(event.x - state.paddleWidth / 2, state.paddleWidth);
          stickBallToPaddle(state);
          tryLaunch();
        }
      }
      // Swipes carry no extra meaning: the paddle already follows the pointer.
    },
    update(dt: number): void {
      if (outcome.value) return;
      const direction = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (direction !== 0) {
        state.paddleX = clampPaddleX(state.paddleX + direction * PADDLE_KEY_SPEED * dt, state.paddleWidth);
        pointerTargetX = paddleCenter(state);
      } else if (pointerTargetX !== null) {
        const centre = paddleCenter(state);
        const delta = pointerTargetX - centre;
        const maxStep = POINTER_FOLLOW_SPEED * dt;
        const step = Math.max(-maxStep, Math.min(maxStep, delta));
        state.paddleX = clampPaddleX(centre + step - state.paddleWidth / 2, state.paddleWidth);
      }
      stepGame(state, dt);
      sync();
    },
    render(r: Renderer): void {
      renderGame(r, state, texts[ctx.language.value]);
    },
    dispose(): void {
      // No timers, listeners or GPU resources belong to the instance.
    },
  };
}

const gameModule: GameModule = { meta, create: createInstance };
export default gameModule;

