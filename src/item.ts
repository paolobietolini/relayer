import { isPlainObject } from "./merge.ts";
import type { Item, RelayerFn } from './types.ts';

export type ProcessedItem =
  | { kind: 'fn'; index: number; fn: RelayerFn }
  | { kind: 'event'; index: number; name: string; data: Item }
  | { kind: 'data'; index: number; data: Item };

export function createItem(data: unknown, index: number): ProcessedItem {
  if (typeof data === 'function') {
    return { kind: 'fn', index, fn: data as RelayerFn };
  }
  if (isPlainObject(data)) {
    if ('event' in data) {
      const { event, ...rest } = data;
      if (typeof event !== 'string')
        throw new TypeError(`Invalid item at index ${index}: "event" must be a string`);
      return { kind: 'event', index, name: event, data: rest };
    }
    return { kind: 'data', index, data };
  }
  throw new TypeError(
    `Invalid item at index ${index}: expected a function or plain object, got ${typeof data}`
  );
}
