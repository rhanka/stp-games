// What the two halves of the contract stand on: a clock, and something that carries text and bytes in order. A test, or two windows, give both.

export interface Clock {
  /** Milliseconds. */
  now(): number;
  /** Returns the cancellation. */
  after(ms: number, run: () => void): () => void;
}

/** The one of this page. */
export const pageClock: Clock = {
  now: Date.now,
  after(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

export type Data = string | Uint8Array;

/** One attempt, on the side of the device. Nothing is told before `open` has returned. */
export interface Wire { send(data: Data): void; close(): void }
export interface WireEvents {
  opened(): void;
  message(data: Data): void;
  ended(code: number, reason: string): void;
}
export type OpenWire = (events: WireEvents) => Wire;

/** The same attempt, on the side of the service. */
export interface Link { send(data: Data): void; close(code: number, reason: string): void }
/** What the service answers to a link that arrives. */
export interface Guest { message(data: Data): void; ended(): void }

export const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

export const LARGEST = 8192;
/** The connection broke, and nobody said why. */
export const BROKEN = 1006;
