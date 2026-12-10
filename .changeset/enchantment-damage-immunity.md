---
'@jsprismarine/prismarine': patch
---

Enchantments with a `damage_immunity` effect now spare their wearer, so Frost Walker boots stop
a magma block's `hot_floor` damage. The damage pipeline asks every equipped item's enchantments
that apply in its slot, as Java's `EnchantmentHelper.isImmuneToDamage` does, before any other
check. A blow that names its Java damage type, such as magma's or one `/damage` deals, also
reaches enchantment and loot conditions as that type rather than as its cause's.
