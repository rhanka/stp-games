import { createRandom } from '../../../../core/random';

// Only the detailed streets use this part of the sheet. All the zinc
// panels in the basic drawing sample the first 128 rows.
export function* paving(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
  const fill = (colour: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  yield* granite(g);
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
function* granite(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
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
      if (j === -1) yield;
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
