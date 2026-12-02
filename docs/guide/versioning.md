---
title: Versioning
description: How to choose a Changeset level for a package change.
group: Documents
category: Guides
---

# Package versioning

Choose a Changeset level for each affected package based on its current version in `package.json`.

| Current package version | Breaking change to a stable surface | Milestone | Anything else |
| --- | --- | --- | --- |
| Below `1.0.0` | `minor` | `minor` | `patch` |

| Current package version | Breaking change | Feature | Fix or performance improvement |
| --- | --- | --- | --- |
| `1.0.0` or later | `major` | `minor` | `patch` |

Below `1.0.0`, a `minor` bump marks something big. Features, fixes, performance work and changes to
internal APIs are all `patch`, even when they change an exported type or signature.

## Stable surfaces

Below `1.0.0`, a change is breaking only when it breaks one of these surfaces and existing users must
change their setup to keep working:

- The server's configuration file format.
- World and save formats.
- The addon and plugin API.
- The documented entry points of the published library packages, such as `@jsprismarine/protocol`,
  `@jsprismarine/raknet` and `@jsprismarine/nbt`.

The server's internal classes, such as presenters, packet handlers, brains and world actions, are not
stable surfaces before `1.0.0`. Changing them is a `patch`.

## Milestones

A milestone is a release the maintainer decides deserves a `minor`, such as a new Bedrock protocol or
a major subsystem landing. Ask before marking a change as one.

## Saying why

A changeset that raises a package's leading version number, a `minor` below `1.0.0` or a `major` from
`1.0.0` on, needs a body line that starts with `Breaks:`, naming the stable surface it breaks, or
`Milestone:`, naming the milestone. `pnpm run lint:changesets` rejects one without it.

From `1.0.0` on, treat a change as breaking when existing users must change code or configuration to
keep working. Removing or renaming a public API, changing a supported format incompatibly, and
changing public types or signatures so existing calls no longer type-check are breaking changes.

When one change affects multiple packages, classify each package separately. The fixed group in
`.changeset/config.json` may propagate the highest required bump to its other members, but it does
not change how you classify the packages directly affected by the change.
