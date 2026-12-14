import { relative } from "node:path";
import { merge } from "./merge.js";
import { getPath } from './utils.js';
import { createItem } from './item.js'
import { it } from "node:test";

const NOT_STORED = new Set(['fn']);

export class RelayerManager {
  #state = {};
  #queue = [];

  constructor({ relayer }) {
    this.#queue = relayer;
    const pending = relayer.splice(0);
    this.#initialize(relayer);
    relayer.push(...pending);
  }

  #process(data, index) {
    const item = createItem(data, index);
    // TODO
    // handle item according to item.kind
    // switch (data.kind) {
    //   case 'fn': data.call(this, this);
    //   case 'event' : emit(data.event, event);
    // }
    return item;
  }
  #getState(path) {
    return path ? getPath(this.#state, path) : this.#state;
  }
  #initialize(queue) {
    const originalPush = queue.push;
    const process = (item, index) => this.#process(item, index);
    const state = this.#state;
    Object.defineProperty(queue, 'push', {
      value(...args) {
        for (const data of args) {
          merge(state, data);
          const item = process(data, this.length);
          if (!NOT_STORED.has(item.kind))
            originalPush.call(this, data);
        }
        return this.length;
      },
      enumerable: false,
      writable: true,
      configurable: true,
    });

    queue.getState = (path) => this.#getState(path);
  }

}