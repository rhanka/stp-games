import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, testTheme as theme } from '../core/testing';
import { withAlpha } from '../gl/color';
import type { Renderer } from '../gl/types';
import { approximate } from './approximate';
import { type Defect, inspect, MESSAGE_ROOM, phoneScale, type ShellTexts } from './check';
import { placeBoard, placeUpright, ROOM } from '../shell/placeBoard';

/** 300 x 440 logical units: one unit is 1.12 CSS px at 360 x 640. */
/** An orange that a small text cannot have on the paper of the page: 3.2:1. */
const AMBER = [0.78, 0.45, 0.06, 1] as const;
const view = { width: 300, height: 440 };

function check(draw: (r: Renderer) => void, shell?: ShellTexts, colours = theme): Defect[] {
  const r = createRecordingRenderer(view);
  r.clear();
  draw(r);
  return inspect({ view, theme: colours, calls: r.calls, measure: approximate, shell }).defects;
}
const kinds = (defects: Defect[]) => [...new Set(defects.map(({ kind }) => kind))];

function button(r: Renderer, label: string, width = 130) {
  r.rect(20, 100, width, 50, theme.raised, { radius: 12 });
  r.rect(20, 100, width, 50, theme.textSecondary, { radius: 12, stroke: 2 });
  r.text(label, 20 + width / 2, 125, 17, theme.text, { weight: 'bold' });
}

/** A numbered tile, with the order of the choice in a round badge at its corner. */
function tile(r: Renderer, cursor: 'around' | 'over the badge') {
  r.rect(100, 200, 58, 58, theme.accent, { radius: 12 });
  r.text('7', 129, 229, 27, theme.accentText, { weight: 'bold' });
  const badge = () => {
    r.circle(155, 203, 11, theme.inverse);
    r.text('2', 155, 203, 13, theme.textInverse, { weight: 'bold' });
  };
  if (cursor === 'over the badge') badge();
  r.rect(97, 197, 64, 64, theme.text, { radius: 14, stroke: 3.5 });
  if (cursor === 'around') badge();
}

it('judges the canvas at the size that the shell gives it on a phone', () => {
  expect(MESSAGE_ROOM).toBe(ROOM);
  for (const view of [{ width: 336, height: 344 }, { width: 360, height: 540 }, { width: 360, height: 640 }]) {
    expect(phoneScale(view)).toBeCloseTo(placeBoard({ width: 336, height: 556 }, view).scale, 9);
  }
  // Upright: the shape really given on that phone, not the proportions of `meta.view`.
  for (const width of [300, 360]) {
    const shape = placeUpright({ width: 336, height: 556 }, width).shape;
    expect(phoneScale(shape, true), `width ${width}`).toBeCloseTo(shape.pixels!, 9);
  }
  const narrow = placeUpright({ width: 336, height: 556 }, 300).shape;
  expect(phoneScale(narrow, true)).toBeCloseTo(336 / 300, 9);
});

describe('what can be touched on the canvas', () => {
  const board = (r: Renderer, cell: number) => {
    for (let i = 0; i < 64; i++) r.rect((i % 8) * cell, 40 + Math.floor(i / 8) * cell, cell, cell, i % 2 ? theme.surface : theme.raised);
  };
  const targets = (draw: (r: Renderer) => void) => check(draw).filter(({ kind }) => kind === 'canvas-target');

  it('points at the squares of a board under 44 px, once', () => {
    expect(targets((r) => board(r, 36))).toMatchObject([{ text: 'board of 8 x 8', detail: '40.3 px, minimum 44 px' }]);
    expect(targets((r) => {
      for (let i = 0; i < 16; i++) r.rect((i % 4) * 70, Math.floor(i / 4) * 70, 60, 60, theme.raised);
    })).toEqual([]);
  });

  it('points at a button that is too low, not at a tall one', () => {
    expect(targets((r) => {
      r.rect(20, 100, 120, 30, theme.raised);
      r.text('Marquer', 80, 115, 15, theme.text);
    })).toMatchObject([{ text: 'Marquer', detail: '33.6 px, minimum 44 px' }]);
    expect(targets((r) => button(r, 'Valider'))).toEqual([]);
  });
});

describe('the defects found by eye', () => {
  it('finds an icon drawn over the label of a button', () => {
    const defects = check((r) => {
      button(r, 'Annuler');
      r.circle(56, 125, 9, theme.accent);
    });
    expect(defects).toMatchObject([{ kind: 'covered', text: 'Annuler' }]);
    expect(defects[0].detail).toContain('circle #8a4b0c');
  });

  it('finds a label drawn over the icon of its button', () => {
    const defects = check((r) => {
      r.rect(20, 100, 130, 50, theme.raised, { radius: 12 });
      r.circle(56, 125, 9, theme.warning);
      r.text('Annuler', 85, 125, 17, theme.text, { weight: 'bold' });
    });
    expect(kinds(defects)).toContain('overlap');
    expect(defects.find(({ kind }) => kind === 'overlap')).toMatchObject({ text: 'Annuler' });
  });

  it('finds a label that touches the edge of its button', () => {
    const defects = check((r) => button(r, 'Annuler', 72));
    expect(defects).toMatchObject([{ kind: 'padding', text: 'Annuler', detail: expect.stringMatching(/^2\.\d px, minimum 4 px/) }]);
  });

  it('finds a cursor frame that hides a number badge', () => {
    const defects = check((r) => tile(r, 'over the badge'));
    expect(defects).toMatchObject([{ kind: 'covered', text: '2' }]);
    expect(defects[0].x).toBeCloseTo(151.6, 0);
  });
});

