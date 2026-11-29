---
'@jsprismarine/entity-brains': minor
'@jsprismarine/prismarine': minor
---

Villagers take jobs as Java's do. A villager with no profession claims a workstation within 48 blocks, walks to it, and takes the profession that works there once it is within two blocks, with its happy particles; a nitwit never does. A villager that loses its workstation before it has traded goes back to having no profession, and its offers are drawn again for the next one it takes. Villagers also look for beds, bells and workstations 48 blocks out, as Java's do, rather than 14.

Breaking: `VillagerProfession` in `@jsprismarine/entity-brains` replaces `jobSitePoi` with `heldJobSite` and `acquirableJobSite`, which `villagerProfession(id)` builds for a profession id, and `EntityScene` in `@jsprismarine/prismarine` gains the required `setVillagerProfession` and `villagerStanding`.
