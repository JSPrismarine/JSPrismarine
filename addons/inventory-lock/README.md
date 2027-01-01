# Inventory Lock

Locks player inventories for the current world using a per-world custom gamerule.

## Using it

- <!-- fact:addons.inventory-lock.commands.lock -->`/jsp:invlock lock`<!-- /fact --> locks inventories. Pass a player selector to lock only those players.
- <!-- fact:addons.inventory-lock.commands.unlock -->`/jsp:invlock unlock`<!-- /fact --> unlocks inventories. Pass a player selector to unlock only those players.
- <!-- fact:addons.inventory-lock.commands.status -->`/jsp:invlock status`<!-- /fact --> shows the current state. Pass a player selector to check selected players.

Operators (Game Directors) can run the command by default. Permissions can change access.

The addon registers the boolean custom gamerule <!-- fact:addons.inventory-lock.rule -->`inventorylock:locked`<!-- /fact --> (default <!-- fact:addons.inventory-lock.default -->`false`<!-- /fact -->) through `@jsprismarine/server`. The value is stored per world. Without a player selector, `lock` and `unlock` set this gamerule for everyone.

While a player's inventory is locked, they cannot move, drop, swap or craft with what they hold. The server refuses before an item moves and shows them their inventory as it was, so nothing is lost. They also cannot pick items up or open containers. They can still use the item in their hand, such as placing blocks or eating, and commands such as `/give` and `/clear` still work on them.

A lock on one player lasts until they are unlocked or leave the world, or the scripts reload. The gamerule stays.
