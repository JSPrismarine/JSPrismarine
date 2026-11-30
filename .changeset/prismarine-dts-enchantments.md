---
'@jsprismarine/prismarine': patch
---

The package builds its type declarations again. Its import of `@jsprismarine/enchantments/grindstone` resolved to the enchantments sources while the package's own import resolved to its built declarations, so the two `EnchantmentRegistry` types did not match and the declaration build failed.
