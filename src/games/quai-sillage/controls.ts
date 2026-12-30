import type { Action, InputEvent } from "../../core/contract";
import { followThumb, THUMB_SOFT, thumbPull, thumbTravel } from "../../core/input";
import { type Button, controlAt, type controlLayout } from "./hud";
import { clamp } from "./track";

// At full digital lock, the tyres are at the clean cornering limit.
const DIGITAL_LOCK = 0.72;
const DIGITAL_RAMP = 6;
const groupOf = (button: Button | null) =>
  button === null ? "road" : button === "left" || button === "right" ? "steering" : "pedals";

interface Touch {
  x: number;
  y: number;
  button: Button | null;
  group: ReturnType<typeof groupOf>;
  order: number;
}

export function createDrivingControls() {
  const keys = new Map<Action, { count: number; order: number }>();
  const touches = new Map<number, Touch>();
  let order = 0;
  let thumb: Touch | undefined;
  let anchor = 0, ringY = 0, aim = 0, digital = 0, travel = 54;
  const pressed = (button: Action) => keys.has(button) || [...touches.values()].some(touch => touch.button === button);
  const lastPress = (button: "left" | "right") => {
    let latest = keys.get(button)?.order ?? 0;
    for (const touch of touches.values()) if (touch.button === button) latest = Math.max(latest, touch.order);
    return latest;
  };
  const chooseThumb = () => {
    if (thumb) return;
    thumb = [...touches.values()].find(touch => touch.group === "road");
    if (thumb) {
      anchor = thumb.x;
      ringY = thumb.y;
      aim = 0;
    }
  };

  return {
    pressed,
    get ring() { return thumb ? { x: anchor, y: ringY, pull: thumbPull(aim), travel } : null; },
    cancelTouches() {
      touches.clear();
      thumb = undefined;
      if (!keys.has("left") && !keys.has("right")) digital = 0;
    },
    input(event: InputEvent, layout: ReturnType<typeof controlLayout>) {
      if (event.type === "action") {
        const held = keys.get(event.action);
        if (event.phase === "down") keys.set(event.action, { count: (held?.count ?? 0) + 1, order: ++order });
        else if (held && held.count > 1) held.count--;
        else keys.delete(event.action);
        return;
      }
      if (event.type !== "pointer") return;
      const { finger = 0, x, y } = event;
      const touch = touches.get(finger);
      if (event.phase === "up" || event.phase === "cancel") {
        touches.delete(finger);
        if (touch === thumb) thumb = undefined;
      } else if (event.phase === "down") {
        const button = controlAt(layout, x, y);
        if (touch === thumb) thumb = undefined;
        touches.set(finger, { x, y, button, group: groupOf(button), order: ++order });
      } else if (touch) {
        touch.x = x;
        touch.y = y;
        if (touch.group !== "road") {
          const button = controlAt(layout, x, y);
          const next = groupOf(button) === touch.group ? button : null;
          if (next !== touch.button) touch.order = ++order;
          touch.button = next;
          if (!thumb && touch.group === "pedals" && y < layout.down.y - layout.down.height / 4) touch.group = "road";
        }
        if (touch === thumb) anchor = followThumb(anchor, x, travel);
      }
      chooseThumb();
    },
    fit(pixels: number, shortSide: number) {
      travel = thumbTravel(pixels, shortSide);
    },
    step(dt: number) {
      const left = lastPress("left"), right = lastPress("right");
      const target = Math.sign(right - left) * DIGITAL_LOCK;
      digital += clamp(target - digital, -DIGITAL_RAMP * dt, DIGITAL_RAMP * dt);
      const pull = thumb ? clamp((thumb.x - anchor) / travel, -1, 1) : 0;
      aim += (pull - aim) * (1 - (1 - THUMB_SOFT.follow) ** (dt * 60));
      const steer = left || right || !thumb ? digital : thumbPull(aim);
      return { steer, brake: pressed("down") || pressed("secondary"), boost: pressed("primary") };
    },
  };
}
