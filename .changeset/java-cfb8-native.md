---
'@jsprismarine/prismarine': patch
---

A Bun server encrypts its Java players' connections with the native networking library's AES-CFB8. Bun's `node:crypto` has no `aes-128-cfb8`, so the server ran AES in JavaScript, one block for every byte it sent or read. The JavaScript cipher stays for a machine with no native build, and for a build published before the native cipher. Node.js keeps its own `aes-128-cfb8`.
