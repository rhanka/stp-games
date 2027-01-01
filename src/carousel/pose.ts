export interface Pose {
  angle: number;
  place: number;
  size: number;
}

export function slotPose(offset: number, spacing: number, yaw: number, turn: number, shrink: number): Pose {
  return {
    angle: yaw - offset * turn,
    place: offset * spacing,
    size: 1 - shrink * Math.min(1, Math.abs(offset)),
  };
}

interface Sample {
  value: number;
  speed: number;
}

// Cubic with the starting velocity and zero velocity at the destination. Time is in ms.
export function glide(from: Sample, to: number, elapsed: number, duration: number): Sample {
  if (elapsed <= 0) return from;
  if (elapsed >= duration) return { value: to, speed: 0 };
  const t = elapsed / duration;
  const left = 1 - t;
  const distance = to - from.value;
  return {
    value: from.value + distance * t * t * (3 - 2 * t) + from.speed * elapsed * left * left,
    speed: left * (6 * distance * t / duration + from.speed * (1 - 3 * t)),
  };
}

// Native scroll supplies ordinary movement. Bridge an instant move from the last painted position.
export function previewTravel() {
  let last = { value: 0, speed: 0 };
  let time: number | undefined;
  let target = 0;
  let bridge: { from: Sample; at: number; duration: number } | undefined;
  return (position: number, now: number, instant: boolean) => {
    if (instant || time === undefined) bridge = undefined;
    else if (position !== target && (bridge || Math.abs(position - last.value) > 0.45)) {
      const from = bridge ? glide(bridge.from, target, now - bridge.at, bridge.duration) : last;
      bridge = { from, at: now, duration: 240 * Math.max(1, Math.abs(position - from.value)) };
    }
    target = position;
    const elapsed = bridge ? now - bridge.at : 0;
    last = bridge ? glide(bridge.from, target, elapsed, bridge.duration) : {
      value: position,
      speed: !instant && time !== undefined && now > time ? (position - last.value) / (now - time) : 0,
    };
    if (bridge && elapsed >= bridge.duration) bridge = undefined;
    time = now;
    return { place: last.value, moving: bridge !== undefined };
  };
}
