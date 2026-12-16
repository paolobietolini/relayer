import { isPlainObject } from "./merge.ts";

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
