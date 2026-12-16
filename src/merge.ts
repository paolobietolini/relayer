export type PlainObject = Record<string, unknown>;

export function isPlainObject(obj: unknown): obj is PlainObject {
  return obj !== null &&
    typeof obj === 'object' &&
    Object.getPrototypeOf(obj) === Object.prototype;
}
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SKIPPED_TYPES = new Set(['function', 'undefined', 'symbol']);
export function merge(target: unknown, source: unknown, path = new WeakSet<object>()): void {
  if (!isPlainObject(target) || !isPlainObject(source)) return;
  if (path.has(source)) return;
  path.add(source);
  for (const [k, v] of Object.entries(source)) {
    if (BLOCKED_KEYS.has(k)) continue;
    if (SKIPPED_TYPES.has(typeof v)) continue;
    if (v === null) { delete target[k]; continue; }
    if (isPlainObject(v)) {
      if (!Object.hasOwn(target, k) || !isPlainObject(target[k]))
        target[k] = {}
      merge(target[k], v, path);
    } else {
      try {
        target[k] = structuredClone(v);
      } catch {
        console.warn(`[relayer] non-clonable value in "${k}", ignored`);
      }
    }
  }
  path.delete(source);
}
