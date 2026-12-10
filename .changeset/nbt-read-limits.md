---
'@jsprismarine/nbt': patch
'@jsprismarine/protocol': patch
'@jsprismarine/errors': patch
---

The NBT reader refuses compounds and lists nested more than 512 levels deep, the root included, with `NestedTooDeep`, as Java does; nested lists used to overflow the stack. It charges its allocation budget for each list element and string, and the new `NBTStreamReader.PEER_ALLOCATION_LIMIT` (2 MiB) budget applies to every NBT compound the protocol reads off the network, so a list of millions of empty compounds no longer allocates gigabytes. `NBTTagCompound.readFromStream` takes the budget as an optional last argument. Readers of data on disk keep no budget. A `StructureTemplateDataResponsePacket` template is read against a larger budget, sized for the two block index layers of a 64 × 384 × 64 structure plus the 2 MiB, so a full-size structure still decodes. A varint list of ints or longs no longer needs four or eight bytes of input per element, since a small varint value takes one; such lists used to fail with `ExpectedIntList` or `ExpectedLongList`.
