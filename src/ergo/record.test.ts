import { expect, it } from 'vitest';
import { createRecordingRenderer, testTheme as theme } from '../core/testing';
import type { Renderer } from '../gl/types';
import type { Renderer3D } from '../gl3d/types';
import { type Recording, recordFrames } from './record';

function scene(r: Renderer) {
  r.clear();
  r.rect(1, 2, 30, 40, r.theme.accent, { radius: 4 });
  r.circle(5, 5, 3, theme.info, { stroke: 1 });
  r.line(0, 0, 9, 9, 2, theme.text);
  r.poly([0, 0, 9, 0, 9, 9], theme.error);
  r.text('Oui', r.width / 2, r.height / 2, r.measureText('Oui', 10), theme.text, { align: 'left' });
}

// See the comment at the top of ergo.ts.
it('imports only types from the rest of the app', () => {
  const sources = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], { query: '?raw', import: 'default', eager: true });
  expect(Object.keys(sources)).toContain('./ergo.ts');
  for (const [path, source] of Object.entries(sources)) {
    const imports = [...source.matchAll(/^import [^;]*?from '(?!\.\/)[^']*';/gm)].map(([line]) => line);
    for (const line of imports) expect(line, path).toMatch(/^import type /);
  }
});

it('gives the real renderer the same calls, and keeps them', () => {
  const direct = createRecordingRenderer();
  scene(direct);

  const target = createRecordingRenderer();
  class FakeRenderer {
    frame(draw: (renderer: Renderer) => void) {
      draw(target);
    }
  }
  const recordings: Recording[] = [];
  const stop = recordFrames(FakeRenderer, (recording) => recordings.push(recording));
  new FakeRenderer().frame(scene);
  expect(target.calls).toEqual(direct.calls);
  expect(recordings).toEqual([{ view: { width: 360, height: 480 }, theme, calls: direct.calls }]);

  stop();
  new FakeRenderer().frame(scene);
  expect(recordings).toHaveLength(1);
});

it('leaves the 3D scene to the real renderer', () => {
  const scenes: unknown[] = [];
  class FakeRenderer {
    frame(_draw: (renderer: Renderer) => void, drawScene?: (renderer: Renderer3D) => void) {
      scenes.push(drawScene);
    }
  }
  recordFrames(FakeRenderer, () => {});
  const drawScene = () => {};
  new FakeRenderer().frame(scene, drawScene);
  expect(scenes).toEqual([drawScene]);
});
