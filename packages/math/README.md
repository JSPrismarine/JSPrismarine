# @jsprismarine/math

[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/math)](https://www.npmjs.com/package/@jsprismarine/math)

JSPrismarine math utilities.

## Java's `Mth.sin` and `Mth.cos`

`@jsprismarine/math/javaMth` holds Java's sine table and the two lookups releases have used:
`TRUNCATING_MTH_TRIG` for 26.3 and `ROUNDING_MTH_TRIG` for 26.4. Code that copies Java calls
`mthTrig(dataVersion)` with the data version of the Java release the server runs, from its
`JavaDataTarget`, and gets that release's lookup. World generation, the ender dragon's flight,
block placement and explorer maps all read it here.
