# Services between packs

Started 2026-12-05. This plan is a working document: tick slices off, and add or reshape them as
the work teaches us things. It generalizes the placeholder registry of
[Placeholders and the tab list](placeholders-and-tab-list.md), and
[ADR 0032](../adr/0032-packs-call-each-other-through-a-service-registry.md) records the decision.

## Goal

A pack calls another pack's functions in the same tick. Today the only way across is
`/scriptevent`, which every pack receives on the next script flush, so a cross-pack call is a tick
late and gives no answer back. The placeholder registry already lets one pack answer another
synchronously, for one shape of question. A service registry does the same for any function a pack
chooses to offer.

The demo server is to be an MMORPG built from many small public addons. An economy addon offers
balances, a quest addon pays rewards through it, and a private pack on the demo server tunes the
economy's starting balance without copying the addon.

What done looks like:

- `@jsprismarine/services`, a third JSPrismarine module, loaded like `@jsprismarine/placeholders`.
- A pack provides a service under an id such as `economy:bank`, with a semantic version, its
  methods and plain data.
- Another pack gets the service with a version range, calls a method with plain data and callbacks,
  and gets plain data back in the same tick.
- A missing or incompatible provider throws an error that says which, before any call runs.
- A later pack in the world's pack order replaces an earlier pack's service of the same id, and a
  pack can patch a service: change some of its methods, and merge a change into its data.
- A pack's services and patches go when its scripts stop, as on `/reload`.

Out of scope for now:

- Calling the method a patch replaced. A patch that wants to wrap behavior provides a service of
  its own.
- Functions in a method's return value or in a callback's arguments. Only a call's arguments carry
  callbacks.
- Prerelease and build parts of a version, such as `1.0.0-beta.1`.
- Dependencies between addons in the installer, which a sibling change builds. The registry checks
  versions when a pack asks, whatever the installer did.

## What we know

- Every pack runs in a QuickJS context of its own, in one runtime on the world thread
  ([ADR 0020](../adr/0020-scripts-run-in-quickjs-on-the-world-thread.md)). An object of one
  context reaches another only through the host, as a handle the host reads. The placeholder
  registry passes only strings across for this reason, and calls a provider's resolver in the
  provider's own context.
- The packs load in the order the world applies them: the world's own packs, then each installed
  addon's. A later pack's file wins, as `packStructures` and the data-driven loader
  ([precedence](../data-driven/using-packs.md#precedence-later-pack-wins-whole-replacement)) do.
- A reload stops every pack's scripts at once and starts them again in new contexts, so nothing a
  pack holds of another pack outlives the reload.
- A resolver runs in the budget of the script that renders. The watchdog counts steps
  ([ADR 0021](../adr/0021-the-script-watchdog-counts-steps.md)), so a call into another pack
  charges the caller's tick, and its errors end the caller's callback.

## Shape

### The module

```ts
interface ServiceDefinition {
    readonly version: string;                       // MAJOR.MINOR.PATCH
    readonly methods: Readonly<Record<string, (...args: any[]) => unknown>>;
    readonly data?: unknown;                        // plain data
}

interface ServicePatch {
    readonly version: string;                       // the range of the service it applies to
    readonly methods?: Readonly<Record<string, (...args: any[]) => unknown>>;
    readonly data?: unknown;                        // a JSON merge patch
}

interface Service {
    readonly id: string;
    readonly version: string;
    readonly pack: string;
    readonly data: unknown;
    call(method: string, ...args: unknown[]): unknown;
}

provide(id: string, service: ServiceDefinition): ServiceRegistration;
patch(id: string, patch: ServicePatch): ServiceRegistration;
get(id: string, range?: string): Service;
list(): readonly ServiceInfo[];
```

An id is `namespace:name`, each part lowercase letters, digits and underscores starting with a
letter, the placeholder name rule. A pack may provide an id once and patch it once at a time.

### Versions

A provider's version is `MAJOR.MINOR.PATCH`. A consumer passes a range in npm's grammar, the
subset packs use: a version (`1.2.3`), a partial version (`1`, `1.2`, `1.x`), `*`, caret (`^1.2`),
tilde (`~1.2.3`), the comparisons `>=`, `>`, `<=`, `<` and `=`, comparators joined by spaces for
"and", and `||` for "or". `get` without a range takes any version.

`get` checks the range when it is called, and so does every later use of the service it returns,
since a pack may replace or drop the service between them. No provider throws `ServiceMissing`; a
provider outside the range throws `ServiceIncompatible`, which names the version it found. A pack
that can run without the service catches the error, as it catches the module's `import()`.

### Calls

`call(method, ...args)` runs the method in the context of the pack that gave it, with `this`
undefined, and returns what it returned. Each argument and the return value cross as JSON:
strings, finite numbers, booleans, `null`, arrays and plain objects. `undefined` in an array
becomes `null` and an `undefined` property is left out, as `JSON.stringify` does. Anything else
throws `ServiceValue`, naming the path to the value.

A function in a call's arguments crosses as a callback: the provider gets a function that calls the
consumer's function in the consumer's context, with plain data both ways. The consumer's module
keeps each function it passed, so passing the same function again gives the provider the same
callback index, and the callback stays callable until the consumer's scripts stop. A consumer that
passes a new closure on every call keeps every one of them until then.

A method that throws makes the call throw `ServiceMethodThrew`, which names the service, the
method, and the error's name and message. The watchdog's errors end the whole callback instead,
as a placeholder resolver's do.

### Overrides and patches

The registry keeps every provider and patch of an id, and folds them in the world's pack order,
lowest first, each time it resolves the id:

1. A provider replaces whatever came before it whole: its version, methods and data, and every
   patch folded so far.
2. A patch whose range matches the version folded so far replaces the methods it names and merges
   its data into the data with [JSON merge patch](https://www.rfc-editor.org/rfc/rfc7386) rules:
   an object merges key by key, `null` removes a key, and anything else replaces the value.
3. A patch whose range does not match, or that comes before any provider, does nothing. The
   content log reports the first time a patch is skipped against a provider.

The fold follows the data-driven loader's rule, where a later pack replaces an earlier pack's
definition whole, and adds the patch as an explicit merge, the way Java tags opt into merging.
Two public addons that both provide `economy:bank` resolve to the later one, and `list` shows
which pack won.

### Ownership

A provider or patch belongs to the pack that registered it. `unregister` ends it, and every one of
a pack's registrations ends when its scripts stop. A consumer's `Service` holds no provider, only
the id and the range, so it reaches whatever provider and patches are registered when it is used.

## Slices

- [x] 1. This plan and the ADR.
- [x] 2. The version ranges and the registry's fold, unit-tested without the engine.
- [x] 3. The module in the runtime: provide, patch, get, call with callbacks, list, and cleanup on
      reload, tested with two packs in a runtime.
- [x] 4. The generated docs facts, the guide section and the typings.

## Decisions

- **A module of its own.** The service registry has its own types (`Service`, `ServicePatch`,
  `ServiceInfo`), so it follows the split rule of the placeholders and becomes
  `@jsprismarine/services` rather than a member of `@jsprismarine/server`.
- **JSON across contexts.** Plain data crosses as JSON text, which both contexts parse with their
  own intrinsics. Sharing objects between contexts would let one pack hold another's prototypes
  and mutate them. See the ADR.
- **Late binding.** A consumer's `Service` resolves the id on each use, so a `/reload`, an
  `unregister` or a pack added later never leaves it calling a dead provider.
