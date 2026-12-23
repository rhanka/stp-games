import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, GameView, InputEvent, Outcome, Renderer } from '../../core/contract';
import { isSettled } from '../../gl3d/board/seat';
import { soundsOf } from '../../gl3d/board/sounds';
import type { Renderer3D } from '../../gl3d/types';
import { SceneRenderer } from '../../gl3d/renderer';
import { createThinker, type Level, type Thinker } from './computer';
import { bounceAt, GRAVITY, landingSpeed } from './fall';
import { COLUMNS, drop, emptyBoard, isFull, landingRow, opponent, winningCells, type Player } from './rules';
import { replay, tutorial } from './tutorial';
import { CELL, centreY, columnAt, drawFlat, type Scene, TOP, VIEW } from './view';
import { createView3D } from './view3d';

const CELEBRATION = 0.9; // seconds between the last move and the end of the round

const NAMES: Record<Player, string> = { 1: 'Ronds', 2: 'Croix' };

/** Middle of the disc that waits, in logical units. */
const WAITING = TOP / 2;

function create(ctx: GameContext): GameInstance {
  const computer: Player | null = ctx.options.mode === 'ordinateur' ? 2 : null;
  const level = ctx.options.niveau as Level;

  const prepared = ctx.prepared ?? '';
  let board = prepared ? replay(prepared) : emptyBoard();
  let player: Player = prepared.length % 2 === 0 ? 1 : 2;
  let column = 3;
  let falling: { cell: number; player: Player; y: number; speed: number; heard: boolean } | null = null;
  let thinker: Thinker | null = null; // only during the turn of the computer
  /**
   * What the finger that is down can still do. For two, one that was there before the turn has changed is `late`: nothing until it is down again.
   * Against the computer it is the same player: when it slides it aims, and it plays nothing until it is down again.
   */
  let finger: 'none' | 'plays' | 'aims' | 'late' = 'none';
  let blocks = false; // the falling piece takes the cell that would make the other side win
  let winners: number[] = [];
  /** The last disc that landed: it bounces for a moment, and nothing waits for it. */
  let landed: { cell: number; time: number; speed: number } | null = null;
  let reducedMotion = false;
  let ending: { outcome: Outcome; delay: number } | null = null;

  const turnText = () => {
    if (computer === null) return `Au tour des ${NAMES[player]}.`;
    return player === computer ? 'L’ordinateur réfléchit…' : 'À toi de jouer, avec les Ronds.';
  };
  const status = signal(turnText());
  const outcome = signal<Outcome | null>(null);
  const turn = signal<0 | 1>(player === 1 ? 0 : 1);

  /** An arrow goes to the next column on that side of the screen. */
  const move = (across: 1 | -1) => select(Math.min(COLUMNS - 1, Math.max(0, column + solid.step(across))));

  const hear = ctx.sound && soundsOf(ctx.sound, COLUMNS, () => 0);
  /** Heard once, when the disc is in its cell. Without movements, it is seen there at once. */
  const hearDisc = (disc: NonNullable<typeof falling>) => {
    if (!disc.heard) hear?.([{ type: 'placed', piece: disc.player, at: disc.cell }]);
    disc.heard = true;
  };

  const canPlay = () => !falling && !ending && player !== computer;

  const play = (target: number) => {
    const row = landingRow(board, target);
    if (row < 0) {
      status.value = 'Cette colonne est pleine, il faut en choisir une autre.';
      return;
    }
    blocks = winningCells(drop(board, target, opponent(player))).length > 0;
    board = drop(board, target, player);
    falling = { cell: row * COLUMNS + target, player, y: WAITING, speed: 0, heard: false };
    if (reducedMotion) hearDisc(falling);
  };

  const select = (target: number) => {
    if (target === column) return;
    column = target;
    if (canPlay()) status.value = turnText(); // the "full column" message is about the previous column
  };

  const winOutcome = (): Outcome => {
    if (computer === null) return { result: 'won', message: `Les ${NAMES[player]} ont aligné quatre jetons.` };
    return player === computer
      ? { result: 'lost', message: 'L’ordinateur a aligné quatre jetons.' }
      : { result: 'won', message: 'Tu as aligné quatre jetons.' };
  };

  const land = (disc: NonNullable<typeof falling>) => {
    const { cell } = disc;
    hearDisc(disc);
    falling = null;
    landed = { cell, time: 0, speed: landingSpeed((centreY(Math.floor(cell / COLUMNS)) - WAITING) / CELL) };
    winners = winningCells(board);
    if (player !== computer) {
      ctx.did?.('drop');
      if (blocks) ctx.did?.('block');
      if (winners.length > 0) ctx.did?.('align');
    }
    if (winners.length > 0) ending = { outcome: winOutcome(), delay: CELEBRATION };
    else if (isFull(board)) ending = { outcome: { result: 'draw', message: 'La grille est pleine, sans alignement de quatre jetons.' }, delay: CELEBRATION };
    if (ending) {
      status.value = ending.outcome.message;
      return;
    }
    player = opponent(player);
    turn.value = player === 1 ? 0 : 1;
    if (finger !== 'none') finger = computer === null ? 'late' : 'aims';
    thinker = player === computer ? createThinker(board, player, level, ctx.random) : null;
    status.value = turnText();
  };

  /** What the views read. The same object each time: a frame makes none. */
  const shown: Scene = { board, falling, landed: null, aimed: null, player, winners, fresh: true };
  const bouncing = { cell: 0, height: 0 };
  const scene = (): Scene => {
    if (landed) {
      bouncing.cell = landed.cell;
      bouncing.height = bounceAt(landed.time, landed.speed);
    }
    shown.board = board;
    shown.falling = falling;
    shown.landed = landed && bouncing;
    shown.aimed = canPlay() ? column : null;
    shown.player = player;
    shown.winners = winners;
    shown.fresh = !board.some((cell) => cell !== 0);
    return shown;
  };
  const solid = createView3D(scene);
  if (ctx.options.vue === '2d') solid.camera.show('2d', true);
  const { camera } = solid;
  const in3D = () => camera.shown.peek() !== '2d';

  const input = (event: InputEvent) => {
    if (solid.input(event)) {
      finger = 'none';
      return;
    }
    if (event.type === 'action' && event.phase === 'down') {
      if (event.action === 'left') move(-1);
      else if (event.action === 'right') move(1);
      else if ((event.action === 'primary' || event.action === 'down') && canPlay()) play(column);
    } else if (event.type === 'pointer') {
      const { phase } = event;
      if (phase === 'down') finger = canPlay() ? 'plays' : 'aims';
      const held = finger;
      if (phase === 'up' || phase === 'cancel') finger = 'none';
      if (phase === 'cancel' || held === 'late' || (phase === 'up' && held === 'aims')) return;
      const target = in3D() ? solid.columnAt(event.x, event.y) : columnAt(event.x, event.y);
      if (target !== null) select(target);
      // The finger can slide to another column; leaving the board cancels the move.
      if (phase === 'up' && held === 'plays' && target !== null && canPlay()) play(target);
    }
  };

  const update = (dt: number) => {
    if (landed) landed.time += dt;
    if (falling) {
      falling.speed += GRAVITY * CELL * dt;
      falling.y += falling.speed * dt;
      if (falling.y >= centreY(Math.floor(falling.cell / COLUMNS))) land(falling);
    } else if (ending) {
      ending.delay -= dt;
      if (ending.delay <= 0 && isSettled(camera, -ending.delay)) outcome.value = ending.outcome;
    } else if (thinker) {
      const target = thinker.think();
      if (target !== null) {
        thinker = null;
        play(target);
      }
    }
    solid.update(dt, reducedMotion);
  };

  /** While the view changes, the 2D grid appears over the scene. */
  const render = (r: Renderer) => {
    ({ reducedMotion } = r);
    const { ink } = camera;
    solid.drawOver(r);
    if (ink === 0) return;
    if (ink < 1) r.opacity(ink);
    drawFlat(r, scene());
    if (ink < 1) r.opacity(1);
  };
  const render3d = (r3: Renderer3D) => {
    ({ reducedMotion } = r3);
    solid.draw(r3);
  };

  const view: GameView = {
    shown: camera.shown,
    moved: camera.moved,
    // A change of view or two fingers never play a move.
    turn(event) {
      if (event.phase === 'down') finger = 'none';
      camera.turn(event);
    },
    show(next) {
      finger = 'none';
      camera.show(next, true);
    },
  };

  return { status, score: signal(null), outcome, turn, robot: computer === null ? undefined : 1, input, update, render, render3d, view, dispose: () => {} };
}

