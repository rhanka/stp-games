import type { Action, InputEvent } from "../../core/contract";
import { followThumb, THUMB_SOFT, thumbPull, thumbTravel } from "../../core/input";
import { type Button, controlAt, type controlLayout } from "./hud";
import { clamp } from "./track";

export function createDrivingControls() {
  const keys = new Set<Action>();
  const buttons: [Button | null, Button | null] = [null, null];
  const onButton = [false, false];
  let thumb: 0 | 1 | undefined;
  let anchor = 0, y = 0, x = 0, aim = 0, steer = 0, travel = 54;
  const pressed = (button: Action) => keys.has(button) || buttons.includes(button as Button);

  return {
    pressed,
    get ring() { return thumb === undefined ? null : { x: anchor, y, pull: steer, travel }; },
    input(event: InputEvent, layout: ReturnType<typeof controlLayout>) {
      if (event.type === "action") {
        if (event.phase === "down") keys.add(event.action);
        else keys.delete(event.action);
        return;
      }
      if (event.type !== "pointer") return;
      const finger = event.finger ?? 0;
      if (event.phase === "down") {
        buttons[finger] = controlAt(layout, event.x, event.y);
        onButton[finger] = buttons[finger] !== null;
        if (!onButton[finger] && thumb === undefined) {
          thumb = finger;
          x = anchor = event.x;
          y = event.y;
          aim = 0;
        }
      } else if (event.phase === "move") {
        if (onButton[finger]) buttons[finger] = controlAt(layout, event.x, event.y);
        if (finger === thumb) {
          x = event.x;
          anchor = followThumb(anchor, x, travel);
        }
      } else {
        if (finger === thumb) thumb = undefined;
        buttons[finger] = null;
        onButton[finger] = false;
      }
    },
    fit(pixels: number, shortSide: number) {
      travel = thumbTravel(pixels, shortSide);
    },
    step(dt: number) {
      const arrows = Number(pressed("right")) - Number(pressed("left"));
      const target = thumb === undefined ? 0 : clamp((x - anchor) / travel, -1, 1);
      aim += (target - aim) * (1 - (1 - THUMB_SOFT.follow) ** (dt * 60));
      steer = arrows || (thumb === undefined ? 0 : thumbPull(aim));
      return { steer, brake: pressed("down") || pressed("secondary"), boost: pressed("primary") };
    },
  };
}
