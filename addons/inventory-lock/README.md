# Inventory Lock

Locks player inventories for the current world using a per-world custom gamerule.

## Using it

- <!-- fact:addons.inventory-lock.commands.lock -->`/jsp:invlock lock`<!-- /fact --> locks inventories. Pass a player selector to lock only those players.
- <!-- fact:addons.inventory-lock.commands.unlock -->`/jsp:invlock unlock`<!-- /fact --> unlocks inventories. Pass a player selector to unlock only those players.
- <!-- fact:addons.inventory-lock.commands.status -->`/jsp:invlock status`<!-- /fact --> shows the current state. Pass a player selector to check selected players.

Operators (Game Directors) can run the command by default. Permissions can change access.

The addon registers the boolean custom gamerule <!-- fact:addons.inventory-lock.rule -->`inventorylock:locked`<!-- /fact --> (default <!-- fact:addons.inventory-lock.default -->`false`<!-- /fact -->) through `@jsprismarine/server`. The value is stored per world. Without a player selector, `lock` and `unlock` set this gamerule for everyone.

While locked, the addon cancels item pickup and cancels interactions with container blocks. It also attempts to restore detected player inventory slot changes; this is best-effort and does not undo changes that cannot be safely reversed (such as dropped items) and may miss moves that have no before-event hook.
