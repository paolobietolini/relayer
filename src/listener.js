export class RelayerListener {
  #listeners = new Map();
  #history = [];
  #queue;

  constructor(queue) {
    this.#queue = queue;
  }

  addEventListener(name, callback, { scope = 'all' } = {}) {
    if (typeof callback !== 'function')
      throw new TypeError('[relayer listener] callback parameter should be a function');
    if (scope !== 'future') {
      for (const ev of [...this.#history])
        if (name === '*' || ev.name === name) this.#notify(callback, ev.data);
    }
    if (scope !== 'past') {
      if (!this.#listeners.get(name)) this.#listeners.set(name, new Set());
      this.#listeners.get(name).add(callback);
    }
    return () => this.removeEventListener(name, callback);
  }

  removeEventListener(name, callback) {
    const set = this.#listeners.get(name);
    if (!set) return;
    set.delete(callback);
    if (!set.size) this.#listeners.delete(name);
  }

  record(name, data) {
    this.#history.push({ name, data });
  }

  emit(name, data) {
    const fns = [
      ...(this.#listeners.get(name) ?? []),
      ...(this.#listeners.get('*') ?? []),
    ];
    for (const fn of fns)
      this.#notify(fn, data);
  }
  #notify(fn, data) {
    this.safeCall(() => fn.call(this.#queue, structuredClone(data)));
  }
  safeCall(run) {
    try {
      run();
    } catch (err) {
      console.error('[relayer] failed callback', err);
    }
  }
}