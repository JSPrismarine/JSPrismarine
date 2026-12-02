---
'@jsprismarine/prismarine': patch
---

Bedrock's `ItemStackRequest` decodes into the `moveStacks` intent, which one handler applies for both editions over the shared stack moves, workstation takes and trades. `SessionPresenter` gains `answerStackRequests`, which a Bedrock client is sent as one `ItemStackResponse` and a Java client is not sent. Other players at the same block are shown the slots a request changed through their own presenter, so a Java player at a chest sees what a Bedrock player moves in it. A beacon's payment is spent by a step of the request that destroys it, as the pinned servers take it: a choice whose request spends nothing is refused with `ITEM_NOT_CONSUMED`, and one that consumes the payment as a craft's input with `ACTION_REQUEST_NOT_ALLOWED`.
