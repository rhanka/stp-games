import { it } from 'vitest';
import { createRandom } from '../../core/random';
import { createTestContext } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { createRobot, GOOD } from '../nuit-des-huit-bras/robot';
import { stepWorld } from '../nuit-des-huit-bras/rules';
import { createWorld } from '../nuit-des-huit-bras/world';
import nuit from '../nuit-des-huit-bras/index';
import '../nuit-des-huit-bras/later';

const middle = (all: number[]) => all.sort((a, b) => a - b)[all.length >> 1];
it('times', () => {
  const rows: string[] = [];
  for (const index of [0, 1, 2, 3]) {
    const times: number[] = [];
    for (let round = 0; round < 12; round++) {
      const world = createWorld(index, 'grand-vent', 0, 3, 0, 1), robot = createRobot(GOOD), random = createRandom(1);
      let [spent, n] = [0, 0];
      while (world.done < 0 && world.lives > 0 && world.clock < 240) { const input = robot.ask(world); const t = performance.now(); stepWorld(world, input, random); spent += performance.now() - t; n++; }
      times.push((spent * 1000) / n);
    }
    rows.push(`step on screen ${index} ${middle(times).toFixed(2)} us`);
  }
  const game = nuit.create(createTestContext({ seed: 4, meta: nuit.meta }));
  const r = createRecordingRenderer3D({ ...nuit.meta.view });
  const [updates, draws]: number[][] = [[], []];
  for (let i = 0; i < 900; i++) { const a = performance.now(); game.update(1 / 60); const b = performance.now(); r.record(game); updates.push((b - a) * 1000); draws.push((performance.now() - b) * 1000); }
  const s = r.stats();
  console.log(`TIME ${process.env.SIDE}: ${rows.join(', ')}; update ${middle(updates).toFixed(1)} us, draw ${middle(draws).toFixed(1)} us, ${s.triangles} triangles, ${s.drawCalls} calls`);
}, 300_000);
