---
'@jsprismarine/native-network': patch
'@jsprismarine/errors': patch
---

The native networking library has `Cfb8`, AES-128 in CFB8 mode, the cipher a Java Edition connection runs after its login. It runs in the TLS library the library links, which uses the CPU's AES instructions where it has them. `Cfb8.create` returns `undefined` when no library for the machine loads, or the one that loads was built before the cipher. `openLibrary` binds the library and checks its interface without opening an event queue.
