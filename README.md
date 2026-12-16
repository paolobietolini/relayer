# relayer

A small data layer for the browser. The page pushes plain objects into an array, `relayer` keeps a merged **state**, and anyone can **listen** to events, even ones pushed before they started listening.

- Zero dependencies, about 3 KB minified (1.5 KB gzipped).
- The data layer stays a normal array. Queue items before the script loads, nothing is lost.
- `push` never throws: analytics code must not break the site.
- Written in TypeScript, ships types.

> Needs a browser from about 2022 on (`structuredClone`, private class fields, `Object.hasOwn`). There is no support for older browsers.

## Quick start

### Script tag

```html
<script>window.relayer = window.relayer || [];</script>
<script src="/relayer.min.js" async></script>

<script>
  relayer.push({ page: { name: 'home', language: 'en' } });
  relayer.push({ event: 'cta_click', eventInfo: { id: 'hero' } });
</script>
```

The script can load before or after your pushes. Whatever is in the array when it starts is processed in order.

To use another global name, tell the script which one:

```html
<script>window.myLayer = window.myLayer || [];</script>
<script src="/relayer.min.js" data-layer="myLayer" async></script>
```

Without `data-layer` the name is `relayer`.

### npm / bundler

```ts
import { createRelayer } from 'relayer';

const relayer = createRelayer();            // or createRelayer(window.myLayer)
relayer.push({ event: 'page_view' });
```

`import` has no side effects: nothing is created or started until you call `createRelayer`. `RelayerManager` is also exported if you prefer `new RelayerManager({ relayer: queue })`.

## What you can push

| Item | What happens |
|---|---|
| A plain object without `event` | Merged into the state. |
| A plain object with a string `event` | Merged into the state (without the `event` key), then sent to the listeners of that event. |
| A function | Called once with the relayer as argument and as `this`. It is **not** stored in the array. |
| Anything else | Skipped with a `console.warn`. The rest of the push is still processed. |

```ts
relayer.push({ page: { name: 'home' } });               // state
relayer.push({ event: 'add_to_cart', item: { id: 7 } }); // event + state
relayer.push((dl) => {                                    // function
  console.log(dl.getState('page.name'));
});
```

`push` returns the length of the array, like a normal `push`. Functions and skipped items are not stored, so they are not counted.

## API

### `relayer.getState(path?)`

Returns a **copy** of the merged state, or of the value at `path` (a dotted string or an array of keys). A missing path returns `undefined`. Changing what you get back does not change the state.

```ts
relayer.getState();                 // { page: { name: 'home' } }
relayer.getState('page.name');      // 'home'
relayer.getState(['items', '0']);   // first element of items
relayer.getState('nope.nothing');   // undefined
```

Only the state's own keys are followed, so `getState('constructor')` is `undefined`.

### `relayer.on(name, handler, options?)`

Adds a listener and returns a function that removes it.

```ts
const off = relayer.on('cta_click', (event) => {
  console.log(event);   // { event: 'cta_click', eventInfo: { id: 'hero' } }
});
off();
```

- `name` is an event name, or `'*'` for every event.
- `handler` gets a **copy** of the event (the pushed object, `event` key included). `this` is the relayer.
- `options.scope` decides what the handler receives:

| scope | Past events | Future events |
|---|---|---|
| `'all'` (default) | yes, replayed in order | yes |
| `'past'` | yes | no |
| `'future'` | no | yes |

Replay is synchronous: the handler has already run for every past event by the time `on` returns.

### `relayer.off(name, handler)`

Removes a listener. Unknown names or handlers are ignored.

### Types

`Relayer`, `Handler`, `Item`, `QueueItem`, `RelayerFn`, `Scope`, `State` and `ListenerOptions` are exported from the package.

## Rules and edge cases

Read this section before relying on the details. These are choices, with reasons in [DESIGN.md](DESIGN.md).

### How the state is merged

- Nested plain objects are merged key by key.
- Arrays and every other value **replace** the old value. Arrays are not merged by index.
- `null` **deletes** the key. `undefined` leaves it unchanged.
- Dates, Maps, Sets and similar values are stored as copies.
- The keys `__proto__`, `constructor` and `prototype` are ignored (they can corrupt other objects).
- The `event` key is not stored. Other keys such as `eventInfo` are.

