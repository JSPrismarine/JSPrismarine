---
title: '@jsprismarine/text errors'
description: The code, message and meaning of every error @jsprismarine/text throws.
group: Documents
category: Errors
---

# @jsprismarine/text errors

These are the errors `@jsprismarine/text` throws. [The error reference](README.md) explains how to read an entry.

<!-- fact:errors.page.text -->
## `TEXT_INVALID_COMPONENT`

`The text component at {path} must be {expected}`

Thrown as `TextErrors.InvalidComponent`, which extends `TypeError`.

A text component has a field that is missing, unknown or of the wrong type, such as a click
action the server does not know, a link that is neither `http` nor `https`, or a command
holding a `§`. A Java Edition client disconnects when it reads such a component, so the server
refuses it before sending anything. `path` names the field to correct.
<!-- /fact -->
