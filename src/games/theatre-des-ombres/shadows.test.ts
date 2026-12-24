// The hands on the walls, and a player who only hears what is said. What a real finger does on a real range is in play.e2e.ts.
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elephant } from './stages';
import { walls } from './walls';
import { all, type FakeElement, installPage, page } from '../../shell/testPage';
import type { Pose, Stage } from '../../shadows/shadow';

installPage();
vi.stubGlobal('matchMedia', () => ({ matches: true }));
const { Shadows } = await import('../../shadows/Shadows');

let pose: Pose = [];
const onPose = vi.fn();
const onFound = vi.fn();
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));
async function open(stage: Stage, start = stage.start) {
  render(null, page.root as unknown as Element);
  vi.clearAllMocks();
  pose = start;
  function Page() {
    const [now, setNow] = useState(start);
    return h(Shadows, { stage, pose: now, onFound, onPose: (next: Pose) => {
      onPose(next);
      setNow(pose = next);
    } });
  }
  render(h(Page, null), page.root as unknown as Element);
  await settle();
}
const send = async (element: FakeElement, type: string, more: object = {}) => {
  element.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, ...more }));
  await settle();
};
const things = () => all('div').filter((one) => one.getAttribute('role') === 'slider').map((one) => Object.assign(one, { setPointerCapture() {} }));
const range = () => all('input')[0];
const says = () => page.root.textContent.replaceAll('\u00a0', ' ');
/** The number that is read aloud, already rounded. */
const filled = () => Number(/Rempli à (\d+) %/.exec(says())![1]);

beforeEach(() => vi.clearAllMocks());

describe('a hand on the wall', () => {
  it('slides the lamp through its right place without stopping there: only letting go counts', async () => {
    await open(walls.swan);
    for (const place of [1, 2, 3, 4]) {
      range().value = String(place);
      await send(range(), 'input');
      expect(String(range().value)).toBe(String(place));
    }
    expect(onPose).not.toHaveBeenCalled();
    expect(onFound).not.toHaveBeenCalled();
    range().value = '3';
    await send(range(), 'input');
    await send(range(), 'change');
    expect(onPose.mock.calls).toEqual([[[3]]]);
    expect(onFound).toHaveBeenCalledTimes(1);
    expect(says()).toContain('La forme est remplie.');
  });

  it('puts the lamp back when the slide is taken away', async () => {
    await open(walls.swan);
    range().value = '3';
    await send(range(), 'input');
    await send(range(), 'pointercancel');
    expect(String(range().value)).toBe('0');
    expect(onPose).not.toHaveBeenCalled();
    expect(onFound).not.toHaveBeenCalled();
  });

  it('turns a thing with a finger, which counts once it is lifted', async () => {
    await open(elephant, [2, 0, 1]);
    const [pot] = things();
    await send(pot, 'pointerdown', { clientX: 100 });
    for (const clientX of [110, 130, 160, 200]) await send(pot, 'pointermove', { clientX });
    expect(onPose).not.toHaveBeenCalled();
    expect(onFound).not.toHaveBeenCalled();
    await send(pot, 'pointerup', { clientX: 200 });
    expect(onPose).toHaveBeenCalledTimes(1);
    expect(pose[0]).not.toBe(2);
  });

  it('leaves a thing as it was when the drag is taken away', async () => {
    await open(elephant, [2, 0, 1]);
    const [pot] = things();
    await send(pot, 'pointerdown', { clientX: 100 });
    await send(pot, 'pointermove', { clientX: 200 });
    await send(pot, 'pointercancel');
    await send(pot, 'pointerup', { clientX: 200 });
    expect(onPose).not.toHaveBeenCalled();
    expect(pose).toEqual([2, 0, 1]);
  });
});

describe.each(Object.entries({ elephant, ...walls }))('%s, for who does not see it', (_name, stage) => {
  /** One control to one of its places, with what a keyboard or a screen reader does. */
  const put = async (index: number, place: number) => {
    const { kind, says: places, name } = stage.controls[index];
    if (kind === 'turn') {
      const thing = things().find((one) => one.getAttribute('aria-label')?.replaceAll('\u00a0', ' ') === name.fr)!;
      while (!onFound.mock.calls.length && pose[index] !== place) await send(thing, 'keydown', { key: 'ArrowLeft' });
    } else if (kind === 'slide') {
      const slide = all('input')[stage.controls.slice(0, index).filter((one) => one.kind === 'slide').length];
      slide.value = String(place);
      await send(slide, 'input');
      await send(slide, 'change');
    } else if (place !== pose[index]) {
      const buttons = all('button').filter((one) => /g-shadow-(thing|switch)/.test(one.getAttribute('class') ?? ''));
      await send(buttons[kind === 'pick' ? place - 1 : index], 'click');
    }
    expect(places.length).toBeGreaterThan(1);
  };

  it('is found from the numbers that are said, each control tried at all its places', async () => {
    await open(stage);
    for (let round = 0; round < 3 && !onFound.mock.calls.length; round++) for (const [index, { kind, says: places }] of stage.controls.entries()) {
      let best = { place: pose[index], filled: filled() };
      for (let place = kind === 'pick' ? 1 : 0; place < places.length && !onFound.mock.calls.length; place++) {
        await put(index, place);
        if (filled() > best.filled) best = { place, filled: filled() };
      }
      if (!onFound.mock.calls.length) await put(index, best.place);
    }
    expect(onFound).toHaveBeenCalledTimes(1);
    expect(pose).toEqual(stage.goal);
    expect(says()).toContain('La forme est remplie.');
  });
});
