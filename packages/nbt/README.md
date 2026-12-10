# @jsprismarine/nbt

[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/nbt)](https://www.npmjs.com/package/@jsprismarine/nbt)

Reads and writes NBT, the tag format Minecraft stores worlds, items and entities in.

## Binary NBT

`NBTReader`, `NBTWriter` and `NBTTagCompound` read and write the binary format in either byte
order, with or without the varint lengths Bedrock's network protocol uses.

Strings follow the edition the byte order belongs to. Little-endian NBT is Bedrock's and holds
standard UTF-8. Big-endian NBT is Java's and holds the modified UTF-8 of Java's
`DataInput.readUTF`, which writes NUL as `C0 80` and a character such as an emoji as two
three-byte surrogate halves. `@jsprismarine/nbt/mutf8` exports the encoder and decoder for code
that writes Java NBT strings by hand.

A reader refuses compounds and lists nested more than 512 levels deep, the root included, as Java
does. For NBT a peer sent, give the reader an allocation budget so a small payload cannot claim
gigabytes once read: `reader.setAllocateLimit(NBTStreamReader.PEER_ALLOCATION_LIMIT)`, or the
same value as the last argument of `NBTTagCompound.readFromStream`. Readers have no budget unless
one is set, so world saves and other data read from disk load whatever their size.

## Typed tags, SNBT and paths

Three modules handle NBT that commands edit:

- `@jsprismarine/nbt/tag` models every tag as immutable plain data: `{ type: 'int', value: 3 }`,
  with lists as arrays, compounds as records and longs as `bigint`s.
- `@jsprismarine/nbt/snbt` reads and prints stringified NBT in Java Edition's grammar.
- `@jsprismarine/nbt/path` reads NBT paths such as `Items[{id: "minecraft:stone"}].Count`, and
  edits a compound at a path the way `/data modify` does. Each edit returns a new root and leaves
  the old one unchanged.

```ts
import { parseNbtPath, setAtPath } from '@jsprismarine/nbt/path';
import { formatSnbt, parseSnbt, parseSnbtCompound } from '@jsprismarine/nbt/snbt';

const root = parseSnbtCompound('{Items: [{id: "minecraft:stone", Count: 3b}]}');
const { root: edited, changed } = setAtPath(root, parseNbtPath('Items[].Count'), parseSnbt('64b'));

formatSnbt(edited); // '{Items: [{Count: 64b, id: "minecraft:stone"}]}'
changed; // 1
```

Errors are `NbtErrors` from `@jsprismarine/errors/nbt`. Their messages are the text Java Edition
shows for the same mistake.