describe('the other rules', () => {
  it('finds a text wider than its button', () => {
    expect(kinds(check((r) => button(r, 'Annuler', 60)))).toEqual(['crossing']);
  });

  it('finds a text over another text, but not a shadow', () => {
    const pair = (second: string) => check((r) => {
      r.text('Niveau 1', 150, 60, 18, theme.text);
      r.text(second, 151, 61, 18, theme.text);
    });
    expect(pair('Score')).toMatchObject([{ kind: 'covered', text: 'Niveau 1', detail: expect.stringContaining('Score') }]);
    expect(pair('Niveau 1')).toEqual([]);
  });

  it('finds a text cut by the edge of the view, and sets apart a text outside of it', () => {
    expect(kinds(check((r) => r.text('Longueur', 285, 60, 16, theme.text)))).toEqual(['outside']);
    expect(kinds(check((r) => r.text('Longueur', 150, -40, 16, theme.text)))).toEqual(['offscreen']);
  });

  it('measures the text at 360 x 640', () => {
    expect(check((r) => r.text('Aide', 150, 60, 10.6, theme.text))).toMatchObject([{ kind: 'small', detail: '11.9 px, minimum 12 px' }]);
    expect(check((r) => r.text('Aide', 150, 60, 10.8, theme.text))).toEqual([]);
  });

  it('asks 4.5:1 of a text and 3:1 of a large one, on the ground that is really under it', () => {
    const draw = (size: number, ground = theme.background) => check((r) => {
      r.rect(20, 40, 260, 60, ground);
      r.text('Bravo', 150, 70, size, AMBER, { weight: 'bold' });
    });
    expect(draw(14)).toMatchObject([{ kind: 'contrast', detail: expect.stringMatching(/^3\.\d\d:1, minimum 4\.5:1$/) }]);
    expect(draw(24)).toEqual([]);
    expect(kinds(draw(24, theme.textSecondary))).toEqual(['contrast']);
  });

  it('counts a translucent text or tint', () => {
    expect(kinds(check((r) => r.text('Pause', 150, 70, 16, withAlpha(theme.text, 0.4))))).toEqual(['contrast']);
    expect(kinds(check((r) => {
      r.text('Pause', 150, 70, 16, theme.textMuted);
      r.rect(50, 50, 200, 40, withAlpha(theme.text, 0.3));
    }))).toContain('contrast');
  });

  it('finds what the shell already shows', () => {
    const shell = { title: 'Serpent', score: 'Score : 120', status: 'Cible : 12. Somme des voisines.' };
    const draw = (text: string) => check((r) => r.text(text, 150, 60, 16, theme.text), shell);
    for (const text of ['Serpent', 'Score 120', 'Cible : 12', 'Somme des voisines']) expect(kinds(draw(text)), text).toEqual(['duplicate']);
    for (const text of ['120', 'Score 80', 'Cible : 13', 'voisines', 'Niveau 3']) expect(draw(text), text).toEqual([]);
  });

  it('lists a pale piece for review, unless an outline or a sign makes it readable', () => {
    const yellow = theme.vivid[5];
    expect(check((r) => r.circle(60, 60, 20, yellow))).toMatchObject([{ kind: 'shape-contrast', text: 'circle #edc948' }]);
    expect(check((r) => {
      r.circle(60, 60, 20, yellow);
      r.circle(60, 60, 20, theme.text, { stroke: 2 });
      r.circle(160, 60, 20, yellow);
      r.line(150, 60, 170, 60, 4, theme.text);
      r.circle(240, 60, 20, theme.accent);
    })).toEqual([]);
  });
});

describe('what must not be reported', () => {
  it('accepts a clean screen', () => {
    const defects = check((r) => {
      r.rect(10, 10, 280, 170, theme.surface, { radius: 16 });
      r.rect(10, 10, 280, 170, theme.border, { radius: 16, stroke: 1.5 });
      r.text('Niveau 3', 24, 50, 18, theme.text, { align: 'left', weight: 'bold' });
      r.text('Encore deux fruits', 276, 50, 14, theme.textSecondary, { align: 'right' });
      button(r, 'Annuler');
      r.circle(36, 125, 7, theme.accent);
      tile(r, 'around');
      r.text('Touchez une tuile', 150, 320, 16, theme.textSecondary);
    }, { title: 'Jardin', score: 'Score : 40', status: 'À toi de jouer.' });
    expect(defects).toEqual([]);
  });

  it('accepts a panel drawn over a text and what holds it, and texts drawn before a clear', () => {
    expect(check((r) => {
      tile(r, 'around');
      r.rect(40, 150, 220, 160, theme.inverse, { radius: 12 });
      r.text('Terminé', 150, 230, 22, theme.textInverse, { weight: 'bold' });
    })).toEqual([]);
    expect(check((r) => {
      r.text('Ancien', 5, 5, 8, theme.warning);
      r.clear(theme.inverse);
      r.text('Nouveau', 150, 60, 16, theme.textInverse);
    })).toEqual([]);
  });
});

it('follows a rotated rectangle and either winding of a polygon', () => {
  const covered = (draw: (r: Renderer) => void) => kinds(check((r) => {
    r.text('Annuler', 150, 60, 17, theme.text);
    draw(r);
  })).includes('covered');
  expect(covered((r) => r.rect(120, 57, 60, 6, theme.accent))).toBe(true);
  expect(covered((r) => r.rect(80, 57, 60, 6, theme.accent, { rotation: Math.PI / 2 }))).toBe(false);
  expect(covered((r) => r.poly([140, 50, 160, 60, 140, 70], theme.accent))).toBe(true);
  expect(covered((r) => r.poly([140, 70, 160, 60, 140, 50], theme.accent))).toBe(true);
  expect(covered((r) => r.poly([190, 50, 210, 60, 190, 70], theme.accent))).toBe(false);
});
