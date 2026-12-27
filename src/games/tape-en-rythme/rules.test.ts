import { describe, expect, it } from 'vitest';
import type { Color, Renderer, Theme } from '../../gl/types';
import { buildChart, buildDailyChart, LEVELS, MAIN_TRACKS } from './charts';
import { makeLayout } from './layout';
import {
  CALIBRATION_TAPS,
  CALIBRATION_WINDOW_SEC,
  calibratorOffsetMs,
  cancelHold,
  clearHold,
  createCalibrator,
  createPlayState,
  decodeProgress,
  decodeSave,
  encodeProgress,
  encodeSave,
  type JudgeEvent,
  regripHold,
  releaseLane,
  resumePlayState,
  runMasherBot,
  runTimedBot,
  slotIndex,
  startCalibrator,
  stepCalibrator,
  stepPlay,
  strike,
  tapCalibrator,
} from './rules';
import { en, fr } from './texts';
import { drawView2D, PALETTE } from './view2d';

describe('tape-en-rythme chart verifier', () => {
  for (const track of MAIN_TRACKS) {
    for (const level of LEVELS) {
      it(`${track}/${level}: rational grid, >=190 ms same-hand gap, >=95 s, bot separation`, () => {
        const chart = buildChart(track, level);
        expect(chart.durationSec).toBeGreaterThanOrEqual(95);
        expect(chart.durationSec).toBeLessThanOrEqual(135);
        expect(chart.cues.length).toBeGreaterThan(40);

        // Subdivision check + ergonomic >= 190 ms same-hand inter-onset gap.
        const lastHandSec: [number, number] = [-10, -10];
        const secPerBeat = 60 / chart.tempo;
        for (const cue of chart.cues) {
          expect(Math.abs(cue.beat * 12 - Math.round(cue.beat * 12))).toBeLessThan(1e-6);
          const t = cue.beat * secPerBeat;
          if (cue.lane === 0 || cue.lane === 2) {
            expect((t - lastHandSec[0]) * 1000).toBeGreaterThanOrEqual(190);
            lastHandSec[0] = t;
          }
          if (cue.lane === 1 || cue.lane === 2) {
            expect((t - lastHandSec[1]) * 1000).toBeGreaterThanOrEqual(190);
            lastHandSec[1] = t;
          }
        }

        // Exact clock bot hits 100% (3 stars).
        const exact = runTimedBot(track, level);
        expect(exact.accuracy).toBe(1);
        expect(exact.stars).toBe(3);

        // Human +-65 ms jitter bot clears >= 78% (2 stars).
        const jitter = runTimedBot(track, level, { jitterPatternMs: [-65, 65, -40, 40] });
        expect(jitter.accuracy).toBeGreaterThanOrEqual(0.78);
        expect(jitter.stars).toBeGreaterThanOrEqual(2);

        // Constant 4-Hz blind masher fails cleanly (< 24%, 0 stars).
        const masher = runMasherBot(track, level, 0, 4);
        expect(masher.accuracy).toBeLessThan(0.24);
        expect(masher.stars).toBe(0);
      });
    }
  }

  it('30 daily medleys satisfy duration, gap, exact-bot 100%, and masher < 24%', () => {
    for (let day = 0; day < 30; day++) {
      const chart = buildDailyChart(day, day % 3 === 0 ? 'facile' : day % 3 === 1 ? 'moyen' : 'difficile');
      expect(chart.durationSec).toBeGreaterThanOrEqual(95);
      const lastHandSec: [number, number] = [-10, -10];
      const secPerBeat = 60 / chart.tempo;
      for (const cue of chart.cues) {
        const t = cue.beat * secPerBeat;
        if (cue.lane === 0 || cue.lane === 2) {
          expect((t - lastHandSec[0]) * 1000).toBeGreaterThanOrEqual(190);
          lastHandSec[0] = t;
        }
        if (cue.lane === 1 || cue.lane === 2) {
          expect((t - lastHandSec[1]) * 1000).toBeGreaterThanOrEqual(190);
          lastHandSec[1] = t;
        }
      }
      const exact = runTimedBot('jour', chart.level, { dayIndex: day });
      expect(exact.accuracy).toBe(1);
      const masher = runMasherBot('jour', chart.level, day, 4);
      expect(masher.accuracy).toBeLessThan(0.24);
    }
  });

  it('headset offset compensation restores 100% accuracy for delayed player', () => {
    const res = runTimedBot('atelier', 'moyen', { offsetMs: 160, delayMs: 160 });
    expect(res.accuracy).toBe(1);
    expect(res.stars).toBe(3);
  });

  it('strike and releaseLane honor explicit sub-step beat timestamps and clearHold gives no bonus', () => {
    const events: JudgeEvent[] = [];
    const tapState = createPlayState('atelier', 'facile', 0, 'deux', 0);
    stepPlay(tapState, 4.75, events);
    strike(tapState, 0, events, 8.0);
    expect(events[0]?.kind).toBe('exact');
    expect(tapState.score).toBe(100);

    const holdState = createPlayState('atelier', 'moyen', 0, 'deux', 0);
    stepPlay(holdState, 7.2, events);
    strike(holdState, 0, events);
    expect(holdState.holdL).not.toBeNull();
    stepPlay(holdState, 0.6, events);
    releaseLane(holdState, 0, events, 13.4);
    expect(events[0]?.kind).toBe('hold');
    expect(holdState.holdBonus).toBe(50);

    const clearState = createPlayState('atelier', 'moyen', 0, 'deux', 0);
    stepPlay(clearState, 7.2, events);
    strike(clearState, 0, events);
    expect(clearState.holdL).not.toBeNull();
    clearHold(clearState, 0);
    expect(clearState.holdL).toBeNull();
    expect(clearState.holdBonus).toBe(0);
  });

  it('cancelled holds award no bonus hands-free and require re-grip before endBeat', () => {
    const events: JudgeEvent[] = [];
    // Hands-free expiry after cancel awards no bonus and clears holdL so the round can finish.
    const dropped = createPlayState('atelier', 'moyen', 0, 'deux', 0);
    stepPlay(dropped, 7.2, events);
    strike(dropped, 0, events);
    expect(dropped.holdL).not.toBeNull();
    cancelHold(dropped, 0);
    expect(dropped.holdL?.needsRegrip).toBe(true);
    stepPlay(dropped, 1.5, events);
    expect(dropped.holdL).toBeNull();
    expect(dropped.holdBonus).toBe(0);
    expect(dropped.score).toBe(100);

    // Releasing near endBeat without re-gripping awards no bonus.
    const released = createPlayState('atelier', 'moyen', 0, 'deux', 0);
    stepPlay(released, 7.2, events);
    strike(released, 0, events);
    cancelHold(released, 0);
    stepPlay(released, 0.6, events);
    releaseLane(released, 0, events, 13.4);
    expect(released.holdL).toBeNull();
    expect(released.holdBonus).toBe(0);
    expect(events.length).toBe(0);

    // Re-gripping before endBeat restores the hold bonus.
    const regripped = createPlayState('atelier', 'moyen', 0, 'deux', 0);
    stepPlay(regripped, 7.2, events);
    strike(regripped, 0, events);
    cancelHold(regripped, 0);
    stepPlay(regripped, 0.3, events);
    expect(regripHold(regripped, 0)).toBe(true);
    expect(regripHold(regripped, 0)).toBe(false);
    stepPlay(regripped, 0.7, events);
    expect(regripped.holdL).toBeNull();
    expect(regripped.holdBonus).toBe(50);
    expect(events[0]?.kind).toBe('hold');
  });

  it('calibrator accepts one tap per emitted pulse, discards a pulse on a second tap, and measures from that pulse', () => {
    const state = createPlayState('atelier', 'facile', 0, 'deux', 0);
    const cal = createCalibrator(state.chart.tempo);
    startCalibrator(cal, state.chart.tempo);

    // Tap before any pulse is emitted is ignored.
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.taps).toBe(0);

    // A second tap on the same emitted pulse discards that pulse's sample.
    stepCalibrator(cal, 0.12);
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.taps).toBe(1);
    expect(tapCalibrator(cal)).toBeNull();
    expect(tapCalibrator(cal)).toBeNull();
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.taps).toBe(0);
    expect(cal.sumMs).toBe(0);

    // Continuous mashing across many pulses never completes calibration.
    startCalibrator(cal, state.chart.tempo);
    for (let p = 0; p < 10; p++) {
      stepCalibrator(cal, p === 0 ? 0.12 : cal.intervalSec - 0.12);
      expect(tapCalibrator(cal)).toBeNull();
      stepCalibrator(cal, 0.12);
      expect(tapCalibrator(cal)).toBeNull();
    }
    expect(cal.active).toBe(true);
    expect(cal.taps).toBe(0);

    for (let i = 0; i < CALIBRATION_TAPS; i++) {
      stepCalibrator(cal, i === 0 ? cal.intervalSec - 0.12 : cal.intervalSec);
      expect(tapCalibrator(cal)).toBeNull();
    }
    expect(cal.active).toBe(true);
    expect(cal.taps).toBe(CALIBRATION_TAPS);
    // Double tap on the fourth pulse invalidates that sample and keeps calibration active.
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.active).toBe(true);
    expect(cal.taps).toBe(CALIBRATION_TAPS - 1);
    expect(cal.sumMs).toBeCloseTo(360, 6);
    // Replacing the spoiled fourth sample finishes only once that pulse ends.
    stepCalibrator(cal, cal.intervalSec);
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.active).toBe(true);
    expect(cal.taps).toBe(CALIBRATION_TAPS);
    expect(stepCalibrator(cal, cal.intervalSec)).toBe(false);
    expect(cal.active).toBe(false);
    expect(calibratorOffsetMs(cal)).toBe(120);

    // A second tap on the same pulse after the timing window still discards the sample.
    startCalibrator(cal, state.chart.tempo);
    stepCalibrator(cal, 0.12);
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.taps).toBe(1);
    stepCalibrator(cal, CALIBRATION_WINDOW_SEC);
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.taps).toBe(0);
    expect(cal.sumMs).toBe(0);
    expect(state.score).toBe(0);
    expect(state.beat).toBe(0);
    expect(state.finished).toBe(false);

    // Tap past the timing window is ignored.
    startCalibrator(cal, state.chart.tempo);
    stepCalibrator(cal, CALIBRATION_WINDOW_SEC + 0.05);
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.taps).toBe(0);

    // Delayed 240 ms taps at fast tempo (122 BPM) measure from the emitted pulse, not the next one.
    startCalibrator(cal, 122);
    stepCalibrator(cal, 0.24);
    expect(tapCalibrator(cal)).toBeNull();
    stepCalibrator(cal, cal.intervalSec);
    expect(tapCalibrator(cal)).toBeNull();
    stepCalibrator(cal, cal.intervalSec);
    expect(tapCalibrator(cal)).toBeNull();
    stepCalibrator(cal, cal.intervalSec);
    expect(tapCalibrator(cal)).toBeNull();
    expect(cal.active).toBe(true);
    expect(stepCalibrator(cal, cal.intervalSec)).toBe(false);
    expect(cal.active).toBe(false);
    expect(calibratorOffsetMs(cal)).toBe(240);
  });

  it('save/resume preserves exact judged cue state including early downbeat hits and half-chords', () => {
    const state = createPlayState('fanfare', 'moyen', 80, 'deux', 3);
    const events: JudgeEvent[] = [];
    for (let i = 0; i < 300; i++) stepPlay(state, 1 / 60, events);
    const raw = encodeSave(state);
    expect(raw.length).toBeGreaterThan(0);
    const parsed = decodeSave(raw);
    expect(parsed).not.toBeNull();
    const resumed = resumePlayState(parsed!);
    expect(resumed.chart.track).toBe('fanfare');
    expect(resumed.offsetMs).toBe(80);
    expect(resumed.beat).toBeLessThanOrEqual(parsed!.barIndex * resumed.chart.barBeats);

    // Early downbeat hit at bar 2 stays closed after resume and cannot award points twice.
    const earlyState = createPlayState('atelier', 'facile', 0, 'deux', 0);
    stepPlay(earlyState, 4.77, events);
    strike(earlyState, 0, events);
    expect(earlyState.score).toBe(100);
    expect(earlyState.perfect).toBe(1);
    expect(earlyState.cues[0].status).toBe(3);
    stepPlay(earlyState, 0.05, events);
    const earlyRaw = encodeSave(earlyState);
    const earlyParsed = decodeSave(earlyRaw);
    expect(earlyParsed).not.toBeNull();
    const earlyResumed = resumePlayState(earlyParsed!);
    expect(earlyResumed.score).toBe(100);
    expect(earlyResumed.perfect).toBe(1);
    expect(earlyResumed.cues[0].status).toBe(3);
    strike(earlyResumed, 0, events, 8.0);
    expect(earlyResumed.score).toBe(100);
    expect(earlyResumed.perfect).toBe(1);

    // Half-hit chord state survives save/resume.
    const chordState = createPlayState('atelier', 'difficile', 0, 'deux', 0);
    stepPlay(chordState, 4.77, events);
    strike(chordState, 0, events);
    expect(chordState.cues[0].status).toBe(1);
    stepPlay(chordState, 0.05, events);
    const chordParsed = decodeSave(encodeSave(chordState));
    expect(chordParsed).not.toBeNull();
    const chordResumed = resumePlayState(chordParsed!);
    expect(chordResumed.cues[0].status).toBe(1);

    // Tampered save reopening an already-scored cue is rejected.
    expect(decodeSave(earlyRaw.replace(/\.1\.$/, '.0.0'))).toBeNull();
    expect(decodeSave('__proto__')).toBeNull();
    expect(decodeSave('constructor')).toBeNull();
    expect(decodeSave('r1|0.0.0.0.0.1.0.0.0.0.0.0.0.0.0')).toBeNull();
    expect(decodeSave('r2|9.0.0.0.0.1.0.0.0.0.0.0.0.0.0.0.')).toBeNull();
    expect(decodeSave('r2|0.0.0.999.0.1.0.0.0.0.0.0.0.0.0.0.')).toBeNull();

    const prog = decodeProgress('');
    prog.offsetMs = 120;
    prog.stars[slotIndex('atelier', 'facile')] = 3;
    prog.best[slotIndex('atelier', 'facile')] = 12340;
    const pDecoded = decodeProgress(encodeProgress(prog));
    expect(pDecoded.offsetMs).toBe(120);
    expect(pDecoded.stars[slotIndex('atelier', 'facile')]).toBe(3);
    expect(pDecoded.best[slotIndex('atelier', 'facile')]).toBe(12340);
    expect(decodeProgress('p1|__proto__|000|0').offsetMs).toBe(0);
  });

  it('uses singular star wording for one-star wins in French and English', () => {
    expect(fr.outcomeWon('1 000', 60, 1)).toContain('1 étoile.');
    expect(fr.outcomeWon('1 000', 60, 1)).not.toContain('1 étoiles');
    expect(fr.outcomeWon('1 000', 80, 2)).toContain('2 étoiles.');
    expect(en.outcomeWon('1,000', 60, 1)).toContain('1 star.');
    expect(en.outcomeWon('1,000', 60, 1)).not.toContain('1 stars');
    expect(en.outcomeWon('1,000', 80, 2)).toContain('2 stars.');
  });

  it('resume count-in suppresses mash penalty until resumeUntilBeat', () => {
    const events: JudgeEvent[] = [];
    const src = createPlayState('atelier', 'facile', 0, 'deux', 0);
    stepPlay(src, 4.8, events);
    strike(src, 0, events);
    stepPlay(src, 1.2, events);
    strike(src, 1, events);
    const saved = decodeSave(encodeSave(src));
    expect(saved).not.toBeNull();
    const resumed = resumePlayState(saved!);
    expect(resumed.combo).toBe(2);
    expect(resumed.overTaps).toBe(0);

    strike(resumed, 0, events);
    expect(events.length).toBe(0);
    expect(resumed.combo).toBe(2);
    expect(resumed.overTaps).toBe(0);
    expect(resumed.lastJudge).toBeNull();

    stepPlay(resumed, 1.2, events);
    strike(resumed, 1, events);
    expect(events.length).toBe(0);
    expect(resumed.combo).toBe(2);
    expect(resumed.overTaps).toBe(0);

    // Once resumeUntilBeat is reached, anti-mash resumes normally.
    stepPlay(resumed, 1.2, events);
    strike(resumed, 0, events);
    expect(events[0]?.kind).toBe('mash');
    expect(resumed.combo).toBe(0);
    expect(resumed.overTaps).toBe(1);

    // With headset offset, suppression follows judgedBeat through the full count-in bar.
    const srcOff = createPlayState('atelier', 'facile', 160, 'deux', 0);
    stepPlay(srcOff, 4.96, events);
    strike(srcOff, 0, events);
    const savedOff = decodeSave(encodeSave(srcOff));
    expect(savedOff).not.toBeNull();
    const resOff = resumePlayState(savedOff!);
    expect(resOff.combo).toBe(1);
    stepPlay(resOff, 2.46, events); // beat = 8.1, judgedBeat = 7.833 < 8
    strike(resOff, 1, events);
    expect(resOff.combo).toBe(1);
    expect(resOff.overTaps).toBe(0);
    stepPlay(resOff, 0.12, events); // beat = 8.3, judgedBeat = 8.033 >= 8
    strike(resOff, 1, events);
    expect(events[0]?.kind).toBe('mash');
    expect(resOff.combo).toBe(0);
    expect(resOff.overTaps).toBe(1);

    // A tap 150 ms before the first resumed note during the count-in does not mark it missed or break combo.
    const srcEarly = createPlayState('atelier', 'facile', 0, 'deux', 0);
    stepPlay(srcEarly, 4.8, events); // beat = 8.0
    strike(srcEarly, 0, events);
    stepPlay(srcEarly, 1.2, events); // beat = 10.0
    strike(srcEarly, 1, events);
    stepPlay(srcEarly, 1.2, events); // beat = 12.0 (bar 3 start, cue 2 still open)
    const savedEarly = decodeSave(encodeSave(srcEarly));
    expect(savedEarly).not.toBeNull();
    expect(savedEarly!.barIndex).toBe(3);
    const resEarly = resumePlayState(savedEarly!);
    expect(resEarly.combo).toBe(2);
    expect(resEarly.cues[2].status).toBe(0);
    stepPlay(resEarly, 2.25, events); // beat = 11.75 (150 ms before cue 2 at beat 12.0)
    strike(resEarly, 0, events);
    expect(events.length).toBe(0);
    expect(resEarly.combo).toBe(2);
    expect(resEarly.missed).toBe(0);
    expect(resEarly.overTaps).toBe(0);
    expect(resEarly.cues[2].status).toBe(0);
    stepPlay(resEarly, 0.15, events); // beat = 12.0
    strike(resEarly, 0, events);
    expect(events[0]?.kind).toBe('exact');
    expect(resEarly.combo).toBe(3);
  });

  it('drawView2D draws active hold ring after resonator pad and interpolates with aheadSec', () => {
    const c0: Color = [0, 0, 0, 1];
    const theme: Theme = {
      dark: true,
      background: c0,
      surface: c0,
      raised: c0,
      inverse: c0,
      text: c0,
      textSecondary: c0,
      textMuted: c0,
      textInverse: c0,
      border: c0,
      borderStrong: c0,
      accent: c0,
      accentText: c0,
      success: c0,
      warning: c0,
      error: c0,
      info: c0,
      pieces: [c0, c0, c0, c0, c0, c0, c0, c0],
      vivid: [c0, c0, c0, c0, c0, c0, c0, c0],
      fontFamily: 'sans-serif',
      titleFamily: 'sans-serif',
      labelFamily: 'sans-serif',
    };
    const layout = makeLayout();
    const holdState = createPlayState('atelier', 'moyen', 0, 'deux', 0);
    const events: JudgeEvent[] = [];
    stepPlay(holdState, 7.2, events);
    strike(holdState, 0, events);
    stepPlay(holdState, 0.6, events);

    const calls: { kind: string; cx?: number; cy?: number; r?: number; stroke?: number; color?: Color; padLeftPoly?: boolean }[] = [];
    const renderer: Renderer = {
      theme,
      width: layout.width,
      height: layout.height,
      reducedMotion: false,
      opacity() {},
      clear() {},
      rect() {},
      circle(cx, cy, radius, color, options) {
        calls.push({ kind: 'circle', cx, cy, r: radius, stroke: options?.stroke, color });
      },
      line() {},
      poly(points) {
        const padLeftPoly = points.length === 16 && Math.abs(points[0] - layout.left.cx) < 80 && Math.abs(points[1] - layout.left.cy) < 80;
        calls.push({ kind: 'poly', padLeftPoly });
      },
      text() {},
      measureText: (v, s) => v.length * s * 0.5,
    };
    const ds = {
      layout,
      play: holdState,
      cal: createCalibrator(holdState.chart.tempo),
      guideOn: false,
      pressedBtn: null,
      downL: true,
      downR: false,
      timeSec: 0,
      aheadSec: 0,
      hudPointsText: '',
      hudStreakText: '',
      hudJudgeText: '',
      hudCalText: '',
    };

    drawView2D(renderer, ds);
    let padPolyIdx = -1;
    let dotIdx = -1;
    let holdRingIdx = -1;
    let holdRingR = -1;
    for (let i = 0; i < calls.length; i++) {
      const c = calls[i];
      if (c.kind === 'poly' && c.padLeftPoly) padPolyIdx = i;
      if (c.kind === 'circle' && c.cx === layout.left.cx && c.cy === layout.left.cy && c.stroke === undefined) dotIdx = i;
      if (c.kind === 'circle' && c.cx === layout.left.cx && c.cy === layout.left.cy && c.stroke === 6 && c.color === PALETTE.cyanSoft) {
        holdRingIdx = i;
        holdRingR = c.r ?? -1;
      }
    }
    expect(padPolyIdx).toBeGreaterThanOrEqual(0);
    expect(dotIdx).toBeGreaterThan(padPolyIdx);
    expect(holdRingIdx).toBeGreaterThan(dotIdx);
    expect(holdRingR).toBeGreaterThan(0);
    expect(holdRingR).toBeLessThan(layout.left.radius);

    const beatBefore = holdState.beat;
    calls.length = 0;
    ds.aheadSec = 1 / 60;
    drawView2D(renderer, ds);
    let aheadRingR = -1;
    for (let i = 0; i < calls.length; i++) {
      const c = calls[i];
      if (c.kind === 'circle' && c.cx === layout.left.cx && c.cy === layout.left.cy && c.stroke === 6 && c.color === PALETTE.cyanSoft) {
        aheadRingR = c.r ?? -1;
      }
    }
    expect(aheadRingR).toBeGreaterThan(0);
    expect(aheadRingR).toBeLessThan(holdRingR);
    expect(holdState.beat).toBe(beatBefore);
  });
});
