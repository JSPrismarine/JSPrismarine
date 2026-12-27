---
'@jsprismarine/prismarine': patch
'@jsprismarine/parity': patch
---

Maps mark banners when used on them. A filled map used on a placed banner adds a marker of the banner's base color and optional name at the banner's position, and using the map on the same banner again removes the mark, matching Java's `MapItem.useOn` and `MapItemSavedData.toggleBanner`. The toggle runs server-side in the item use-on-block flow and the mark is saved on the map, so clients see it. The `map-marks-banners` parity rows now pass, closing https://github.com/JSPrismarine/JSPrismarine/issues/4014.
