---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
---

`@minecraft/server-net` requests now have limits. A request whose script set no `timeout` ends after the transport's default of `HTTP_DEFAULT_TIMEOUT_SECONDS`, a response body past `HTTP_MAX_BODY_BYTES` ends the request, and a pack with `HTTP_MAX_IN_FLIGHT_PER_PACK` requests in flight fails the next one without sending it. Each rejects with `InternalHttpRequestError` and `E_FAIL`. `createNetworkTransport` makes a transport with other limits.
