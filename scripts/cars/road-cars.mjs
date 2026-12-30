// Translate the approved road-car materials to the race renderer's palette.
export const roadCars = {
  ternik: { scale: 1.04, centre: 0.025, color: [213, 74, 42] },
  orvane: { scale: 1, centre: -0.075, color: [83, 127, 186] },
  'cadrin-gt': { scale: 1, centre: -0.035, color: [153, 52, 80] },
  sorell: { scale: 0.98, centre: -0.125, color: [161, 166, 138] },
  ioneve: { scale: 1.02, centre: -0.075, color: [52, 164, 153] },
};

const satin = (color) => ['satin', color];
const steel = (color) => ['steel', color];
const dark = satin([30, 34, 42]);
const paint = (car) => ['enamel', car.color];
const intake = satin([27, 31, 36]);
const emitted = (color, glow) => ['ceramic', color, glow];
const tyre = new Set(['Tyre', 'Tread_Sport', 'Tread_Car', 'Sidewall']);
const rolling = /\/Wheel_(FL|FR|RL|RR)$/;

export function roadWheel(path, material) {
  return rolling.test(path) && tyre.has(material);
}

export function keepRoadMaterial(material) {
  // All source images are omitted, including plates, sidewall lettering and displays.
  return !/^(Plate|Screens|Lens)/.test(material);
}

export function plateMount(id, material, x, z) {
  if (material !== 'Plastic') return false;
  const { scale, centre } = roadCars[id];
  return Math.abs(x / scale) < 0.265 && Math.abs(z / scale - centre) > 1.98;
}

export function roadFinish(id, material, path, x, y, z) {
  const car = roadCars[id];
  const wheelSlot = (z < 0 ? 2 : 4) + Number(x > 0);
  const slot = rolling.test(path) ? wheelSlot : 0;
  if (material.startsWith('Glass')) {
    return [1, ['glass', material === 'Glass' ? [85, 116, 139, 170] : [55, 79, 98, 217]]];
  }
  const front = z < (car.centre - 2.20) * car.scale;
  const central = Math.abs(x) < 0.50 && y < 0.67;
  const grille = /^(Grille_Frame|Mesh_)/.test(material);
  if (front && central && ((id === 'orvane' && (grille || material === 'Piano'))
    || (id === 'cadrin-gt' && (grille || material === 'Chrome')))) {
    return [0, paint(car)];
  }
  let finish = dark;
  if (material.startsWith('Paint_')) finish = paint(car);
  else if (material === 'Gap' && id === 'sorell' && front && Math.abs(x) < 0.62) finish = intake;
  else if (material === 'Gap' && y > 0.32) {
    finish = ['enamel', car.color.map((channel) => Math.round(channel * 0.66 + 10))];
  }
  else if (tyre.has(material)) finish = ['rubber', material.startsWith('Tread') ? [36, 40, 46] : [32, 35, 41]];
  else if (material === 'LED_Red') {
    finish = id === 'sorell' && y < 0.893 ? satin([100, 25, 37]) : tail([255, 32, 43], 0.90);
  }
  else if (material === 'Lamp_Red') finish = tail([185, 29, 44], 0.42);
  else if (material === 'Lamp_RedDark') finish = satin([112, 17, 33]);
  else if (material === 'LED') finish = emitted([206, 233, 255], 0.86);
  else if (material === 'Lamp_Amber') finish = emitted([230, 108, 30], 0.29);
  else if (material === 'Reflector') finish = emitted([151, 28, 42], 0.17);
  else if (id === 'sorell' && /^Grille_Frame/.test(material)) finish = satin([63, 67, 66]);
  else if (id === 'sorell' && front && material === 'Chrome') finish = satin([69, 73, 70]);
  else if (material === 'Plastic' && slot === 0 && y > 0.42 && Math.abs(z - car.centre) < 1.89) {
    finish = satin(car.color.map((channel) => Math.round(channel * 0.51 + 20)));
  }
  else if (/^(Chrome|Mirror$|Projector)/.test(material)) finish = steel([150, 162, 176]);
  else if (/^(Steel|Disc|Bolt|Cast|Exhaust|Pedal)/.test(material)) finish = steel([107, 112, 116]);
  else if (material === 'Alloy') finish = steel([152, 160, 168]);
  else if (material.startsWith('Alloy')) finish = steel([88, 97, 110]);
  else if (material === 'Caliper_Red') finish = satin([172, 50, 41]);
  else if (material.includes('Cream')) finish = satin([117, 95, 73]);
  else if (/^(Skin|Seat|Trim|Headliner)/.test(material)) finish = satin([55, 53, 51]);
  else if (grille) finish = intake;
  return [slot, finish];
}

const tail = (color, glow) => ['ceramic', color, glow, 0, true];

// Two slots in the sedan's painted panel, and a single intake across the coupé.
export function roadGrille(id) {
  const sport = id === 'orvane';
  if (!sport && id !== 'cadrin-gt') return [];
  const spans = sport ? [[-0.40, 0.40, 0.521], [-0.34, 0.34, 0.302]] : [[-0.47, 0.47, 0.449]];
  const { centre, scale } = roadCars[id];
  const panelDepth = (x) => centre - 2.332 + 0.36 * x * x;
  const grille = spans.map(([from, to, y]) => {
    const points = [], normals = [], indices = [];
    const segments = 8;
    for (let i = 0; i <= segments; i++) {
      const x = from + (to - from) * i / segments;
      const z = (sport ? panelDepth(x) - 0.007 : centre - 2.353 + 0.33 * x * x) * scale;
      const height = i === 0 || i === segments ? 0.011 : sport ? 0.034 : 0.117;
      points.push(x * scale, (y - height) * scale, z, x * scale, (y + height) * scale, z);
      normals.push(0, 0, -1, 0, 0, -1);
      const a = i * 2;
      if (i < segments) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    return { slot: 0, finish: intake, points: Float32Array.from(points), normals: Float32Array.from(normals),
      indices: Uint32Array.from(indices), uv: new Float32Array(points.length / 3 * 2), preserve: true };
  });
  if (sport) {
    const points = [], normals = [], indices = [];
    for (let i = 0; i <= 20; i++) {
      const x = (i / 10 - 1) * 0.48;
      const end = (Math.abs(x) / 0.48) ** 6;
      const z = panelDepth(x);
      points.push(x, 0.193 + end * 0.11, z, x, 0.654 - end * 0.10, z);
      normals.push(x * 0.72, 0, -1, x * 0.72, 0, -1);
      const a = i * 2;
      if (i < 20) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    grille.push({ slot: 0, finish: paint(roadCars[id]), points: Float32Array.from(points), normals: Float32Array.from(normals),
      indices: Uint32Array.from(indices), uv: new Float32Array(points.length / 3 * 2), preserve: true });
  }
  return grille;
}
