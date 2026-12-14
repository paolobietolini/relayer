import { isPlainObject } from "./merge.js";

export function createItem(data, index) {
  if (typeof data === 'function') {
    return { kind: 'fn', index, fn: data };
  }
  if (data && isPlainObject(data)) {
    if ('event' in data) {
      const { event, ...rest } = data;
      return { kind: 'event', index, name: event, data: rest };
    }
    return { kind: 'data', index, data };
  }
  // maybe i do not want to throw but catch()?
  throw new TypeError(
    `Invalid item at index ${index}: expected a function or plain object, got ${typeof data}`
  );
}