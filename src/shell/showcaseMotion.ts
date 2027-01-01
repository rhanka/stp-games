import { glide, type Pose } from '../carousel/pose';

const rest: Pose = { angle: 0, place: 0, size: 1 };
const still: Pose = { angle: 0, place: 0, size: 0 };
const edge = (side: number): Pose => ({ angle: -0.18 * side, place: side, size: 0.84 });
// Leave time for frame scheduling at 30 fps within the 260 ms handoff.
const LEAVE = 115;
const ENTER = 80;

function glidePose(from: Pose, speed: Pose, to: Pose, elapsed: number, duration: number) {
  return {
    angle: glide({ value: from.angle, speed: speed.angle }, to.angle, elapsed, duration),
    place: glide({ value: from.place, speed: speed.place }, to.place, elapsed, duration),
    size: glide({ value: from.size, speed: speed.size }, to.size, elapsed, duration),
  };
}

export function showcaseMotion(initial: number, count: number) {
  let index = initial;
  let wanted = index;
  let side = 1;
  let pose = rest;
  let speed = still;
  let move: { from: Pose; speed: Pose; to: Pose; start: number; duration: number } | undefined;
  const start = (to: Pose, now: number, duration: number) => {
    move = { from: pose, speed, to, start: now, duration };
  };
  return (next: number, now: number, instant: boolean, direction = 1) => {
    if (instant) {
      index = wanted = next;
      pose = rest;
      speed = still;
      move = undefined;
    } else if (next !== wanted) {
      const diff = next - wanted;
      const step = direction * Math.sign(count > 2 && Math.abs(diff) === count - 1 ? -diff : diff);
      wanted = next;
      if (next === index) start(rest, now, ENTER);
      else if (!move || move.to === rest) {
        side = step;
        start(edge(-side), now, LEAVE);
      }
    }
    if (move && now >= move.start + move.duration) {
      if (index !== wanted) {
        index = wanted;
        pose = edge(side);
        speed = still;
        start(rest, move.start + move.duration, ENTER);
      } else {
        pose = rest;
        speed = still;
        move = undefined;
      }
    }
    if (move) {
      const { angle, place, size } = glidePose(move.from, move.speed, move.to, now - move.start, move.duration);
      pose = { angle: angle.value, place: place.value, size: size.value };
      speed = { angle: angle.speed, place: place.speed, size: size.speed };
      if (now >= move.start + move.duration) move = undefined;
    }
    return { index, pose, moving: !!move };
  };
}
