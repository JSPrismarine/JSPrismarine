---
'@jsprismarine/script-host': patch
---

A Script API instance member now refuses a receiver of another class with BDS's `object bound to prototype does not exist` error. Before, any object the host made passed, so `Object.getOwnPropertyDescriptor(ItemType.prototype, 'id').get.call(secret)` read a `SecretString`'s text. An instance of a subclass still uses its base class's members.
