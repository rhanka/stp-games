// Which documents a test asks for, and which ones the page loads by itself: a reload during a round loses it, and must never pass unseen.
import type { Page } from '@playwright/test';

/** Milliseconds for a new document to show after it has cut a measure: the error comes first. */
const COMING = 5000;

type Followed = Pick<Page, 'goto' | 'reload' | 'on' | 'url' | 'waitForLoadState'>;

export interface Documents {
  /** Addresses of the documents that came without the test: the app was loaded again, or left. */
  readonly alone: readonly string[];
  /**
   * To call before the last measure. What a time limit has cut can still be running: it opens nothing more, and the document that it was
   * opening is waited for.
   */
  end(): Promise<void>;
  /** Waits for a document that has begun, so that `alone` is complete. */
  settled(): Promise<void>;
  /** To call when a measure was cut: whether the page did it by loading a document. */
  cut(): Promise<boolean>;
}

export function followDocuments(page: Followed): Documents {
  const alone: string[] = [];
  /** The calls of the test that can still bring one document each. */
  const asked = new Set<{ came: string | null }>();
  const running = new Set<Promise<unknown>>();
  let ended = false;
  /** Told about each document that came without the test. */
  let told = () => {};
  const tell = (address: string) => {
    alone.push(address);
    told();
  };

  page.on('domcontentloaded', () => {
    const call = [...asked].find(({ came }) => came === null);
    if (call) call.came = page.url();
    else tell(page.url());
  });

  const follow = <A extends unknown[], R>(ask: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
    if (ended) throw new Error('The test has ended: it opens nothing more');
    const call = { came: null as string | null };
    asked.add(call);
    const work = ask(...args);
    running.add(work);
    try {
      const response = await work;
      asked.delete(call);
      // Only the part after the # has changed: a document that came meanwhile was not the one of this call.
      if (response === null && call.came !== null) tell(call.came);
      return response;
    } finally {
      // After an error the document can still come: its call stays known.
      running.delete(work);
    }
  };
  page.goto = follow(page.goto.bind(page));
  page.reload = follow(page.reload.bind(page));

  return {
    alone,
    async end() {
      ended = true;
      await Promise.allSettled(running);
    },
    settled: () => page.waitForLoadState().catch(() => {}),
    async cut() {
      if (alone.length > 0) return true;
      let timer: NodeJS.Timeout | undefined;
      await new Promise<void>((resolve) => {
        told = resolve;
        timer = setTimeout(resolve, COMING);
      });
      clearTimeout(timer);
      return alone.length > 0;
    },
  };
}
