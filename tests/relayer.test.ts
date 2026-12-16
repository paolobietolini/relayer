import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { RelayerManager, createRelayer } from '../src/relayer.ts';
import type { QueueItem } from '../src/types.ts';

function setup() {
  return createRelayer();
}

describe('push(fn)', () => {
  test('calls the function with the relayer as argument and this', () => {
    const relayer = setup();
    let arg, self;
    relayer.push(function (dl) { arg = dl; self = this; });
    assert.equal(arg, relayer);
    assert.equal(self, relayer);
  });

  test('does not store the function in the relayer', () => {
    const relayer = setup();
    relayer.push(() => {});
    assert.equal(relayer.length, 0);
  });

  test('the function sees the state accumulated so far', () => {
    const relayer = setup();
    relayer.push({ page: { pageName: 'home' } });
    let state;
    relayer.push((dl) => { state = dl.getState(); });
    assert.deepEqual(state, { page: { pageName: 'home' } });
  });

  test('functions queued before initialization run in order and are removed', () => {
    const queue: QueueItem[] = [];
    const seen: unknown[] = [];
    queue.push({ page: { pageName: 'home' } });
    queue.push((dl) => { seen.push(dl.getState('page.pageName')); });
    queue.push({ page: { pageName: 'cart' } });

    const relayer = createRelayer(queue);

    assert.deepEqual(seen, ['home']);
    assert.equal(relayer.length, 2);
    assert.equal(relayer.some((e) => typeof e === 'function'), false);
  });

  test('mixed arguments: runs functions, stores data, returns the length', () => {
    const relayer = setup();
    const a = { page: { pageName: 'home' } };
    const b = { user: { logged: true } };
    let called = false;
    const length = relayer.push(a, () => { called = true; }, b);
    assert.equal(called, true);
    assert.equal(length, 2);
    assert.equal(relayer[0], a);
    assert.equal(relayer[1], b);
  });
});

describe('function values in data', () => {
  test('skips function values and merges the rest', () => {
    const relayer = setup();
    relayer.push({ page: { pageName: 'home', onLoad() {} }, track: () => {} });
    assert.deepEqual(relayer.getState(), { page: { pageName: 'home' } });
  });

  test('stores the original object in the relayer', () => {
    const relayer = setup();
    const data = { page: { pageName: 'home' }, track: () => {} };
    relayer.push(data);
    assert.equal(relayer[0], data);
  });

  test('an object with a method is data, not a function to call', () => {
    const relayer = setup();
    let called = false;
    relayer.push({ function() { called = true; } });
    assert.equal(called, false);
    assert.deepEqual(relayer.getState(), {});
    assert.equal(relayer.length, 1);
  });

  test('a skipped function does not overwrite the previous value', () => {
    const relayer = setup();
    relayer.push({ page: { pageName: 'home' } });
    relayer.push({ page: { pageName: () => 'cart' } });
    assert.equal(relayer.getState('page.pageName'), 'home');
  });
});

describe('functions inside arrays', () => {
  test('drops the whole array without throwing and warns', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const relayer = setup();
    relayer.push({ page: { pageName: 'home' }, items: [1, () => {}] });
    assert.deepEqual(relayer.getState(), { page: { pageName: 'home' } });
    assert.equal(warn.mock.callCount(), 1);
  });

  test('also drops arrays of objects containing functions', (t) => {
    t.mock.method(console, 'warn', () => {});
    const relayer = setup();
    relayer.push({ items: [{ id: 1, onClick() {} }] });
    assert.deepEqual(relayer.getState(), {});
  });

  test('a dropped array does not overwrite the previous value', (t) => {
    t.mock.method(console, 'warn', () => {});
    const relayer = setup();
    relayer.push({ items: [1, 2] });
    relayer.push({ items: [3, () => {}] });
    assert.deepEqual(relayer.getState('items'), [1, 2]);
  });

  test('other arguments of the same push are still processed', (t) => {
    t.mock.method(console, 'warn', () => {});
    const relayer = setup();
    relayer.push({ items: [() => {}] }, { page: { pageName: 'home' } });
    assert.equal(relayer.getState('page.pageName'), 'home');
    assert.equal(relayer.length, 2);
  });
});

describe('state semantics', () => {
  test('null deletes a key, undefined leaves it unchanged', () => {
    const relayer = setup();
    relayer.push({ page: { pageName: 'home', pageLanguage: 'ES' } });
    relayer.push({ page: { pageName: null, pageLanguage: undefined } });
    assert.deepEqual(relayer.getState(), { page: { pageLanguage: 'ES' } });
  });

  test('replaces arrays instead of merging them by index', () => {
    const relayer = setup();
    relayer.push({ items: [1, 2, 3] });
    relayer.push({ items: [4] });
    assert.deepEqual(relayer.getState('items'), [4]);
  });

  test('mutating pushed data afterwards does not change the state', () => {
    const relayer = setup();
    const data = { page: { pageName: 'home' }, items: [1, 2] };
    relayer.push(data);
    data.page.pageName = 'cart';
    data.items.push(3);
    assert.deepEqual(relayer.getState(), { page: { pageName: 'home' }, items: [1, 2] });
  });

  test('mutating the result of getState does not change the state', () => {
    const relayer = setup();
    relayer.push({ page: { pageName: 'home' } });
    (relayer.getState() as { page: { pageName: string } }).page.pageName = 'cart';
    assert.equal(relayer.getState('page.pageName'), 'home');
  });

  test('blocked keys do not pollute prototypes', () => {
    const relayer = setup();
    relayer.push(JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"page":{"pageName":"home"}}'
    ));
    assert.equal((Object.prototype as Record<string, unknown>).polluted, undefined);
    assert.deepEqual(relayer.getState(), { page: { pageName: 'home' } });
  });

  test('circular references do not loop', () => {
    const relayer = setup();
    const page: Record<string, unknown> = { pageName: 'home' };
    page.self = page;
    relayer.push({ page });
    assert.equal(relayer.getState('page.pageName'), 'home');
  });
});

