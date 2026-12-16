import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { RelayerListener } from '../src/listener.ts';
import { RelayerManager, createRelayer } from '../src/relayer.ts';
import type { QueueItem } from '../src/types.ts';

function setup() {
  return createRelayer();
}

describe('on() with future events', () => {
  test('calls the callback when a matching event is pushed', () => {
    const relayer = setup();
    const got: unknown[] = [];
    relayer.on('cta_click', (d) => got.push(d));
    relayer.push({ event: 'cta_click', eventInfo: { id: 'hero' } });
    assert.equal(got.length, 1);
    assert.deepEqual(got[0], { event: 'cta_click', eventInfo: { id: 'hero' } });
  });

  test('ignores events with a different name', () => {
    const relayer = setup();
    let called = false;
    relayer.on('a', () => { called = true; });
    relayer.push({ event: 'b' });
    assert.equal(called, false);
  });

  test('does not fire for plain data pushes', () => {
    const relayer = setup();
    let called = false;
    relayer.on('a', () => { called = true; });
    relayer.push({ page: { pageName: 'home' } });
    assert.equal(called, false);
  });

  test('supports several listeners on the same event', () => {
    const relayer = setup();
    let n = 0;
    relayer.on('a', () => n++);
    relayer.on('a', () => n++);
    relayer.push({ event: 'a' });
    assert.equal(n, 2);
  });

  test('callback this is the relayer', () => {
    const relayer = setup();
    let self;
    relayer.on('a', function () { self = this; });
    relayer.push({ event: 'a' });
    assert.equal(self, relayer);
  });

  test('callback receives a copy, not the stored data', () => {
    const relayer = setup();
    relayer.on('a', (d) => { (d.x as { y: string }).y = 'changed'; });
    relayer.push({ event: 'a', x: { y: 'orig' } });
    relayer.push({ event: 'a', x: { y: 'orig' } });
    assert.equal(relayer.getState('x.y'), 'orig');
  });
});

describe('on() with history', () => {
  test('replays past events by default', () => {
    const relayer = setup();
    relayer.push({ event: 'a', v: 1 });
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push(d));
    assert.deepEqual(got, [{ event: 'a', v: 1 }]);
  });

  test('scope "past" replays but does not subscribe', () => {
    const relayer = setup();
    relayer.push({ event: 'a' });
    let n = 0;
    relayer.on('a', () => n++, { scope: 'past' });
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
  });

  test('scope "future" does not replay but subscribes', () => {
    const relayer = setup();
    relayer.push({ event: 'a' });
    let n = 0;
    relayer.on('a', () => n++, { scope: 'future' });
    assert.equal(n, 0);
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
  });

  test('events queued before initialization are replayed to late listeners', () => {
    const queue: QueueItem[] = [{ event: 'a', v: 1 }];
    const relayer = createRelayer(queue);
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push(d));
    assert.deepEqual(got, [{ event: 'a', v: 1 }]);
  });

  test('a listener registered by a queued function receives later queued events', () => {
    const got: unknown[] = [];
    const queue: QueueItem[] = [
      (dl) => dl.on('a', (d) => got.push(d)),
      { event: 'a', v: 1 },
    ];
    const relayer = createRelayer(queue);
    assert.deepEqual(got, [{ event: 'a', v: 1 }]);
  });
});

describe('pending events', () => {
  test('several pending events are replayed in push order', () => {
    const queue: QueueItem[] = [{ event: 'a', v: 1 }, { event: 'a', v: 2 }, { event: 'a', v: 3 }];
    const relayer = createRelayer(queue);
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push(d.v));
    assert.deepEqual(got, [1, 2, 3]);
  });

  test('pending events with different names only reach matching listeners', () => {
    const queue: QueueItem[] = [{ event: 'a', v: 1 }, { event: 'b', v: 2 }, { event: 'a', v: 3 }];
    const relayer = createRelayer(queue);
    const a: unknown[] = [], b: unknown[] = [];
    relayer.on('a', (d) => a.push(d.v));
    relayer.on('b', (d) => b.push(d.v));
    assert.deepEqual(a, [1, 3]);
    assert.deepEqual(b, [2]);
  });

  test('pending events are still stored in the relayer', () => {
    const e = { event: 'a' };
    const queue: QueueItem[] = [e];
    const relayer = createRelayer(queue);
    assert.equal(relayer.length, 1);
    assert.equal(relayer[0], e);
  });

  test('pending and later events are both replayed, in order', () => {
    const queue: QueueItem[] = [{ event: 'a', v: 1 }];
    const relayer = createRelayer(queue);
    relayer.push({ event: 'a', v: 2 });
    const got: unknown[] = [];
    relayer.on('a', (d) => got.push(d.v));
    assert.deepEqual(got, [1, 2]);
  });

  test('a listener registered by a queued function does not see earlier pending events', () => {
    const got: unknown[] = [];
    const queue: QueueItem[] = [
      { event: 'a', v: 1 },
      (dl) => dl.on('a', (d) => got.push(d.v), { scope: 'future' }),
      { event: 'a', v: 2 },
    ];
    const relayer = createRelayer(queue);
    assert.deepEqual(got, [2]);
  });

  test('pending data updates the state before listeners are called', () => {
    const queue: QueueItem[] = [{ page: { pageName: 'home' } }, { event: 'a' }];
    const relayer = createRelayer(queue);
    let name;
    relayer.on('a', (d) => { name = relayer.getState('page.pageName'); });
    assert.equal(name, 'home');
  });
});

