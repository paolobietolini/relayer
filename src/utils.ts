import { isPlainObject } from "./merge.ts";
import type { Relayer } from "./types.ts";

export function getPath(obj: unknown, path: string | string[], defaultValue?: unknown): unknown {
  if (!isPlainObject(obj)) return defaultValue;
  const keys = Array.isArray(path) ? path : path.split('.');
  let result: unknown = obj;
  for (const key of keys) {
    if (result === null || typeof result !== 'object' || !Object.hasOwn(result, key))
      return defaultValue;
    result = (result as Record<string, unknown>)[key];
  }
  return result === undefined ? defaultValue : result;
}


export function defineVersion(version: string, queue: Relayer, key: symbol): boolean {
  const existing = (queue as any)[key];
  if (existing) {
    if (existing.version !== version)
      console.warn(`[relayer] version v${version} not active. Version v${existing.version} already present.`);
    return false;
  }
  Object.defineProperty(queue, key, {
    value: Object.freeze({ version }),
  });
  return true;
}