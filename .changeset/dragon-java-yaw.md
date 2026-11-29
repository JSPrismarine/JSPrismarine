---
'@jsprismarine/prismarine': patch
---

The ender dragon flies head first on Java clients. A Java client draws the dragon facing away from its yaw, since Java's dragon `yRot` points at its tail, and the server sent it the yaw the dragon faces, so it flew backwards ([#3956](https://github.com/JSPrismarine/JSPrismarine/issues/3956)). The Java presenter now turns the dragon's yaw and head yaw around in `Spawn Entity`, `Teleport Entity` and `Set Head Rotation`.
