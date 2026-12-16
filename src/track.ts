import { createRelayer } from "./relayer.ts";

const script = document.currentScript as HTMLScriptElement | null;
const name = script?.dataset.layer ?? 'relayer';

const w = window as unknown as Record<string, any[]>;
createRelayer((w[name] ??= []));