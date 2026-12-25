import { createStageCamera } from '../../gl3d/stage';
import { type Box, type Layout, inside } from '../../tiles/layout';
import { ease } from '../../tiles/numbers';
import { capacity, type Move, type State, uncover, visible } from './rules';

export const pitch = 0.2;
export const unit = 60;
export function plan(layout: Layout, count: number) {
  const { board, width, height, wide } = layout;
  const rows = wide || count <= 8 ? 2 : 3;
  const columns = Math.ceil(count / rows);
  const step = board.width / columns;
  const rise = board.height / (rows + 0.45);
  const layer = Math.min(rise / 6.45, step / 2.8);
  const radius = Math.min(step * 0.35, layer * 1.35);
  const spots = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const across = Math.min(count - row * columns, columns);
    const x = board.x + board.width / 2 + (i % columns - (across - 1) / 2) * step;
    const y = board.y + board.height - (rows - row - 0.12) * rise;
    return { x, y, row, area: { x: x - step / 2, y, width: step, height: rise * 0.88 } };
  });
  const hit = (x: number, y: number) => spots.findIndex(p => inside(p.area, x, y, 0.04 * Math.min(rise, step)));
  const camera = createStageCamera({ width, height }, { pitch, yaw: 0, lens: 0, x: width / 2, y: height / 2, scale: unit });
  const field = ({ x, y, width: w, height: h }: Box) => [x, y, x + w, y, x + w, y + h, x, y + h];
  return { layer, radius, spots, columns, rise, hit, camera, field: field(board), layout };
}
export type Plan = ReturnType<typeof plan>;
export interface Flight extends Move { before: State; amount: number; time: number }
export const flowTime = (f: Flight) => 0.12 + f.amount * 0.115;
export const duration = (f: Flight) => 0.53 + flowTime(f);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/** Coordinates in the plane of the rack. The mouth pivots about its lower
 * lip while the stream runs. The last grains land after the jar turns back. */
export function poses(p: Plan, state: State, flight?: Flight) {
  const { layer, radius } = p;
  const s = flight?.before ?? state;
  const jars = p.spots.map(({ x, y, area, row }, i) => {
    const size = capacity(s, i);
    const foot = y + area.height - layer * 0.35;
    const narrow = i === s.neck;
    const sand = visible(s.jars[i]);
    return { x, foot, row, size, narrow, sand, fill: sand.length, turn: 0, lift: 0, scale: 1, heap: 0,
      height: (size + 0.58) * layer, mouth: radius * (narrow ? 0.46 : 0.94) };
  });
  const grains: { x: number; y: number; radius: number; light: boolean }[] = [];
  if (flight) {
    const { from, to, time, amount } = flight;
    const a = jars[from], b = jars[to];
    const flow = flowTime(flight);
    const running = time - 0.24;
    const sent = clamp(running / flow);
    const landed = clamp((running - 0.085) / flow);
    const lift = ease(clamp(Math.min(time / 0.24, (duration(flight) - time) / 0.205)));
    const side = b.x < p.layout.width / 2 ? -1 : 1;
    const scale = 1 - lift * 0.26;
    const turn = lift * side * (1.42 + 0.28 * sent);
    const lip = b.foot - b.height - layer * 0.78;
    const edge = side * a.mouth * 0.73;
    const dx = scale * (a.height * Math.sin(turn) + edge * Math.cos(turn));
    const dy = scale * (a.height * Math.cos(turn) - edge * Math.sin(turn));
    a.x += (b.x - dx - a.x) * lift;
    a.foot += (lip + dy - a.foot) * lift - layer * 1.6 * lift * (1 - lift);
    a.turn = turn;
    a.lift = lift;
    a.scale = scale;
    a.fill -= amount * sent;
    if (sent === 1) a.sand = visible(uncover(s.jars[from], amount));
    b.sand += s.jars[from].at(-1)!.repeat(amount);
    b.fill += amount * landed;
    b.heap = Math.min(1, landed * 7) * clamp(1 - (running - flow - 0.085) / 0.18);
    const end = b.foot - layer * (b.fill + 0.38 * b.heap);
    for (let i = 0; i < 40; i++) {
      const t = ((time * 1000 + i * 13) % 85) / 85;
      const left = running - t * 0.085;
      if (left < 0 || left > flow) continue;
      grains.push({ x: b.x + Math.sin(i * 12.19) * layer * (0.045 + 0.067 * t),
        y: lip + (end - lip) * t * (0.42 + 0.58 * t), radius: layer * (0.04 + (i % 3) * 0.016), light: i % 4 === 0 });
    }
  }
  return { jars, grains };
}
export type Jar = ReturnType<typeof poses>['jars'][number];
