import { merge } from "./merge.ts";
import { defineVersion, getPath } from './utils.ts';
import { createItem } from './item.ts';
import { RelayerListener } from "./listener.ts";
import type { ProcessedItem } from './item.ts';
import type { Handler, Item, ListenerOptions, QueueItem, Relayer, State } from './types.ts';

declare const __VERSION__: string;
// Replaced by esbuild at build time; the fallback covers running the sources directly.
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

const KEY = Symbol.for('relayer');

const NOT_STORED = new Set(['fn']);

export class RelayerManager {
  #state: State = {};
  #queue!: Relayer;
  #listener!: RelayerListener;
  #waiting: unknown[] = [];
  #busy = false;
  constructor({ relayer }: { relayer: QueueItem[] }) {
    if (!defineVersion(VERSION, relayer as Relayer, KEY)) return;
    this.#queue = relayer as Relayer;
    this.#listener = new RelayerListener(this.#queue);
    const pending = relayer.splice(0);
    this.#initialize(this.#queue);
    this.#queue.push(...pending);
  }

  #process(data: unknown, index: number): ProcessedItem {
    const item = createItem(data, index);
    switch (item.kind) {
      case 'data':
        merge(this.#state, item.data);
        break;
      case 'event': {
        merge(this.#state, item.data);
        const copy: Item = { event: item.name };
        merge(copy, item.data);
        this.#listener.record(item.name, copy);
        this.#listener.emit(item.name, copy);
        break;
      }
      case 'fn':
        this.#listener.safeCall(
          () => item.fn.call(this.#queue, this.#queue)
        );
        break;
      default:
        throw new Error(`Unknown item kind: ${(item as { kind: string }).kind}`);
    }
    return item;
  }

  // Items pushed while another one is being processed wait their turn.
  #drain(queue: Relayer, originalPush: Relayer['push']): void {
    if (this.#busy) return;
    this.#busy = true;
    try {
      while (this.#waiting.length) {
        const data = this.#waiting.shift();
        try {
          const item = this.#process(data, queue.length);
          if (!NOT_STORED.has(item.kind)) originalPush.call(queue, data as QueueItem);
        } catch (err) {
          console.warn('[relayer] item skipped', err);
        }
      }
    } finally {
      this.#busy = false;
    }
  }

  #getState(path?: string | string[]): unknown {
    return structuredClone(path ? getPath(this.#state, path) : this.#state);
  }

  #initialize(queue: Relayer): void {
    const originalPush = queue.push;
    const manager = this;
    Object.defineProperty(queue, 'push', {
      value(this: Relayer, ...args: unknown[]): number {
        manager.#waiting.push(...args);
        manager.#drain(this, originalPush);
        return this.length;
      },
      enumerable: false,
      writable: true,
      configurable: true,
    });
    const method = (value: unknown) => ({
      value, enumerable: false, writable: true, configurable: true,
    });
    Object.defineProperties(queue, {
      getState: method((path?: string | string[]) => this.#getState(path)),
      on: method((name: string, cb: Handler, opts?: ListenerOptions) =>
        this.#listener.addEventListener(name, cb, opts)),
      off: method((name: string, cb: Handler) => this.#listener.removeEventListener(name, cb)),
    });
  }
}

/** Starts the relayer on `queue` (or a new array) and returns that same array. */
export function createRelayer(queue: QueueItem[] = []): Relayer {
  new RelayerManager({ relayer: queue });
  return queue as Relayer;
}
