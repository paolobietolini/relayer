# Design

This file explains how `relayer` is built and why. For how to use it, see [README.md](README.md).

## Goal

A data layer that a site writes to without knowing who reads it. The site pushes plain objects into an array. The library keeps a merged **state**, lets anyone **listen** to events, and replays past events to listeners that arrive late. The idea comes from the Adobe Client Data Layer, adapted to the needs of this project.

## Principles

1. **Analytics must never break the site.** `push` does not throw. Bad data is dropped with a warning.
2. **The page does not wait for the library.** The array exists before the script loads, and the script picks up what is in it.
3. **Nobody shares memory with the page.** State, history and handler arguments are copies.
4. **No side effects on import.** Only the script tag build touches `window`.
5. **No dependencies, nothing kept in the browser.** No cookies, no `localStorage`.

## Structure

```
src/
  index.ts      public API for import (no side effects)
  track.ts      script tag entry: reads data-layer, starts on window
  relayer.ts    RelayerManager + createRelayer: the queue, the state, the wiring
  listener.ts   RelayerListener: listeners, history, replay
  item.ts       createItem: decides what a pushed value is
  merge.ts      merge + isPlainObject: how state changes
  utils.ts      getPath: safe read by path
  types.ts      public types
```

`index.ts` and `track.ts` are separate entries. The ES module build starts from `index.ts` and the script tag build from `track.ts`, so importing the library never creates globals.

## How a push flows

```
push(a, b, c)
  -> items go to an internal waiting list
  -> if already processing, return (the running loop will reach them)
  -> loop: take the first waiting item
       createItem  -> 'data' | 'event' | 'fn'    (throws on invalid shape)
       data   -> merge into state
       event  -> merge into state (without the event key)
                 copy the event, add it to history, notify listeners
       fn     -> call it with the relayer
       store the original item in the array (not for functions)
       any error -> console.warn, item skipped, loop continues
```

The array is a real `Array`. `push` is replaced with a non-enumerable function, and `getState`, `on` and `off` are added the same way.

## Decisions

### Start: take over an existing array

`createRelayer(queue)` splices the pending items out of the array, replaces `push`, and pushes them back through the new `push`. This is the same pattern Google Tag Manager and Adobe use. The page writes to a plain array, and the library takes control when it arrives. The global name is a parameter (`data-layer`) because the library cannot guess it.

### Start twice: mark the array, not the module

A module-level `WeakSet` only protects against the same copy of the code. Two bundles on the page, or a cached old version, would each wrap `push` and process every event twice. The marker is a property on the array itself, keyed with `Symbol.for(...)`, which is shared between separate copies of the library. It is non-enumerable and read-only.

### Drop bad data instead of throwing

The library runs on other people's pages with data it does not control. A thrown error would stop the caller's script, and dropping a field costs far less than a broken page. So:

- invalid items are skipped with `console.warn`,
- invalid keys inside valid items are skipped,
- everything else in the same `push` is still processed.

The one deliberate exception is `on(name, notAFunction)`, which throws a `TypeError`. That is a programming error in code the developer writes, not page data, and failing loudly there is more useful than silently ignoring the listener.

### Arrays are all or nothing

If an array contains something that cannot be copied (a function, a DOM element), the whole array is dropped with a warning and the old value stays. Keeping only the copyable elements would leave a state that never existed on the page, such as an `items` list missing the entries that failed. It is better to keep the last complete value.

### Merge rules

- Plain objects merge recursively. This is what lets several parts of a site each push their own section (`page`, `user`, `ecommerce`) into one state.
- Arrays and scalars replace. Merging arrays by index has no sensible meaning for a list of products.
- `null` deletes a key. It is the only way to remove something once it has been pushed, and it is what `undefined` cannot do, because `undefined` is also what a missing property looks like, so it means "no change".
- `__proto__`, `constructor` and `prototype` are never copied, which prevents prototype pollution from parsed JSON.
- A circular reference is skipped by remembering the objects on the current path. The rest of the object is merged.
- Values are copied with `structuredClone`. A value that cannot be cloned is dropped with a warning.

### The `event` key is not stored in state

State describes the page (`page`, `user`, `cart`). An event describes something that happened. Keeping `event: 'cta_click'` in state would make it look like a fact about the page. Other keys of an event (such as `eventInfo`) are stored as they are. If you do not want them in state, push them in an event only and read them from the handler.

### Events: copies, replay, scopes

- Each event is copied once when it is processed and the copy is stored in history. Changing your object afterwards changes nothing for later listeners.
- Each handler receives its own `structuredClone` of that copy, so one handler changing its argument cannot affect another.
- Listeners can ask for `past`, `future` or `all`. Replaying history to a late listener is what makes the order of loading irrelevant: the tag manager can load a minute after the page and still see `page_view`.
- `'*'` listens to every event, because tag-style consumers often want all of them.
- The copy follows the merge rules (functions removed, `null` left out). It is built with the same code as the state so the two cannot disagree about what is valid.

### Sequential processing

A push made inside a handler goes to the end of the waiting list and runs after the current item. The alternative, processing it immediately, would make handlers run in a nested way: `b` would fire in the middle of `a`'s handler, before `a`'s other handlers had seen `a`. With a queue, every handler sees events in the order they were pushed. Everything is still synchronous: by the time the outermost `push` returns, everything has been processed.

### Functions are called, not stored

A pushed function is a command (`dl.on(...)`, `dl.getState()`), not data. It runs once and is not kept in the array, so the array contains only things that can be replayed.

### The listener class is private

`RelayerListener` (with `addEventListener` and `removeEventListener`) is an internal class held in a `#private` field of the manager and not exported. The public surface of the array is only `push`, `getState`, `on` and `off`. A smaller surface is easier to keep stable, and nobody can reach the internal history.

### Objects from other realms

`isPlainObject` accepts objects whose prototype is `null`, this realm's `Object.prototype`, or the `Object.prototype` of another realm (an iframe, for example). The check used for the last case is "the prototype has no prototype of its own". A strict `=== Object.prototype` check would silently drop every item pushed from an iframe. Arrays, dates, maps and class instances are still rejected.

### Build

TypeScript is used for sources and tests. Node 24 runs `.ts` directly, so tests need no build step, which is why the code avoids `enum`, `namespace` and constructor parameter properties (`erasableSyntaxOnly`). `esbuild` produces the minified bundles and `tsc` produces the declarations only. `scripts/fix-dts.mjs` exists because `tsc` keeps `.ts` extensions in generated declarations and consumers need `.js`.

## Known limitations

| Limitation | Why it is accepted | Possible later change |
|---|---|---|
| History is unbounded | Replay needs every event. Typical pages push a few dozen. | A maximum size, or a per-name limit. |
| `eventInfo` and other event keys end up in state | Only `event` is excluded by design. | An option to keep event details out of state. |
| `null` inside an event is left out of the handler's copy | The copy is built with the merge rules, where `null` deletes. | A separate cloning step that keeps `null`. |
| Items that cannot be copied are dropped, not reported to the page | The page must not break. A warning is logged. | A hook for reporting. |
| No persistence between page loads | No browser storage by design. | None planned. |
| Needs a browser from about 2022 on | `structuredClone` and private fields. | A fallback copy if older support is needed. |
| `data-layer` needs a classic script tag | It reads `document.currentScript`. | A query string on the script URL. |
