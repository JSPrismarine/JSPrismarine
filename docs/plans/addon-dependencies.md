# Addon dependencies

Started 2026-12-05. This plan follows [JSPrismarine addons](first-party-addons.md), whose installer
it extends. Tick slices off, and reshape them as the work teaches us things.

## Goal

An addon names the other addons it needs, and `addon install` installs them. The demo server's
MMORPG is many small public addons that build on shared ones, such as `standard-placeholders`
under `tab-list`, so an owner should install the addon they want and get what it runs on.

What done looks like:

- `addon.json` takes a `dependencies` object of install ids and ranges:
  `{ "standard-placeholders": "^1.0.0" }`. `addon install tab-list` then installs
  `standard-placeholders` too, records both in `addons.lock.json`, and loads them.
- An install refuses a dependency cycle and a version conflict with an error from
  `@jsprismarine/errors` that names the addons and ranges involved, and writes nothing.
- `addon remove standard-placeholders` refuses while `tab-list` is installed, and says so.
  `addon remove tab-list` also removes `standard-placeholders` when the owner never asked for it
  and nothing else needs it.
- `addon update`, `addon sync` and the startup sync keep dependencies in line, and `addon list`
  says which addons each one is installed for.
- Install and remove stay methods of `AddonManager`, so the management protocol can call them
  later without the console command.

Out of scope for now:

- Backtracking. An install takes the newest version of each addon in its range, then checks its
  dependencies against that. It never tries an older version of the dependent to find one whose
  dependencies fit.
- Optional dependencies, and dependencies on a pack in `content-world-packs`.
- Showing dependencies in the marketplace. The index does not carry them yet.
- Declaring the dependencies of JSPrismarine's own addons. `tab-list` can name
  `standard-placeholders` once a published server release reads `dependencies`, since a server
  that does not know the key refuses the `addon.json`.

## What we know

- The installer is `AddonManager` in `packages/prismarine/src/addons/`. `install`, `update`,
  `remove` and `sync` each run one at a time on a `SerialQueue` and read both files again.
- `addon.json` is parsed by `parseAddonMetadata` in `@jsprismarine/addon-tools`, which the build
  and the server share. It refuses keys it does not know, so a server that predates a key refuses
  an addon that uses it. The index lists `minServer`, and an install picks the newest version
  whose `minServer` the server meets, so an older server takes an older version instead of
  failing.
- A pack's manifest lists `dependencies` by header UUID and version. The installer reads them
  into `PackSummary.dependencies`, orders the behavior packs by them and warns when no installed
  addon holds one. The index records no pack UUIDs, so a UUID cannot be looked up as an addon.
- `addons.json` says what the owner asked for, and `sync` removes a locked addon it no longer
  names.

## Decisions

- **`addon.json` declares addon dependencies; the manifest's stay pack checks.** A manifest's
  dependency names a pack by UUID, and the index records no UUIDs, so the installer cannot map one
  to an addon to download. The manifest is also the client's to read: a behavior pack that depends
  on a resource pack in the same `.mcaddon` already installs with it. So `addon.json`'s
  `dependencies` decides what installs, and the manifest's list keeps doing what it does now:
  it orders the packs, and the installer warns when no installed addon holds a pack it names.
  `addon remove` also refuses to remove an addon whose pack another installed addon's manifest
  names, when no other installed addon holds that pack.
- **Install ids name dependencies.** A key of `dependencies` is an install id, as `addon install`
  and `replacedBy` take it: a bare name is one of JSPrismarine's own addons, and
  `<owner>/<repo>/<name>` one from another source. A dependency always comes from a source, so it
  has an index and a hash. The value is a range, as in `addons.json`.
- **A dependency installs under the key of the addon that already has its source and name.** An
  installed addon from the same source with the same name counts, under whatever key `as` gave it.
  Otherwise the dependency installs under its name, and an install whose dependency's name is
  taken by another addon fails and says to install that one under another name first.
- **An implicit dependency lives in the lock only.** `addons.json` keeps saying what the owner
  asked for. Each lock entry records the `dependencies` its addon declared, so the lock alone
  says what needs what. A locked addon that `addons.json` does not name stays while an addon
  `addons.json` names needs it, directly or through another dependency, and goes when nothing
  does: `addon remove` and `sync` remove it and log why. `addon install` of an addon that is only a
  dependency adds it to `addons.json`, and it stays after its dependents go.
- **A version satisfies every range on it.** The ranges on an addon are its own range in
  `addons.json`, when it has one, and each range its installed dependents declare.
  - `addon install` never moves an addon that is already installed. When the installed version is
    outside a range the new addon declares, the install fails with
    `AddonDependencyOutOfRange` and says to update that addon first.
  - A dependency that is not installed resolves to the newest version that falls in every range
    on it and runs on the server. When none does, the install fails with
    `AddonDependencyConflict`, which lists each range and the addon that asked for it.
  - `addon update` resolves each addon within every range on it, dependencies included, and then
    installs or moves the dependencies its new versions declare.
  - `sync` resolves again an addon whose lock falls outside a range on it, as it does now for an
    edited range in `addons.json`.
- **A cycle fails.** Dependencies form a tree, so an addon that needs itself, directly or through
  others, fails with `AddonDependencyCycle`, which names the loop.
- **An install resolves everything before it writes.** It downloads and checks the addon and
  every dependency it lacks, then places them and writes both files. A conflict, a cycle or a
  failed download leaves `addons/` and both files as they were.

## How we measure

`AddonManager.test.ts` serves indexes from a local HTTP server, as the installer's tests already
do:

- An install that brings in a dependency, and one whose dependency is already installed, under its
  own name or an alias.
- A chain of two dependencies, and two addons that share one.
- A cycle, a conflict between two ranges, an installed version outside a new range, and a
  dependency whose name another addon holds. Each fails with its error and writes nothing.
- `remove` refusing a needed addon, by `addon.json` and by a manifest dependency, and pruning an
  implicit dependency once nothing needs it.
- `install` of an implicit dependency adding it to `addons.json`.
- `update` moving a dependency for a dependent's new range, and installing a dependency a new
  version adds.
- `sync` installing the dependencies of an entry added to `addons.json` by hand, restoring a
  missing implicit dependency from its lock, and keeping a dependency an addon still needs.

`addon.test.ts` in `@jsprismarine/addon-tools` checks the `dependencies` key's shape.

## Slices

1. [x] **The plan.** This document.
2. [ ] **`addon.json` reads `dependencies`.** `parseAddonMetadata` in `@jsprismarine/addon-tools`
       checks the key, and the writing guide documents it.
3. [ ] **The installer.** The lock's `dependencies`, the errors in `@jsprismarine/errors`, and
       `install`, `remove`, `update`, `sync` and `list` as above, with the installing guide.

## Risks

- **An older server refuses an addon with dependencies.** It reads `addon.json` strictly, so an
  addon that declares dependencies sets a `minServer` that reads them. An install from a source
  then skips to an older version on an older server instead of failing.
- **A dependency runs code the owner did not name.** The console prints each dependency it
  installs, where it came from and which addon needs it, as it does for the addon asked for.
