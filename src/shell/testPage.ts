/**
 * Just enough of a page to run components in the unit tests: elements, attributes, events and focus. No layout and no style.
 * What a real browser shows is checked in e2e/.
 */
import { vi } from 'vitest';

class FakeNode extends EventTarget {
  childNodes: FakeNode[] = [];
  parentNode: FakeNode | null = null;
  readonly nodeType: number;
  constructor(nodeType: number) {
    super();
    this.nodeType = nodeType;
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling(): FakeNode | null {
    const siblings = this.parentNode?.childNodes ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  get isConnected(): boolean { return this.parentNode?.isConnected ?? (this as FakeNode) === page.root; }
  get textContent(): string { return this.childNodes.map((child) => child.textContent).join(''); }
  insertBefore(child: FakeNode, before: FakeNode | null) {
    child.remove();
    const index = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }
  appendChild(child: FakeNode) { return this.insertBefore(child, null); }
  removeChild(child: FakeNode) {
    child.remove();
    return child;
  }
  contains(other: FakeNode | null): boolean { return other !== null && (other === this || this.contains(other.parentNode)); }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.childNodes = this.parentNode.childNodes.filter((child) => child !== this);
    this.parentNode = null;
    if (!page.root.contains(page.focused)) page.focused = null;
  }
}

class FakeText extends FakeNode {
  data: string;
  constructor(data: string) {
    super(3);
    this.data = data;
  }
  override get textContent() { return this.data; }
}

export class FakeElement extends FakeNode {
  readonly attributes: { name: string; value: string }[] = [];
  readonly localName: string;
  readonly namespaceURI: string;
  /** Preact gives the names that begin with `--` to setProperty, and sets the others. */
  readonly style: Record<string, string> = Object.create({
    setProperty(this: Record<string, string>, name: string, value: string) {
      this[name] = value;
    },
  });
  readonly classes = new Set<string>();
  readonly classList = {
    remove: (name: string) => void this.classes.delete(name),
    add: (name: string) => void this.classes.add(name),
    toggle: (name: string, on: boolean) => void (on ? this.classes.add(name) : this.classes.delete(name)),
  };
  // Set as properties by the components, as in a browser.
  value = '';
  checked = false;
  constructor(localName: string, namespaceURI: string) {
    super(1);
    this.localName = localName;
    this.namespaceURI = namespaceURI;
  }
  setAttribute(name: string, value: unknown) {
    this.removeAttribute(name);
    this.attributes.push({ name, value: String(value) });
  }
  removeAttribute(name: string) {
    const index = this.attributes.findIndex((attribute) => attribute.name === name);
    if (index >= 0) this.attributes.splice(index, 1);
  }
  getAttribute(name: string) { return this.attributes.find((attribute) => attribute.name === name)?.value ?? null; }
  focus() { page.focused = this; }
  /** Only `tag`, `tag[name="value"]` and `.class`, which is all the components use. */
  querySelectorAll(selector: string): FakeElement[] {
    if (selector.startsWith('.')) return every(this).filter((element) => element.getAttribute('class')?.split(' ').includes(selector.slice(1)));
    const [, tag, name, value] = /^(\w+)(?:\[(\w+)="(\w+)"\])?$/.exec(selector)!;
    return all(tag, this).filter((element) => name === undefined || element.getAttribute(name) === value);
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  /** Only class selectors, optionally comma-separated. */
  closest(selector: string) {
    const classes = selector.split(',').map(part => part.trim().slice(1));
    const isOne = (node: FakeNode) => node instanceof FakeElement
      && (node.getAttribute('class') ?? '').split(' ').some(name => classes.includes(name));
    let node: FakeNode | null = this;
    while (node && !isOne(node)) node = node.parentNode;
    return node;
  }
  /** Nothing has a place here. */
  getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  scrollBy() {}
  showModal() { this.setAttribute('open', ''); }
  /** Also what Escape does. A browser sends the event a little later. */
  close() {
    this.removeAttribute('open');
    queueMicrotask(() => this.dispatchEvent(new Event('close')));
  }
}

const HTML = 'http://www.w3.org/1999/xhtml';
export const page = {
  root: new FakeElement('body', HTML),
  focused: null as FakeElement | null,
  /** What `window.localStorage` gives. A test can replace it, or make it throw. */
  storage: (): Storage => { throw new Error('No storage'); },
};

const every = (from: FakeNode): FakeElement[] => from.childNodes.flatMap((child) => [...(child instanceof FakeElement ? [child] : []), ...every(child)]);

/** Elements with this tag, in the order of the page. */
export function all(tag: string, from: FakeNode = page.root): FakeElement[] {
  return from.childNodes.flatMap((child) => [
    ...(child instanceof FakeElement && child.localName === tag ? [child] : []),
    ...all(tag, child),
  ]);
}

export function one(tag: string, text = ''): FakeElement {
  const found = all(tag).filter((element) => element.textContent.includes(text));
  if (found.length !== 1) throw new Error(`${found.length} <${tag}> with "${text}" in: ${page.root.textContent}`);
  return found[0];
}

/** The field named by this label, around it or linked to it. */
export function field(label: string): FakeElement {
  const element = one('label', label);
  const id = element.getAttribute('for');
  const found = ['input', 'select', 'textarea'].flatMap((tag) => (id === null ? all(tag, element) : all(tag).filter((candidate) => candidate.getAttribute('id') === id)));
  if (found.length !== 1) throw new Error(`${found.length} fields for "${label}"`);
  return found[0];
}

export function type(label: string, value: string) {
  const element = field(label);
  element.value = value;
  element.dispatchEvent(new Event(element.localName === 'select' ? 'change' : 'input'));
}

/** Chooses a radio button. */
export function choose(label: string) {
  field(label).checked = true;
  field(label).dispatchEvent(new Event('change'));
}

export const click = (element: FakeElement) => element.dispatchEvent(new Event('click'));

interface Finger {
  /** Undefined for the click of a browser that does not say which finger made it. */
  id?: number;
  x?: number;
}

/** An event of the page with its own time, as the finger gives it. It goes through `window` first, then to the element. */
export function send(element: FakeElement, type: string, timeStamp: number, detail = type === 'click' ? 1 : 0, finger: Finger = { id: 1 }) {
  let stopped = false;
  const event = Object.defineProperties(new Event(type, { cancelable: true }), {
    timeStamp: { value: timeStamp },
    target: { value: element },
    detail: { value: detail },
    pointerId: { value: finger.id },
    clientX: { value: finger.x ?? 0 },
    clientY: { value: 0 },
    stopImmediatePropagation: { value: () => { stopped = true; } },
  });
  window.dispatchEvent(event);
  if (type === 'click' && !stopped) click(element);
}
/** Presses with a finger at `began` and leaves at `ended`, in milliseconds of `performance.now()`. */
export function tap(element: FakeElement, began = performance.now(), ended = began) {
  send(element, 'pointerdown', began, 0);
  send(element, 'pointerup', ended, 0);
  send(element, 'click', ended, 1);
}
/** What a key or a screen reader does on a button. */
export const activate = (element: FakeElement) => send(element, 'click', performance.now(), 0);

export const submit = (index = 0) => all('form')[index].dispatchEvent(new Event('submit', { cancelable: true }));

/** Replaces the globals of a browser. Call it before importing a component. */
export function installPage() {
  page.root = new FakeElement('body', HTML);
  page.focused = null;
  const media = Object.assign(new EventTarget(), { matches: false });
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: { dataset: {} },
    createElement: (name: string) => new FakeElement(name, HTML),
    createElementNS: (namespace: string, name: string) => new FakeElement(name, namespace),
    createTextNode: (text: string) => new FakeText(text),
  });
  vi.stubGlobal('document', document);
  Object.defineProperty(document, 'activeElement', { configurable: true, get: () => page.focused });
  const window = Object.assign(new EventTarget(), { matchMedia: () => media });
  Object.defineProperty(window, 'localStorage', { get: () => page.storage() });
  vi.stubGlobal('window', window);
  vi.stubGlobal('location', { hash: '' });
  for (const name of ['IntersectionObserver', 'ResizeObserver']) vi.stubGlobal(name, class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
}
