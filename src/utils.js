import { isPlainObject } from "./merge.js";
export function getPath(obj, path, defaultValue) {
  if (!isPlainObject(obj)) return defaultValue;
  const keys = Array.isArray(path) ? path : path.split('.');
  let result = obj;
  for (const key of keys) {
    if (result === null || typeof result !== 'object' || !Object.hasOwn(result, key))
      return defaultValue;
    result = result[key];
  }
  return result === undefined ? defaultValue : result;
}
