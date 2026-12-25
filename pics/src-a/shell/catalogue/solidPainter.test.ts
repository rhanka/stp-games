// The boxes that the games have made, on a graphics card that only counts what it is given.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { all, FakeElement, installPage, page } from '../testPage';
import type { Solid } from './solid';

const drawPrint = vi.hoisted(() => vi.fn((): unknown => null));
vi.mock('./painter', async (original) => ({ ...await original<object>(), drawPrint }));

const card = { lost: false, alive: 0, drawn: 0 };
const gl = new Proxy({} as Record<string, unknown>, {
  get: (_, name) => {
    if (name === 'isContextLost') return () => card.lost;
    if (name === 'getProgramParameter') return () => true;
    if (name === 'drawElements') return () => { card.drawn++; };
    if (/^create(Buffer|VertexArray|Texture)$/.test(String(name))) return () => ({ number: ++card.alive });
    if (/^delete(Buffer|VertexArray|Texture)$/.test(String(name))) return () => { card.alive--; };
    return /^[A-Z]/.test(String(name)) ? 1 : () => {};
  },
});
/** The canvas of the painter, the only one that asks for WebGL. */
let source: EventTarget;
const getContext = vi.fn(function (this: EventTarget, kind: string) {
  if (kind !== 'webgl2') return { drawImage() {} };
  source = this;
  return gl;
});
type Report = (isIntersecting?: boolean) => void;
const near = new Set<Report>();

installPage();
Object.assign(FakeElement.prototype, { getContext, clientWidth: 100 });
vi.stubGlobal('IntersectionObserver', class {
  report: Report;
  constructor(tell: (entries: { isIntersecting: boolean }[]) => void) { this.report = (isIntersecting = true) => tell([{ isIntersecting }]); }
  observe() {
    near.add(this.report);
    queueMicrotask(() => this.report());
  }
  unobserve() { near.delete(this.report); }
  disconnect() { near.delete(this.report); }
});
const { painted } = await import('../theme/painted');
const { pictures } = await import('./pictures');
const { paintSolid } = await import('./solidPainter');
const { Cover } = await import('./Cover');

const good: Solid = { room: [0, 0, 0, 0, 2, 5, 0, 1, 0], shapes: [['b', 1, 1, 1, 0.1]], parts: [[0, 0xffffff, 0, 0, 1, 0, 0, 0]], prints: [{} as never] };
const badShape = { ...good, shapes: [...good.shapes, null as never] };
const target = () => new FakeElement('canvas', '') as unknown as HTMLCanvasElement;
const drawn = () => all('canvas').map((canvas) => canvas.classes.has('cover-drawn'));
const show = (...ids: string[]) => act(() => render(ids.map((id) => h(Cover, { id, key: id })), page.root as unknown as Element));
const settle = () => new Promise((done) => { setTimeout(done, 60); });

let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  painted.value = {};
  pictures.value = { good, bad: badShape, other: good };
});
afterEach(async () => {
  await show();
  card.lost = false;
  errors.mockRestore();
});

it('gives back the memory of a box, also when a shape or a print is faulty, and says what was wrong', () => {
  expect(paintSolid(good, target(), 100)).toBe(true);
  const kept = card.alive; // the room and the maps of the shadows
  expect(paintSolid(good, target(), 100)).toBe(true);
  expect(card.alive).toBe(kept);
  expect(errors).not.toHaveBeenCalled();

  expect(paintSolid(badShape, target(), 100)).toBe(false);
  expect(card.alive).toBe(kept);
  const fault = new Error('a faulty print');
  drawPrint.mockReturnValueOnce(null).mockImplementationOnce(() => { throw fault; });
  expect(paintSolid({ ...good, prints: [...good.prints, ...good.prints] }, target(), 100)).toBe(false);
  expect(card.alive).toBe(kept);
  expect(errors).toHaveBeenCalledTimes(2);
  expect(errors).toHaveBeenLastCalledWith(fault);
});

it('draws a figure without the things that only the box has', () => {
  const count = (alone: boolean) => {
    card.drawn = 0;
    expect(paintSolid({ ...good, parts: [...good.parts, ...good.parts], behind: [0] }, target(), 100, alone)).toBe(true);
    return card.drawn;
  };
  // Each part in the two maps of the shadows, then in the picture, with the ground.
  expect([count(false), count(true)]).toEqual([7, 4]);
});

it('draws the boxes that wait behind a faulty one', async () => {
  await show('good', 'bad', 'other');
  await vi.waitFor(() => expect(drawn()).toEqual([true, false, true]));
});

it('draws a box when the context is back, and does not insist before', async () => {
  paintSolid(good, target(), 100);
  card.lost = true;
  await show('good');
  await settle();
  expect(drawn()).toEqual([false]);
  const asked = getContext.mock.calls.length;
  await settle();
  expect(getContext.mock.calls.length).toBe(asked);

  card.lost = false;
  source.dispatchEvent(new Event('webglcontextrestored'));
  await vi.waitFor(() => expect(drawn()).toEqual([true]));
});

it('draws a box that has left the screen before its turn, once it is near again', async () => {
  const frames: (() => void)[] = [];
  const next = async () => {
    await settle();
    frames.splice(0).forEach((run) => run());
  };
  const request = globalThis.requestAnimationFrame;
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
  try {
    await show('good');
    await next(); // asks for the painter
    await settle();
    const [report] = near;
    report(false);
    await next();
    expect(drawn()).toEqual([false]);
    report();
    await next();
    await next();
    expect(drawn()).toEqual([true]);
  } finally {
    vi.stubGlobal('requestAnimationFrame', request);
  }
});
