import { expect, it } from 'vitest';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { readLevel } from '../../platform';
import { createWatcher } from './cues';
import { createDive, stepDive } from './dive';
import { createFramer } from './framing';
import { ROOMS } from './deeper';
import './later';
import { createScene3D } from './view3d';

it.each(ROOMS.flatMap((room) => (['high', 'low'] as const).flatMap((level) => (room.jets ? ['baisse', 'basse'] as const : ['baisse'] as const).map((sea) => ({ id: room.id, room, level, sea })))))('$id in volumes stays light ($level, $sea)', ({ id, room, level, sea }) => {
  const dive = createDive(room, 'vif', sea);
  const scene = createScene3D(dive, { above: readLevel(ROOMS[0]), below: readLevel(ROOMS[2]) });
  const watcher = createWatcher(dive);
  const framer = createFramer(16, room.rows.length);
  const size = { width: 360, height: 540 };
  framer.fit({ ...size, wide: false, over: { left: 0, right: 0 } });
  const r3 = new RecordingRenderer3D({ ...size, level });
  let [moving, calls, still] = [0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const input = { x: 1, jump: i % 90 < 3 };
    stepDive(dive, dive.state, input, i === 200);
    watcher.step(dive.state, input);
    framer.step(dive.state.hero.x, dive.state.hero.face, false, false, null, dive.state.hero.y);
    if (i % 20) continue;
    const stats = r3.record({ render3d: (r) => scene.draw(r, dive.state, framer.now, null, { x: 0, y: -40, width: 360, height: 640 }, size, watcher.now) }).stats();
    [moving, calls, still] = [Math.max(moving, stats.triangles - stats.still), Math.max(calls, stats.drawCalls), Math.max(still, stats.still)];
  }
  console.log(`FEEL ${id} ${level}: ${still} triangles that stand still, ${moving} that move, ${calls} calls`);
  expect(still + moving).toBeLessThan(level === 'low' ? 20_000 : 26_000);
  expect(calls).toBeLessThan(60);
});
