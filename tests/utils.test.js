import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { getPath } from '../src/utils.js';

describe('getPath', () => {
  const obj = { a: { b: [10, { c: 3 }] }, n: null, z: 0 };

  test('reads nested values by dotted path and by array', () => {
    assert.equal(getPath(obj, 'a.b.1.c'), 3);
    assert.equal(getPath(obj, ['a', 'b', '0']), 10);
  });

  test('returns falsy values that exist', () => {
    assert.equal(getPath(obj, 'z'), 0);
    assert.equal(getPath(obj, 'n'), null);
  });

  test('returns the default when the path is missing', () => {
    assert.equal(getPath(obj, 'x.y', 'd'), 'd');
    assert.equal(getPath(obj, 'a.q', 'd'), 'd');
  });

  test('does not throw through null or primitives', () => {
    assert.equal(getPath(obj, 'n.x'), undefined);
    assert.equal(getPath(obj, 'z.x'), undefined);
  });

  test('ignores inherited keys', () => {
    assert.equal(getPath(obj, 'constructor'), undefined);
    assert.equal(getPath(obj, 'a.__proto__'), undefined);
  });

  test('returns the default for a non-plain-object input', () => {
    assert.equal(getPath(null, 'a', 'd'), 'd');
    assert.equal(getPath([], 'length', 'd'), 'd');
  });
});
