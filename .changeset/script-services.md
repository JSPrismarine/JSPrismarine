---
'@jsprismarine/errors': patch
'@jsprismarine/script-host': patch
'@jsprismarine/script-types': patch
---

Packs can call each other in the same tick through `@jsprismarine/services`, a third JSPrismarine module loaded like `@jsprismarine/placeholders`. A pack provides a service under an id such as `economy:bank` with a `MAJOR.MINOR.PATCH` version, its methods and plain data. Another pack gets it with an npm-style range such as `^1.2` and calls a method with plain data and callbacks, and gets plain data back. A missing service, one outside the range, a missing method and a method that throws each throw an error that says which. A later pack in the world's pack order replaces an earlier pack's service of the same id, and `patch` replaces some of a service's methods and merges a JSON merge patch into its data, for the versions its range names. A pack's services and patches end when its scripts stop, as on `/reload`. The typings declare the module with the `ServiceDefinition`, `ServicePatch`, `Service`, `ServiceRegistration`, `ServiceInfo` and `ServiceMethod` types.
