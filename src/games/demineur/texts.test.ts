import { describe, expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import module, { SEGMENT_WIDTH } from './index';
import { en, fr } from './texts';
import type { Texts } from './texts';

const languages = [
  ['fr', fr],
  ['en', en],
] as const;

/** Every string that can reach the one-line status line, evaluated. */
function statusLines(t: Texts): string[] {
  return [
    t.initialStatus(t.levelFacile),
    t.initialStatus(t.levelMoyen),
    t.initialStatus(t.levelDifficile),
    t.flagPlaced,
    t.flagRemoved,
    t.flaggedCell,
    t.preparing,
    t.alreadyOpen,
    t.stillHidden,
    t.missingMarks,
    t.wokeStatus,
    t.wonStatus,
    t.remainingOne,
    t.remainingMany(2),
    t.remainingMany(12),
    t.slideCancelled,
  ];
}

describe('texts', () => {
  it('gives fr and en exactly the same keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort());
    expect(en.rules).toHaveLength(fr.rules.length);
  });

  it('keeps every status line within one short line in both languages', () => {
    for (const [name, t] of languages) {
      for (const line of statusLines(t)) {
        expect(line.length, `${name}: ${line}`).toBeLessThanOrEqual(38);
        expect(line.trim()).not.toBe('');
      }
    }
  });

  it('fits both toolbar labels inside their segment at the smallest legible size', () => {
    const r = createRecordingRenderer(module.meta.view);
    for (const [name, t] of languages) {
      for (const label of [t.toolbarUncover, t.toolbarMark]) {
        // 13 logical units is the toolbar floor: about 12.1 CSS px at 336/360.
        expect(r.measureText(label, 13, { weight: 'bold' }), `${name}: ${label}`).toBeLessThanOrEqual(
          SEGMENT_WIDTH - 16,
        );
      }
      expect(t.counter(0).length).toBeLessThanOrEqual(10);
      expect(t.counter(-1).length).toBeLessThanOrEqual(10);
    }
  });

  it('keeps aim-bubble labels short enough for the bubble in both languages', () => {
    for (const [name, t] of languages) {
      for (const label of [t.toolbarUncover, t.toolbarMark, t.bubbleChord, t.bubbleUnmark, t.bubbleFlagged, t.alreadyOpen]) {
        expect(label.length, `${name}: ${label}`).toBeLessThanOrEqual(20);
      }
    }
  });

  it('uses fr for the game meta today', () => {
    expect(module.meta.title).toBe(fr.title);
    expect(module.meta.summary).toBe(fr.summary);
    expect(module.meta.rules).toEqual([...fr.rules]);
    expect(module.meta.options?.[0]?.label).toBe(fr.optionLevel);
  });
});
