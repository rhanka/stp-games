// Bundled and run by look.mjs: plays a game up to a moment, then draws what a page would show, without a browser.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { darkTestTheme, STEP, testTheme } from '../../src/core/testing';
import { createRandom } from '../../src/core/random';
import { resolveOptions } from '../../src/core/options';
import { showsScene } from '../../src/core/contract';
import { speak } from '../../src/core/i18n';
import { Scene } from '../../src/gl3d/scene';
import { placeBoard, placeWide } from '../../src/shell/placeBoard';
import { createPainter } from './paint.mjs';
import { paintScene } from './scene.mjs';
import { sceneStats } from '../../src/gl3d/testing';

/** Shows the models without baking them. */
export class Plain extends Scene {
  still(_name, _bake, draw) {
    this.push();
    try { draw(this); }
    finally { this.pop(); }
  }
}

export function png(out, wide, high) {
  const raw = Buffer.alloc((wide * 3 + 1) * high);
  for (let y = 0; y < high; y++) for (let x = 0; x < wide * 3; x++) raw[y * (wide * 3 + 1) + 1 + x] = Math.round(Math.min(1, Math.max(0, out[y * wide * 3 + x])) * 255);
  const chunk = (type, data) => {
    const all = Buffer.concat([Buffer.alloc(4), Buffer.from(type), data, Buffer.alloc(4)]);
    all.writeUInt32BE(data.length, 0);
    all.writeUInt32BE(crc32(all.subarray(4, -4)) >>> 0, all.length - 4);
    return all;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(wide, 0);
  head.writeUInt32BE(high, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** `shots`: [{ name, size, dark, options, seed, prepared, play(game, tools) }]. `play` is the source of a function, run in here. */
/** `cover: true` draws the picture of the catalogue, prepared as src/shell/catalogue/cover.ts does. */
export async function drawAll(load, shots, folder, ratio) {
  for (const shot of shots) {
    if (shot.language) speak(shot.language);
    const module = await load();
    const { meta } = module, { size: [width, height] = [360, 640], dark = false, prepared } = shot;
    const { cover = {} } = shot.cover ? module : {}, options = shot.cover ? { ...cover.options, vue: '2d' } : shot.options, seed = (shot.cover ? cover.seed : shot.seed) ?? 1;
    const box = shot.cover ? cover.area : shot.box ?? false;
    const said = [];
    const game = module.create({ random: createRandom(seed), options: resolveOptions(meta, options), prepared, did: prepared === undefined ? undefined : (name) => said.push(name) });
    const wait = (seconds) => { for (let left = seconds; left > 0 && !game.outcome.peek(); left -= STEP) game.update(STEP); };
    const tools = {
      wait,
      tap(x, y) { game.input({ type: 'pointer', phase: 'down', x, y }); game.input({ type: 'pointer', phase: 'up', x, y }); },
      drag(points) { points.forEach(([x, y], i) => game.input({ type: 'pointer', phase: i === 0 ? 'down' : 'move', x, y })); const [x, y] = points.at(-1); game.input({ type: 'pointer', phase: 'up', x, y }); },
      press(action, times = 1) { for (let i = 0; i < times; i++) for (const phase of ['down', 'up']) game.input({ type: 'action', action, phase }); },
      turn(key) { game.view.turn({ key, phase: 'down' }); game.view.turn({ key, phase: 'up' }); wait(1); },
    };
    const theme = dark ? darkTestTheme : testTheme;
    const wide = Math.round(width * ratio), high = Math.round(height * ratio), out = new Float32Array(wide * high * 3).fill(0.2);
    // The bar of the page takes the top, as in src/shell/touch3d.test.ts.
    const tall = height > width, stage = { left: 12, top: tall ? 142 : 118, width: width - 24, height: height - (tall ? 154 : 130) };
    const placed = placeBoard(stage, meta.view, { width: 312, height: 44 }, { width: 128, height: 200 });
    // A screen held flat, for a game that has a box for it: docs/WIDE_SCREENS.md.
    const wide1 = !box && meta.wide && width / height >= 1.2 ? placeWide({ width: width - 24, height: height - 24 }, meta.wide.height, { width: 100, height: 220 }).shape : null;
    if (wide1) { stage.left = 12; stage.top = 12; stage.width = width - 24; stage.height = height - 24; game.fit(wide1); }
    const scale = box ? width / box.size : wide1 ? stage.height / wide1.height : placed.scale;
    const left = box ? -box.x * scale : wide1 ? 12 : stage.left + placed.left, top = box ? -box.y * scale : wide1 ? 12 : stage.top + placed.top;
    const view = wide1 ? { width: wide1.width, height: wide1.height } : { width: meta.view.width, height: meta.view.height };
    const scene = new Plain({ view, theme, reducedMotion: false });
    if (!box) scene.free = { x: (stage.left - left) / scale, y: (stage.top - top) / scale, width: stage.width / scale, height: (placed.controls?.at === 'below' ? placed.controls.top : stage.height) / scale };
    wait(1.2);
    if (shot.cover) cover.play?.(tools);
    if (shot.play) new Function('game', 'tools', `with (tools) { ${shot.play} }`)(game, tools);
    const place = { left: left * ratio, top: top * ratio, unit: scale * ratio };
    const start = Date.now();
    if (showsScene(game)) {
      game.render3d(scene);
      paintScene(scene, out, wide, high, place);
    }
    game.render(createPainter(out, wide, high, { ...place, theme, view }));
    const stats = showsScene(game) ? sceneStats(scene) : null;
    writeFileSync(`${folder}/${shot.name}.png`, png(out, wide, high));
    console.log(`${shot.name}: ${Date.now() - start} ms${stats ? `, ${stats.drawCalls} calls and ${stats.triangles} triangles without models` : ''} | ${game.status.peek()} | ${game.outcome.peek()?.message ?? ''} ${said.join(' ')}`);
  }
}
