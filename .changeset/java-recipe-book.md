---
'@jsprismarine/prismarine': patch
---

Give a Java Edition client its recipe book. At join it is sent the recipes the furnace, smithing, brewing and stonecutter screens take, its book's settings and its book, and each unlock and lock after that. A click on a recipe in the book of the inventory, a crafting table or a furnace fills the grid from the inventory, a shift-click with as many crafts as the inventory holds, and shows the recipe as a ghost when the inventory holds too little. Looking at a highlighted recipe clears its highlight. Each book's settings, from either edition, and the highlighted recipes are saved in the player record as `recipeBookSettings` and `recipeBookHighlight`.
