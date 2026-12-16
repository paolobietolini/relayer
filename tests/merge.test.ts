import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isPlainObject, merge } from '../src/merge.ts'

describe('merge', () => {
  test('merges nested objects', () => {
    const t = { page: { path: '/a', lang: 'en' } };
    merge(t, { page: { path: '/b' } });
    assert.deepEqual(t, { page: { path: '/b', lang: 'en' } });
  });

  test('replaces arrays and other values', () => {
    const t = { tags: [1, 2], n: { a: 1 } };
    merge(t, { tags: [3], n: 5 });
    assert.deepEqual(t, { tags: [3], n: 5 });
  })

  test('null deletes a key, undefined is ignored', () => {
    const t = { a: 1, b: 2 };
    merge(t, { a: null, b: undefined });
    assert.deepEqual(t, { b: 2 });
  });

  test('does not keep references into the source', () => {
    const t = {};
    const source = { page: { path: '/a' }, tags: ['x'] };
    merge(t, source);
    source.page.path = '/changed';
    source.tags.push('y');
    assert.deepEqual(t, { page: { path: '/a' }, tags: ['x'] });
  });

  test('ignores Symbols or Functions', () => {
    const t = {};
    const s = {
      fn : () => 'hello',
      sim: Symbol('foo'),
    }
    merge(t, s);
    assert.deepEqual(t, {});
  })
  test('ignores keys that can corrupt other objects', () => {
    const t = {};
    merge(t, JSON.parse('{"__proto__":{"bad":1},"constructor":{"x":1},"prototype":2}'));
    assert.equal(({} as Record<string, unknown>).bad, undefined);
    assert.deepEqual(Object.keys(t), []);
  });

  test('knows what a plain object is', () => {
    assert.equal(isPlainObject({}), true);
    for (const v of [null, [], 'a', 1, () => { }, new Date()]) assert.equal(isPlainObject(v), false);
  });
})