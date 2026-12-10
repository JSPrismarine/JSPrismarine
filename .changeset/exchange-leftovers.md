---
'@jsprismarine/client': patch
'@jsprismarine/errors': patch
---

`runExchange` takes the state no exchange scenario may start recording from, `EXCHANGE_LEFTOVERS`, and throws `ExchangeLeftover` when a scenario would record on top of what an earlier one left: a ride's seat or a spawn point of the player's own. A scenario with `rejoins` starts from a player that joined again, and an `ExchangeHost` now implements `rejoin`. The new `respawn-at-lost-bed` exchange covers a respawn after the player's bed is gone.
