export type Item = Record<string, unknown>;
export type State = Record<string, unknown>;
export type Scope = 'past' | 'future' | 'all';

/** Called with a copy of the event item, `this` is the relayer. */
export type Handler = (this: Relayer, item: Item) => void;
/** A function pushed to the relayer: called once, never stored. */
export type RelayerFn = (this: Relayer, relayer: Relayer) => void;
export type QueueItem = Item | RelayerFn;

export interface ListenerOptions {
  scope?: Scope;
}

export interface Relayer extends Array<QueueItem> {
  getState(path?: string | string[]): unknown;
  /** Returns a function that removes the listener. */
  on(name: string, handler: Handler, options?: ListenerOptions): () => void;
  off(name: string, handler: Handler): void;
}
