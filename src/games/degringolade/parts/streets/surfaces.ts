import { paving } from '../../detail/paving';
import { sliced } from './slice';
import { createRandom } from '../../../../core/random';
import type { Mason } from '../../../../cities/mason';

// One original sheet shared by the four detail levels. Three bays by six
// storeys, a plain course, a zinc roof and four irregular sprays of leaves.
// No photographic pixels enter the game.
let sheet: ImageBitmap | undefined;
function* paint(canvas: OffscreenCanvas | HTMLCanvasElement) {
  const g = canvas.getContext('2d')!;
  const random = createRandom(1909);
  const fill = (colour: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  // Cut stone, thin lime joints, a ledge and its cast shadow.
  for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) {
    g.save();
    g.translate(i * 128, j * 128);
    fill('#d4d1cb', 0, 0, 128, 128);
    const width = i === 6 ? 64 / 3 : 64;
    for (let k = 0; k < 8; k++) for (let t = 0; t < 128 / width + 1; t++) {
      const l = (t - (k % 2) * .5) * width;
      if (l < 128) fill(random() < .45 ? '#faf9f6' : '#f3f2ef', Math.max(0, l), k * 16, Math.min(l + width - .75, 128) - Math.max(0, l), 15);
    }
    // The narrow strip has uninterrupted stonework for unknown floor counts.
    if (i !== 6) {
      fill('#beb6a9', 0, 0, 128, 6);
      fill('#fffcf5', 0, 0, 128, 2);
      fill('#fffcf5', 0, 124, 128, 4);
    }
    if (i < 3) {
      // Splayed reveal, reflected sky and a transom. No retail treatment,
      // entrances or identification of any kind on a typical elevation.
      fill('#c7bfaf', 30, 20, 69, 94);
      fill('#fffdf7', 29, 17, 68, 95);
      fill('#696765', 34, 21, 58, 87);
      const sky = g.createLinearGradient(0, 26, 0, 102);
      sky.addColorStop(0, random() < .4 ? '#8096ae' : '#577085');
      sky.addColorStop(.55, '#42536a');
      sky.addColorStop(1, random() < .4 ? '#232932' : '#373e46');
      g.fillStyle = sky;
      g.fillRect(36, 23, 54, 83);
      fill('#18212c99', 36, 23, 54, 6);
      fill('#18212c99', 36, 23, 4, 83);
      if (random() < .56) fill('#d1cabc99', 40, 26, 50, 5 + 39 * random());
      fill('#e6e6de70', random() < .5 ? 42 : 76, 46, 10, 60);
      fill('#edece4', 62, 23, 2.4, 83);
      for (const y of [44, 75]) fill('#eeeae3', 36, y, 54, y < 50 ? 3 : 1.5);
      fill('#978e81', 28, 110, 73, 6);
      fill('#fffef8', 26, 107, 74, 5);
      fill('#292e34', 31, 85, 64, 2.2);
      for (let x = 32; x < 96; x += 5) fill('#34383a', x, 87, 1.1, 20);
    }
    g.restore();
    yield;
  }
  fill('#e0e3e5', 896, 0, 128, 768);
  for (let x = 899; x < 1024; x += 16) {
    fill('#9fa3a6', x, 0, 2, 768);
    fill('#fafbfc', x + 2, 0, 1, 768);
  }
  // Individual leaves collect around branches, leaving gaps between them.
  for (let n = 0; n < 4; n++) {
    const x = n * 256 + 128;
    for (let j = 0; j < 90; j++) {
      const a = random() * 6.28, r = 102 * Math.sqrt(random());
      const u = Math.cos(a) * r, v = Math.sin(a) * r;
      yield;
      for (let t = 0; t < 35; t++) {
        const k = 112 + Math.round(random() * 90 - v * .47);
        g.fillStyle = 'rgb(' + k + ',' + k + ',' + k + ')';
        g.beginPath();
        g.ellipse(x + u + random() * 35 - 18, 896 + v + random() * 35 - 18, 2 + random() * 4, 1 + random() * 2, a + random(), 0, 6.29);
        g.fill();
      }
    }
  }
  yield* paving(g);
}

// The plain and detailed views share one immutable atlas. Paint the
// reserved column before the first upload, even if the survey is late.
let preparing: Promise<void> | undefined;
async function prepare() {
  const offscreen = typeof OffscreenCanvas !== 'undefined';
  if (!offscreen && (typeof document === 'undefined' || typeof createImageBitmap === 'undefined')) return;
  const canvas = offscreen ? new OffscreenCanvas(1024, 1024) : document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  await sliced(paint(canvas));
  sheet = 'transferToImageBitmap' in canvas ? canvas.transferToImageBitmap() : await createImageBitmap(canvas);
}
export function prepareSheet() {
  if (sheet) return;
  return preparing ??= prepare().finally(() => { preparing = undefined; });
}

export function texture(m: Mason, x: number, y: number, w: number, h: number) {
  if (!sheet && !preparing && typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(1024, 1024);
    // Standalone drawing tools can request a model synchronously.
    const brush = paint(canvas);
    while (!brush.next().done) { /* finish the sheet */ }
    sheet = canvas.transferToImageBitmap();
  }
  if (sheet) m.tile(sheet, x, y, w, h, y >= 768);
}