describe('push never throws', () => {
  test('invalid items are skipped with a warning and the rest is processed', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const relayer = setup();
    let length: number | undefined;
    assert.doesNotThrow(() => {
      length = relayer.push({ a: 1 }, 42 as never, 'x' as never, null as never, { b: 2 });
    });
    assert.equal(warn.mock.callCount(), 3);
    assert.deepEqual(relayer.getState(), { a: 1, b: 2 });
    assert.equal(length, 2);
    assert.equal(relayer.length, 2);
  });
});

describe('event names', () => {
  test('a non-string event name is skipped with a warning', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const relayer = setup();
    relayer.push({ event: 42, a: 1 }, { b: 2 });
    assert.equal(warn.mock.callCount(), 1);
    assert.deepEqual(relayer.getState(), { b: 2 });
  });
});

describe('push inside a handler', () => {
  test('the new item waits until the current one is finished', () => {
    const relayer = setup();
    const order: string[] = [];
    relayer.on('a', () => { order.push('a-start'); relayer.push({ event: 'b' }); order.push('a-end'); });
    relayer.on('b', () => order.push('b'));
    relayer.push({ event: 'a' });
    assert.deepEqual(order, ['a-start', 'a-end', 'b']);
  });

  test('a function can push data and the state is updated afterwards', () => {
    const relayer = setup();
    relayer.push((dl) => { dl.push({ page: { pageName: 'home' } }); });
    assert.equal(relayer.getState('page.pageName'), 'home');
    assert.equal(relayer.length, 1);
  });
});

describe('starting twice', () => {
  test('does not process or notify events twice', () => {
    const relayer = setup();
    new RelayerManager({ relayer });
    let n = 0;
    relayer.on('a', () => n++);
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
    assert.equal(relayer.length, 1);
  });
});

describe('starting twice from separate copies', () => {
  test('a second copy of the library does not wrap push again', () => {
    const relayer = setup();
    // Simulates another bundle: its own module state, same global symbol.
    assert.equal(Object.hasOwn(relayer, Symbol.for('relayer.started')), true);
    const push = relayer.push;
    new RelayerManager({ relayer });
    assert.equal(relayer.push, push);
    let n = 0;
    relayer.on('a', () => n++);
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
  });

  test('the marker is not enumerable', () => {
    const relayer = setup();
    const marker = Object.getOwnPropertyDescriptor(relayer, Symbol.for('relayer.started'));
    assert.equal(marker?.enumerable, false);
    assert.equal(marker?.writable, false);
  });
});

describe('history copies', () => {
  test('changing an event after push does not change what late listeners get', () => {
    const relayer = setup();
    const e = { event: 'a', v: { n: 1 } };
    relayer.push(e);
    e.v.n = 99;
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push((d.v as { n: number }).n));
    assert.deepEqual(got, [1]);
  });

  test('an event holding a function still notifies, without the function', () => {
    const relayer = setup();
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push(d));
    relayer.push({ event: 'a', v: 1, cb() {} });
    assert.deepEqual(got, [{ event: 'a', v: 1 }]);
  });
});

describe('getState with paths', () => {
  test('prototype keys and null parents give undefined, not a throw', () => {
    const relayer = setup();
    relayer.push({ a: 1, b: { c: 2 } });
    assert.equal(relayer.getState('constructor'), undefined);
    assert.equal(relayer.getState('b.constructor'), undefined);
    assert.equal(relayer.getState('a.b.c'), undefined);
  });
});


describe('public surface', () => {
  test('getState, on and off are not enumerable, only the items show', () => {
    const relayer = setup();
    relayer.push({ a: 1 });
    assert.deepEqual(Object.keys(relayer), ['0']);
    for (const k of ['getState', 'on', 'off', 'push'])
      assert.equal(typeof (relayer as unknown as Record<string, unknown>)[k], 'function');
  });
});

describe('items from other realms', () => {
  test('an object created in an iframe-like context is processed', () => {
    const relayer = setup();
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push(d));
    relayer.push(runInNewContext('({ page: { name: "home" } })'), runInNewContext('({ event: "a", v: 1 })'));
    assert.deepEqual(relayer.getState(), { page: { name: 'home' }, v: 1 });
    assert.deepEqual(got, [{ event: 'a', v: 1 }]);
  });
});
