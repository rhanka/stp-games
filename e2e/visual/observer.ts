// Runs in the page, before the game: sees every frame the game draws and times the first change after an input.
// Reading the canvas works only right after it is drawn, in the same frame, so requestAnimationFrame is wrapped.

export interface Reaction {
  /** Milliseconds from the event to the end of the first frame that shows a change, or null. */
  ms: number | null;
  /** The picture or the texts were already changing before the input. */
  moving: boolean;
}

export interface Observer {
  /** Watches the game without any input, to learn how much it moves by itself. */
  rest(): void;
  /** The next tap or key is the one to time. */
  arm(): void;
  reaction(): Reaction;
  stop(): void;
  startFrames(): void;
  stopFrames(): { perSecond: number; longest: number };
}

declare global {
  interface Window {
    visualQa: Observer;
  }
}

/** Passed to the page as text: it cannot use anything defined outside. */
export function installObserver() {
  const WIDTH = 160; // width of the reduced picture that is compared
  const TOLERANCE = 16; // change of a colour channel that counts, out of 255
  const NOISE = 12; // changed pixels of the reduced picture that do not count

  interface Watch {
    reference: Uint8ClampedArray | null;
    last: Uint8ClampedArray | null;
    /** Largest change seen without any input. */
    ambient: number;
    texts: string;
    textsMove: boolean;
    armed: boolean;
    inputAt: number | null;
    ms: number | null;
  }

  const frame = window.requestAnimationFrame.bind(window);
  let watch: Watch | null = null;
  let inFrame = false;
  let drawn = false;
  let reduced: CanvasRenderingContext2D | null = null;

  const stage = () => document.querySelector<HTMLCanvasElement>('.stage canvas');
  const texts = () => [...document.querySelectorAll('.status, .score')].map((element) => element.textContent).join('\n');

  const difference = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
    if (a.length !== b.length) return Infinity;
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > TOLERANCE || Math.abs(a[i + 1] - b[i + 1]) > TOLERANCE || Math.abs(a[i + 2] - b[i + 2]) > TOLERANCE) changed++;
    }
    return changed;
  };

  const react = (current: Watch) => {
    if (current.armed && current.inputAt !== null && current.ms === null) current.ms = performance.now() - current.inputAt;
  };

  const compare = (canvas: HTMLCanvasElement, current: Watch) => {
    const height = Math.max(1, Math.round((WIDTH * canvas.height) / canvas.width));
    reduced ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    if (reduced.canvas.width !== WIDTH || reduced.canvas.height !== height) {
      reduced.canvas.width = WIDTH;
      reduced.canvas.height = height;
    }
    reduced.drawImage(canvas, 0, 0, WIDTH, height);
    const pixels = reduced.getImageData(0, 0, WIDTH, height).data;
    if (current.reference === null) current.reference = pixels;
    const changed = difference(current.reference, pixels);
    if (!current.armed) current.ambient = Math.max(current.ambient, changed);
    // A game that moves by itself has to move clearly more than it did without any input.
    else if (changed > Math.max(NOISE, current.ambient * 2)) react(current);
    current.last = pixels;
  };

  const prototype = WebGL2RenderingContext.prototype as unknown as Record<string, (...values: unknown[]) => unknown>;
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const original = prototype[name];
    prototype[name] = function (this: WebGL2RenderingContext, ...values: unknown[]) {
      if (inFrame && watch && this.canvas === stage()) drawn = true;
      return original.apply(this, values);
    };
  }

  window.requestAnimationFrame = (callback) => frame((now) => {
    inFrame = true;
    drawn = false;
    try {
      callback(now);
    } finally {
      inFrame = false;
    }
    const canvas = stage();
    if (drawn && watch && canvas) compare(canvas, watch);
  });

  const mutations = new MutationObserver(() => {
    if (!watch || texts() === watch.texts) return;
    if (!watch.armed) watch.textsMove = true;
    else if (!watch.textsMove) react(watch);
  });

  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, (event) => {
      if (watch?.armed && watch.inputAt === null) watch.inputAt = event.timeStamp;
    }, { capture: true });
  }

  let times: number[] | null = null;

  window.visualQa = {
    rest() {
      watch = { reference: null, last: null, ambient: 0, texts: texts(), textsMove: false, armed: false, inputAt: null, ms: null };
      mutations.observe(document.body, { subtree: true, childList: true, characterData: true });
    },
    arm() {
      if (!watch) throw new Error('arm() comes after rest()');
      watch.reference = watch.last;
      watch.texts = texts();
      watch.armed = true;
    },
    reaction: () => ({ ms: watch?.ms ?? null, moving: watch !== null && (watch.textsMove || watch.ambient > NOISE) }),
    stop() {
      watch = null;
      mutations.disconnect();
    },
    startFrames() {
      const own: number[] = [];
      times = own;
      frame(function tick(now) {
        if (times !== own) return;
        own.push(now);
        frame(tick);
      });
    },
    stopFrames() {
      const own = times ?? [];
      times = null;
      if (own.length < 2) return { perSecond: 0, longest: 0 };
      let longest = 0;
      for (let i = 1; i < own.length; i++) longest = Math.max(longest, own[i] - own[i - 1]);
      return { perSecond: ((own.length - 1) * 1000) / (own[own.length - 1] - own[0]), longest };
    },
  };
}
