import { describe, expect, it } from 'vitest';
import type { Rect } from '../../core/contract';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults,
  freshObjects, press, tap,
} from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeWide } from '../../shell/placeBoard';
import { laFoireAuxNoisettes } from './index';
import { layoutOf, VIEW, WIDE } from './layout';
import {
  chooseComputerCard, chooseQuantileBot, createState, dealDeck, HAND_SIZE,
  isComplete, layDuoSeat0, lockDuoSeat0, LOT_NET_SUM, measureMatchup, parseProgress,
  parseSave, playDuoSeat1, playVsComputer, resolveDuel, resolveTurn, spendHint, sumOf,
  undoDuoSeat0, writeProgress, writeSave,
} from './rules';
import { en, fr, signed } from './texts';

describe('La foire aux noisettes rules', () => {
  it('resolves positive crates, soaked negative crates, ties and turn-12 discard strictly', () => {
    expect(resolveDuel(10, 11, 8)).toBe(0);
    expect(resolveDuel(10, 5, 12)).toBe(1);
    expect(resolveDuel(-4, 2, 9)).toBe(0);
    expect(resolveDuel(-4, 12, 3)).toBe(1);
    expect(resolveDuel(6, 7, 7)).toBe(-1);
    expect(resolveDuel(0, 12, 1)).toBe(-1);

    const deck = [3, -3, 10, 8, -4, 6, 5, 7, 4, -2, -1, 2];
    let st = createState('duo', 'facile', deck, 7);
    // Turn 0: tie on +3 -> rolls over.
    st = resolveTurn(st, 6, 6)!;
    expect(st.rollover).toEqual([3]);
    expect(st.score0).toBe(0);
    expect(st.score1).toBe(0);
    // Turn 1: -3 cancels +3 -> total 0 -> rolls over again.
    st = resolveTurn(st, 12, 1)!;
    expect(st.rollover).toEqual([3, -3]);
    // Turn 2: +10 + 0 = +10 -> Seat 0 wins with 10 vs 2.
    st = resolveTurn(st, 10, 2)!;
    expect(st.score0).toBe(10);
    expect(st.rollover).toEqual([]);

    // Play out to turn 12 with all 12 cards used cleanly and conservation of points.
    const deckTieLast = [2, 3, 4, 5, 6, 7, 8, 10, -4, -3, -2, -1];
    let end = createState('duo', 'facile', deckTieLast, 1);
    for (let t = 0; t < HAND_SIZE - 1; t++) {
      end = resolveTurn(end, t + 2, t + 1)!;
    }
    expect(end.turn).toBe(11);
    end = resolveTurn(end, 1, 12)!;
    expect(isComplete(end)).toBe(true);
    expect(end.rollover).toEqual([]);
    expect(end.score0 + end.score1).toBe(LOT_NET_SUM);

    // Exact turn-12 tie discards the final crate.
    let tieEnd = createState('duo', 'facile', deckTieLast, 1);
    for (let t = 0; t < HAND_SIZE; t++) {
      tieEnd = resolveTurn(tieEnd, t + 1, t + 1)!;
    }
    expect(isComplete(tieEnd)).toBe(true);
    expect(tieEnd.rollover).toEqual([]);
    expect(tieEnd.score0).toBe(0);
    expect(tieEnd.score1).toBe(0);
  });

  it('proves the computer commits its card before knowing the player choice', () => {
    const deck = [10, 8, -4, 6, 5, -3, 7, 4, -2, 3, -1, 2];
    const start = createState('ordinateur', 'difficile', deck, 999);
    expect(start.pendingAiCard).toBeGreaterThanOrEqual(1);
    expect(start.pendingAiCard).toBeLessThanOrEqual(HAND_SIZE);

    // Playing 12 different player cards from the same state yields the exact same revealed AI card.
    const revealed = new Set<number>();
    for (let playerCard = 1; playerCard <= HAND_SIZE; playerCard++) {
      const next = playVsComputer(start, playerCard)!;
      revealed.add(next.history[0].card1);
    }
    expect(revealed.size).toBe(1);
    expect(revealed.has(start.pendingAiCard)).toBe(true);

    // Same proof through the live GameInstance using a saved snapshot.
    const saved = writeSave(start);
    const l = layoutOf(VIEW, 1);
    const seen = new Set<number>();
    for (let i = 0; i < HAND_SIZE; i++) {
      const g = laFoireAuxNoisettes.create(createTestContext({
        seed: 123,
        meta: laFoireAuxNoisettes.meta,
        options: { vue: '2d', mode: 'ordinateur', niveau: 'difficile' },
        prepared: saved,
      }));
      const r = l.handCards[i];
      tap(g, r.x + r.width / 2, r.y + r.height / 2);
      tap(g, r.x + r.width / 2, r.y + r.height / 2);
      const after = parseSave(g.saves!.value)!;
      seen.add(after.history[0].card1);
      g.dispose();
    }
    expect(seen.size).toBe(1);
  });

  it('never leaks an unrevealed opponent card into RecordingRenderer3D', () => {
    const deck = [10, 8, -4, 6, 5, -3, 7, 4, -2, 3, -1, 2];
    const renderWithPending = (pendingAiCard: number) => {
      const start = createState('ordinateur', 'difficile', deck, 77, '', pendingAiCard);
      const g = laFoireAuxNoisettes.create(createTestContext({
        seed: 1,
        meta: laFoireAuxNoisettes.meta,
        options: { vue: '3d', mode: 'ordinateur', niveau: 'difficile' },
        prepared: writeSave(start),
      }));
      const r3 = createRecordingRenderer3D(VIEW);
      r3.record(g);
      const r = createRecordingRenderer(VIEW);
      g.render(r);
      g.dispose();
      return { shapes: r3.shapes(), calls: r.calls, texts: r.texts() };
    };

    const a = renderWithPending(11);
    const b = renderWithPending(2);
    // Opponent pedestal draws only the navy card-back print (satin mesh facing up at x > 0.5).
    const isBackNavy = (c: readonly number[]) =>
      Math.abs(c[0] - 0x23 / 255) < 0.01
      && Math.abs(c[1] - 0x38 / 255) < 0.01
      && Math.abs(c[2] - 0x4a / 255) < 0.01;
    const backOnOpponentPedestal = a.shapes.filter((s) =>
      s.shape === 'mesh' && s.material === 'satin' && s.position[0] > 0.5
      && Math.abs(s.position[2]) < 0.8 && s.up[1] > 0 && isBackNavy(s.color));
    expect(backOnOpponentPedestal.length).toBeGreaterThan(0);
    // Changing the hidden committed card must not alter a single 3D shape or 2D draw call.
    expect(a.shapes).toEqual(b.shapes);
    expect(a.calls).toEqual(b.calls);
    expect(a.texts.filter((t) => t === '11').length).toBe(2); // once in ledger, once in player's own hand
  });

  it('checks the 400-round duplicate-seed AI strength ladder and zero seat bias', () => {
    const hard = (c: number, r: readonly number[], m: readonly number[], o: readonly number[], rng: () => number) =>
      chooseComputerCard('difficile', c, r, m, o, rng);
    const med = (c: number, r: readonly number[], m: readonly number[], o: readonly number[], rng: () => number) =>
      chooseComputerCard('moyen', c, r, m, o, rng);
    const easy = (c: number, r: readonly number[], m: readonly number[], o: readonly number[], rng: () => number) =>
      chooseComputerCard('facile', c, r, m, o, rng);
    const low = (_c: number, _r: readonly number[], m: readonly number[]) => m[0];
    const human = (c: number, r: readonly number[], m: readonly number[], _o: readonly number[], rng: () => number) =>
      chooseQuantileBot(c, r, m, rng);

    const hm = measureMatchup(hard, med, 200, 101);
    expect(hm.aWinRate).toBeGreaterThan(0.55);
    const me = measureMatchup(med, easy, 200, 202);
    expect(me.aWinRate).toBeGreaterThan(0.6);
    const he = measureMatchup(human, easy, 200, 303);
    expect(he.aWinRate).toBeGreaterThan(0.55);
    const lh = measureMatchup(low, med, 200, 404);
    expect(lh.aWinRate).toBeLessThan(0.2);

    const sym = measureMatchup(med, med, 200, 505);
    expect(Math.abs(sym.seat0WinRate - 0.5)).toBeLessThan(0.06);
  });

  it('round-trips saves strictly, replays history and blocks prototype keys', () => {
    let rng = 55;
    const deck = dealDeck(() => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 0x100000000;
    });
    let st = createState('ordinateur', 'moyen', deck, 987654);
    st = spendHint(st)!;
    st = playVsComputer(st, 7)!;
    st = playVsComputer(st, 12)!;
    const saved = writeSave(st);
    expect(saved.length).toBeLessThan(400);
    expect(parseSave(saved)).toEqual(st);
    expect(sumOf([st.score0, st.score1, ...st.rollover])).toBe(sumOf(st.deck.slice(0, st.turn)));

    expect(parseSave('')).toBeNull();
    expect(parseSave(saved.slice(0, -1))).toBeNull();
    expect(parseSave(saved.replace('moyen', '__proto__'))).toBeNull();
    expect(parseSave(saved.replace('moyen', 'constructor'))).toBeNull();
    expect(parseSave(saved.replace('ordinateur', 'invalid'))).toBeNull();

    // Hint save preserves hintTurn on the current turn and rejects forged flags.
    let hinted = createState('ordinateur', 'moyen', deck, 987654);
    hinted = spendHint(hinted)!;
    expect(parseSave(writeSave(hinted))).toEqual(hinted);
    expect(parseSave(saved.replace('|-1|0.', '|0|0.'))).toBeNull();
    expect(parseSave(saved.replace('|-1|0.', '|-1|1.'))).toBeNull();
    expect(parseSave(saved.replace('|-1|0.', '|-1|2.'))).toBeNull();
    expect(parseSave(saved.replace('|-1|0.', '|-1|3.'))).toBeNull();
    expect(parseSave(saved.replace('|-1|0.', '|-1|5.'))).toBeNull();
    const pendingSolo = { ...st, hintTurn: -1, revealPending: true };
    expect(parseSave(writeSave(pendingSolo))).toEqual(pendingSolo);
    const turn0Save = writeSave(createState('ordinateur', 'moyen', deck, 987654));
    expect(parseSave(turn0Save.replace('|-1|0.', '|-1|4.'))).toBeNull();

    // Duo save preserves seat0Card and permits undo only until Seat 1 opens their hand.
    let duo = createState('duo', 'facile', deck, 42);
    duo = layDuoSeat0(duo, 8)!;
    expect(parseSave(writeSave(duo))).toEqual(duo);
    expect(undoDuoSeat0(duo)!.seat0Card).toBe(0);
    const lockedDuo = lockDuoSeat0(duo)!;
    expect(parseSave(writeSave(lockedDuo))).toEqual(lockedDuo);
    expect(undoDuoSeat0(lockedDuo)).toBeNull();
    const revealed = playDuoSeat1(lockedDuo, 5)!;
    expect(revealed.turn).toBe(1);
    expect(revealed.seat0Card).toBe(0);
    expect(revealed.seat0Locked).toBe(false);
    expect(revealed.returnToSeat0).toBe(true);
    expect(revealed.revealPending).toBe(false);
    expect(parseSave(writeSave(revealed))).toEqual(revealed);
    const pendingDuo = { ...revealed, revealPending: true };
    const pendingDuoSave = writeSave(pendingDuo);
    expect(parseSave(pendingDuoSave)).toEqual(pendingDuo);
    expect(parseSave(pendingDuoSave.replace('|-1|6.', '|-1|4.'))).toBeNull();

    expect(parseProgress(writeProgress({
      facile: { wins: 3, best: 62 },
      moyen: { wins: 2, best: 57 },
      difficile: { wins: 1, best: 54 },
      dailyStars: 2,
    }))).toEqual({
      facile: { wins: 3, best: 62 },
      moyen: { wins: 2, best: 57 },
      difficile: { wins: 1, best: 54 },
      dailyStars: 2,
    });
    expect(parseProgress('v1:f=1/999,m=0/0,d=0/0,j=0').facile.wins).toBe(0);
  });

  it('publishes outcome only after the final reveal and resumes completed saves', () => {
    const l = layoutOf(VIEW, 1);
    for (const vue of ['2d', '3d'] as const) {
      const g = laFoireAuxNoisettes.create(createTestContext({
        seed: 11,
        meta: laFoireAuxNoisettes.meta,
        options: { vue, mode: 'ordinateur', niveau: 'facile' },
      }));
      for (let i = 0; i < HAND_SIZE; i++) {
        const r = l.handCards[i];
        tap(g, r.x + r.width / 2, r.y + r.height / 2);
        tap(g, r.x + r.width / 2, r.y + r.height / 2);
        if (i < HAND_SIZE - 1) advance(g, 1.2);
      }

      expect(g.outcome.value).toBeNull();
      const pendingEnd = g.saves!.value;
      expect(isComplete(parseSave(pendingEnd)!)).toBe(true);

      const rStart = createRecordingRenderer(VIEW);
      if (vue === '3d') {
        const r3Start = createRecordingRenderer3D(VIEW);
        r3Start.record(g);
        const oppFace = r3Start.shapes().filter((s) =>
          s.shape === 'mesh' && s.material === 'satin' && s.position[0] > 0.5 && Math.abs(s.position[2]) < 0.8);
        expect(oppFace.length).toBeGreaterThan(0);
        expect(oppFace.every((s) => s.up[1] < 0)).toBe(true);
        expect(g.status.value).toBe(fr.revealing);
      }
      g.render(rStart);
      expect(rStart.texts()).not.toContain(fr.summaryTitle);

      advance(g, 0.2);
      expect(g.outcome.value).toBeNull();
      expect(g.saves!.value).toBe(pendingEnd);
      const rMid = createRecordingRenderer(VIEW);
      g.render(rMid);
      expect(rMid.texts()).not.toContain(fr.summaryTitle);

      advance(g, 1.0);
      expect(g.outcome.value).not.toBeNull();
      expect(g.saves!.value).toBe('');
      expect(g.outcome.value!.score).toBe(g.score.value);
      expect(g.outcome.value!.score!).toBeGreaterThanOrEqual(0);
      const rEnd = createRecordingRenderer(VIEW);
      g.render(rEnd);
      expect(rEnd.texts()).toContain(fr.summaryTitle);

      expect(parseSave(pendingEnd)!.revealPending).toBe(true);
      const resumed = laFoireAuxNoisettes.create(createTestContext({
        seed: 11,
        meta: laFoireAuxNoisettes.meta,
        options: { vue, mode: 'ordinateur', niveau: 'facile' },
        prepared: pendingEnd,
      }));
      expect(resumed.outcome.value).toBeNull();
      expect(resumed.saves!.value).toBe(pendingEnd);
      const rResumedStart = createRecordingRenderer(VIEW);
      if (vue === '3d') {
        const r3Resumed = createRecordingRenderer3D(VIEW);
        r3Resumed.record(resumed);
        const oppFace = r3Resumed.shapes().filter((s) =>
          s.shape === 'mesh' && s.material === 'satin' && s.position[0] > 0.5 && Math.abs(s.position[2]) < 0.8);
        expect(oppFace.length).toBeGreaterThan(0);
        expect(oppFace.every((s) => s.up[1] < 0)).toBe(true);
        expect(resumed.status.value).toBe(fr.revealing);
      }
      resumed.render(rResumedStart);
      expect(rResumedStart.texts()).not.toContain(fr.summaryTitle);

      advance(resumed, 0.2);
      expect(resumed.outcome.value).toBeNull();
      expect(resumed.saves!.value).toBe(pendingEnd);
      const rResumedMid = createRecordingRenderer(VIEW);
      resumed.render(rResumedMid);
      expect(rResumedMid.texts()).not.toContain(fr.summaryTitle);

      advance(resumed, 1.0);
      expect(resumed.outcome.value).toEqual(g.outcome.value);
      expect(resumed.saves!.value).toBe('');
      const rResumed = createRecordingRenderer(VIEW);
      resumed.render(rResumed);
      expect(rResumed.texts()).toContain(fr.summaryTitle);
      resumed.dispose();

      const finishedSave = writeSave({ ...parseSave(pendingEnd)!, revealPending: false });
      const resumedDone = laFoireAuxNoisettes.create(createTestContext({
        seed: 11,
        meta: laFoireAuxNoisettes.meta,
        options: { vue, mode: 'ordinateur', niveau: 'facile' },
        prepared: finishedSave,
      }));
      expect(resumedDone.outcome.value).toEqual(g.outcome.value);
      expect(resumedDone.saves!.value).toBe('');
      const rDone = createRecordingRenderer(VIEW);
      resumedDone.render(rDone);
      expect(rDone.texts()).toContain(fr.summaryTitle);
      resumedDone.dispose();
      g.dispose();
    }
  });

  it('passes tutorial check, French language rules and keyboard navigation', () => {
    expect(checkTutorial(laFoireAuxNoisettes)).toEqual([]);
    expect(frenchFaults(fr)).toEqual([]);

    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 5,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' },
    }));
    press(g, 'right');
    press(g, 'primary');
    press(g, 'primary');
    expect(g.saves!.value.length).toBeGreaterThan(0);
  });

  it('uses a number-free selection message in two-player mode', () => {
    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'duo' },
    }));
    const l = layoutOf(VIEW, 1);
    const c8 = l.handCards[7];
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    expect(g.status.value).toBe(fr.selectedDuo);
    expect(g.status.value).not.toContain('8');
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    tap(g, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);
    const c5 = l.handCards[4];
    tap(g, c5.x + c5.width / 2, c5.y + c5.height / 2);
    expect(g.status.value).toBe(fr.selectedDuo);
    expect(g.status.value).not.toContain('5');
    g.dispose();
  });

  it('locks P1’s sealed choice once P2 opens their hand, including after resume', () => {
    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 2,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'duo' },
    }));
    const l = layoutOf(VIEW, 1);
    const c8 = l.handCards[7];
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    // Allowed before P2 opens their hand.
    tap(g, l.buttons.undo.x + l.buttons.undo.width / 2, l.buttons.undo.y + l.buttons.undo.height / 2);
    expect(parseSave(g.saves!.value)!.seat0Card).toBe(0);

    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    tap(g, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);
    expect(parseSave(g.saves!.value)!.seat0Locked).toBe(true);

    press(g, 'secondary');
    tap(g, l.buttons.undo.x + l.buttons.undo.width / 2, l.buttons.undo.y + l.buttons.undo.height / 2);
    expect(parseSave(g.saves!.value)!.seat0Card).toBe(8);
    expect(g.status.value).toBe(fr.cannotUndo);
    const saved = g.saves!.value;
    g.dispose();

    const resumed = laFoireAuxNoisettes.create(createTestContext({
      seed: 2,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'duo' },
      prepared: saved,
    }));
    press(resumed, 'secondary');
    tap(resumed, l.buttons.undo.x + l.buttons.undo.width / 2, l.buttons.undo.y + l.buttons.undo.height / 2);
    expect(parseSave(resumed.saves!.value)!.seat0Card).toBe(8);
    expect(parseSave(resumed.saves!.value)!.seat0Locked).toBe(true);
    tap(resumed, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);
    press(resumed, 'secondary');
    expect(parseSave(resumed.saves!.value)!.seat0Card).toBe(8);
    expect(resumed.status.value).toBe(fr.cannotUndo);
    resumed.dispose();
  });

  it('hides P1’s next hand until P1 confirms the return handoff', () => {
    const l = layoutOf(VIEW, 1);
    const handTexts = (r: ReturnType<typeof createRecordingRenderer>) =>
      r.calls.flatMap((c) => (
        c.method === 'text'
        && c.args[2] >= l.handCards[0].y
        && c.args[2] <= l.handCards[11].y + l.handCards[11].height
          ? [c.args[0]]
          : []
      ));

    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 3,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'duo' },
    }));
    const c8 = l.handCards[7];
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    tap(g, c8.x + c8.width / 2, c8.y + c8.height / 2);
    tap(g, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);
    const c5 = l.handCards[4];
    tap(g, c5.x + c5.width / 2, c5.y + c5.height / 2);
    tap(g, c5.x + c5.width / 2, c5.y + c5.height / 2);

    const rReveal = createRecordingRenderer(VIEW);
    g.render(rReveal);
    expect(handTexts(rReveal)).not.toContain('12');

    const midFlipSave = g.saves!.value;
    const last = parseSave(midFlipSave)!.history[0];
    const expectedResult = last.winner === -1
      ? fr.duoTie(last.card0, last.card1)
      : last.winner === 0
        ? fr.duoWin0(last.card0, last.card1, signed(last.crateSum))
        : fr.duoWin1(last.card0, last.card1, signed(last.crateSum));

    expect(parseSave(midFlipSave)!.revealPending).toBe(true);
    advance(g, 1.2);
    const afterFlipSave = g.saves!.value;
    expect(parseSave(afterFlipSave)!.revealPending).toBe(false);
    expect(g.status.value).toBe(`${expectedResult} ${fr.passReturnTitle}`);
    const rCurtain = createRecordingRenderer(VIEW);
    g.render(rCurtain);
    expect(handTexts(rCurtain)).not.toContain('12');
    expect(rCurtain.texts()).toContain(expectedResult);
    const c12 = l.handCards[11];
    tap(g, c12.x + c12.width / 2, c12.y + c12.height / 2);
    expect(g.status.value).toBe(`${expectedResult} ${fr.passReturnTitle}`);
    g.dispose();

    const resumed = laFoireAuxNoisettes.create(createTestContext({
      seed: 3,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'duo' },
      prepared: midFlipSave,
    }));
    expect(resumed.status.value).toBe(expectedResult);
    const rResumedReveal = createRecordingRenderer(VIEW);
    resumed.render(rResumedReveal);
    expect(handTexts(rResumedReveal)).not.toContain('12');
    expect(rResumedReveal.texts()).not.toContain(fr.passReturnTitle);
    tap(resumed, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);
    expect(resumed.status.value).toBe(expectedResult);

    advance(resumed, 1.2);
    expect(parseSave(resumed.saves!.value)!.revealPending).toBe(false);
    expect(resumed.status.value).toBe(`${expectedResult} ${fr.passReturnTitle}`);
    const rResumedCurtain = createRecordingRenderer(VIEW);
    resumed.render(rResumedCurtain);
    expect(rResumedCurtain.texts()).toContain(expectedResult);
    tap(resumed, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);
    expect(resumed.status.value).toBe(fr.startDuo0);
    const rHand = createRecordingRenderer(VIEW);
    resumed.render(rHand);
    expect(handTexts(rHand)).toContain('12');
    resumed.dispose();

    const resumedAfter = laFoireAuxNoisettes.create(createTestContext({
      seed: 3,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'duo' },
      prepared: afterFlipSave,
    }));
    expect(resumedAfter.status.value).toBe(`${expectedResult} ${fr.passReturnTitle}`);
    resumedAfter.dispose();
  });

  it('delays status and ledger disclosures in 3D until the flip shows the faces', () => {
    const deck = [10, 8, -4, 6, 5, -3, 7, 4, -2, 3, -1, 2];
    const start = createState('ordinateur', 'difficile', deck, 77, '', 11);
    const l = layoutOf(VIEW, 1);
    const hasSpentLine = (r: ReturnType<typeof createRecordingRenderer>, rect: Rect) =>
      r.calls.some((c) =>
        c.method === 'line'
        && c.args[0] === rect.x + 4
        && c.args[1] === rect.y + rect.height - 4
        && c.args[2] === rect.x + rect.width - 4
        && c.args[3] === rect.y + 4);

    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'ordinateur', niveau: 'difficile' },
      prepared: writeSave(start),
    }));
    const c7 = l.handCards[6];
    tap(g, c7.x + c7.width / 2, c7.y + c7.height / 2);
    tap(g, c7.x + c7.width / 2, c7.y + c7.height / 2);

    const r3 = createRecordingRenderer3D(VIEW);
    r3.record(g);
    const r0 = createRecordingRenderer(VIEW);
    g.render(r0);
    expect(g.status.value).toBe(fr.revealing);
    expect(r0.texts()).not.toContain('7/11');
    expect(hasSpentLine(r0, l.oppPips[10])).toBe(false);

    advance(g, 0.1);
    const r1 = createRecordingRenderer(VIEW);
    g.render(r1);
    expect(g.status.value).toBe(fr.revealing);
    expect(r1.texts()).not.toContain('7/11');
    expect(hasSpentLine(r1, l.oppPips[10])).toBe(false);

    advance(g, 0.1);
    const r2 = createRecordingRenderer(VIEW);
    g.render(r2);
    expect(g.status.value).toContain('7');
    expect(g.status.value).toContain('11');
    expect(r2.texts()).toContain('7/11');
    expect(hasSpentLine(r2, l.oppPips[10])).toBe(true);
    g.dispose();
  });

  it('keeps P1’s spent-card ledger in 3D duo until the flip and replays it on resume', () => {
    const deck = [10, 8, -4, 6, 5, -3, 7, 4, -2, 3, -1, 2];
    const start = createState('duo', 'facile', deck, 1);
    const l = layoutOf(VIEW, 1);
    const hasSpentLine = (r: ReturnType<typeof createRecordingRenderer>, rect: Rect) =>
      r.calls.some((c) =>
        c.method === 'line'
        && c.args[0] === rect.x + 4
        && c.args[1] === rect.y + rect.height - 4
        && c.args[2] === rect.x + rect.width - 4
        && c.args[3] === rect.y + 4);
    const playCard = (g: ReturnType<typeof laFoireAuxNoisettes.create>, card: number) => {
      const r = l.handCards[card - 1];
      tap(g, r.x + r.width / 2, r.y + r.height / 2);
      tap(g, r.x + r.width / 2, r.y + r.height / 2);
    };
    const tapPass = (g: ReturnType<typeof laFoireAuxNoisettes.create>) =>
      tap(g, l.passButton.x + l.passButton.width / 2, l.passButton.y + l.passButton.height / 2);

    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'duo' },
      prepared: writeSave(start),
    }));
    // Complete turn 0: P1 spends 10, P2 spends 3.
    playCard(g, 10);
    tapPass(g);
    playCard(g, 3);
    advance(g, 1.2);
    tapPass(g);

    // Turn 1: P1 spends 9, P2 spends 4.
    playCard(g, 9);
    tapPass(g);
    playCard(g, 4);
    const midFlipSave = g.saves!.value;
    expect(parseSave(midFlipSave)!.revealPending).toBe(true);

    const r3 = createRecordingRenderer3D(VIEW);
    r3.record(g);
    const r0 = createRecordingRenderer(VIEW);
    g.render(r0);
    expect(g.status.value).toBe(fr.revealing);
    expect(hasSpentLine(r0, l.oppPips[9])).toBe(true);
    expect(hasSpentLine(r0, l.oppPips[2])).toBe(false);
    expect(hasSpentLine(r0, l.oppPips[8])).toBe(false);
    expect(hasSpentLine(r0, l.oppPips[3])).toBe(false);

    advance(g, 0.1);
    const r1 = createRecordingRenderer(VIEW);
    g.render(r1);
    expect(g.status.value).toBe(fr.revealing);
    expect(hasSpentLine(r1, l.oppPips[9])).toBe(true);
    expect(hasSpentLine(r1, l.oppPips[2])).toBe(false);

    advance(g, 0.1);
    const r2 = createRecordingRenderer(VIEW);
    g.render(r2);
    expect(g.status.value).toBe(fr.duoWin0(9, 4, '+8'));
    expect(hasSpentLine(r2, l.oppPips[2])).toBe(true);
    expect(hasSpentLine(r2, l.oppPips[3])).toBe(true);
    expect(hasSpentLine(r2, l.oppPips[9])).toBe(false);
    g.dispose();

    const resumed = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'duo' },
      prepared: midFlipSave,
    }));
    expect(resumed.status.value).toBe(fr.revealing);
    const r3Res = createRecordingRenderer3D(VIEW);
    r3Res.record(resumed);
    const rRes0 = createRecordingRenderer(VIEW);
    resumed.render(rRes0);
    expect(rRes0.texts()).not.toContain(fr.passReturnTitle);
    expect(hasSpentLine(rRes0, l.oppPips[9])).toBe(true);
    expect(hasSpentLine(rRes0, l.oppPips[2])).toBe(false);

    advance(resumed, 0.2);
    expect(resumed.status.value).toBe(fr.duoWin0(9, 4, '+8'));
    const rRes1 = createRecordingRenderer(VIEW);
    resumed.render(rRes1);
    expect(rRes1.texts()).not.toContain(fr.passReturnTitle);

    advance(resumed, 1.0);
    expect(parseSave(resumed.saves!.value)!.revealPending).toBe(false);
    expect(resumed.status.value).toBe(`${fr.duoWin0(9, 4, '+8')} ${fr.passReturnTitle}`);
    const rRes2 = createRecordingRenderer(VIEW);
    resumed.render(rRes2);
    expect(rRes2.texts()).toContain(fr.passReturnTitle);
    resumed.dispose();
  });

  it('keeps scores, rollover stack and prior ledger bits unchanged before the 3D flip', () => {
    const l = layoutOf(VIEW, 1);
    const hasSpentLine = (r: ReturnType<typeof createRecordingRenderer>, rect: Rect) =>
      r.calls.some((c) =>
        c.method === 'line'
        && c.args[0] === rect.x + 4
        && c.args[1] === rect.y + rect.height - 4
        && c.args[2] === rect.x + rect.width - 4
        && c.args[3] === rect.y + 4);
    const rolloverBlocks = (r3: ReturnType<typeof createRecordingRenderer3D>) =>
      r3.shapes().filter((s) => (s.shape === 'box' || s.shape === 'roundedBox') && s.material === 'brass' && s.size[1] > 0.03);

    // Winning a rollover stack: pre-flip keeps scores at 0 and keeps the +3 rollover stack.
    const deckRoll = [3, 8, -4, 6, 5, -3, 7, 4, -2, 10, -1, 2];
    const startTie = createState('ordinateur', 'difficile', deckRoll, 1, '', 6);
    const gRoll = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'ordinateur', niveau: 'difficile' },
      prepared: writeSave(startTie),
    }));
    tap(gRoll, l.handCards[5].x + l.handCards[5].width / 2, l.handCards[5].y + l.handCards[5].height / 2);
    tap(gRoll, l.handCards[5].x + l.handCards[5].width / 2, l.handCards[5].y + l.handCards[5].height / 2);
    const r3Tie0 = createRecordingRenderer3D(VIEW);
    r3Tie0.record(gRoll);
    const rTie0 = createRecordingRenderer(VIEW);
    gRoll.render(rTie0);
    expect(rolloverBlocks(r3Tie0).length).toBe(0);
    expect(rTie0.texts()).not.toContain(fr.rollLabel);
    expect(rTie0.texts()).toContain(fr.histLabel);

    advance(gRoll, 0.2);
    const r3Tie1 = createRecordingRenderer3D(VIEW);
    r3Tie1.record(gRoll);
    const rTie1 = createRecordingRenderer(VIEW);
    gRoll.render(rTie1);
    expect(rolloverBlocks(r3Tie1).length).toBe(1);
    expect(rTie1.texts()).toContain(fr.rollLabel);
    expect(rTie1.texts()).toContain('+3');

    advance(gRoll, 1.0);
    const wonState = createState('ordinateur', 'difficile', deckRoll, 1, '', 5);
    const afterTie = { ...parseSave(gRoll.saves!.value)!, pendingAiCard: 5 };
    gRoll.dispose();

    const gWin = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'ordinateur', niveau: 'difficile' },
      prepared: writeSave(afterTie),
    }));
    tap(gWin, l.handCards[8].x + l.handCards[8].width / 2, l.handCards[8].y + l.handCards[8].height / 2);
    tap(gWin, l.handCards[8].x + l.handCards[8].width / 2, l.handCards[8].y + l.handCards[8].height / 2);
    const r3Win0 = createRecordingRenderer3D(VIEW);
    r3Win0.record(gWin);
    const rWin0 = createRecordingRenderer(VIEW);
    gWin.render(rWin0);
    expect(gWin.score.value).toBe(50);
    expect(rWin0.texts()).toContain(fr.rollLabel);
    expect(rolloverBlocks(r3Win0).length).toBe(1);

    advance(gWin, 0.2);
    const r3Win1 = createRecordingRenderer3D(VIEW);
    r3Win1.record(gWin);
    const rWin1 = createRecordingRenderer(VIEW);
    gWin.render(rWin1);
    expect(gWin.score.value).toBe(61);
    expect(rWin1.texts()).toContain('+11');
    expect(rolloverBlocks(r3Win1).length).toBe(0);
    expect(wonState.pendingAiCard).toBe(5);
    gWin.dispose();

    // Playing a card the opponent already spent earlier must not reopen that pip before the flip.
    const deckCross = [10, 8, -4, 6, 5, -3, 7, 4, -2, 3, -1, 2];
    const t0 = createState('ordinateur', 'difficile', deckCross, 1, '', 7);
    const afterT0 = { ...playVsComputer(t0, 11)!, pendingAiCard: 11 };
    const gCross = laFoireAuxNoisettes.create(createTestContext({
      seed: 1,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'ordinateur', niveau: 'difficile' },
      prepared: writeSave(afterT0),
    }));
    tap(gCross, l.handCards[6].x + l.handCards[6].width / 2, l.handCards[6].y + l.handCards[6].height / 2);
    tap(gCross, l.handCards[6].x + l.handCards[6].width / 2, l.handCards[6].y + l.handCards[6].height / 2);
    const rCross0 = createRecordingRenderer(VIEW);
    gCross.render(rCross0);
    expect(hasSpentLine(rCross0, l.oppPips[6])).toBe(true);
    expect(hasSpentLine(rCross0, l.oppPips[10])).toBe(false);
    advance(gCross, 0.2);
    const rCross1 = createRecordingRenderer(VIEW);
    gCross.render(rCross1);
    expect(hasSpentLine(rCross1, l.oppPips[6])).toBe(true);
    expect(hasSpentLine(rCross1, l.oppPips[10])).toBe(true);
    gCross.dispose();
  });

  it('blocks solo card and hint input until the next crate is visible', () => {
    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 9,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' },
    }));
    const l = layoutOf(VIEW, 1);
    const c1 = l.handCards[0];
    const c2 = l.handCards[1];
    tap(g, c1.x + c1.width / 2, c1.y + c1.height / 2);
    tap(g, c1.x + c1.width / 2, c1.y + c1.height / 2);
    expect(parseSave(g.saves!.value)!.turn).toBe(1);

    tap(g, c2.x + c2.width / 2, c2.y + c2.height / 2);
    tap(g, c2.x + c2.width / 2, c2.y + c2.height / 2);
    tap(g, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    press(g, 'right');
    press(g, 'primary');
    press(g, 'primary');
    press(g, 'down');
    press(g, 'down');
    press(g, 'right');
    press(g, 'primary');
    expect(parseSave(g.saves!.value)!.turn).toBe(1);
    expect(parseSave(g.saves!.value)!.hintsUsed).toBe(0);
    expect(g.hint!.value).toBe('');

    advance(g, 1.2);
    tap(g, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    expect(parseSave(g.saves!.value)!.hintsUsed).toBe(1);
    expect(g.hint!.value.length).toBeGreaterThan(0);
    tap(g, c2.x + c2.width / 2, c2.y + c2.height / 2);
    tap(g, c2.x + c2.width / 2, c2.y + c2.height / 2);
    expect(parseSave(g.saves!.value)!.turn).toBe(2);
    g.dispose();
  });

  it('saves the hint turn and restores advice on resume without spending another hint', () => {
    const l = layoutOf(VIEW, 1);
    const g = laFoireAuxNoisettes.create(createTestContext({
      seed: 4,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' },
    }));
    tap(g, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    const tip = g.hint!.value;
    expect(tip.length).toBeGreaterThan(0);
    const saved1 = g.saves!.value;
    expect(parseSave(saved1)!.hintsUsed).toBe(1);
    expect(parseSave(saved1)!.hintTurn).toBe(0);
    g.dispose();

    const g2 = laFoireAuxNoisettes.create(createTestContext({
      seed: 4,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' },
      prepared: saved1,
    }));
    expect(g2.hint!.value).toBe(tip);
    tap(g2, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    expect(g2.status.value).toBe(tip);
    expect(parseSave(g2.saves!.value)!.hintsUsed).toBe(1);

    // Exhaust remaining two hints, resume on the same turn, and reopen the 3rd hint at no extra cost.
    tap(g2, l.handCards[0].x + l.handCards[0].width / 2, l.handCards[0].y + l.handCards[0].height / 2);
    tap(g2, l.handCards[0].x + l.handCards[0].width / 2, l.handCards[0].y + l.handCards[0].height / 2);
    advance(g2, 1.2);
    tap(g2, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    tap(g2, l.handCards[1].x + l.handCards[1].width / 2, l.handCards[1].y + l.handCards[1].height / 2);
    tap(g2, l.handCards[1].x + l.handCards[1].width / 2, l.handCards[1].y + l.handCards[1].height / 2);
    advance(g2, 1.2);
    tap(g2, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    const tip3 = g2.hint!.value;
    const saved3 = g2.saves!.value;
    expect(parseSave(saved3)!.hintsUsed).toBe(3);
    expect(parseSave(saved3)!.hintTurn).toBe(2);
    g2.dispose();

    const g3 = laFoireAuxNoisettes.create(createTestContext({
      seed: 4,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' },
      prepared: saved3,
    }));
    expect(g3.hint!.value).toBe(tip3);
    tap(g3, l.buttons.hint.x + l.buttons.hint.width / 2, l.buttons.hint.y + l.buttons.hint.height / 2);
    expect(g3.status.value).toBe(tip3);
    expect(g3.status.value).not.toBe(fr.noHint);
    g3.dispose();
  });

  it('states how to win and draw after 12 turns in both languages', () => {
    const frRule = fr.rules.find((entry) => typeof entry === 'string' && entry.includes('12 tours'));
    const enRule = en.rules.find((entry) => typeof entry === 'string' && entry.includes('12 turns'));
    expect(frRule).toBeDefined();
    expect(frRule).toContain('total le plus élevé');
    expect(frRule).toContain('match nul');
    expect(enRule).toBeDefined();
    expect(enRule).toContain('higher total wins');
    expect(enRule).toContain('draw');
  });
});

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

describe('La foire aux noisettes layout and rendering checks', () => {
  it('keeps all 12 cards >= 44 CSS px at 360 x 640 with zero overlap', () => {
    const px = 336 / 360;
    const l = layoutOf({ ...VIEW, wide: false, over: { left: 0, right: 0 } }, px);
    for (let i = 0; i < l.handCards.length; i++) {
      const c = l.handCards[i];
      expect(c.width * px).toBeGreaterThanOrEqual(44);
      expect(c.height * px).toBeGreaterThanOrEqual(44);
      for (let j = i + 1; j < l.handCards.length; j++) {
        expect(overlaps(c, l.handCards[j])).toBe(false);
      }
    }
    expect(l.buttons.undo.height * px).toBeGreaterThanOrEqual(44);
    expect(l.buttons.confirm.height * px).toBeGreaterThanOrEqual(44);
    expect(l.buttons.hint.height * px).toBeGreaterThanOrEqual(44);
  });

  it('draws readable text (>= 12 CSS px), zero per-frame allocations and stays within 3D budgets', () => {
    const screens = [
      { shape: { ...VIEW, wide: false, over: { left: 0, right: 0 } }, pixels: 336 / 360 },
      placeWide({ width: 716, height: 336 }, WIDE.height, null, true),
      placeWide({ width: 544, height: 296 }, WIDE.height, null, true),
      placeWide({ width: 1256, height: 776 }, WIDE.height, null, true),
    ].map((item) => ('scale' in item ? { shape: item.shape, pixels: item.scale } : item));

    for (const vue of ['2d', '3d'] as const) {
      const g = laFoireAuxNoisettes.create(createTestContext({
        seed: 3,
        meta: laFoireAuxNoisettes.meta,
        options: { vue, mode: 'ordinateur', niveau: 'facile' },
      }));
      advance(g, 0.2);
      for (const { shape, pixels } of screens) {
        g.fit!(shape);
        const r = Object.assign(createRecordingRenderer(shape), { pixels });
        g.render(r);
        for (const call of r.calls) {
          if (call.method !== 'text') continue;
          const size = call.args[3] as number;
          expect(size * pixels, `${vue} ${shape.width}x${shape.height} "${call.args[0]}"`).toBeGreaterThanOrEqual(11.99);
        }
      }
    }

    const g2d = laFoireAuxNoisettes.create(createTestContext({
      seed: 3,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '2d', mode: 'ordinateur', niveau: 'facile' },
    }));
    const r = createRecordingRenderer(VIEW);
    expect(freshObjects(r, (renderer) => g2d.render(renderer))).toEqual([]);

    const g3d = laFoireAuxNoisettes.create(createTestContext({
      seed: 3,
      meta: laFoireAuxNoisettes.meta,
      options: { vue: '3d', mode: 'ordinateur', niveau: 'difficile' },
    }));
    const r3 = createRecordingRenderer3D({ ...VIEW, level: 'plain' });
    r3.record(g3d);
    expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
    expect(r3.stats().triangles).toBeLessThanOrEqual(52_000);
  });
});
