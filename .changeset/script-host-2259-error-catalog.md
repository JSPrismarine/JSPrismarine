---
'@jsprismarine/errors': patch
---

The script host's conversion errors (`ArgumentConversionFailed`, `ArgumentVariantConversionFailed`, `TextConversionFailed`, `VariantConversionFailed` and the three `InterfaceProperty` errors) take a `target` that names the argument and the function, and the interface errors an `interfaceName`, to word their messages as protocol 2259's pinned server does. `DictionaryValueConversionFailed` and `MemberHasNoArgument` are new.
