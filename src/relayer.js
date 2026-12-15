import { merge } from "./merge.js";
import { getPath } from './utils.js';
import { createItem } from './item.js'
import { RelayerListener } from "./listener.js";

const NOT_STORED = new Set(['fn']);
const STARTED = new WeakSet();

export class RelayerManager {
  #state = {};
  #queue;
  #listener;
  #waiting = [];
  #busy = false;

  constructor({ relayer }) {
    if (STARTED.has(relayer)) return;
    STARTED.add(relayer);
    this.#queue = relayer;
    this.#listener = new RelayerListener(this.#queue);
    const pending = relayer.splice(0);
    this.#initialize(relayer);
    relayer.push(...pending);
  }

  #process(data, index) {
    const item = createItem(data, index);
    switch (item.kind) {
      case 'data':
        merge(this.#state, item.data);
        break;
      case 'event': {
        merge(this.#state, item.data);
        const copy = { event: item.name };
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
        throw new Error(`Unknown item kind: ${item.kind}`);
    }
    return item;
  }

  // Items pushed while another one is being processed wait their turn.
  #drain(queue, originalPush) {
    if (this.#busy) return;
    this.#busy = true;
    try {
      while (this.#waiting.length) {
        const data = this.#waiting.shift();
        try {
          const item = this.#process(data, queue.length);
          if (!NOT_STORED.has(item.kind)) originalPush.call(queue, data);
        } catch (err) {
          console.warn('[relayer] item skipped', err);
        }
      }
    } finally {
      this.#busy = false;
    }
  }

  #getState(path) {
    return structuredClone(path ? getPath(this.#state, path) : this.#state);
  }

  #initialize(queue) {
    const originalPush = queue.push;
    const manager = this;
    Object.defineProperty(queue, 'push', {
      value(...args) {
        manager.#waiting.push(...args);
        manager.#drain(this, originalPush);
        return this.length;
      },
      enumerable: false,
      writable: true,
      configurable: true,
    });
    queue.getState = (path) => this.#getState(path);
    queue.on = (name, cb, opts) => this.#listener.addEventListener(name, cb, opts);
    queue.off = (name, cb) => this.#listener.removeEventListener(name, cb);
  }
}
