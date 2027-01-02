import { h, render } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { signal } from '@preact/signals';
import { expect, it, vi } from 'vitest';
import type { CarouselProps } from '../../carousel/Carousel';
import type { RoundOptions } from '../../core/contract';
import { click, installPage, one, page } from '../../shell/testPage';

vi.mock('./SelectionStage', () => ({ SelectionStage: () => null }));
const snap = vi.fn();
vi.mock('../../carousel/Carousel', () => ({
  Carousel: ({ control, details, index = 0, listKey, onPosition, onSettle }: CarouselProps) => {
    useLayoutEffect(() => {
      let settled = index;
      if (!control) return;
      control.current = {
        get index() { return settled; },
        get position() { return settled; },
        go: snap,
        next() { settled = 1; },
        previous() {},
        refresh() {},
        destroy() {},
      };
    }, [listKey]);
    return [details, h('button', { onClick: () => { control?.current?.next(); onPosition?.(1); onSettle?.(1); } }, 'Next card'),
      h('button', { onClick: () => onPosition?.(0.6) }, 'Move card')];
  },
}));
const part = signal('waiting');
const askPart = vi.fn(async (..._args: unknown[]) => {});
vi.mock('../../shell/loading/opening', () => ({
  openings: { part: () => part, askPart: (...args: unknown[]) => askPart(...args) },
}));

installPage();
vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
Object.assign(window, { clearTimeout });
const { Selection } = await import('./Selection');
const { default: selection } = await import('./selection');
const { SPRINT, sprintSeed, sprintVisits } = await import('./sprint');
const { texts } = await import('./texts');
const { ETOILE, finishes, streetSections } = await import('./preview');

it('starts optional reads on the settled Étoile card and plays without waiting for them', async () => {
  const onStart = vi.fn(() => true);
  const show = (circuit: string) => act(() => render(h(Selection, {
    key: circuit, entry: 'race', options: { ...SPRINT, circuit, mode: 'classic' }, onClose: () => {}, onStart,
  }), page.root as unknown as Element));
  askPart.mockClear();
  part.value = 'open';
  askPart.mockImplementation(async (_, value) => {
    if (finishes.includes(String(value))) return new Promise<void>(() => {});
  });
  try {
    await show('paris');
    expect(askPart).not.toHaveBeenCalled();
    await show(ETOILE);
    expect(askPart.mock.calls.slice(0,4).map(args => args[1])).toEqual([ETOILE,...streetSections]);
    for (const name of finishes) expect(askPart).toHaveBeenCalledWith('degringolade', name);
    expect(page.root.textContent).toContain(texts.streets.credit);
    await act(async () => { click(one('button', texts.sprint.modes.classic)); });
    expect(onStart).toHaveBeenCalledOnce();
  } finally {
    await act(() => render(null, page.root as unknown as Element));
    askPart.mockImplementation(async () => {});
    part.value = 'waiting';
  }
});

it('shows the failed next race and retries it from the same card', async () => {
  const options = { ...SPRINT, circuit: 'paris', mode: 'classic' };
  const next = { ...options, circuit: 'plage' };
  const onStart = vi.fn(() => true);
  const open = vi.fn((entry: string, draft: RoundOptions) => {
    render(h(Selection, { entry, options: draft, onClose: () => {}, onStart }), page.root as unknown as Element);
  });
  part.value = 'waiting';
  askPart.mockRejectedValueOnce(new Error('offline'));
  await act(() => render(selection.end(options, open, onStart), page.root as unknown as Element));
  await act(async () => { click(page.root.querySelectorAll('button')[0]); });
  expect(askPart).toHaveBeenLastCalledWith('degringolade', 'plage');
  await vi.waitFor(() => expect(open).toHaveBeenCalledWith('retry', next));
  expect(one('h2').textContent).toBe(texts.circuits.plage);
  expect(page.root.textContent).toContain(texts.chooser.unavailable);
  expect(onStart).not.toHaveBeenCalled();

  askPart.mockImplementationOnce(async () => { part.value = 'open'; });
  await act(async () => { click(one('button', texts.sprint.modes.classic)); });
  await vi.waitFor(() => expect(onStart).toHaveBeenCalledExactlyOnceWith(next));
  expect(page.root.textContent).not.toContain(texts.chooser.unavailable);
  await act(() => render(null, page.root as unknown as Element));
  part.value = 'waiting';
});

it('starts the advertised duel from the real chooser button and keeps edited Classic choices', async () => {
  const options = { ...SPRINT, circuit: 'paris', mode: 'classic' };
  const onStart = vi.fn((chosen: RoundOptions) => { sprintSeed(chosen, 17); return true; });
  const show = (entry: string, draft: RoundOptions = options) => act(() => render(
    h(Selection, { entry, options: draft, age: undefined, onClose: () => {}, onStart }),
    page.root as unknown as Element,
  ));
  const choose = () => page.root.querySelectorAll('button').find(button => button.getAttribute('data-round-confirm'))!;
  const sprintButton = () => one('button', texts.sprint.modes.sprint);
  const next = () => act(() => { click(one('button', 'Next card')); });
  await show('vehicle');
  expect(() => sprintButton()).toThrow();
  await next();
  await act(() => { click(one('button', 'Move card')); });
  await act(() => { click(choose()); });
  expect(snap).toHaveBeenLastCalledWith(1, 'instant');
  expect(() => sprintButton()).toThrow();
  await next();
  await act(() => { click(choose()); });
  await next();
  expect(sprintButton().textContent).toContain(texts.sprint.duel);
  await act(async () => { click(sprintButton()); });
  expect(askPart).toHaveBeenCalledWith('degringolade', 'paris');
  expect(onStart).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(page.root.textContent).toMatch(/indisponible|unavailable/));

  part.value = 'open';
  await act(async () => { click(sprintButton()); });
  expect(onStart).toHaveBeenCalledExactlyOnceWith(SPRINT);
  const visit = sprintVisits.get(onStart.mock.calls[0][0])!;
  const [kart, pilot] = [Object.keys(texts.karts)[1], Object.keys(texts.pilots)[1]];
  expect(visit).toMatchObject({ entry: 'race', classic: { bolide: kart, pilote: pilot, circuit: 'plage', mode: 'classic' } });

  await act(() => render(null, page.root as unknown as Element));
  await show(visit.entry, visit.classic);
  expect(one('h2').textContent).toBe(texts.circuits.plage);
  await act(() => render(null, page.root as unknown as Element));
});