```ts
relayer.push({ page: { name: 'home', language: 'en' } });
relayer.push({ page: { name: null, language: undefined } });
relayer.getState();   // { page: { language: 'en' } }
```

### What gets dropped

The library prefers to **lose a bad piece of data** over throwing or breaking the rest.

| You push | Result |
|---|---|
| a function as a value (`{ onClick() {} }`) | that key is skipped, the other keys are kept |
| an object holding only functions (`{ el: { f() {} } }`) | state gets an empty `el: {}` |
| an array that contains a function or a DOM element | the **whole array** is dropped, with a `console.warn`. A previous value for that key stays as it was |
| a value that cannot be copied (for example a DOM node) | that key is dropped, with a `console.warn` |
| an object that contains itself | the circular part is skipped, the rest is kept |
| a class instance, an array, `null`, a string or a number as the item | the item is skipped with a `console.warn` |
| `{ event: 5 }` (an `event` that is not a string) | the item is skipped with a `console.warn` |
| `undefined` or a `symbol` as a value | skipped |

Arrays are all or nothing because merging half an array would leave a state that never existed on the page.

Objects created in another window or iframe are accepted as plain objects.

### Events

- The event handlers get a **copy made when the event was processed**. Changing your object after the push changes nothing for later listeners.
- That copy follows the same drop rules as the state: functions are removed, and a `null` value is left out (it is not kept as `null`).
- The array itself keeps the **original object** you pushed. Only the state and the history are copies.
- A handler that throws is reported with `console.error`. The other handlers and the push carry on.
- Adding the same handler twice for the same name registers it once.
- A handler can remove itself or others while an event is being delivered.
- A handler added **inside** another handler receives the current event once (as a past event), not twice.
- `on` is the only method that throws: it throws a `TypeError` if the handler is not a function. Everything else that comes from page data is skipped instead.

### Order

Items are processed one at a time, in order. A `push` made **inside** a handler or a function is put at the **end** of the queue and runs after the current item (and after anything already waiting) has finished.

```ts
relayer.on('a', () => { order.push('a start'); relayer.push({ event: 'b' }); order.push('a end'); });
relayer.on('b', () => order.push('b'));
relayer.push({ event: 'a' });
// order: a start, a end, b
```

### Items queued before the script loads

When the script starts it takes the items already in the array and processes them in order, including functions. A function queued before the start sees only the state built by the items before it.

### Starting twice

Starting on an array that was already started does nothing, even if the library was loaded twice from separate files or versions. The array is marked with a hidden `Symbol.for('relayer.started')` property.

### Things to know

- **History grows without limit.** Every event is kept (as a copy) so that late listeners can replay it. A page that pushes thousands of events keeps thousands of copies in memory.
- **Nothing is persisted.** No cookies, no `localStorage`. A page reload starts from an empty layer.
- **Everything is synchronous.** When `push` returns, the state and the handlers are up to date.
- **`getState`, `on`, `off` and `push` are not enumerable**, so `console.log(relayer)` shows only the items.
- **`document.currentScript`** is how the script tag build reads `data-layer`. It works for normal and `async` script tags, not for a script loaded as an ES module.

## Builds

| File | Use |
|---|---|
| `dist/relayer.min.js` | Script tag. Starts itself on `window[data-layer ?? 'relayer']`. |
| `dist/relayer.esm.js` | `import`. No side effects. |
| `dist/types/*.d.ts` | Types for the ES module build. |

## Development

Node 24 or newer runs the TypeScript sources directly.

```bash
npm install
npm test             # node --test
npm run typecheck    # tsc, sources and tests
npm run build        # clean, typecheck, test, declarations, both bundles
```

`dist/` is not committed. `scripts/fix-dts.mjs` is part of the build: it rewrites the `.ts` imports in the generated declarations to `.js`.

See [DESIGN.md](DESIGN.md) for how it is put together and why.


[LICENSE](LICENSE)