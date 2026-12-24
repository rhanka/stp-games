import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { createThinker, type Level, type Thinker } from './computer';
import { COLUMNS, drop, emptyBoard, isFull, landingRow, opponent, winningCells, type Player } from './rules';
import { CELEBRATION, createTable } from './table';
import { texts } from './texts';
import { replay, tutorial } from './tutorial';
import { VIEW } from './view';

function create(ctx: GameContext): GameInstance {
  const computer: Player | null = ctx.options.mode === 'ordinateur' ? 2 : null;
  const level = ctx.options.niveau as Level;

  const prepared = ctx.prepared ?? '';
  let board = prepared ? replay(prepared) : emptyBoard();
  let player: Player = prepared.length % 2 === 0 ? 1 : 2;
  let thinker: Thinker | null = null; // only during the turn of the computer
  let blocks = false; // the falling piece takes the cell that would make the other side win
  let winners: number[] = [];
  let ending: { outcome: Outcome; delay: number } | null = null;

  const turnText = () => {
    if (computer === null) return texts.turn(player);
    return player === computer ? texts.thinking : texts.yourTurn;
  };
  const status = signal(turnText());
  const outcome = signal<Outcome | null>(null);
  const turn = signal<0 | 1>(player === 1 ? 0 : 1);

  const play = (target: number) => {
    const row = landingRow(board, target);
    if (row < 0) {
      status.value = texts.full;
      return;
    }
    blocks = winningCells(drop(board, target, opponent(player))).length > 0;
    board = drop(board, target, player);
    table.drop(row * COLUMNS + target, player);
  };

  const table = createTable({
    ctx,
    show(scene) {
      scene.board = board;
      scene.player = player;
      scene.winners = winners;
    },
    canPlay: () => !ending && player !== computer,
    play,
    moved() {
      status.value = turnText(); // the "full column" message is about the previous column
    },
  });

  const winOutcome = (): Outcome => {
    if (computer === null) return { result: 'won', message: texts.wins(player) };
    return player === computer
      ? { result: 'lost', message: texts.computerWins }
      : { result: 'won', message: texts.youWin };
  };

  const land = () => {
    winners = winningCells(board);
    if (player !== computer) {
      ctx.did?.('drop');
      if (blocks) ctx.did?.('block');
      if (winners.length > 0) ctx.did?.('align');
    }
    if (winners.length > 0) ending = { outcome: winOutcome(), delay: CELEBRATION };
    else if (isFull(board)) ending = { outcome: { result: 'draw', message: texts.draw }, delay: CELEBRATION };
    if (ending) {
      status.value = ending.outcome.message;
      return;
    }
    player = opponent(player);
    turn.value = player === 1 ? 0 : 1;
    table.turned(computer === null);
    thinker = player === computer ? createThinker(board, player, level, ctx.random) : null;
    status.value = turnText();
  };

  const update = (dt: number) => {
    const fell = table.falling;
    if (table.fall(dt)) land();
    if (fell) {
      // The next step comes once the disc lies still.
    } else if (ending) {
      ending.delay -= dt;
      if (ending.delay <= 0 && table.isSettled(-ending.delay)) outcome.value = ending.outcome;
    } else if (thinker) {
      const target = thinker.think();
      if (target !== null) {
        thinker = null;
        play(target);
      }
    }
    table.update(dt);
  };

  const { input, render, render3d, view } = table;
  return { status, score: signal(null), outcome, turn, robot: computer === null ? undefined : 1, input, update, render, render3d, view, dispose: () => {} };
}

const module: GameModule = {
  meta: {
    id: 'aligne-4',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    tutorial,
    players: '1-2',
    hands: 'one',
    view: VIEW,
    options: [
      {
        id: 'mode',
        label: texts.opponent.label,
        choices: [{ value: 'ordinateur', label: texts.opponent.computer }, { value: 'duo', label: texts.opponent.two }],
        default: 'ordinateur',
      },
      {
        id: 'niveau',
        label: texts.level.label,
        choices: [
          { value: 'facile', label: texts.level.easy },
          { value: 'moyen', label: texts.level.medium },
          { value: 'difficile', label: texts.level.hard },
        ],
        default: 'facile',
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'vue',
        label: texts.view,
        choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
        default: '3d',
      },
    ],
  },
  create,
  scene: SceneRenderer,
};

export default module;
