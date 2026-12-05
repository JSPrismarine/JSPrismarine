# Packs call each other through a service registry

Status: accepted

A pack reached another pack only through `/scriptevent`, which arrives on the next script flush and
returns nothing, so an addon built from smaller addons could not ask one of them a question inside
a tick. JSPrismarine adds `@jsprismarine/services`, a registry where a pack provides a named,
versioned service and another pack gets it by a semver range and calls its methods synchronously.
Arguments and results cross between the packs' contexts as JSON text, and a function in a call's
arguments crosses as a callback into the calling pack's context. A later pack in the world's pack
order replaces an earlier pack's service of the same id whole, and a pack changes a service only
through an explicit patch that names the methods it replaces and a JSON merge patch for its data.

## Considered options

- **Share objects between contexts.** QuickJS could hand one context's object to another. The
  receiver would then hold the sender's prototypes and functions, call them outside the host's
  bookkeeping and mutate them, and a pack's objects would outlive its context on a reload. JSON
  keeps each pack's objects in its own realm, at the cost of copying data on every call.
- **Members of `@jsprismarine/server`.** The registry has a vocabulary of its own, so it follows
  the rule the placeholders set and gets its own module.
- **First registration wins, or the second throws.** The placeholder registry throws for a
  namespace in use. Services are meant to be overridden: a private pack on a server replaces or
  tunes a public addon's defaults. Ordering by the world's pack order, the order the data-driven
  loader already uses, makes the outcome the same whatever order the packs' scripts run in.
- **Merging every later provider.** The data-driven loader never merges two definitions of one
  identifier, and neither does the registry. Merging is the patch's job, and a patch says which
  version range it was written for, so a public addon's major update skips a stale patch instead of
  breaking under it.

## Consequences

- A consumer holds an id and a range, never a provider. Each call resolves the id again, so a
  reload, an `unregister` or a replacement takes effect at the next call.
- A callback a consumer passes stays callable until the consumer's scripts stop, because the
  registry cannot see when the provider drops it. A consumer that passes a new closure on every
  call keeps all of them alive until then.
- A call runs in the caller's watchdog budget, and the provider's code runs inside it.
