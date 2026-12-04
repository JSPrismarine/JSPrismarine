---
'@jsprismarine/prismarine': patch
---

The world builds the view its precipitation rolls read once a tick instead of once for every simulated chunk, so a tick no longer asks the server for the world's entity runtime and content block world for each of those chunks. With 25 simulated chunks that is one lookup a tick where it was 25. Where ice and snow form is unchanged.
