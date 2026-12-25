import { describe, expect, it } from 'vitest';
import { createWheel, type Wheel } from './controls';
import './later';
import { LATER } from './ways';

const { boutons, expert } = LATER.drives!;

const at = (phase: 'down' | 'move' | 'up', x: number, y = 300, finger: 0 | 1 = 0) => ({ type: 'pointer', phase, x, y, finger }) as const;
const key = (action: 'left' | 'right' | 'primary' | 'secondary', phase: 'down' | 'up' = 'down') => ({ type: 'action', action, phase }) as const;
/** The command after some steps. */
const after = (wheel: Wheel, steps: number) => { for (let i = 1; i < steps; i++) wheel.step(0); return { ...wheel.step(0) }; };

describe('the thumb', () => {
  it('steers from where it was put down, softly near the middle, and never slides however far it pulls', () => {
    const wheel = createWheel();
    wheel.input(at('down', 80));
    expect(after(wheel, 20)).toMatchObject({ pull: 0, slide: false, held: true });
    // A hand that trembles.
    wheel.input(at('move', 80 + wheel.travel * 0.07));
    expect(after(wheel, 20).pull).toBe(0);
    wheel.input(at('move', 80 + wheel.travel / 2));
    expect(after(wheel, 20).pull).toBeGreaterThan(25);
    expect(after(wheel, 20).pull).toBeLessThan(50);
    wheel.input(at('move', 80 + wheel.travel * 3));
    for (let i = 0; i < 300; i++) expect(wheel.step(0).slide).toBe(false);
    expect(after(wheel, 1).pull).toBe(100);
    // The anchor has followed: the other side is one travel away from the middle, not four.
    wheel.input(at('move', 80 + wheel.travel));
    expect(after(wheel, 30).pull).toBe(-100);
  });

  it('is as long on every glass, a little longer on a large one', () => {
    const wheel = createWheel();
    const travels = [[1.07, 360], [0.73, 360], [1.46, 720]].map(([pixels, short]) => (wheel.fit(pixels, short), wheel.travel * pixels));
    expect(travels.map(Math.round)).toEqual([54, 54, 84]);
  });

  it('slides with the button of the other thumb, as long as it is held', () => {
    const wheel = createWheel();
    const { slide } = wheel.buttons;
    wheel.input(at('down', 80));
    wheel.input(at('move', 50));
    wheel.input(at('down', slide.x, slide.y, 1));
    expect(after(wheel, 12)).toMatchObject({ slide: true });
    expect(after(wheel, 1).pull).toBeLessThan(-20);
    wheel.input(at('up', slide.x, slide.y, 1));
    expect(after(wheel, 1).slide).toBe(false);
  });

  it('slides alone with two taps, the second one held, and not with a thumb that only comes back', () => {
    const wheel = createWheel();
    const tap = (steps: number, wait: number) => {
      wheel.input(at('down', 80));
      after(wheel, steps);
      wheel.input(at('up', 80));
      after(wheel, wait);
      wheel.input(at('down', 82));
      const { slide } = after(wheel, 5);
      wheel.input(at('up', 82));
      after(wheel, 60);
      return slide;
    };
    expect(tap(6, 6)).toBe(true);
    expect(after(wheel, 1).slide).toBe(false);
    expect(tap(60, 6), 'a long touch, then again').toBe(false);
    expect(tap(6, 40), 'much later').toBe(false);
    // A thumb that steered, came back to the middle, left, and is there again at once.
    wheel.input(at('down', 80));
    wheel.input(at('move', 80 + wheel.travel * 0.5));
    after(wheel, 3);
    wheel.input(at('move', 80));
    after(wheel, 3);
    wheel.input(at('up', 80));
    after(wheel, 4);
    wheel.input(at('down', 80));
    expect(after(wheel, 5).slide).toBe(false);
    wheel.input(at('up', 80));
    after(wheel, 60);
    // A thumb that steered, left, and comes back at once.
    wheel.input(at('down', 80));
    wheel.input(at('move', 120));
    after(wheel, 5);
    wheel.input(at('up', 120));
    after(wheel, 4);
    wheel.input(at('down', 80));
    expect(after(wheel, 5).slide).toBe(false);
  });

  it('turns a little for a quick swipe, and slides for a moment for a tap on the button', () => {
    const wheel = createWheel();
    wheel.input(at('down', 168));
    wheel.input(at('move', 90));
    wheel.input(at('up', 90));
    expect(after(wheel, 24)).toMatchObject({ pull: -60, slide: false });
    expect(after(wheel, 10).pull).toBe(0);
    const { slide } = wheel.buttons;
    wheel.input(at('down', slide.x, slide.y));
    wheel.input(at('up', slide.x, slide.y));
    expect(after(wheel, 30).slide).toBe(true);
    expect(after(wheel, 10).slide).toBe(false);
  });

  // The flick of Expert asks for a longer pull, and gives a full slide: it must not come when one straightens a bend and lifts before or past the middle.
  const straightened = [
    { name: 'a long bend, lifted before home', read: [100], unread: [20], way: 0 },
    { name: 'a bend, lifted a little past home', read: [40], unread: [-15], way: 0 },
    { name: 'a long bend, lifted just past its anchor', read: [100], unread: [40, 30], way: 0 },
  ];
  it.each([{ drive: 'Thumb', create: createWheel, part: 47, more: [] }, { drive: 'Expert', create: expert, part: 60, more: straightened }])('loses no swipe on a slow device, and turns for no thumb that goes out and back, stops or only rolls: $drive', ({ create, part, more }) => {
    // Where the thumb is at each step, then its places between the last step and the moment when it leaves, to one side; and where the kart turns.
    const cases = [
      { name: 'a swipe after a rest', read: [0], unread: [22, 45, 68, 90], way: 1 },
      { name: 'the same in one stretch', read: [0], unread: [90], way: 1 },
      { name: 'at once in one stretch', read: [], unread: [90], way: 1 },
      // A quick touch is measured from where it came down, not from the anchor that has followed it.
      { name: 'out and part back at once', read: [], unread: [90, part], way: 1 },
      { name: 'farther out, and back past its anchor at once', read: [], unread: [130, 60], way: 0 },
      { name: 'a roll after a rest', read: [0], unread: [12], way: 0 },
      { name: 'far out and back after a rest', read: [0], unread: [60, 130, 60, 4], way: 0 },
      { name: 'far out and back at once', read: [], unread: [60, 130, 60, 4], way: 0 },
      { name: 'a pull to one side, then a swipe to the other', read: [-30], unread: [0, 45, 90], way: 1 },
      { name: 'a whole pull that comes back to rest', read: [54], unread: [20, 0], way: 0 },
      { name: 'a longer one, which its anchor had followed', read: [100], unread: [40, 0], way: 0 },
      { name: 'a slow pull up to the end', read: [10, 20, 30, 40, 50], unread: [54], way: 0 },
      ...more,
    ];
    // The game plays up to six steps in one frame, whatever its length, and the touches come between two frames.
    for (const frame of [17, 80, 100, 160, 250]) for (const side of [1, -1]) for (const moved of [true, false]) for (const { name, read, unread, way } of cases) {
      const wheel = create();
      const play = () => after(wheel, Math.min(6, Math.round(frame * 0.06)));
      wheel.input(at('down', 168));
      for (const far of read) { wheel.input(at('move', 168 + side * far)); for (let time = 0; time < 400; time += frame) play(); }
      // A slow browser can tell the last place with the `up` alone.
      for (const far of moved ? unread : unread.slice(0, -1)) wheel.input(at('move', 168 + side * far));
      wheel.input(at('up', 168 + side * unread[unread.length - 1]));
      expect(Math.sign(play().pull) * side + 0, `${name}, frames of ${frame} ms, side ${side}, last move told ${moved}`).toBe(way);
      for (let i = 0; i < 40; i++) play();
      expect(play().pull).toBe(0);
    }
  });

  it('slides for the second of two taps only once it rests, and forgets the gestures of a finger that is taken away', () => {
    const wheel = createWheel();
    const tap = (wait: number) => {
      wheel.input(at('down', 80));
      after(wheel, 5);
      wheel.input(at('up', 80));
      after(wheel, wait);
    };
    // Two corrections, one after the other: the second one moves at once.
    tap(5);
    wheel.input(at('down', 80));
    wheel.step(0);
    wheel.input(at('move', 80 + wheel.travel * 0.4));
    expect(after(wheel, 1).slide).toBe(false);
    expect(after(wheel, 30).slide).toBe(false);
    wheel.input(at('up', 80));
    after(wheel, 60);
    tap(5);
    wheel.input(at('down', 80));
    expect(after(wheel, 3).slide).toBe(false);
    expect(after(wheel, 2).slide).toBe(true);
    wheel.input({ type: 'pointer', phase: 'cancel', x: 80, y: 300, finger: 0 });
    expect(after(wheel, 1).slide).toBe(false);
    const { slide } = wheel.buttons;
    wheel.input(at('down', slide.x, slide.y, 1));
    expect(after(wheel, 2).slide).toBe(true);
    wheel.input({ type: 'pointer', phase: 'cancel', x: slide.x, y: slide.y, finger: 1 });
    expect(after(wheel, 1).slide).toBe(false);
  });

  it('uses what one holds with a quick push up, once, and nothing when it only drifts', () => {
    const wheel = createWheel();
    wheel.input(at('down', 80));
    let uses = 0;
    for (let i = 1; i <= 25; i++) {
      wheel.input(at('move', 80, 300 - Math.min(48, i * 8)));
      uses += Number(wheel.step(0).use);
    }
    expect(uses).toBe(1);
    const slow = createWheel();
    slow.input(at('down', 80));
    for (let i = 1; i <= 100; i++) {
      slow.input(at('move', 80 + 20 * Math.sin(i / 9), 300 - i));
      expect(slow.step(0).use).toBe(false);
    }
  });

  it('steers where a button is hidden', () => {
    const wheel = createWheel();
    wheel.shown.use = wheel.shown.slide = false;
    for (const { x, y } of [wheel.buttons.use, wheel.buttons.slide]) {
      wheel.input(at('down', x, y));
      expect(wheel.ring).toMatchObject({ x, y });
      expect(wheel.step(0)).toMatchObject({ use: false, slide: false });
      wheel.input(at('up', x, y));
    }
  });
});

