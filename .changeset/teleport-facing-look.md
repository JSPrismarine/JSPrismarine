---
'@jsprismarine/commands': patch
---

`/teleport <targets> <location> facing ...` passes what the targets face to the host as a new optional `LookTarget` argument of `EntityCommandHost.teleport`, so a host can turn a client to face it. `facing entity <entity>` without an anchor now runs and aims at the entity's feet, and the rotation is measured from the command's anchor.
