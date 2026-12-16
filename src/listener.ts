import type { Handler, Item, ListenerOptions, Relayer } from './types.ts';

export class RelayerListener {
  #listeners = new Map<string, Set<Handler>>();
  #history: { name: string; data: Item }[] = [];
  #queue: Relayer;

  constructor(queue: Relayer) {
    this.#queue = queue;
  }

  addEventListener(name: string, callback: Handler, { scope = 'all' }: ListenerOptions = {}): () => void {
    if (typeof callback !== 'function')
      throw new TypeError('[relayer listener] callback parameter should be a function');
    if (scope !== 'future') {
      for (const ev of [...this.#history])
        if (name === '*' || ev.name === name) this.#notify(callback, ev.data);
    }
    if (scope !== 'past') {
      let set = this.#listeners.get(name);
      if (!set) this.#listeners.set(name, set = new Set());
      set.add(callback);
    }
    return () => this.removeEventListener(name, callback);
  }

  removeEventListener(name: string, callback: Handler): void {
    const set = this.#listeners.get(name);
    if (!set) return;
    set.delete(callback);
    if (!set.size) this.#listeners.delete(name);
  }

  record(name: string, data: Item): void {
    this.#history.push({ name, data });
  }

  emit(name: string, data: Item): void {
    const fns = [
      ...(this.#listeners.get(name) ?? []),
      ...(this.#listeners.get('*') ?? []),
    ];
    for (const fn of fns)
      this.#notify(fn, data);
  }

  #notify(fn: Handler, data: Item): void {
    this.safeCall(() => fn.call(this.#queue, structuredClone(data)));
  }

  safeCall(run: () => void): void {
    try {
      run();
    } catch (err) {
      console.error('[relayer] failed callback', err);
    }
  }
}
