import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, InputEvent, Outcome, Renderer } from '../../core/contract';
import { withAlpha } from '../../gl/color';
import { drawDisc, drawHole, drawMarkRing, drawSign, drawTable, woodsOf } from '../../gl/wood';
import { createThinker, type Level, type Thinker } from './computer';
import { COLUMNS, drop, emptyBoard, isFull, landingRow, opponent, ROWS, winningCells, type Player } from './rules';
import { replay, tutorial } from './tutorial';

const CELL = 48;
const TOP = 56; // room for the piece waiting above the board
const VIEW = { width: COLUMNS * CELL, height: TOP + ROWS * CELL };
const RADIUS = 19;

const GRAVITY = 2600; // logical units per second squared
const CELEBRATION = 0.9; // seconds between the last move and the end of the round

const NAMES: Record<Player, string> = { 1: 'Ronds', 2: 'Croix' };

const centreX = (column: number) => (column + 0.5) * CELL;
const centreY = (row: number) => TOP + (row + 0.5) * CELL;

function create(ctx: GameContext): GameInstance {
  const computer: Player | null = ctx.options.mode === 'ordinateur' ? 2 : null;
  const level = ctx.options.niveau as Level;

  const prepared = ctx.prepared ?? '';
  let board = prepared ? replay(prepared) : emptyBoard();
  let player: Player = prepared.length % 2 === 0 ? 1 : 2;
  let column = 3;
  let falling: { cell: number; player: Player; y: number; speed: number } | null = null;
  let thinker: Thinker | null = null; // only during the turn of the computer
  let pressed = false;
  let blocks = false; // the falling piece takes the cell that would make the other side win
  let winners: number[] = [];
  let ending: { outcome: Outcome; delay: number } | null = null;

  const turnText = () => {
    if (computer === null) return `Au tour des ${NAMES[player]}.`;
    return player === computer ? 'L’ordinateur réfléchit…' : 'À toi de jouer, avec les Ronds.';
  };
  const status = signal(turnText());
  const outcome = signal<Outcome | null>(null);
  const turn = signal<0 | 1>(player === 1 ? 0 : 1);

  const canPlay = () => !falling && !ending && player !== computer;

  const play = (target: number) => {
    const row = landingRow(board, target);
    if (row < 0) {
      status.value = 'Cette colonne est pleine, il faut en choisir une autre.';
      return;
    }
    blocks = winningCells(drop(board, target, opponent(player))).length > 0;
    board = drop(board, target, player);
    falling = { cell: row * COLUMNS + target, player, y: TOP / 2, speed: 0 };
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

  const land = () => {
    falling = null;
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
    thinker = player === computer ? createThinker(board, player, level, ctx.random) : null;
    status.value = turnText();
  };

  const columnAt = (x: number, y: number) =>
    x >= 0 && x < VIEW.width && y >= 0 && y <= VIEW.height ? Math.floor(x / CELL) : null;

  const input = (event: InputEvent) => {
    if (event.type === 'action' && event.phase === 'down') {
      if (event.action === 'left') select(Math.max(0, column - 1));
      else if (event.action === 'right') select(Math.min(COLUMNS - 1, column + 1));
      else if ((event.action === 'primary' || event.action === 'down') && canPlay()) play(column);
    } else if (event.type === 'pointer') {
      if (event.phase === 'down') pressed = canPlay(); // a press during another turn does not count later
      if (event.phase === 'cancel') {
        pressed = false;
        return;
      }
      const target = columnAt(event.x, event.y);
      if (target !== null) select(target);
      if (event.phase === 'up') {
        // The finger can slide to another column; leaving the board cancels the move.
        if (pressed && target !== null && canPlay()) play(target);
        pressed = false;
      }
    }
  };

  const update = (dt: number) => {
    if (falling) {
      falling.speed += GRAVITY * dt;
      falling.y += falling.speed * dt;
      if (falling.y >= centreY(Math.floor(falling.cell / COLUMNS))) land();
    } else if (ending) {
      ending.delay -= dt;
      if (ending.delay <= 0) outcome.value = ending.outcome;
    } else if (thinker) {
      const target = thinker.think();
      if (target === null) return;
      thinker = null;
      play(target);
    }
  };

  const render = (r: Renderer) => {
    const { pale, hole, shine, shades, seam } = woodsOf(r.theme);
    drawTable(r);
    if (canPlay()) drawPiece(r, centreX(column), TOP / 2, player);
    // The board: a thick plate of light wood, with a slit over each column.
    r.rect(0, TOP - 4, VIEW.width, ROWS * CELL + 4, pale.light, { radius: 10 });
    r.rect(0, TOP - 2.5, VIEW.width, ROWS * CELL + 2.5, pale.face, { radius: 10 });
    r.rect(0, TOP + ROWS * CELL - 4, VIEW.width, 4, pale.edge, { radius: 2 });
    for (let i = 0; i < ROWS * 2; i++) {
      const y = TOP + 13 + i * (CELL / 2) + ((i * 5) % 7);
      const from = ((i * 41) % 9) * 12 + 6;
      r.rect(from, y, VIEW.width - 6 - ((i * 23) % 7) * 14 - from, 1, shades[0]);
    }
    for (let i = 1; i < COLUMNS; i++) r.rect(i * CELL - 0.5, TOP + 6, 1, ROWS * CELL - 14, seam);
    if (canPlay()) r.rect(column * CELL + 2, TOP - 1, CELL - 4, ROWS * CELL - 3, shine, { radius: 8 });

    board.forEach((cell, index) => {
      const x = centreX(index % COLUMNS);
      const y = centreY(Math.floor(index / COLUMNS));
      drawHole(r, x, y, RADIUS + 0.5, pale);
      const moving = falling?.cell === index && !r.reducedMotion;
      if (cell === 0 || moving) return;
      const wins = winners.includes(index);
      drawPiece(r, x, y, cell);
      if (wins) drawMarkRing(r, x, y, RADIUS + 2);
      else if (winners.length > 0) r.circle(x, y, RADIUS + 0.5, withAlpha(hole, 0.6));
    });
    if (falling && !r.reducedMotion) drawPiece(r, centreX(falling.cell % COLUMNS), falling.y, falling.player);
  };

  return { status, score: signal(null), outcome, turn, robot: computer === null ? undefined : 1, input, update, render, dispose: () => {} };
}

/** The mark tells the sides apart without the colour. */
function drawPiece(r: Renderer, x: number, y: number, player: Player) {
  const { red, yellow } = woodsOf(r.theme);
  const tone = player === 1 ? red : yellow;
  drawDisc(r, x, y - 1, RADIUS - 1, tone, false);
  drawSign(r, x, y - 0.5, RADIUS - 1, player === 1 ? 'ring' : 'cross', tone);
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
    ],
    tutorial,
    players: '1-2',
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
    ],
  },
  create,
};

export default module;
