---
'@jsprismarine/entity-goals': patch
---

`minecraft:behavior.follow_target_leader` replaces `minecraft:behavior.follow_target_captain`, as 1.26.70's pillager and vindicator name it. The mob follows the nearest mob its `leader_filters` pass, within `within_radius`, stopping at `follow_distance`. The goal inventory is rebuilt from BDS 1.26.70.3.