describe('wildcard and listeners added inside handlers', () => {
  test('"*" receives every event, with history', () => {
    const relayer = setup();
    relayer.push({ event: 'a' });
    const got: unknown[] = [];
    relayer.on('*', (d) => got.push(d.event));
    relayer.push({ event: 'b' });
    assert.deepEqual(got, ['a', 'b']);
  });

  test('a named listener and "*" both fire once for one event', () => {
    const relayer = setup();
    let n = 0;
    relayer.on('a', () => n++);
    relayer.on('*', () => n++);
    relayer.push({ event: 'a' });
    assert.equal(n, 2);
  });

  test('a listener added inside a handler gets the current event once', () => {
    const relayer = setup();
    let n = 0;
    let added = false;
    relayer.on('a', () => {
      if (added) return;
      added = true;
      relayer.on('a', () => n++);
    });
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
  });
});

describe('off() and unsubscribe', () => {
  test('off stops further calls', () => {
    const relayer = setup();
    let n = 0;
    const cb = () => n++;
    relayer.on('a', cb);
    relayer.push({ event: 'a' });
    relayer.off('a', cb);
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
  });

  test('off on unknown event or callback does not throw', () => {
    const relayer = setup();
    assert.doesNotThrow(() => relayer.off('nope', () => {}));
    relayer.on('a', () => {});
    assert.doesNotThrow(() => relayer.off('a', () => {}));
  });

  test('on returns a function that unsubscribes', () => {
    const relayer = setup();
    let n = 0;
    const unsubscribe = relayer.on('a', () => n++);
    assert.equal(typeof unsubscribe, 'function');
    relayer.push({ event: 'a' });
    unsubscribe();
    relayer.push({ event: 'a' });
    assert.equal(n, 1);
  });

  test('a listener can remove itself during emit', () => {
    const relayer = setup();
    let n = 0;
    const cb = () => { n++; relayer.off('a', cb); };
    relayer.on('a', cb);
    relayer.on('a', () => n++);
    relayer.push({ event: 'a' });
    relayer.push({ event: 'a' });
    assert.equal(n, 3);
  });
});

describe('error handling', () => {
  test('on throws TypeError if callback is not a function', () => {
    const relayer = setup();
    assert.throws(() => relayer.on('a', 'nope' as never), TypeError);
    // @ts-expect-error missing callback
    assert.throws(() => relayer.on('a'), TypeError);
  });

  test('a throwing callback does not break push or other listeners', (t) => {
    const err = t.mock.method(console, 'error', () => {});
    const relayer = setup();
    let ok = false;
    relayer.on('a', () => { throw new Error('boom'); });
    relayer.on('a', () => { ok = true; });
    assert.doesNotThrow(() => relayer.push({ event: 'a' }));
    assert.equal(ok, true);
    assert.equal(err.mock.callCount(), 1);
  });

  test('a throwing function in push does not break push', (t) => {
    t.mock.method(console, 'error', () => {});
    const relayer = setup();
    assert.doesNotThrow(() => relayer.push(() => { throw new Error('boom'); }));
    relayer.push({ page: { pageName: 'home' } });
    assert.equal(relayer.getState('page.pageName'), 'home');
  });

  test('a throwing history callback does not stop the replay', (t) => {
    t.mock.method(console, 'error', () => {});
    const relayer = setup();
    relayer.push({ event: 'a' }, { event: 'a' });
    let n = 0;
    relayer.on('a', () => { n++; throw new Error('boom'); });
    assert.equal(n, 2);
  });
});

describe('RelayerListener directly', () => {
  test('emit with no listeners does nothing', () => {
    const l = new RelayerListener(createRelayer());
    assert.doesNotThrow(() => l.emit('a', {}));
  });

  test('safeCall swallows errors and logs them', (t) => {
    const err = t.mock.method(console, 'error', () => {});
    const l = new RelayerListener(createRelayer());
    assert.doesNotThrow(() => l.safeCall(() => { throw new Error('x'); }));
    assert.equal(err.mock.callCount(), 1);
  });
});