it('drives with the keys in each way to drive', () => {
  for (const make of [createWheel, boutons, expert]) {
    const wheel = make();
    wheel.input(key('left'));
    expect(after(wheel, 12).pull).toBe(-100);
    wheel.input(key('right'));
    expect(after(wheel, 1).pull).toBeGreaterThan(0); // the latest one, at once
    wheel.input(key('right', 'up'));
    expect(after(wheel, 1).pull).toBeLessThan(0);
    wheel.input(key('primary'));
    wheel.input(key('secondary'));
    expect(after(wheel, 1)).toMatchObject({ slide: true, use: true });
  }
});

it('drives with two buttons: a thumb glides from one to the other, and nothing else steers', () => {
  const wheel = boutons();
  const { left, right, slide, use } = wheel.buttons;
  // Before the start the two others are hidden: a finger there does nothing, and is not a thumb that waits for the green light.
  wheel.shown.slide = wheel.shown.use = false;
  for (const { x, y } of [slide, use]) {
    wheel.input(at('down', x, y));
    wheel.input(at('move', x - 60, y));
    expect(after(wheel, 12)).toEqual({ pull: 0, slide: false, use: false, held: false });
    wheel.input(at('up', x - 60, y));
  }
  wheel.shown.slide = wheel.shown.use = true;
  wheel.input(at('down', left!.x, left!.y));
  expect(after(wheel, 12).pull).toBe(-100);
  wheel.input(at('move', right!.x, right!.y));
  expect(after(wheel, 12).pull).toBe(100);
  wheel.input(at('down', slide.x, slide.y, 1));
  expect(after(wheel, 12)).toMatchObject({ pull: 100, slide: true });
  wheel.input(at('up', right!.x, right!.y));
  wheel.input(at('up', slide.x, slide.y, 1));
  expect(after(wheel, 12)).toMatchObject({ pull: 0, slide: false, held: false });
  // The finger of the slide that glides over an arrow does not steer, and the one that steers does not slide.
  wheel.input(at('down', slide.x, slide.y, 1));
  wheel.input(at('move', right!.x, right!.y, 1));
  expect(after(wheel, 12)).toMatchObject({ pull: 0, slide: true });
  wheel.input(at('up', right!.x, right!.y, 1));
  wheel.input(at('down', right!.x, right!.y));
  wheel.input(at('move', slide.x, slide.y));
  expect(after(wheel, 40)).toMatchObject({ pull: 100, slide: false });
  wheel.input(at('up', slide.x, slide.y));
  after(wheel, 40);
  wheel.input(at('down', 168, 120));
  wheel.input(at('move', 230, 120));
  expect(after(wheel, 12)).toMatchObject({ pull: 0, slide: false });
});
