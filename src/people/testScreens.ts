/** What the tests of these screens share: a device of the service in memory, a page, and the presses of a person. */
import { vi } from 'vitest';
import { all, click, type FakeElement, field, installPage, page, type } from '../shell/testPage';
import type { Options, Screen } from './index';
import type { Device } from './testService';

const memory = () => {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
};

/** A new page, with its own memory and clipboard. */
export function installScreens() {
  vi.useFakeTimers({ now: new Date(2026, 11, 25, 9, 0) });
  installPage();
  const copied: string[] = [];
  vi.stubGlobal('sessionStorage', memory());
  vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => void copied.push(text) } });
  return { copied };
}

/** Lets this time go by, then the answers and the drawings that it brings. */
export async function pass(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms);
  for (let i = 0; i < 6; i++) await vi.advanceTimersByTimeAsync(5);
}

let close: (() => void) | undefined;
/** Opens this screen on this device, in the place of the one before. */
export async function show(device: Device, screen: Screen, options?: Options) {
  close?.();
  vi.stubGlobal('fetch', device.fetch);
  const { open } = await import('./index');
  close = open(page.root as unknown as HTMLElement, screen, options);
  await pass();
  return close;
}
export const hide = () => {
  close?.();
  close = undefined;
};

export const says = () => page.root.textContent;
export const title = () => all('h1').map((heading) => heading.textContent).join();
const nameOf = (button: FakeElement) => button.getAttribute('aria-label') ?? button.textContent;
export const buttons = () => all('button').map(nameOf);
export function button(name: string): FakeElement {
  const found = all('button').filter((one) => nameOf(one) === name);
  if (found.length !== 1) throw new Error(`${found.length} buttons "${name}" among: ${buttons().join(' | ')}`);
  return found[0];
}
const formOf = (one: FakeElement) => all('form').find((form) => form.contains(one))!;
/** Presses a button, or sends its form, then waits for what comes of it. */
export async function press(name: string, times = 1) {
  const one = button(name);
  for (let i = 0; i < times; i++) {
    if (one.getAttribute('type') === 'submit') formOf(one).dispatchEvent(new Event('submit', { cancelable: true }));
    else click(one);
  }
  await pass();
}
/** What is said at once by a screen reader. */
export const alerts = () => all('p').filter((one) => one.getAttribute('role') === 'alert').map((one) => one.textContent).filter(Boolean);
/** The digits to read aloud. */
export const shown = () => all('p').filter((one) => one.getAttribute('class') === 'g-people-shown').map((one) => all('span', one).at(-1)!.textContent.replaceAll(' ', '')).join();

/** What another device asks, without a page. */
export async function ask(device: Device, name: string, body?: object): Promise<{ status: number; value: any }> {
  const response = await device.fetch(`/api/games/v1/${name}`, body ? { method: 'POST', body: JSON.stringify(body) } : undefined);
  return { status: response.status, value: response.status === 200 ? await response.json() : null };
}

/** Presses the slab of this person, in the list of the family. */
export async function openPerson(name: string) {
  const found = all('button').filter((one) => one.getAttribute('class') === 'g-slab' && one.textContent.startsWith(name));
  if (found.length !== 1) throw new Error(`${found.length} slabs for "${name}"`);
  click(found[0]);
  await pass();
}
/** Writes in these fields, by their labels. */
export async function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) type(label, value);
  await pass();
}
export async function tick(label: string) {
  field(label).checked = true;
  field(label).dispatchEvent(new Event('change'));
  await pass();
}
