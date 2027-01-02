import { createRandom } from '../../../../core/random';
import type { Mason } from '../../../../cities/mason';

// One original sheet shared by the four detail levels. Three bays by six
// storeys, a plain course, a zinc roof and four irregular sprays of leaves.
// No photographic pixels enter the game.
let sheet: ImageBitmap | undefined;
function paint(canvas: OffscreenCanvas | HTMLCanvasElement) {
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
      for (let t = 0; t < 35; t++) {
        const k = 112 + Math.round(random() * 90 - v * .47);
        g.fillStyle = 'rgb(' + k + ',' + k + ',' + k + ')';
        g.beginPath();
        g.ellipse(x + u + random() * 35 - 18, 896 + v + random() * 35 - 18, 2 + random() * 4, 1 + random() * 2, a + random(), 0, 6.29);
        g.fill();
      }
    }
  }
  granite(g);
  // The gap between the two paving patterns holds six slate bays for
  // the distant roofs only. The garden elevations use solid dormers.
  fill('#505d6e', 896, 417, 128, 37);
  fill('#a1adb7', 896, 418, 128, 4);
  fill('#e5dbca', 896, 448, 128, 5);
  for (let i = 0; i < 6; i++) {
    const x = 900 + 21 * i;
    fill('#313e4c', x + 4, 429, 12, 19);
    fill('#d8cdbb', x, 428, 12, 19);
    fill('#303d4f', x + 2, 430, 8, 15);
    fill('#93a0ab', x + 2, 431, 8, 4);
    for (let j = 0; j < 4; j++) {
      const d = i % 2 ? j * 2 : j;
      fill('#eee5d6', x - 1 + d, 427 - j, 14 - 2 * d, 1);
    }
  }
  // Reflected roofline, sky and the warm interior of an unlettered shop.
  for (let i = 0; i < 3; i++) {
    const x = 898 + i * 42;
    const sky = g.createLinearGradient(0, 721, 0, 766);
    sky.addColorStop(0, '#212728');
    sky.addColorStop(.22, ['#617d8f', '#6a7777', '#67748a'][i]);
    sky.addColorStop(.51, '#3d474d');
    sky.addColorStop(1, '#23262a');
    g.fillStyle = sky;
    g.fillRect(x, 721, 40, 45);
    for (let j = 0; j < 4; j++) {
      fill('#2c303468', x + j * 10, 733 + j * 2, 9, 22);
      fill('#ffdda9c0', x + 2 + j * 10, 743, 6, 1);
      fill('#ede6d130', x + 2 + j * 10, 737 + j, 2, 12);
    }
    fill('#cda47c9c', x + 3, 756, 34, 1);
    fill('#171e20', x + 19, 721, 2, 45);
  }
}

/** The narrow strip of the street atlas. Across the street the joints
 * follow pairs of circular arcs, staggered half a stone on each course. */
function granite(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
  const random = createRandom(1944);
  for (const fan of [true, false]) {
    const top = fan ? 160 : 455;
    g.save();
    g.beginPath();
    g.rect(896, top, 128, 256);
    g.clip();
    g.fillStyle = fan ? '#aeaeac' : '#b5b3ae';
    g.fillRect(896, top, 128, 256);
    g.translate(896, top);
    const rows = fan ? 30 : 18, columns = fan ? 60 : 36;
    const dx = 128 / rows, dz = 256 / columns;
    const curl = (z: number) => {
      if (!fan) return 0;
      const v = ((z + 96) % 64 - 32) / 32;
      return 13 * (Math.sqrt(1.53 - v * v) - 1);
    };
    for (let i = -3; i < rows + 4; i++) for (let j = -1; j < columns + 1; j++) {
      // The place uses a square grid. Keep the stagger only on the fans.
      const u = dx * i, z = dz * (j + (fan ? .5 * (i & 1) : 0));
      const x = u + curl(z), y = u + curl(z + dz);
      const tone = fan ? 180 + Math.floor(random()*31) : 185 + Math.floor(random()*26);
      const cold = random() < .28 ? 3 : -2;
      g.fillStyle = 'rgb(' + (tone - cold) + ',' + tone + ',' + (tone + cold) + ')';
      g.beginPath();
      g.moveTo(x + .31, z + .2);
      g.lineTo(x + dx - .26, z + .2);
      g.lineTo(y + dx - .23, z + dz - .22);
      g.lineTo(y + .26, z + dz - .22);
      g.closePath();
      g.fill();
      g.strokeStyle = fan ? '#393c423a' : '#43413c3a';
      g.lineWidth = fan ? .31 : .45;
      g.stroke();
      g.strokeStyle = '#fffff33d';
      g.lineWidth = .29;
      g.beginPath();
      g.moveTo(x + dx - .72, z + .62);
      g.lineTo(x + .79, z + .59);
      g.lineTo(y + .78, z + dz - .72);
      g.stroke();
    }
    g.restore();
  }
}

// Older WebGL2 browsers have an ordinary canvas but no offscreen canvas.
// Prepare the same sheet before entering the synchronous model builder.
export async function prepareSheet() {
  if (sheet || typeof OffscreenCanvas !== 'undefined' || typeof document === 'undefined' || typeof createImageBitmap === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  paint(canvas);
  sheet = await createImageBitmap(canvas);
}

export function texture(m: Mason, x: number, y: number, w: number, h: number) {
  if (!sheet && typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(1024, 1024);
    paint(canvas);
    sheet = canvas.transferToImageBitmap();
  }
  if (sheet) m.tile(sheet, x, y, w, h, y >= 768);
}
