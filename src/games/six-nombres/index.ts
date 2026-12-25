import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { ACTION_IDS, type ActionId, actionAt, inside, layoutOf, opAt, stoneAt, upright, VIEW, WIDE } from './layout';
import {
  type Deal, type LevelId, LEVELS, type Move, type Op, OP_SYM, OPS, type Step, type Stone, TOTALS_PER_ROUND,
  applyMove, decodeSave, deriveSeed, encodeSave, generateDeal, makeStones, nearestStone,
  opBlockReason, pairForStep, scoreFor, solve, tutorialDeal,
} from './rules';
import { texts } from './texts';
import { type DrawState, type ReviewInfo, drawCounter2D, drawOverlay } from './view2d';
import { counterCamera, drawCounter3D } from './view3d';

const id = 'six-nombres';

interface HistEntry {
  readonly a: Stone;
  readonly b: Stone;
  readonly idxA: number;
  readonly idxB: number;
  readonly resultId: number;
  readonly step: Step;
}

function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const loaded = !teaching ? decodeSave(ctx.prepared) : null;
  const level: LevelId = loaded ? loaded.saved.level : ((ctx.options.niveau in LEVELS ? ctx.options.niveau : 'facile') as LevelId);
  const showTimer = loaded ? loaded.saved.chrono : ctx.options.chrono === 'avec';
  const baseSeed = loaded ? loaded.saved.seed : Math.floor(ctx.random() * 0x7ffffffe) + 1;

  let roundIndex = loaded?.saved.index ?? 0;
  let scores: number[] = loaded ? loaded.saved.scores.slice() : [];
  let exactCount = scores.filter((p) => p === 10).length;
  let deal: Deal = teaching ? tutorialDeal() : (loaded ? loaded.deal : generateDeal(level, deriveSeed(baseSeed, roundIndex)));
  let stones: Stone[] = loaded ? loaded.stones.slice() : makeStones(deal.stones);
  let nextId = loaded ? loaded.nextId : stones.length;
  let history: Step[] = loaded ? loaded.history.slice() : [];
  let histStack: HistEntry[] = [];
  let moves: Move[] = loaded ? loaded.saved.moves.slice() : [];
  let elapsedMs = loaded?.saved.elapsedMs ?? 0;
  let phase: 'playing' | 'review' = loaded?.saved.phase ?? 'playing';
  let review: ReviewInfo | null = null;
  let selA = -1, selB = -1, selOp: Op | null = null;
  let hintA = -1, hintB = -1, hintOp: Op | null = null, hintUndo = false;
  let cursor = -1, focusBtn: Op | ActionId | 'next' | null = null;
  let pressed: Op | ActionId | 'next' | null = null;
  let dragFrom = -1, dragMoved = false, dragStartX = 0, dragStartY = 0, dragX = 0, dragY = 0;
  let exactHit = loaded ? stones.some((s) => s.value === deal.target) : false;
  let bellT = 0, parcelT = exactHit ? 1 : 0;
  let layout = upright, camera = counterCamera(layout);

  if (teaching && ctx.prepared === 'tutorial-picked') selA = 0;
  if (teaching && ctx.prepared === 'tutorial-exact') {
    const r = applyMove(stones, 0, 1, 'mul', nextId++);
    if (r) { stones = r.stones; history = [r.step]; exactHit = true; parcelT = 1; }
  }
  const sumScores = () => scores.reduce((a, b) => a + b, 0);
  const clearHint = () => { hintA = hintB = -1; hintOp = null; hintUndo = false; };
  const clearSel = () => { selA = selB = -1; selOp = null; };
  const status = signal(loaded ? texts.resumed : texts.start);
  const score = signal<number | null>(sumScores());
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const persist = () => {
    if (!teaching && !outcome.value) {
      saves.value = encodeSave({ level, chrono: showTimer, seed: baseSeed, index: roundIndex, phase, elapsedMs, scores, moves });
    }
  };
  const openReview = () => {
    const reached = nearestStone(stones, deal.target);
    const res = scoreFor(reached, deal.target);
    scores.push(res.points);
    if (res.tier === 'exact') exactCount++;
    score.value = sumScores();
    review = { reached, points: res.points, tier: res.tier, solution: deal.solution };
    phase = 'review';
    clearSel(); clearHint();
    status.value = `${texts.tierTitle[res.tier]} ${texts.pts(res.points)}. ${texts.reached(reached, deal.target)}.`;
    ctx.did?.('validate');
    persist();
  };
  if (phase === 'review') {
    const reached = nearestStone(stones, deal.target);
    const res = scoreFor(reached, deal.target);
    review = { reached, points: scores[roundIndex] ?? res.points, tier: res.tier, solution: deal.solution };
  }
  const runMove = (idxA: number, op: Op, idxB: number) => {
    const sA = stones[idxA], sB = stones[idxB];
    const why = opBlockReason(sA.value, op, sB.value);
    if (why) {
      status.value = why === 'sub' ? texts.whySub(sA.value, sB.value) : texts.whyDiv(sA.value, sB.value);
      ctx.sound?.('error');
      selA = idxA; selB = idxB; selOp = null;
      return;
    }
    const res = applyMove(stones, idxA, idxB, op, nextId++);
    if (!res) return;
    histStack.push({ a: sA, b: sB, idxA, idxB, resultId: res.made.id, step: res.step });
    history.push(res.step);
    moves.push({ a: idxA, b: idxB, op });
    const wasExact = exactHit;
    stones = res.stones;
    exactHit = stones.some((s) => s.value === deal.target);
    if (cursor >= stones.length) cursor = stones.length - 1;
    clearSel(); clearHint();
    if (res.made.value === deal.target) {
      bellT = 1; parcelT = 0.01;
      status.value = texts.exactBell;
      ctx.sound?.('bell', 0, 5);
      ctx.sound?.('card', 0.25);
    } else {
      if (wasExact && !exactHit) parcelT = 0;
      status.value = texts.made(res.step);
      ctx.sound?.(res.made.kind === 'brass' ? 'brass' : 'wood');
    }
    persist();
  };
  const pickStone = (idx: number) => {
    if (phase !== 'playing' || idx < 0 || idx >= stones.length) return;
    if (selA === idx) { clearSel(); return; }
    if (selA < 0) {
      selA = idx; selB = -1;
      status.value = texts.pickSecond(stones[idx].value);
      ctx.sound?.(stones[idx].kind === 'brass' ? 'brass' : 'wood');
      ctx.did?.('pick');
      return;
    }
    if (selOp) { runMove(selA, selOp, idx); return; }
    if (selB === idx) { selB = -1; return; }
    if (selB >= 0) { selA = idx; selB = -1; status.value = texts.pickSecond(stones[idx].value); return; }
    selB = idx;
    status.value = texts.pickSign(stones[selA].value, stones[idx].value);
    ctx.sound?.(stones[idx].kind === 'brass' ? 'brass' : 'wood');
  };
  const pickOp = (op: Op) => {
    if (phase !== 'playing') return;
    if (selA < 0) { status.value = texts.needTwo; ctx.sound?.('error'); return; }
    if (selB >= 0) { runMove(selA, op, selB); return; }
    selOp = op;
    status.value = texts.pairSign(stones[selA].value, OP_SYM[op]);
    ctx.sound?.('tap');
    ctx.did?.('op');
  };
  const undo = () => {
    if (phase !== 'playing') return;
    const h = histStack.pop();
    if (!h) {
      if (!moves.length) { status.value = texts.nothingUndo; return; }
      moves.pop(); history.pop();
      let cur = makeStones(deal.stones); nextId = cur.length;
      for (const mv of moves) { const r = applyMove(cur, mv.a, mv.b, mv.op, nextId++); if (r) cur = r.stones; }
      stones = cur;
    } else {
      moves.pop(); history.pop();
      const next = stones.filter((s) => s.id !== h.resultId);
      const first = h.idxA < h.idxB ? [h.idxA, h.a] as const : [h.idxB, h.b] as const;
      const second = h.idxA < h.idxB ? [h.idxB, h.b] as const : [h.idxA, h.a] as const;
      next.splice(Math.min(first[0], next.length), 0, first[1]);
      next.splice(Math.min(second[0], next.length), 0, second[1]);
      stones = next;
    }
    exactHit = stones.some((s) => s.value === deal.target);
    if (!exactHit) parcelT = 0;
    if (cursor >= stones.length) cursor = stones.length - 1;
    clearSel(); clearHint();
    status.value = texts.undone;
    ctx.sound?.('flip');
    persist();
  };
  const runHint = () => {
    if (phase !== 'playing') return;
    if (stones.some((s) => s.value === deal.target)) {
      exactHit = true; status.value = texts.exactReady; ctx.did?.('hint'); return;
    }
    if (hintA >= 0 && hintB >= 0 && hintOp) { runMove(hintA, hintOp, hintB); ctx.did?.('hint'); return; }
    const res = solve(stones.map((s) => s.value), deal.target);
    if (res.exact && res.steps.length > 0) {
      const pair = pairForStep(stones, res.steps[0]);
      if (pair) {
        [hintA, hintB] = pair; hintOp = res.steps[0].op; hintUndo = false;
        status.value = texts.hintStep(res.steps[0]);
        ctx.sound?.('pickup'); ctx.did?.('hint'); return;
      }
    }
    clearHint(); hintUndo = true;
    status.value = texts.hintDead;
    ctx.sound?.('error'); ctx.did?.('hint');
  };
  const nextTotal = () => {
    if (phase !== 'review') return;
    if (roundIndex + 1 >= TOTALS_PER_ROUND) {
      saves.value = '';
      const total = sumScores();
      score.value = total;
      outcome.value = { result: exactCount === TOTALS_PER_ROUND ? 'won' : 'finished', score: total, message: texts.roundDone(total, exactCount) };
      return;
    }
    roundIndex++;
    deal = generateDeal(level, deriveSeed(baseSeed, roundIndex));
    stones = makeStones(deal.stones); nextId = stones.length;
    history = []; histStack = []; moves = [];
    review = null; phase = 'playing'; exactHit = false; bellT = 0; parcelT = 0;
    clearSel(); clearHint();
    status.value = texts.start;
    persist();
  };
  const onAction = (action: Action) => {
    if (phase === 'review') {
      if (action === 'primary') { focusBtn = null; nextTotal(); }
      else if (action !== 'secondary') focusBtn = 'next';
      return;
    }
    if (action === 'secondary') { undo(); return; }
    if (action === 'primary') {
      if (cursor >= 0 && cursor < stones.length) pickStone(cursor);
      else if (focusBtn === 'undo') undo();
      else if (focusBtn === 'hint') runHint();
      else if (focusBtn === 'validate') openReview();
      else if (focusBtn && focusBtn !== 'next') pickOp(focusBtn);
      else { cursor = 0; pickStone(0); }
      return;
    }
    if (cursor < 0 && !focusBtn) { cursor = 0; return; }
    if (cursor >= 0) {
      if (action === 'left' || action === 'right') {
        cursor = (cursor + (action === 'right' ? 1 : -1) + stones.length) % stones.length;
      } else if (action === 'down') {
        if (cursor + 3 < stones.length) cursor += 3;
        else { focusBtn = OPS[Math.min(3, cursor % 3)]; cursor = -1; }
      } else if (cursor >= 3) cursor -= 3;
      else { focusBtn = ACTION_IDS[Math.min(2, cursor % 3)]; cursor = -1; }
      return;
    }
    const opIdx = OPS.indexOf(focusBtn as Op);
    if (opIdx >= 0) {
      if (action === 'left' || action === 'right') focusBtn = OPS[(opIdx + (action === 'right' ? 1 : 3)) % 4];
      else if (action === 'down') focusBtn = ACTION_IDS[Math.min(2, opIdx)];
      else { focusBtn = null; cursor = Math.min(stones.length - 1, stones.length > 3 ? 3 : 0); }
      return;
    }
    const actIdx = ACTION_IDS.indexOf(focusBtn as ActionId);
    if (actIdx >= 0) {
      if (action === 'left' || action === 'right') focusBtn = ACTION_IDS[(actIdx + (action === 'right' ? 1 : 2)) % 3];
      else if (action === 'up') focusBtn = OPS[actIdx];
      else { focusBtn = null; cursor = 0; }
    }
  };

  const ds: DrawState = {
    stones, target: deal.target, roundIndex, roundTotal: TOTALS_PER_ROUND, totalScore: 0, showTimer, elapsedMs, history,
    selA, selB, selOp, hintA, hintB, hintOp, hintUndo, cursor, focusBtn, pressed, dragFrom, dragMoved, dragX, dragY,
    exactHit, bellT, parcelT, review,
  };
  const sync = () => {
    Object.assign(ds, {
      stones, target: deal.target, roundIndex, totalScore: sumScores(), elapsedMs, history,
      selA, selB, selOp, hintA, hintB, hintOp, hintUndo, cursor, focusBtn, pressed, dragFrom, dragMoved, dragX, dragY,
      exactHit, bellT, parcelT, review,
    });
  };
  if (loaded) persist();
  return {
    status, score, outcome, saves,
    input(event) {
      if (outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') { if (event.phase === 'down') onAction(event.action); return; }
      const { phase: ph, x, y } = event;
      if (ph === 'down') {
        cursor = -1; focusBtn = null;
        if (phase === 'review') { pressed = inside(layout.nextBtn, x, y) ? 'next' : null; return; }
        const op = opAt(layout, x, y); if (op) { pressed = op; return; }
        const act = actionAt(layout, x, y); if (act) { pressed = act; return; }
        const st = stoneAt(layout, stones.length, x, y);
        if (st >= 0) { dragFrom = st; dragMoved = false; dragStartX = dragX = x; dragStartY = dragY = y; }
      } else if (ph === 'move') {
        if (dragFrom >= 0) { dragX = x; dragY = y; if (Math.hypot(x - dragStartX, y - dragStartY) > 10) dragMoved = true; }
      } else {
        if (ph === 'up') {
          if (phase === 'review' && pressed === 'next' && inside(layout.nextBtn, x, y)) nextTotal();
          else if (pressed && (opAt(layout, x, y) === pressed || actionAt(layout, x, y) === pressed)) {
            if (pressed === 'undo') undo();
            else if (pressed === 'hint') runHint();
            else if (pressed === 'validate') openReview();
            else if (pressed !== 'next') pickOp(pressed);
          } else if (dragFrom >= 0) {
            if (dragMoved) {
              const targetIdx = stoneAt(layout, stones.length, x, y);
              if (targetIdx >= 0 && targetIdx !== dragFrom) {
                if (selOp) runMove(dragFrom, selOp, targetIdx);
                else { selA = dragFrom; selB = targetIdx; status.value = texts.pickSign(stones[selA].value, stones[selB].value); ctx.sound?.('tap'); }
              }
            } else if (stoneAt(layout, stones.length, x, y) === dragFrom) pickStone(dragFrom);
          }
        }
        pressed = null; dragFrom = -1; dragMoved = false;
      }
    },
    update(dt) {
      if (outcome.value) return;
      if (phase === 'playing' && !teaching) elapsedMs += dt * 1000;
      if (bellT > 0) bellT = Math.max(0, bellT - dt * 1.1);
      if (exactHit && parcelT < 1) parcelT = Math.min(1, parcelT + dt * 0.9);
    },
    fit(shape) { layout = layoutOf(shape); camera = counterCamera(layout); },
    field: () => [
      layout.slate.x, layout.slate.y, layout.slate.x + layout.slate.width, layout.slate.y,
      layout.counter.x + layout.counter.width, layout.counter.y + layout.counter.height,
      layout.counter.x, layout.counter.y + layout.counter.height,
    ],
    render3d: solid ? (r3) => { sync(); drawCounter3D(r3, camera, layout, ds); } : undefined,
    render(r) { sync(); if (!solid) drawCounter2D(r, layout, ds); drawOverlay(r, layout, ds, solid); },
    dispose() { pressed = null; dragFrom = -1; focusBtn = null; },
  };
}

const tut = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create,
  cover: { box: drawBox, area: { x: 0, y: 60, size: 360 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id, title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', educational: true, categories: ['calcul'], energy: 'calm',
    view: VIEW, wide: WIDE, around: true,
    options: [
      { id: 'niveau', label: texts.level.label, choices: [
        { value: 'facile', label: texts.level.facile },
        { value: 'moyen', label: texts.level.moyen },
        { value: 'difficile', label: texts.level.difficile },
      ], default: 'facile' },
      { id: 'chrono', label: texts.chrono.label, choices: [
        { value: 'sans', label: texts.chrono.sans },
        { value: 'avec', label: texts.chrono.avec },
      ], default: 'sans' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...tut[0], start: { prepared: 'tutorial' }, target: upright.stones[0], action: 'pick' },
      { ...tut[1], start: { prepared: 'tutorial-picked' }, target: upright.ops.mul, action: 'op' },
      { ...tut[2], start: { prepared: 'tutorial-ready' }, target: upright.actions.hint, action: 'hint' },
      { ...tut[3], start: { prepared: 'tutorial-exact' }, target: upright.actions.validate, action: 'validate' },
    ],
  },
};
export default game;
