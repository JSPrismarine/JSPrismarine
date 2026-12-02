---
'@jsprismarine/prismarine': patch
---

A furnace's or brewing stand's screen is shown its progress as it opens. A Bedrock client gets every property before `ContainerOpen` and the nonzero ones again after it, as the pinned servers send a brewing stand's, and a Java client gets them after the screen's slots. `SessionPresenter.openContainer` takes the properties as a fourth argument, and `World.stationScreenDataAt` reads them from a loaded block entity.
