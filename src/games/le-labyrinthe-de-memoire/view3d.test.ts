import { describe, expect, it } from 'vitest';
import { advance, createTestContext, darkTestTheme, testTheme } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import gameModule from './index';

describe('le-labyrinthe-de-memoire 3D view', () => {
  it('stays within draw call and triangle budgets across day and evening themes', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d', niveau: 'difficile' } }));
      const rec = createRecordingRenderer3D({ width: 360, height: 528, theme }).record(game);
      const stats = rec.stats();
      expect(stats.drawCalls).toBeLessThanOrEqual(40);
      expect(stats.triangles).toBeLessThanOrEqual(52_000);
      expect(rec.shapes().length).toBeGreaterThan(20);
      game.dispose();
    }
  });

  it('frames wide screens and resets cleanly to upright', () => {
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d', niveau: 'moyen' } }));
    const sizes = [
      { width: 777, height: 480 },
      { width: 866, height: 480 },
      { width: 645, height: 480 },
    ];
    for (const size of sizes) {
      game.fit!({ ...size, wide: true, over: { left: 0, right: 0 } });
      advance(game, 0.2);
      const rec = createRecordingRenderer3D(size).record(game);
      expect(rec.stats().drawCalls).toBeLessThanOrEqual(40);
    }
    game.fit!({ width: 360, height: 528, wide: false, over: { left: 0, right: 0 } });
    const upright = createRecordingRenderer3D({ width: 360, height: 528 }).record(game);
    expect(upright.stats().drawCalls).toBeLessThanOrEqual(40);
    game.dispose();
  });

  it('renders the end state cleanly with reduced motion', () => {
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '3d', niveau: 'facile' } }));
    const rec = createRecordingRenderer3D({ width: 360, height: 528, reducedMotion: true }).record(game);
    expect(rec.shapes().length).toBeGreaterThan(20);
    game.dispose();
  });
});
