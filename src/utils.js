import { isPlainObject } from "./merge.js";
export function getPath(obj, path, defaultValue) {
    if (!isPlainObject(obj)) return defaultValue;
    const keys = Array.isArray(path) ? path : path.split('.');
    let result = obj;
    for (const key of keys) {
        result = result[key];
        if (typeof result === 'undefined') return defaultValue;  
    }
    return result;
}