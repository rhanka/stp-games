/** The help to drive: it holds the wheel a little when the machine is about to rub the barrier, and does nothing else. No line and no speed: who does not steer does not win. A slide that is asked for without a side takes that of the bend, and follows it: one thumb on the button is enough. */
import { clamp, sign } from './maths';
import { type Command, type Kart, TURN } from './state';
import { read, type Track, wrap } from './track';

/** Seconds that it looks ahead, share of the half road where it leaves the thumb alone, and the most that it takes of the wheel: less of a slide, which was asked for. */
const HELP = { ahead: 0.6, free: 0.55, most: 0.85, slide: 0.4 };

export function assist(command: Command, kart: Kart, track: Track): void {
  if (kart.air || kart.stun > 0 || kart.wet > 0) return;
  const bend = read(track.bend, wrap(track, kart.s + kart.vs * 0.25));
  if (command.slide && Math.abs(command.pull) < 10) {
    const side = kart.slide || (Math.abs(bend) > 1 / 90 ? sign(bend) : 0);
    if (kart.slide) {
      if (command.pull === 0) command.pull = Math.round(side * clamp((200 * (bend * side - TURN.slideFrom)) / (TURN.slideTo - TURN.slideFrom) - 100, -100, 100));
    } else if (command.pull === 0 || command.pull * side > 0) command.pull = side * 40; // never to the side that a light thumb does not ask
  }
  const at = wrap(track, kart.s + kart.vs * HELP.ahead * 0.6);
  const half = read(track.half, at) - 1;
  // Where it will be across the road if nothing changes.
  const there = kart.d + kart.vd * HELP.ahead + 0.5 * (kart.curve - read(track.bend, at)) * (kart.vs * HELP.ahead) ** 2;
  const share = clamp((Math.abs(there) / half - HELP.free) / (1.15 - HELP.free), 0, 1) * (kart.slide === 0 ? HELP.most : HELP.slide);
  const held = Math.round(command.pull * (1 - share) - sign(there) * 100 * share);
  // It softens what the thumb asks, down to nothing, and never turns it round. A wheel that nobody holds is brought back.
  command.pull = held * command.pull < 0 ? 0 : held;
}