const module: GameModule = {
  meta: {
    id: 'aligne-4',
    title: 'Aligne 4',
    summary: 'Faire tomber ses jetons dans la grille et en aligner quatre avant l’autre.',
    learning: 'Anticiper le coup suivant, repérer des alignements et surveiller le jeu de l’autre.',
    rules: [
      'Chacun fait tomber un jeton à son tour dans une colonne de son choix.',
      'Le jeton se pose sur la case libre la plus basse.',
      'Le premier qui aligne quatre jetons gagne : en ligne, en colonne ou en diagonale.',
      'Si la grille est pleine sans alignement, il y a égalité.',
      ['Touche une colonne pour y lâcher un jeton.', 'Au clavier : flèches gauche et droite, puis Entrée.'],
      'En 3D, fais glisser la table pour tourner autour de la grille. Avec deux doigts, tu peux partir de n’importe où.',
      ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
    ],
    tutorial,
    players: '1-2',
    hands: 'one',
    view: VIEW,
    options: [
      {
        id: 'mode',
        label: 'Adversaire',
        choices: [{ value: 'ordinateur', label: 'L’ordinateur' }, { value: 'duo', label: 'À deux sur cet appareil' }],
        default: 'ordinateur',
      },
      {
        id: 'niveau',
        label: 'Niveau de l’ordinateur',
        choices: [
          { value: 'facile', label: 'Facile' },
          { value: 'moyen', label: 'Moyen' },
          { value: 'difficile', label: 'Difficile' },
        ],
        default: 'facile',
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'vue',
        label: 'Vue',
        choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
        default: '3d',
      },
    ],
  },
  create,
  scene: SceneRenderer,
};

export default module;
