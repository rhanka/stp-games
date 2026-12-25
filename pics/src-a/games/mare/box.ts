/** The box: the two frogs face each other on their pads, and one pad sinks between them. */
import type { BoxKit } from '../../core/box';

export function drawBox({ room, ball, turned, rod, group }: BoxKit) {
  room({ ground: '#1f6474', far: '#123a4c', eye: [0, 2.5, 5], at: [0, 0.62, 0] });
  const pad = (x: number, z: number, size: number, color = '#86c24a') => turned([x, 0, z], [[0, 0], [size, 0], [size * 1.04, 0.07], [size * 0.92, 0.04], [0, 0.04]], color);
  const frog = (color: string, dark: string, red: boolean) => {
    const w = red ? 1.2 : 1;
    ball([0, 0.3, -0.05], [0.6 * w, 0.52, 0.7], color);
    ball([0, 0.26, 0.17], [0.42 * w, 0.4, 0.4], '#fff0c9');
    ball([0, 0.62, 0.12], [0.66 * w, 0.42, 0.54], color);
    for (const side of [-1, 1]) {
      ball([side * 0.32 * w, 0.2, -0.1], [0.26, 0.34, 0.5], dark);
      ball([side * 0.24 * w, 0.07, 0.36], [0.2, 0.08, 0.24], dark);
      ball([side * 0.19 * w, 0.84, 0.13], [0.24, 0.24, 0.22], color);
      ball([side * 0.19 * w, 0.86, 0.2], [0.17, 0.18, 0.14], '#ffffff');
      ball([side * 0.18 * w, 0.865, 0.265], [0.085, 0.1, 0.05], '#1b1a1c');
      rod([0, 0.555, 0.4], [side * 0.18 * w, 0.6, 0.35], 0.013, '#1b1a1c');
      if (red) for (const [y, z] of [[0.77, -0.02], [0.5, -0.2]]) ball([side * 0.2, y, z], 0.13, '#6a2415');
    }
    if (!red) for (let i = 0; i < 6; i++) ball([Math.cos(i * 1.047) * 0.11, 0.88, -0.02 + Math.sin(i * 1.047) * 0.11], [0.13, 0.1, 0.13], '#fffaf4');
    if (!red) ball([0, 0.92, -0.02], 0.12, '#f5b92e');
  };
  pad(-0.72, 0.2, 0.62);
  pad(0.8, 0, 0.62);
  pad(-0.05, -1.05, 0.5, '#9ad05c');
  pad(1.35, -1.3, 0.45);
  pad(-1.4, -1.1, 0.45);
  group({ at: [-0.72, 0.05, 0.2], turn: [0, 28, 0], scale: 1.1 }, () => frog('#3f9a48', '#2f7d3b', false));
  group({ at: [0.8, 0.05, 0], turn: [0, -28, 0], scale: 1.1 }, () => frog('#e2622a', '#b94818', true));
  group({ at: [0.1, 0, 1], turn: [22, 0, 14] }, () => pad(0, 0, 0.36));
  turned([0.1, 0, 1], [[0.5, 0], [0.53, 0.02], [0.56, 0]], '#bfe6ea');
}
