export function isPlainObject(obj) {
  return obj !== null &&
    typeof obj === 'object' &&
    Object.getPrototypeOf(obj) === Object.prototype;
}
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SKIPPED_TYPES = new Set(['function', 'undefined', 'symbol']);
export function merge(target, source, path = new WeakSet()) {
  if (!isPlainObject(target) || !isPlainObject(source)) return;
  if (path.has(source)) return;
  path.add(source);
  for (const [k, v] of Object.entries(source)) {
   if (k === 'event' || k === 'eventInfo') continue;
    if (BLOCKED_KEYS.has(k)) continue;
    if (SKIPPED_TYPES.has(typeof v)) continue;
    if (v === null) { delete target[k]; continue; }
    if (isPlainObject(v)) {
      if (!Object.hasOwn(target, k) || !isPlainObject(target[k]))
        target[k] = {}
      merge(target[k], v, path);
    } else { target[k] = structuredClone(v); }
  }
  path.delete(source);
}