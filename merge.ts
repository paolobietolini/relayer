export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || Array.isArray(value) || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  if (!(proto === null || proto === Object.prototype || Object.getPrototypeOf(proto) === null)) return false;
  return Object.prototype.toString.call(value) === "[object Object]";
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export function merge(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    if (UNSAFE_KEYS.has(key) || key === 'event' || key === 'eventInfo' ) continue;
    if (typeof value === 'undefined') continue
    if (value === null) { delete target[key]; continue; }

    const existing = Object.hasOwn(target, key) ? target[key] : undefined;
    if (isPlainObject(existing) && isPlainObject(value)) merge(existing, value)
    else target[key] = structuredClone(value);
  }
}
