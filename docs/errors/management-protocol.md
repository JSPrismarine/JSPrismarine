---
title: '@jsprismarine/management-protocol errors'
description: The code, message and meaning of every error @jsprismarine/management-protocol throws.
group: Documents
category: Errors
---

# @jsprismarine/management-protocol errors

These are the errors `@jsprismarine/management-protocol` throws. [The error reference](README.md) explains how to read an entry.

<!-- fact:errors.page.management-protocol -->
## `MANAGEMENT_PROTOCOL_INVALID_PARAMS`

`Invalid params for {method}: {reason}`

Thrown as `ManagementProtocolErrors.InvalidParams`, which extends `TypeError`.

A management client called a method with parameters it does not take: one is missing, of the
wrong type, or names something the server cannot act on. The client gets JSON-RPC error
-32602 with this text as its data. Fix the request to match the method's parameters in
`rpc.discover`.

## `MANAGEMENT_PROTOCOL_METHOD_FAILED`

`{method} failed: {reason}`

Thrown as `ManagementProtocolErrors.MethodFailed`, which extends `Error`.

The server refused an operation a management client asked for, such as installing an addon
that is already installed or deleting the entry level. The client gets JSON-RPC error -32000
with the reason as its data, which starts with the code of the error the server threw. Read
that error's entry in this reference for what to change.

## `MANAGEMENT_PROTOCOL_SECRET_INVALID`

`Invalid management server secret, must be 40 alphanumeric characters; it is {length} long`

Thrown as `ManagementProtocolErrors.SecretInvalid`, which extends `Error`.

`management-server-secret` is not 40 letters and digits. Management clients authenticate
with it, and Java Edition's server accepts no other form. Leave it empty to have the server
generate one, or set 40 characters from A-Z, a-z and 0-9.

## `MANAGEMENT_PROTOCOL_TLS_KEYSTORE_MISSING`

`management-server-tls-enabled is on, but the keystore {path} cannot be read`

Thrown as `ManagementProtocolErrors.TlsKeystoreMissing`, which extends `Error`.

`management-server-tls-enabled` is on, but `management-server-tls-keystore` names no file
the server can read. Point it at a PKCS12 keystore, or turn TLS off for a management server
that only listens on localhost.
<!-- /fact -->
