---
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

`addon install` installs the addons an addon's `addon.json` lists in `dependencies`, each as the newest version in every range on it, and records them in `addons.lock.json` only: a lock entry's `dependencies` says what its addon needs, and a dependency stays while an addon `addons.json` names needs it. The install refuses a loop with `AddonDependencyCycle`, ranges no version satisfies with `AddonDependencyConflict`, an installed addon outside a new range with `AddonDependencyOutOfRange` and a dependency whose name another addon has with `AddonDependencyKeyTaken`, and writes nothing then. `addon remove` refuses an addon another installed addon needs with `AddonDependencyInUse`, by its `addon.json` or a pack its manifest names, and removes the dependencies nothing else needs. `addon update` and `addon sync` install and move dependencies to keep every range met, and `addon list` names the addons that need each one.
