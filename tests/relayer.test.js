import { test,  describe } from "node:test";
import { RelayerManager } from "../src/relayer.js";
import assert from 'node:assert/strict';

const dl = {
  event: { event: 'cta_click', eventInfo: { id: 'hero' }, page: { pageName: 'name', pageLanguage: 'ES' } },
  data: { ecommerce: { data: [1, 2, 3] } },
  function: function (dl) { dl.on('cta_click', send) },
}
describe('relayer', () => {
  test('preserves relayer elements after initialization', () => {
    const relayer = [];
    relayer.push(dl.event);
    relayer.push(dl.data);

    new RelayerManager({ relayer });

    assert.deepEqual(relayer.find(e => e === dl.event), dl.event);
    assert.deepEqual(relayer.find(e => e === dl.data), dl.data);
  });


  test('getState contains the most recent elements', () => {
    const relayer = [];
    relayer.push(dl.event);
    new RelayerManager({ relayer });

    dl.event.page.pageName = 'newsletter'
    relayer.push(dl.event);
    assert.deepEqual(relayer.getState(), { page: { pageName: 'newsletter', pageLanguage: 'ES' } })
  });

  test('getState does not contain event keys', () => {
    const relayer = [];
    relayer.push(dl.event);
    new RelayerManager({ relayer });

    assert.equal(Object.hasOwn(relayer.getState(), 'event'), false);
    assert.equal(Object.hasOwn(relayer.getState(), 'eventInfo'), false);
  });

  test('getState return the requested path', () => {
    const relayer = [];
    relayer.push(dl.data);
    new RelayerManager({ relayer });
    assert.deepEqual(relayer.getState('ecommerce.data'), [1, 2, 3]);
  });

  test('getState return undefined on non-existent path', () => {
    const relayer = [];
    relayer.push(dl.data);
    new RelayerManager({ relayer });
    assert.deepEqual(relayer.getState('newletter'), undefined);
  });
})