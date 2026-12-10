# Java decides which goals a mob runs

Status: accepted

[ADR 0024](0024-java-decides-server-decided-goal-parameters.md) gave Java the numbers a goal
takes and left the goal list to the Bedrock file: a goal Java's class never registers came off,
but a goal Java registers and the file leaves out stayed out. Each missing goal was fixed by a
hand-written ruling, such as the endermite's look and revenge goals and the panic every fish
registers. In December 2026, nine `java-goal-runs` rows of the `entities.behavior` parity family
still failed for goals no ruling added: the zombie's, the husk's and the zombie villager's walk
through a village at night, the vindicator's hold-ground goal and the drowned's walk to the beach
(#4265). The camel ran eight Bedrock goals beside its brain, where Java's `Camel.registerGoals` is
empty (#3657).

The Bedrock client runs no mob AI, so which goals a mob runs is the server's decision as much as
the numbers they take. Java decides it.

## The rule

For each vanilla mob that runs goals, the server reads the goals its Java class registers from the
capture of the pinned server jar, `java_entity_goals`, and makes the file's goal list match:

- A goal the file declares that no Java goal stands for comes off, as ADR 0024 already did.
- A Java goal the file runs nothing for is added, at Java's priority, with the body its arguments
  give. It joins the base components, unless the Java goal only runs in a state a component group
  stands for: a raider's `HoldGroundAttackGoal` holds only while `isPatrolling`, so it joins the
  groups that carry the patrol goals.
- A mob whose class registers no goals, such as the bat and the camel, is listed with an empty
  list, so every goal that stands for a Java goal comes off it.

A Java goal counts as run when the file declares a Bedrock goal that runs it, or one that does the
same job under its own name, such as a fox's prioritized target goal or a parrot's flight for its
stroll. A Java goal with no Bedrock goal gets one of the server's own in the `jsprismarine:`
namespace, as the drowned's `DrownedGoToBeachGoal` does.

## What stays Bedrock's

- Everything ADR 0024 leaves to Bedrock: base movement speed, ridden movement, sounds, events and
  the priorities of the goals the file declares.
- Goals no Java goal is known to stand for, such as riding and leashing goals, which Java runs
  outside the goal selector.
- Brain mobs, whose brain decides what they do. A dual-system mob, such as the tadpole and the
  camel, still loses the goals Java's class does not register.

## How it is wired

`packages/bedrock-data/utils/java-goals/` writes an entry for every Java `Mob` type, empty when
its class registers no goals. `@jsprismarine/entity-goals`' `javaArguments.ts` holds, for each
Bedrock goal, the Java goal classes it stands for, the other goals that do its job and the groups an
added copy joins; `missingJavaGoals` lists what a file lacks. The server's overlay
`prismarine/src/entity/javaGoalArguments.ts` takes goals off, rewrites the rest and adds the
missing ones, and lists the Java goals the capture holds that never run, such as a mule's breeding
goal. `javaGoals.ts` keeps the rulings the capture cannot carry, such as a number a goal's code
holds.

## Consequences

A hand-written ruling is no longer needed to add a goal Java registers: a capture of a new Java
release adds and removes goals by itself, and `capture.test.ts` fails until the capture is
refreshed. The parity rows pair each Java goal with the Bedrock goals that run it by their own
table, so a pairing the server gets wrong still fails a row.
