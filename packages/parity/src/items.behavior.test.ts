import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { VANILLA_BLOCK_FAMILIES, bindFamily, createVoxelWorld, heldItem } from '@jsprismarine/block-behaviors';
import { behaviorFor } from '@jsprismarine/blocks';
import { javaRandom, selectEnchantments } from '@jsprismarine/enchantments';
import { BehaviorRegistry } from '@jsprismarine/content';
import {
    deferredItemFactory,
    registerVanillaItemBehaviors,
    correctForDrops,
    toolSpeedFor,
    createTestWorld,
    testBlock,
    testSource
} from '@jsprismarine/item-behaviors';
import type { TestWorld, WorldActions } from '@jsprismarine/item-behaviors';
import { kineticDamageOf } from '@jsprismarine/item-behaviors/behaviors/combat';
import {
    DEFAULT_PROVIDER_CONTEXT,
    FAST_COOKING_CONTEXT,
    ItemStack,
    burnTimeOf,
    loadItemTypes,
    projectItemToBedrock,
    speedMultiplierOf,
    vanillaItemDefinitions,
    attackRange,
    damageType
} from '@jsprismarine/items';
import type { ItemHooks, ItemRegistry } from '@jsprismarine/items';
import { itemTypesTable } from '@jsprismarine/items/tables';
import {
    BLOCK_LOSSES,
    javaBlockStateToBedrock,
    javaEntityTypeToBedrock,
    javaItemToBedrock
} from '@jsprismarine/mapping';
import { bedrockEntityIdentifierOf } from '@jsprismarine/prismarine/entity/identifierMapping';
import { holderSetIncludes } from '@jsprismarine/prismarine/item/holderSets';
import { javaSoundToBedrock } from '@jsprismarine/mapping/soundMapping';
import { blocksTable, itemsTable } from '@jsprismarine/mapping/tables';
import { blockFromContent } from '@jsprismarine/prismarine/block/Block';
import { anvilPreview } from '@jsprismarine/prismarine/enchantment/anvil';
import { enchantingRows } from '@jsprismarine/prismarine/enchantment/enchantingTable';
import { Item } from '@jsprismarine/prismarine/item/Item';
import type { DamageSource } from '@jsprismarine/prismarine/entity/DamageSource';
import type { PiercingReach } from '@jsprismarine/prismarine/entity/piercingAttack';
import { stabAttack } from '@jsprismarine/prismarine/entity/piercingAttack';
import type { StoreActor } from '@jsprismarine/prismarine/entity/data/storeActors';
import type { World } from '@jsprismarine/prismarine/world/World';
import { stub } from '@jsprismarine/prismarine/testing/stub.test.helper';
import type GameRuleManager from '@jsprismarine/prismarine/world/GameRuleManager';
import { refreshLoom, takeLoomResult } from '@jsprismarine/prismarine/crafting/loom';
import type { LoomWindow } from '@jsprismarine/prismarine/crafting/loom';
import { restorePlacedContents } from '@jsprismarine/prismarine/inventory/containerStore';
import { signStateOf } from '@jsprismarine/block-behaviors/rules/sign';
import { entityFixture, FLOOR_Y, TestEntityWorld } from '@jsprismarine/prismarine/entity/data/testing';
import { visibilityPercent } from '@jsprismarine/entity-goals/visibility';
import { isUnwrittenItemAction } from '@jsprismarine/prismarine/item/actorPort';
import { instrumentSoundOf } from '@jsprismarine/prismarine/item/instruments';
import { BlockRuntimeIds } from '@jsprismarine/prismarine/block/state/BlockRuntimeIds';
import { expect, it } from 'vitest';

import { dimensionPlayingParityRelease, playingParityRelease } from './javaRelease.ts';
import type { BehaviorAspect, BehaviorScenario } from './behaviorScenarios.ts';
import { measureScenarios, reportCoverage, scenarioGroup } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { unpackVanillaDatapack } from './javaDatapack.ts';
import { javaOperations, pinnedJavaClassFile } from './javaClassFile.ts';
import type { JavaMethod } from './javaClassFile.ts';
import { javaItemBehaviors, javaItemClassOf } from './javaItemClasses.ts';
import { javaClassIsA } from './javaRegistryClasses.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';
import { blankSavedMap, toggleBanner } from '@jsprismarine/prismarine/world/savedMap';
import { heldMapOverGrass } from './mapFixture.ts';
import { realStack, serverContent } from './serverStack.ts';

/** A Java item, the Bedrock identity the server holds it under, and its Java default components. */
interface ItemSubject {
    readonly javaId: string;
    readonly bedrock: string;
    readonly components: Readonly<Record<string, unknown>>;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const field = (value: unknown, name: string): unknown => (isRecord(value) ? value[name] : undefined);

/** Every Java item with a component row, which is every item the server can hold a Java component on. */
const javaItems = (): readonly ItemSubject[] =>
    Object.entries(itemTypesTable.items).flatMap(([bedrock, row]) => [
        { javaId: row.java, bedrock, components: row.components }
    ]);

/**
 * Java components that only change how an item looks: its glint and the marks it draws on a map.
 * The parity claim excludes rendered presentation (category 1 of docs/data-driven/parity.md).
 */
const PRESENTATION_COMPONENTS: ReadonlySet<string> = new Set([
    'minecraft:enchantment_glint_override',
    'minecraft:map_decorations'
]);

let componentIndex:
    | {
          readonly shared: ReadonlySet<string>;
          readonly byJavaId: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
      }
    | undefined;

/** The components every Java item carries, and each item's components by its Java id. */
const itemComponentIndex = () => {
    if (componentIndex !== undefined) return componentIndex;
    const items = javaItems();
    componentIndex = {
        shared: new Set(
            Object.keys(items[0]?.components ?? {}).filter((component) =>
                items.every((item) => component in item.components)
            )
        ),
        byJavaId: new Map(items.map((item) => [item.javaId, item.components]))
    };
    return componentIndex;
};

/**
 * The behaviors one Java item has that full parity has to compare with Java: each Java component
 * it carries by default, and placing its block when it names one.
 *
 * Each hook of `Item` its Java class overrides is a behavior too, such as a bucket's `use` or a
 * bow's `releaseUsing` (see `javaItemClasses.ts`).
 *
 * Components every item carries (its stack size, name, model, animations, attribute modifiers and
 * repair cost) are left out: they hold the generic item behavior, which is not this item's own,
 * and counting them would add every item's row for one shared rule.
 */
const itemAspects = (javaId: string): readonly BehaviorAspect[] => {
    const { shared, byJavaId } = itemComponentIndex();
    const aspects = Object.keys(byJavaId.get(javaId) ?? {})
        .filter((component) => !shared.has(component) && !PRESENTATION_COMPONENTS.has(component))
        .sort()
        .map((component) => ({ id: component, description: `what ${component} does, against Java` }));
    if (javaId in blocksTable.blocks && javaId !== 'minecraft:air') {
        aspects.push({ id: 'places-block', description: 'placing the block it names, against Java' });
    }
    for (const { kind, evidence } of javaItemBehaviors(javaId)) {
        aspects.push({ id: kind.aspect, description: `${kind.description} (${evidence.join(', ')}), against Java` });
    }
    return aspects;
};

/**
 * Every Java item with the Bedrock item the server holds it as, read off the Java item list. The
 * item types hold a Bedrock item once, so the fifteen colored beds that are all Bedrock's bed, or
 * the explorer maps that are all its filled map, are only here. Components come from the item
 * types where the Java item has a row there.
 */
const everyJavaItem = (): readonly ItemSubject[] => {
    const typed = new Map(javaItems().map((item) => [item.javaId, item]));
    return Object.keys(itemsTable.items).flatMap((javaId) => {
        const known = typed.get(javaId);
        if (known !== undefined) return [known];
        const mapping = javaItemToBedrock(javaId);
        return mapping.kind === 'mapped' ? [{ javaId, bedrock: mapping.bedrock.identifier, components: {} }] : [];
    });
};

const withComponent = (component: string): readonly ItemSubject[] =>
    javaItems().filter((item) => component in item.components);

/** The world every bound behavior closes over, forwarding to whichever double the running scenario installed. */
let current: TestWorld = createTestWorld();

const world: WorldActions = {
    blockAt: (position) => current.blockAt(position),
    hardnessOf: (block) => current.hardnessOf(block),
    stateOf: (source) => current.stateOf(source),
    environment: () => current.environment(),
    targetOf: (source) => current.targetOf(source),
    includes: (set, member) => holderSetIncludes(serverContent().tags, set, member),
    transform: (transformer, block, face) => current.transform(transformer, block, face),
    fertilize: (block) => current.fertilize(block),
    effectsOf: (potion) => current.effectsOf(potion),
    random: () => current.random(),
    locate: (destination, origin) => current.locate?.(destination, origin),
    // The instruments are data, so the real registry answers rather than the test world.
    instrumentSound: (instrument) => instrumentSoundOf(serverContent().definitions, instrument),
    supports: (action) => current.supports?.(action) ?? true,
    placeEndCrystal: (base) => current.placeEndCrystal?.(base) ?? false,
    // Read through, so a scenario whose double leaves one out leaves it out of the world too.
    get viewHit() {
        return current.viewHit;
    },
    get eyesInEntity() {
        return current.eyesInEntity;
    },
    get entityFits() {
        return current.entityFits;
    },
    // A scenario that sets no ammo shoots from a quiver that never runs out.
    takeAmmo: (source, accepted, keeps, heldOnly) =>
        current.takeAmmo === undefined
            ? { id: 'minecraft:arrow' }
            : current.takeAmmo(source, accepted, keeps, heldOnly),
    perform: (action) => current.perform(action)
};

let built: ItemRegistry | undefined;

const registry = (): ItemRegistry => {
    if (built !== undefined) return built;
    const behaviors = new BehaviorRegistry<ItemHooks>();
    const items = deferredItemFactory();
    registerVanillaItemBehaviors(behaviors, { world, items });
    built = loadItemTypes({ behaviors }).registry;
    items.bind(built);
    return built;
};

const stackOf = (identifier: string): ItemStack => new ItemStack(registry().holder(identifier), 1);

/** Every vanilla item type, resolved once for the scenarios that read a type's Bedrock projection. */
let loadedItemTypes: ReturnType<typeof loadItemTypes>['types'] | undefined;

/** One entity runtime over every vanilla item, which the dropped stack scenarios share. */
let droppedStackRuntime: ReturnType<typeof entityFixture>['runtime'] | undefined;

const player = testSource();

/** The blocks, by Java identifier, that a Java block tag or id list names and the server can hold. */
const blocksNamedBy = (blocks: unknown): readonly { readonly javaId: string; readonly bedrock: string }[] => {
    const content = serverContent();
    const javaIds =
        typeof blocks === 'string' && blocks.startsWith('#')
            ? content.tags.members('block', blocks.slice(1))
            : typeof blocks === 'string'
              ? [blocks]
              : Array.isArray(blocks)
                ? blocks.filter((entry): entry is string => typeof entry === 'string')
                : [];
    return javaIds.flatMap((javaId) => {
        const mapping = javaBlockStateToBedrock(javaId);
        return mapping.kind === 'mapped' ? [{ javaId, bedrock: mapping.bedrock.name }] : [];
    });
};

const javaTagIncludes = (blocks: unknown, javaId: string): boolean => {
    const content = serverContent();
    if (typeof blocks === 'string') {
        return blocks.startsWith('#') ? content.tags.includes('block', blocks.slice(1), javaId) : blocks === javaId;
    }
    return Array.isArray(blocks) && blocks.includes(javaId);
};

/**
 * The chance a Java `context_int_provider` gives a composter layer, read from the vanilla datapack:
 * a number, or a dispatcher whose default is a weighted list of one layer or none.
 */
const javaCompostChance = (reference: string): number => {
    const file = join(
        unpackVanillaDatapack(),
        'data',
        'minecraft',
        'context_int_provider',
        `${reference.replace('minecraft:', '')}.json`
    );
    // Parsed JSON boundary: a vanilla provider file.
    const provider: unknown = JSON.parse(readFileSync(file, 'utf-8'));
    if (typeof provider === 'number') return provider;
    const distribution = field(field(provider, 'default'), 'distribution');
    if (!Array.isArray(distribution)) return Number.NaN;
    let total = 0;
    let layers = 0;
    for (const option of distribution) {
        const weight = Number(field(option, 'weight'));
        total += weight;
        layers += weight * Number(field(option, 'data'));
    }
    return layers / total;
};

/** Whether the server's composter adds a layer for an item on one random roll, over a composter with a layer. */
const compostsOn = (subject: ItemSubject, roll: number): boolean => {
    const family = VANILLA_BLOCK_FAMILIES.find((candidate) => candidate.name === behaviorFor('minecraft:composter'));
    if (family === undefined) throw new Error('the server registers no composter family');
    const harness = bindFamily(family, 'minecraft:composter');
    const at = { x: 0, y: 5, z: 0 };
    harness.dimension.set(at, 'minecraft:composter', { composter_fill_level: 1 });
    harness.dimension.queueRandom(roll);
    harness.interact(at, { itemStack: heldItem(subject.bedrock, subject.components) });
    return harness.dimension.stateAt(at, 'composter_fill_level') === 2;
};

/**
 * Evaluates a Java cooking provider from the vanilla datapack, as Java's `ContextIntProvider` and
 * `ContextFloatProvider` do: a number, a reference to another provider file, `minecraft:div`
 * (an integer `Quotient` for an int provider) and `minecraft:conditional` on
 * `minecraft:block/fast_cooking`.
 */
const javaCookingNumber = (node: unknown, fast: boolean, kind: 'int' | 'float'): number => {
    if (typeof node === 'number') return node;
    if (typeof node === 'string') {
        const file = join(
            unpackVanillaDatapack(),
            'data',
            'minecraft',
            `context_${kind}_provider`,
            `${node.replace('minecraft:', '')}.json`
        );
        // Parsed JSON boundary: a vanilla provider file.
        return javaCookingNumber(JSON.parse(readFileSync(file, 'utf-8')), fast, kind);
    }
    const type = field(node, 'type');
    if (type === 'minecraft:div') {
        const quotient =
            javaCookingNumber(field(node, 'left'), fast, kind) / javaCookingNumber(field(node, 'right'), fast, kind);
        return kind === 'int' ? Math.trunc(quotient) : quotient;
    }
    if (type === 'minecraft:conditional') {
        const branch = field(node, 'condition') === 'minecraft:block/fast_cooking' && fast ? 'on_true' : 'on_false';
        return javaCookingNumber(field(node, branch), fast, kind);
    }
    return Number.NaN;
};

/** The Java items a holder set names: a tag through the server's tags, or the ids it lists. */
const javaItemsIn = (set: unknown): readonly string[] => {
    if (Array.isArray(set)) return set.flatMap((entry) => javaItemsIn(entry));
    if (typeof set !== 'string') return [];
    return set.startsWith('#') ? serverContent().tags.members('item', set.slice(1)) : [set];
};

/** A method of a Java class, or the one it inherits from the nearest superclass that has it. */
const javaMethodOf = (className: string | undefined, name: string): JavaMethod | undefined => {
    for (let next = className; next?.startsWith('net/minecraft/') === true;) {
        const parsed = pinnedJavaClassFile(next);
        const method = parsed?.methods.find((candidate) => candidate.name === name);
        if (method !== undefined) return method;
        next = parsed?.superName;
    }
    return undefined;
};

/**
 * How a Java item class's `use` throws what it throws: the pitch offset, speed and spread it passes
 * to `Projectile.spawnProjectileFromRotation`, read from its code, or from the superclass `use` it
 * calls, as a splash potion's calls the throwable potion's. Undefined when it throws nothing that way.
 */
const javaThrowOf = (
    className: string | undefined
): { readonly pitchOffset: number; readonly power: number; readonly inaccuracy: number } | undefined => {
    const use = javaMethodOf(className, 'use');
    if (use === undefined || className === undefined) return undefined;
    const operations = javaOperations(use);
    const call = operations.findIndex(
        (operation) => operation.kind === 'call' && operation.target === 'Projectile.spawnProjectileFromRotation'
    );
    if (call < 0) {
        const parent = pinnedJavaClassFile(className)?.superName;
        const callsParent =
            parent !== undefined &&
            operations.some(
                (operation) =>
                    operation.kind === 'call' && operation.target === `${parent.slice(parent.lastIndexOf('/') + 1)}.use`
            );
        return callsParent ? javaThrowOf(parent) : undefined;
    }
    const numbers = operations.slice(call - 3, call);
    if (call < 3 || !numbers.every((operation) => operation.kind === 'number')) return undefined;
    const [pitchOffset, power, inaccuracy] = numbers.map((operation) =>
        operation.kind === 'number' ? Math.fround(operation.value) : Number.NaN
    );
    if (pitchOffset === undefined || power === undefined || inaccuracy === undefined) return undefined;
    return { pitchOffset, power, inaccuracy };
};

/** How a Java item's `use` throws, by its id. */
const javaThrow = (javaId: string) => javaThrowOf(javaItemClassOf(javaId));

/** The numbers a Java method pushes between two calls it makes, in order. */
const numbersBetween = (method: JavaMethod | undefined, after: string, before: string): readonly number[] => {
    const operations = method === undefined ? [] : javaOperations(method);
    const start = operations.findIndex((operation) => operation.kind === 'call' && operation.target === after);
    const end = operations.findIndex(
        (operation, index) => index > start && operation.kind === 'call' && operation.target === before
    );
    if (start < 0 || end < 0) return [];
    return operations
        .slice(start + 1, end)
        .flatMap((operation) => (operation.kind === 'number' ? [Math.fround(operation.value)] : []));
};

/**
 * Java's bow, read from `BowItem`: the draw in ticks that reaches full power, the least power
 * that shoots, and the speed scale and spread `releaseUsing` passes to `shoot`.
 */
const javaBow = () => {
    const bow = 'net/minecraft/world/item/BowItem';
    const release = javaMethodOf(bow, 'releaseUsing');
    const power = javaMethodOf(bow, 'getPowerForTime');
    const fullDraw = (power === undefined ? [] : javaOperations(power)).find(
        (operation) => operation.kind === 'number'
    );
    const [least] = numbersBetween(release, 'BowItem.getPowerForTime', 'BowItem.draw');
    const [scale, inaccuracy] = numbersBetween(release, 'Player.getUsedItemHand', 'BowItem.shoot');
    return { fullDraw: fullDraw?.kind === 'number' ? fullDraw.value : undefined, least, scale, inaccuracy };
};

/** The Java item classes that put an entity down, by the aspect their placing hook is. */
const PLACING_CLASSES: Readonly<Record<string, 'use' | 'use-on-block'>> = {
    BoatItem: 'use',
    MinecartItem: 'use-on-block',
    ArmorStandItem: 'use-on-block',
    CushionItem: 'use-on-block'
};

/** The placing class a Java item's class is, if any. */
const placingClassOf = (javaId: string): string | undefined =>
    Object.keys(PLACING_CLASSES).find((simple) => javaClassIsA(javaItemClassOf(javaId), simple));

/** The Java items with `MapItem`'s hooks: the filled map and every explorer map. */
const javaMaps = (): readonly ItemSubject[] =>
    everyJavaItem().filter((item) =>
        javaItemBehaviors(item.javaId).some(({ evidence }) => evidence.some((hook) => hook.startsWith('MapItem.')))
    );

/** The components that make a spear fight as a spear rather than as a sword. */
const SPEAR_COMPONENTS = [
    'minecraft:attack_range',
    'minecraft:piercing_weapon',
    'minecraft:kinetic_weapon',
    'minecraft:minimum_attack_charge',
    'minecraft:damage_type'
] as const;

const scenarios: readonly BehaviorScenario<ItemSubject>[] = [
    {
        name: 'worn-head-hides-from-its-mob',
        aspects: () => ['minecraft:mob_visibility'],
        java: "A head worn on the head scales the detection range of the mobs its `mob_visibility` names by its `visibility`, and leaves every other mob's alone.",
        reference: 'Java LivingEntity.getVisibilityPercent and TargetingConditions.test',
        subjects: () => withComponent('minecraft:mob_visibility'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const rule = subject.components['minecraft:mob_visibility'];
            const factor = field(rule, 'visibility');
            const named = field(rule, 'targeting_entity_types');
            const observers = typeof named === 'string' ? [named] : Array.isArray(named) ? named : [];
            if (typeof factor !== 'number' || observers.length === 0) return 'Java names no mob or factor';
            // A pig wearing the head, read through the filter view the server's goals read.
            const { runtime } = realStack();
            const pig = runtime.spawn('minecraft:pig', { x: 62_000.5, y: 64, z: 62_000.5 });
            if (pig === undefined) return 'the server spawned no pig';
            pig.body.inventory.setEquipment('head', new Item({ name: subject.bedrock, content: serverContent() }));
            const wearer = pig.instance.filterContext().self;
            try {
                for (const observer of observers) {
                    if (typeof observer !== 'string') return `Java names ${String(observer)} as a mob`;
                    const mapped = javaEntityTypeToBedrock(observer);
                    const seenBy = mapped.kind === 'mapped' ? mapped.bedrock : observer;
                    const seen = visibilityPercent(wearer, seenBy);
                    if (seen !== factor) return `a ${seenBy} sees its wearer at ${seen} of its range, Java ${factor}`;
                }
                return visibilityPercent(wearer, 'minecraft:cow') === 1 ? undefined : 'it hides its wearer from a cow';
            } finally {
                runtime.remove(pig.id, 'parity mob visibility scenario complete');
            }
        }
    },
    {
        name: 'spear-reaches-jabs-and-charges',
        aspects: (subject) => SPEAR_COMPONENTS.filter((component) => component in subject.components),
        java: 'A spear jabs every entity along its attack range with its own damage type once charged past its minimum, and a held charge deals damage scaled by speed.',
        reference:
            "Java 26.3's attack_range, piercing_weapon, kinetic_weapon, minimum_attack_charge and damage_type components",
        subjects: () => withComponent('minecraft:kinetic_weapon'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const stack = stackOf(subject.bedrock);
            const type = stack.type;
            const range = type.params(attackRange);
            const reach: PiercingReach =
                range === undefined
                    ? { min: 0, max: 3, margin: 0.3 }
                    : {
                          min: Number(range.min_reach ?? 0),
                          max: Number(range.max_reach ?? 3),
                          margin: Number(range.hitbox_margin ?? 0.3)
                      };
            const weapon = new Item({ name: subject.bedrock, content: serverContent() });
            const base = weapon.getAttackDamage();
            // A fresh player is fully charged.
            const damage = kineticDamageOf(stack, base, 1);
            const harm: string | undefined =
                typeof type.params(damageType) === 'string' ? type.params(damageType) : undefined;

            // A position the combat code reads through getX/getY/getZ.
            const position = (
                x: number,
                y: number,
                z: number
            ): { getX: () => number; getY: () => number; getZ: () => number } => ({
                getX: () => x,
                getY: () => y,
                getZ: () => z
            });

            // Targets along the holder's look: within reach, pierced beyond the first, and past reach.
            const at = position(0, 64, 0);
            const within = position(0, 64, 3);
            const beyond = position(0, 64, 5.5);
            const struck: { readonly target: StoreActor; readonly amount: number; readonly source: DamageSource }[] =
                [];

            // A test-only world double: `stabAttack` only reads actors, damage, sounds and the game rule.
            const dataEntities = {
                damageEntity: (target: StoreActor, amount: number, source: DamageSource, _route: 'melee') => {
                    struck.push({ target, amount, source });
                    return true;
                },
                runtime: { hasLineOfSight: () => true }
            };
            let world: World;
            const attacker = {
                getWorld: () => world,
                getPosition: () => position(at.getX(), at.getY(), at.getZ()),
                getBox: () => ({ width: 0.6, height: 1.8 }),
                getFeetY: () => at.getY(),
                getVelocity: () => position(0, 0, 0),
                headYaw: 0,
                pitch: 0,
                getRuntimeId: () => 1n,
                getEquipment: () => ({ mainhand: weapon }),
                getType: () => 'minecraft:player',
                getServer: () => ({
                    getContent: () => serverContent(),
                    getKernel: () => ({ events: { hasListeners: () => false, post: () => undefined } }),
                    getRandom: () => () => 0
                }),
                attributes: { getValue: () => 0 }
            } as unknown as StoreActor;
            const targetWithin = {
                getWorld: () => world,
                getPosition: () => position(within.getX(), within.getY(), within.getZ()),
                getBox: () => ({ width: 0.9, height: 1.4 }),
                getFeetY: () => within.getY(),
                getRuntimeId: () => 2n,
                getType: () => 'minecraft:cow',
                isAttackable: () => true,
                getEquipment: () => ({})
            } as unknown as StoreActor;
            const targetBeyond = {
                getWorld: () => world,
                getPosition: () => position(beyond.getX(), beyond.getY(), beyond.getZ()),
                getBox: () => ({ width: 0.9, height: 1.4 }),
                getFeetY: () => beyond.getY(),
                getRuntimeId: () => 3n,
                getType: () => 'minecraft:cow',
                isAttackable: () => true,
                getEquipment: () => ({})
            } as unknown as StoreActor;
            world = {
                getActors: () => [attacker, targetWithin, targetBeyond],
                dataEntities: () => dataEntities as unknown as ReturnType<World['dataEntities']>,
                sendActorSound: () => {},
                playNamedSoundAt: () => {},
                getGameRuleManager: () => stub<GameRuleManager>({ getGameRule: () => [true, true] })
            } as unknown as World;

            stabAttack(attacker, {
                reach,
                damage,
                knockback: true,
                ...(harm === undefined ? {} : { damageType: harm }),
                allow: () => true
            });

            const hitWithin = struck.some(({ target }) => target === targetWithin);
            const hitBeyond = struck.some(({ target }) => target === targetBeyond);
            if (!hitWithin) return 'a spear did not jab an entity within its attack range';
            if (hitBeyond) return 'a spear jabbed an entity beyond its attack range';
            for (const { amount, source } of struck) {
                if (source.damageType !== harm)
                    return `a spear dealt its blow as ${String(source.damageType)}, not ${String(harm)}`;
                if (amount !== damage)
                    return `a spear dealt ${String(amount)} damage, Java's charged jab is worth ${String(damage)}`;
            }
            return undefined;
        }
    },
    {
        name: 'block-bedrock-lacks',
        aspects: () => ['places-block'],
        java: 'An item named for a block places that block when used on another block.',
        reference: 'Java BlockItem.place',
        subjects: () =>
            BLOCK_LOSSES.filter((loss) => loss.javaId in itemsTable.items).map((loss) => ({
                javaId: loss.javaId,
                bedrock: loss.bedrockFallback,
                components: {}
            })),
        idOf: (subject) => subject.javaId,
        classify: (subject) => {
            const loss = BLOCK_LOSSES.find((entry) => entry.javaId === subject.javaId);
            return {
                kind: 'intentional',
                reason: loss?.reason ?? 'Bedrock has no such block.',
                reference: loss?.reference ?? 'packages/mapping/src/lossList.ts'
            };
        },
        run: (subject) => `Bedrock has no ${subject.javaId} to place`
    },
    {
        name: 'map-fills-in-while-carried',
        aspects: () => ['inventory-tick'],
        java: 'A carried map fills in from the loaded chunks around its holder and marks the holder at its position.',
        reference: 'Java 26.3 MapItem.inventoryTick, MapItem.update and MapItemSavedData.tickCarriedBy',
        subjects: javaMaps,
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // Every one of these items carries a map id, which is all the server's carried-map
            // tick reads, so each fills in as the plain filled map does.
            const mapping = javaItemToBedrock(subject.javaId);
            if (mapping.kind !== 'mapped') return 'the server holds no Bedrock item for it';
            const { colors, decorations } = heldMapOverGrass();
            if (!colors.some((color) => color !== 0)) return 'the carried map stays blank';
            return decorations[0]?.type === 'minecraft:player' ? undefined : 'the carried map does not mark its holder';
        }
    },
    {
        name: 'map-marks-banners',
        aspects: () => ['use-on-block'],
        java: "A filled map used on a banner marks it in the banner's color and name, and a second use removes the mark.",
        reference: 'Java MapItem.useOn and MapItemSavedData.toggleBanner',
        subjects: javaMaps,
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const mapping = javaItemToBedrock(subject.javaId);
            if (mapping.kind !== 'mapped') return 'the server holds no Bedrock item for it';
            // A banner standing at the map's center: Java's toggleBanner marks it at the banner's
            // position, in the banner's color, and a second use removes the mark.
            const map = blankSavedMap({ dimension: 'minecraft:overworld', x: 8, z: 8, scale: 0 });
            const banner = { pos: { x: 8, y: 64, z: 8 }, color: 'red', name: 'Hilltop' };
            const marked = toggleBanner(map, banner);
            const mark = marked.decorations.find((decoration) => decoration.type === 'minecraft:banner_red');
            if (mark === undefined) return 'using it on a banner marks nothing';
            if (mark.name !== 'Hilltop') return `the mark is named ${String(mark.name)}, Java ${banner.name}`;
            if (mark.id !== `banner-${banner.pos.x},${banner.pos.y},${banner.pos.z}`)
                return `the mark is tracked as ${String(mark.id)}, Java banner-${banner.pos.x},${banner.pos.y},${banner.pos.z}`;
            const again = toggleBanner(marked, banner);
            if (again.decorations.some((decoration) => decoration.id === mark.id))
                return 'using it on the same banner again left the mark';
            return undefined;
        }
    },
    {
        name: 'bundle-holds-items',
        aspects: () => ['minecraft:bundle_contents', 'use', 'charged-use', 'inventory-click', 'dropped'],
        java: 'A bundle takes clicked stacks in up to one stack of weight, gives the selected one back, empties one item a tick while used in the air, and drops what it holds when its item entity is destroyed.',
        reference: 'Java BundleItem',
        subjects: () => withComponent('minecraft:bundle_contents'),
        idOf: (subject) => subject.javaId,
        classify: () => ({
            kind: 'defect',
            reason: 'The server has no bundle storage: a bundle asks to open its screen and nothing performs it.',
            reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4013'
        }),
        run: () =>
            isUnwrittenItemAction('open-screen') ? 'the server opens no bundle and stores nothing in one' : undefined
    },
    {
        name: 'dye-colors-a-sheep',
        aspects: () => ['use-on-entity', 'minecraft:dye'],
        java: 'A dye used on a living, unsheared sheep of another color turns its wool that color and spends one; on a sheep already that color, or a sheared one, it does nothing.',
        reference: 'Java DyeItem.interactLivingEntity',
        subjects: () => javaItems().filter((item) => javaClassIsA(javaItemClassOf(item.javaId), 'DyeItem')),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const color = subject.components['minecraft:dye'];
            if (typeof color !== 'string') return 'Java gives it no dye color';
            current = createTestWorld({ target: testSource('minecraft:sheep', 2) });
            const stack = new ItemStack(registry().holder(subject.bedrock), 2);
            const used = stack.type.hooks.dispatchFirst('onUse', { itemStack: stack, source: player, useDuration: 0 });
            const dyed = current.performed('dye-entity')[0];
            if (dyed?.color !== color) return `using it on a sheep dyes it ${String(dyed?.color)}, Java ${color}`;
            if (used?.stack?.count !== 1) return `using it leaves ${String(used?.stack?.count)} of 2, Java spends one`;

            const { runtime } = realStack();
            const sheep = runtime.spawn('minecraft:sheep', { x: 61_000.5, y: 64, z: 61_000.5 });
            if (sheep === undefined) return 'the server spawned no sheep';
            try {
                // A sheep spawned plainly is white, as Java's default wool is.
                if (runtime.canDyeEntity(sheep.id, color) === (color === 'white'))
                    return color === 'white' ? 'it dyes a white sheep white again' : 'the sheep refuses the dye';
                if (color !== 'white') {
                    runtime.dyeEntity(sheep.id, color);
                    if (runtime.canDyeEntity(sheep.id, color)) return 'the sheep did not take the color';
                }
                // Shearing fires the sheep's own event, which lands on its next tick.
                sheep.instance.fire('minecraft:on_sheared');
                sheep.instance.applyQueuedEvents();
                return runtime.canDyeEntity(sheep.id, color === 'red' ? 'blue' : 'red')
                    ? 'it dyes a sheared sheep'
                    : undefined;
            } finally {
                runtime.remove(sheep.id, 'parity dye scenario complete');
            }
        }
    },
    {
        name: 'places-its-entity-like-java',
        aspects: (subject) => {
            const placing = placingClassOf(subject.javaId);
            return placing === undefined ? [] : [PLACING_CLASSES[placing] ?? 'use'];
        },
        java: "A boat goes where its user's view, water included, first meets a block, facing the user's way, and not when the view meets nothing, the user's eyes are inside an entity or the boat would collide there, a click on a block taking the same view; a minecart only on a rail at its bottom center raised a sixteenth (half a block more on a slope); an armor stand at the bottom center of the cell against the face; and a cushion only on top of a block.",
        reference: 'Java BoatItem.use, MinecartItem.useOn, ArmorStandItem.useOn and CushionItem.useOn',
        subjects: () => javaItems().filter((item) => placingClassOf(item.javaId) !== undefined),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const placing = placingClassOf(subject.javaId);
            const entity = javaEntityTypeToBedrock(subject.javaId);
            const expected = entity.kind === 'mapped' ? entity.bedrock : undefined;
            const place = (
                block: ReturnType<typeof testBlock>,
                face: 'up' | 'north',
                faceLocation: { x: number; y: number; z: number }
            ) => {
                current = createTestWorld();
                const stack = stackOf(subject.bedrock);
                const used = stack.type.hooks.dispatchFirst('onUseOn', {
                    itemStack: stack,
                    source: player,
                    useDuration: 0,
                    block,
                    blockFace: face,
                    faceLocation
                });
                return { used, spawned: current.performed('spawn-entity')[0] };
            };
            const at = (
                spawned: { readonly position: { x: number; y: number; z: number } } | undefined,
                x: number,
                y: number,
                z: number
            ) =>
                spawned !== undefined &&
                spawned.position.x === x &&
                spawned.position.y === y &&
                spawned.position.z === z;
            const where = (spawned: { readonly position: { x: number; y: number; z: number } } | undefined) =>
                spawned === undefined ? 'nothing' : `${spawned.position.x},${spawned.position.y},${spawned.position.z}`;
            const stone = testBlock('minecraft:stone');
            if (placing === 'MinecartItem') {
                if (place(stone, 'up', { x: 0.5, y: 1, z: 0.5 }).spawned !== undefined)
                    return 'it puts a cart on stone, Java only on a rail';
                const flat = place(testBlock('minecraft:rail'), 'up', { x: 0.5, y: 0.1, z: 0.5 }).spawned;
                if (flat === undefined) return 'it puts no cart on a rail';
                if (expected !== undefined && flat.identifier !== expected)
                    return `it puts a ${flat.identifier} down, Java a ${expected}`;
                if (!at(flat, 0.5, 64.0625, 0.5)) return `a cart on a flat rail lands at ${where(flat)}`;
                const slope = place(testBlock('minecraft:rail', undefined, { rail_direction: 2 }), 'up', {
                    x: 0.5,
                    y: 0.5,
                    z: 0.5
                }).spawned;
                return at(slope, 0.5, 64.5625, 0.5) ? undefined : `a cart on a slope lands at ${where(slope)}`;
            }
            if (placing === 'ArmorStandItem') {
                const stand = place(stone, 'north', { x: 0.25, y: 0.5, z: 0 }).spawned;
                return at(stand, 0.5, 64, -0.5) ? undefined : `a stand on a north face lands at ${where(stand)}`;
            }
            if (placing === 'CushionItem') {
                if (place(stone, 'north', { x: 0.25, y: 0.5, z: 0 }).spawned !== undefined)
                    return 'it puts a cushion on a side face, Java only on top';
                const cushion = place(stone, 'up', { x: 0.25, y: 1, z: 0.75 }).spawned;
                return at(cushion, 0.5, 65, 0.5) ? undefined : `a cushion lands at ${where(cushion)}`;
            }
            // `BoatItem.use`: the water surface the view meets, 8/9 up a source with air above it.
            const surface = { x: 0.25, y: 64 + 8 / 9, z: 0.75 };
            const water = testBlock('minecraft:water', { x: 0, y: 64, z: 0 }, { liquid_depth: 0 });
            const view = { block: water, face: 'up' as const, location: surface };
            const use = (options: Parameters<typeof createTestWorld>[0]) => {
                current = createTestWorld({ state: { yaw: 135 }, ...options });
                const stack = stackOf(subject.bedrock);
                const used = stack.type.hooks.dispatchFirst('onUse', {
                    itemStack: stack,
                    source: player,
                    useDuration: 0
                });
                return { used, spawned: current.performed('spawn-entity')[0] };
            };
            const boat = use({ viewHit: view });
            if (!at(boat.spawned, surface.x, surface.y, surface.z))
                return `a boat lands at ${where(boat.spawned)}, Java where the view meets the water`;
            if (expected !== undefined && boat.spawned?.identifier !== expected)
                return `it puts a ${boat.spawned?.identifier} down, Java a ${expected}`;
            if (boat.spawned?.yaw !== 135) return `the boat faces ${boat.spawned?.yaw}, Java its user's yaw`;
            if (boat.used?.stack !== undefined && boat.used.stack.count !== 0) return 'placing it keeps the boat';
            if (use({ viewHit: null }).spawned !== undefined) return 'it places a boat with nothing in view';
            if (use({ viewHit: view, eyesInEntity: true }).spawned !== undefined)
                return "it places a boat while its user's eyes are inside an entity";
            if (use({ viewHit: view, entityFits: () => false }).spawned !== undefined)
                return 'it places a boat where the boat collides';
            // A click on a block is a use: the view decides, not the click.
            current = createTestWorld({ viewHit: view });
            const clicked = stackOf(subject.bedrock);
            clicked.type.hooks.dispatchFirst('onUseOn', {
                itemStack: clicked,
                source: player,
                useDuration: 0,
                block: testBlock('minecraft:sand', { x: 0, y: 61, z: 0 }),
                blockFace: 'up',
                faceLocation: { x: 0.5, y: 1, z: 0.5 }
            });
            const routed = current.performed('spawn-entity')[0];
            return at(routed, surface.x, surface.y, surface.z)
                ? undefined
                : `a click on a block puts the boat at ${where(routed)}, Java where the view meets the water`;
        }
    },
    {
        name: 'bucket-fills-and-pours',
        aspects: () => ['use'],
        java: 'An empty bucket takes a fluid source and leaves a flow; a full one pours against the face it is used on, gives back an empty bucket, and in a dimension where water evaporates pours its water into nothing.',
        reference: 'Java BucketItem.use and BucketItem.emptyContents',
        subjects: () => javaItems().filter((item) => javaClassIsA(javaItemClassOf(item.javaId), 'BucketItem')),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const useOnBlock = (block: ReturnType<typeof testBlock>, waterEvaporates = false) => {
                current = createTestWorld({ environment: { waterEvaporates } });
                const stack = stackOf(subject.bedrock);
                return stack.type.hooks.dispatchFirst('onUseOn', {
                    itemStack: stack,
                    source: player,
                    useDuration: 0,
                    block,
                    blockFace: 'up',
                    faceLocation: { x: 0.5, y: 1, z: 0.5 }
                });
            };
            if (subject.javaId === 'minecraft:bucket') {
                for (const [fluid, filled] of [
                    ['minecraft:water', 'minecraft:water_bucket'],
                    ['minecraft:lava', 'minecraft:lava_bucket']
                ] as const) {
                    const taken = useOnBlock(testBlock(fluid, undefined, { liquid_depth: 0 }));
                    if (taken?.stack?.identifier !== filled)
                        return `it takes a ${fluid} source as ${taken?.stack?.identifier}`;
                }
                if (useOnBlock(testBlock('minecraft:flowing_water', undefined, { liquid_depth: 3 })) !== undefined)
                    return 'it takes a flow of water, Java takes only a source';
                return undefined;
            }
            const fluid = subject.javaId === 'minecraft:lava_bucket' ? 'minecraft:lava' : 'minecraft:water';
            const poured = useOnBlock(testBlock('minecraft:stone'));
            const placed = current.performed('place-block')[0];
            if (placed?.placement.identifier !== fluid)
                return `it pours ${placed?.placement.identifier}, Java ${fluid}`;
            if (placed.position.y !== 65) return 'it pours into the block it was used on, not against the face';
            if (poured?.stack?.identifier !== 'minecraft:bucket') return 'it hands back no empty bucket';
            const hot = useOnBlock(testBlock('minecraft:netherrack'), true);
            const evaporated = !current.did('place-block');
            if (evaporated !== (fluid === 'minecraft:water'))
                return evaporated ? 'its lava evaporates' : 'its water does not evaporate where Java evaporates water';
            if (hot?.stack?.identifier !== 'minecraft:bucket') return 'it keeps the water it poured away';
            return undefined;
        }
    },
    {
        name: 'bow-draws-like-java',
        aspects: () => ['use', 'charged-use'],
        java: 'A bow draws only with ammo or in creative, shoots a critical arrow at full draw, and nothing under its least power.',
        reference: 'Java BowItem.use, BowItem.releaseUsing and BowItem.getPowerForTime',
        subjects: () => javaItems().filter((item) => item.javaId === 'minecraft:bow'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const java = javaBow();
            if (Object.values(java).some((value) => value === undefined)) return "Java's bow constants did not read";
            const { fullDraw = 0, least = 0, scale = 0, inaccuracy = 0 } = java;
            const draw = (ammo: readonly string[], ticks: number, creative = false) => {
                current = createTestWorld({ ammo, state: { creative } });
                const bow = stackOf(subject.bedrock);
                const started = bow.type.hooks.dispatchFirst('onUse', {
                    itemStack: bow,
                    source: player,
                    useDuration: 0
                });
                if (started === undefined) return undefined;
                bow.type.hooks.dispatchFirst('onCompleteUse', {
                    itemStack: bow,
                    source: player,
                    useDuration: ticks
                });
                return current.performed('launch-projectile')[0] ?? null;
            };
            if (draw([], fullDraw) !== undefined) return 'it draws with no ammo, Java refuses';
            if (draw([], fullDraw, true) === undefined) return 'a creative player cannot draw it without ammo';
            const full = draw(['minecraft:arrow'], fullDraw);
            if (full === undefined || full === null) return 'a full draw shoots nothing';
            if (Math.fround(full.power) !== scale) return `a full draw leaves at ${full.power}, Java ${scale}`;
            if (full.inaccuracy !== inaccuracy) return `its spread is ${full.inaccuracy}, Java ${inaccuracy}`;
            if (full.data?.['critical'] !== true) return 'a full draw is not critical';
            // The longest draw whose power, (t^2 + 2t) / 3 for t in draws of the full one, is under the least.
            let short = 0;
            while (((short + 1) / fullDraw) ** 2 / 3 + (2 * (short + 1)) / fullDraw / 3 < least) short++;
            if (draw(['minecraft:arrow'], short) !== null) return `a ${short}-tick draw shoots, Java shoots nothing`;
            if (draw(['minecraft:arrow'], short + 1) === null) return `a ${short + 1}-tick draw shoots nothing`;
            return undefined;
        }
    },
    {
        name: 'throws-like-java',
        aspects: () => ['use'],
        java: 'A throwable leaves the hand at its own speed, spread and tilt above the view, and spends one.',
        reference: 'Java Projectile.spawnProjectileFromRotation, called from each item class',
        subjects: () => javaItems().filter((item) => javaThrow(item.javaId) !== undefined),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const java = javaThrow(subject.javaId);
            if (java === undefined) return 'Java throws nothing';
            current = createTestWorld();
            const stack = new ItemStack(registry().holder(subject.bedrock), 2);
            const used = stack.type.hooks.dispatchFirst('onUse', { itemStack: stack, source: player, useDuration: 0 });
            const thrown = current.performed('launch-projectile')[0];
            if (thrown === undefined) return 'using it throws nothing';
            if (Math.fround(thrown.power) !== java.power) return `it leaves at ${thrown.power}, Java ${java.power}`;
            if (thrown.inaccuracy !== java.inaccuracy)
                return `its spread is ${thrown.inaccuracy}, Java ${java.inaccuracy}`;
            if ((thrown.pitchOffset ?? 0) !== java.pitchOffset)
                return `it tilts ${thrown.pitchOffset ?? 0} degrees off the view, Java ${java.pitchOffset}`;
            if (used?.stack?.count !== 1) return `using it leaves ${String(used?.stack?.count)} of 2, Java spends one`;
            return undefined;
        }
    },
    {
        name: 'enchanting-table-offers',
        aspects: () => ['minecraft:enchantable'],
        java: 'An enchanting table with fifteen bookshelves offers an enchantable item three priced rows, each drawing at least one enchantment.',
        reference: 'Java EnchantmentMenu.slotsChanged and EnchantmentHelper.selectEnchantment',
        subjects: () => withComponent('minecraft:enchantable'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const rows = enchantingRows(content.enchantments, new Item({ name: subject.bedrock, content }), 12_345, 15);
            const empty = rows.findIndex((row) => row.cost <= 0 || row.picks.length === 0);
            return empty === -1
                ? undefined
                : `row ${empty + 1} offers ${rows[empty]?.cost ?? 0} levels and ${rows[empty]?.picks.length ?? 0} enchantments`;
        }
    },
    {
        name: 'enchanting-table-books',
        aspects: () => ['minecraft:enchantable'],
        java: 'An enchanting table offers a book one enchantment fewer than it draws, whenever it draws more than one.',
        reference: 'Java EnchantmentMenu.getEnchantmentList',
        subjects: () => withComponent('minecraft:enchantable').filter((item) => item.javaId === 'minecraft:book'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const book = new Item({ name: subject.bedrock, content });
            const seed = 12_345;
            const rows = enchantingRows(content.enchantments, book, seed, 15);
            const wrong = rows.findIndex((row, index) => {
                if (row.cost <= 0) return false;
                const drawn = selectEnchantments(
                    content.enchantments,
                    javaRandom(seed + index),
                    book.asPredicateStack(),
                    row.cost
                ).length;
                return row.picks.length !== (drawn > 1 ? drawn - 1 : drawn);
            });
            return wrong === -1 ? undefined : `row ${wrong + 1} keeps all ${rows[wrong]?.picks.length} it drew`;
        }
    },
    {
        name: 'anvil-repairs',
        aspects: () => ['minecraft:repairable'],
        java: 'An anvil repairs a damaged item by a quarter of its durability for each of the materials its repairable component names.',
        reference: 'Java AnvilMenu.createResult and DataComponents.REPAIRABLE',
        subjects: () => withComponent('minecraft:repairable'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const material = javaItemsIn(field(subject.components['minecraft:repairable'], 'items'))[0];
            if (material === undefined) return 'its repairable component names no material';
            const mapped = javaItemToBedrock(material);
            if (mapped.kind === 'unknown') return `its repair material ${material} has no Bedrock item`;
            const base = new Item({ name: subject.bedrock, content });
            const max = base.getMaxDurability();
            if (max <= 0) return 'the server gives it no durability to repair';
            base.durability = Math.ceil(max / 2);
            const addition = new Item({ name: mapped.bedrock.identifier, content });
            const repaired = anvilPreview(content.enchantments, { base, addition }).stack;
            if (repaired === undefined) return `the anvil refuses ${material} as its repair material`;
            // Java's repair: min(damage, max / 4) per material, so one material mends a quarter.
            const damage = max - base.durability;
            const java = base.durability + Math.min(damage, Math.floor(max / 4));
            return repaired.durability === java
                ? undefined
                : `one ${material} leaves it at ${repaired.durability} durability, Java ${java}`;
        }
    },
    {
        name: 'anvil-prior-work',
        aspects: () => ['minecraft:repairable'],
        java: 'An anvil leaves the prior work penalty it raised on the item it repairs, so the next repair costs more.',
        reference: 'Java AnvilMenu.createResult and AnvilMenu.calculateIncreasedRepairCost',
        subjects: () => withComponent('minecraft:repairable'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const damaged = () => {
                const item = new Item({ name: subject.bedrock, content });
                item.durability = Math.ceil(item.getMaxDurability() / 2);
                return item;
            };
            if (damaged().getMaxDurability() <= 0) return 'the server gives it no durability to repair';
            const repaired = anvilPreview(content.enchantments, { base: damaged(), addition: damaged() }).stack;
            if (repaired === undefined) return 'the anvil refuses two of it';
            const penalty = repaired.getComponents()['minecraft:repair_cost'];
            // Java's first repair raises the penalty from 0 to 0 * 2 + 1.
            return penalty === 1 ? undefined : `the repaired item carries a penalty of ${String(penalty)}, Java 1`;
        }
    },
    {
        name: 'stacks-like-java',
        aspects: () => ['stacking'],
        java: 'An item with no behavior of its own, such as a diamond or a stick, stacks to its Java max_stack_size.',
        reference: 'Java DataComponents.MAX_STACK_SIZE and ItemStack.getMaxStackSize',
        // Only the items nothing else measures: an item with components or hooks of its own has
        // rows for them, and its stack size is the items.components family's data comparison.
        subjects: () => javaItems().filter((item) => itemAspects(item.javaId).length === 0),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const runtimeId = content.items.registry.idOf(subject.bedrock);
            if (runtimeId === undefined) return `the server has no item ${subject.bedrock}`;
            const server = content.items.facts.maxStackSize[runtimeId];
            const java = subject.components['minecraft:max_stack_size'];
            return server === java ? undefined : `it stacks to ${String(server)}, Java ${String(java)}`;
        }
    },
    {
        name: 'fuel-burns',
        aspects: () => ['minecraft:cooking_fuel'],
        java: "A fuel burns its provider's ticks in a furnace and in a smoker or blast furnace, and speeds the cooking by its multiplier.",
        reference:
            'Java AbstractFurnaceBlockEntity.getBurnDuration and getSpeedMultiplier; data/minecraft/context_int_provider/cooking',
        subjects: () => withComponent('minecraft:cooking_fuel'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // The item types the furnace tick reads its fuel from.
            const type = serverContent().items.types.get(subject.bedrock);
            if (type === undefined) return `the server has no item ${subject.bedrock}`;
            const fuel = subject.components['minecraft:cooking_fuel'];
            const differences: string[] = [];
            for (const [fast, context, where] of [
                [false, DEFAULT_PROVIDER_CONTEXT, 'a furnace'],
                [true, FAST_COOKING_CONTEXT, 'a smoker']
            ] as const) {
                const burns = javaCookingNumber(field(fuel, 'burn_time'), fast, 'int');
                const speed = javaCookingNumber(field(fuel, 'speed_multiplier') ?? 1, fast, 'float');
                const serverBurns = burnTimeOf(type, context);
                const serverSpeed = speedMultiplierOf(type, context);
                if (serverBurns !== burns) differences.push(`it burns ${serverBurns} ticks in ${where}, Java ${burns}`);
                if (serverSpeed !== speed)
                    differences.push(`it cooks ${serverSpeed} times as fast in ${where}, Java ${speed}`);
            }
            return differences.length === 0 ? undefined : differences.join('; ');
        }
    },
    {
        name: 'composts-at-chance',
        aspects: () => ['minecraft:compostable'],
        java: 'Putting an item in a composter that has a layer adds another with the chance its compostable provider gives.',
        reference: 'Java ComposterBlock.addItem and data/minecraft/context_int_provider/compostable',
        subjects: () => withComponent('minecraft:compostable'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const layers = field(subject.components['minecraft:compostable'], 'layers');
            if (typeof layers !== 'string') return 'its compostable component names no provider';
            const chance = javaCompostChance(layers);
            if (!compostsOn(subject, Math.max(0, chance - 0.01))) {
                return `a roll under Java's ${chance} chance added no layer`;
            }
            if (chance < 1 && compostsOn(subject, chance + 0.01)) {
                return `a roll over Java's ${chance} chance still added a layer`;
            }
            return undefined;
        }
    },
    {
        name: 'food-feeds',
        aspects: () => ['minecraft:food'],
        java: 'Eating a food restores the nutrition and saturation its `minecraft:food` component declares.',
        reference: 'Java Consumable.onConsume and FoodProperties',
        subjects: () => withComponent('minecraft:food'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld({ state: { foodLevel: 10 } });
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onConsume', { itemStack: stack, source: player });
            const fed = current.performed('feed')[0];
            const food = subject.components['minecraft:food'];
            if (fed === undefined) return 'eating it restored no hunger';
            if (fed.nutrition !== field(food, 'nutrition') || fed.saturation !== field(food, 'saturation')) {
                return `eating it restored ${fed.nutrition} and ${fed.saturation}, Java declares ${String(field(food, 'nutrition'))} and ${String(field(food, 'saturation'))}`;
            }
            return undefined;
        }
    },
    {
        name: 'food-refused-when-full',
        aspects: () => ['minecraft:food'],
        java: 'A full hunger bar refuses food unless the item can always be eaten.',
        reference: 'Java Consumable.canConsume and FoodProperties.canAlwaysEat',
        subjects: () => withComponent('minecraft:food'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld({ state: { foodLevel: 20 } });
            const stack = stackOf(subject.bedrock);
            const started = stack.type.hooks.dispatchFirst('onUse', {
                itemStack: stack,
                source: player,
                useDuration: 0
            });
            const always = field(subject.components['minecraft:food'], 'can_always_eat') === true;
            if (always && started === undefined)
                return 'it was refused on a full bar, but Java lets it be eaten anyway';
            if (!always && started !== undefined) return 'it was eaten on a full bar, which Java refuses';
            return undefined;
        }
    },
    {
        name: 'tool-mining-speed',
        aspects: () => ['minecraft:tool'],
        java: 'A tool mines each block at the speed of the first rule whose block set contains it, else its default.',
        reference: 'Java Tool.getMiningSpeed',
        subjects: () => withComponent('minecraft:tool'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const tool = subject.components['minecraft:tool'];
            const rules = field(tool, 'rules');
            if (!Array.isArray(rules)) return 'its Java tool component has no rule list';
            current = createTestWorld();
            const stack = stackOf(subject.bedrock);
            const wrong: string[] = [];
            for (const rule of rules) {
                if (typeof field(rule, 'speed') !== 'number') continue;
                for (const block of blocksNamedBy(field(rule, 'blocks'))) {
                    const first = rules.find(
                        (candidate) =>
                            typeof field(candidate, 'speed') === 'number' &&
                            javaTagIncludes(field(candidate, 'blocks'), block.javaId)
                    );
                    const expected = field(first, 'speed');
                    const actual = toolSpeedFor(stack, testBlock(block.bedrock), world);
                    if (actual !== expected && !wrong.some((entry) => entry.startsWith(block.javaId))) {
                        wrong.push(`${block.javaId} mines at ${actual}, Java gives ${String(expected)}`);
                    }
                }
            }
            if (wrong.length > 0)
                return `${wrong.length} blocks mine at the wrong speed, such as ${wrong.slice(0, 3).join('; ')}`;
            return undefined;
        }
    },
    {
        name: 'tool-correct-for-drops',
        aspects: () => ['minecraft:tool'],
        java: 'A block drops its loot only when the first rule that states a verdict for it calls the tool correct.',
        reference: 'Java Tool.isCorrectForDrops',
        subjects: () => withComponent('minecraft:tool'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const rules = field(subject.components['minecraft:tool'], 'rules');
            if (!Array.isArray(rules)) return 'its Java tool component has no rule list';
            current = createTestWorld();
            const stack = stackOf(subject.bedrock);
            const wrong: string[] = [];
            for (const rule of rules) {
                if (typeof field(rule, 'correct_for_drops') !== 'boolean') continue;
                for (const block of blocksNamedBy(field(rule, 'blocks'))) {
                    const first = rules.find(
                        (candidate) =>
                            typeof field(candidate, 'correct_for_drops') === 'boolean' &&
                            javaTagIncludes(field(candidate, 'blocks'), block.javaId)
                    );
                    const expected = field(first, 'correct_for_drops') === true;
                    if (correctForDrops(stack, testBlock(block.bedrock), world) !== expected) wrong.push(block.javaId);
                }
            }
            if (wrong.length > 0)
                return `${wrong.length} blocks drop wrongly, such as ${[...new Set(wrong)].slice(0, 3).join(', ')}`;
            return undefined;
        }
    },
    {
        name: 'spawn-egg-spawns-mob',
        aspects: () => ['minecraft:entity_data', 'use-on-block'],
        java: 'A spawn egg spawns the mob its `minecraft:entity_data` names.',
        reference: 'Java SpawnEggItem and the data/minecraft/items entity_data component',
        subjects: () => withComponent('minecraft:entity_data').filter((item) => item.javaId.endsWith('_spawn_egg')),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const javaMob = field(subject.components['minecraft:entity_data'], 'id');
            if (typeof javaMob !== 'string') return 'its Java entity data names no mob';
            current = createTestWorld();
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onUseOn', {
                itemStack: stack,
                source: player,
                useDuration: 0,
                block: testBlock('minecraft:stone'),
                blockFace: 'up',
                faceLocation: { x: 0.5, y: 1, z: 0.5 }
            });
            const spawned = current.performed('spawn-entity')[0];
            if (spawned === undefined) return 'using it spawned nothing';
            const content = serverContent();
            const resolved = bedrockEntityIdentifierOf(spawned.identifier, (id) => content.entities.registry.has(id));
            const mapping = javaEntityTypeToBedrock(javaMob);
            // A mob Bedrock has no entity for spawns its reviewed substitute, which the mapping records as an intentional loss.
            const expected =
                mapping.kind === 'loss'
                    ? mapping.loss.bedrockFallback
                    : mapping.kind === 'mapped'
                      ? mapping.bedrock
                      : undefined;
            if (resolved === undefined) return `${spawned.identifier} resolves to no server entity`;
            if (resolved !== expected) return `it spawns ${resolved}, Java's ${javaMob} maps to ${String(expected)}`;
            if (!content.entities.registry.has(resolved)) return `${resolved} is not an entity the server runs`;
            return undefined;
        }
    },
    {
        name: 'spawn-egg-in-water',
        aspects: () => ['use'],
        java: 'A spawn egg used at a water source, which a Bedrock client reports as a click on the water, spawns its mob inside the water rather than on top of it.',
        reference: 'Java SpawnEggItem.use, whose ray stops at a liquid source',
        subjects: () => withComponent('minecraft:entity_data').filter((item) => item.javaId.endsWith('_spawn_egg')),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld();
            const water = { ...testBlock('minecraft:water'), states: { liquid_depth: 0 } };
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onUseOn', {
                itemStack: stack,
                source: player,
                useDuration: 0,
                block: water,
                blockFace: 'up',
                faceLocation: { x: 0.5, y: 1, z: 0.5 }
            });
            const spawned = current.performed('spawn-entity')[0];
            if (spawned === undefined) return 'using it at water spawned nothing';
            const { x, y, z } = water.position;
            const at = spawned.position;
            return at.x === x + 0.5 && at.y === y && at.z === z + 0.5
                ? undefined
                : `it spawned at ${at.x}, ${at.y}, ${at.z}, Java spawns in the water at ${x + 0.5}, ${y}, ${z + 0.5}`;
        }
    },
    {
        name: 'jukebox-plays-disc',
        aspects: () => ['minecraft:jukebox_playable', 'use-on-block'],
        java: 'A music disc used on an empty jukebox goes in, one of the stack spent, and plays the song its minecraft:jukebox_playable names; using the jukebox again pops it out.',
        reference:
            'Java JukeboxBlock.useItemOn and useWithoutItem, JukeboxPlayable.tryInsertIntoJukebox and the jukebox_song registry',
        subjects: () => withComponent('minecraft:jukebox_playable'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // 26.3 writes the song's id as the component itself; older data wrapped it in `song`.
            const component = subject.components['minecraft:jukebox_playable'];
            const song = typeof component === 'string' ? component : field(component, 'song');
            if (typeof song !== 'string') return 'its Java component names no song';
            const java = `minecraft:music_disc.${song.replace(/^minecraft:/, '')}`;
            const expected = javaSoundToBedrock(java);
            const family = VANILLA_BLOCK_FAMILIES.find(
                (candidate) => candidate.name === behaviorFor('minecraft:jukebox')
            );
            if (family === undefined) return 'no block family runs the jukebox';
            const harness = bindFamily(family, 'minecraft:jukebox');
            const at = { x: 0, y: 1, z: 0 };
            harness.dimension.set(at, 'minecraft:jukebox');
            harness.dimension.setBlockData(at, { items: [undefined], capacity: 1 });
            const inserted = harness.interact(at, { itemStack: heldItem(subject.bedrock) });
            if (typeof inserted !== 'object' || inserted.consumesHeldItem !== true)
                return 'the jukebox did not take it';
            const played = harness.dimension.records[0]?.record;
            if (played !== expected) return `it plays ${String(played)}, Java's ${java} is ${String(expected)}`;
            harness.interact(at);
            return harness.dimension.drops.some((drop) => drop.drop.identifier === subject.bedrock)
                ? undefined
                : 'using the jukebox again kept it';
        }
    },
    {
        name: 'damage-resistant-stack',
        aspects: () => ['minecraft:damage_resistant'],
        java: 'A dropped stack of an item whose minecraft:damage_resistant names a damage type tag takes no damage of that kind: netherite lies in lava and fire, a nether star through a blast.',
        reference: 'Java ItemEntity.hurtServer and the data/minecraft/items damage_resistant component',
        subjects: () => withComponent('minecraft:damage_resistant'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const types = field(subject.components['minecraft:damage_resistant'], 'types');
            const causes: Readonly<Record<string, readonly string[]>> = {
                '#minecraft:is_fire': ['lava', 'fire'],
                '#minecraft:is_explosion': ['entity_explosion']
            };
            const resisted = typeof types === 'string' ? causes[types] : undefined;
            if (resisted === undefined) return `no server damage is mapped for Java's ${String(types)}`;
            const runtime = (droppedStackRuntime ??= entityFixture(playingParityRelease(new TestEntityWorld()), {
                itemDefinitions: vanillaItemDefinitions()
            }).runtime);
            const stack = runtime.droppedItems.spawn(
                { x: 0.5, y: FLOOR_Y + 1, z: 0.5 },
                { stack: { name: subject.bedrock, count: 1 } }
            );
            if (stack === undefined) return `${subject.bedrock} does not drop as an item`;
            const lost = resisted.filter((cause) => !runtime.droppedItems.resistsDamage(stack, cause));
            return lost.length === 0 ? undefined : `a dropped stack of it takes ${lost.join(' and ')} damage`;
        }
    },
    {
        name: 'weapon-hit',
        aspects: () => ['minecraft:weapon'],
        java: 'A hit that lands costs a weapon its item_damage_per_attack in durability, and disables a raised shield for its disable_blocking_for_seconds; both default to 1 and 0.',
        reference: 'Java Weapon.hurtEnemy and Weapon.disableBlockingForSeconds',
        subjects: () => withComponent('minecraft:weapon'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld();
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatch('onHitEntity', {
                itemStack: stack,
                source: player,
                hitEntity: player,
                hadEffect: true
            });
            const rules = subject.components['minecraft:weapon'];
            const perAttack = field(rules, 'item_damage_per_attack') ?? 1;
            const disableSeconds = field(rules, 'disable_blocking_for_seconds') ?? 0;
            const spent = current.performed('consume-durability')[0]?.amount ?? 0;
            if (spent !== perAttack) return `a hit costs ${spent} durability, Java ${String(perAttack)}`;
            const disabled = current.performed('disable-shield')[0]?.ticks ?? 0;
            const javaTicks = Math.round(Number(disableSeconds) * 20);
            return disabled === javaTicks
                ? undefined
                : `a hit disables a shield for ${disabled} ticks, Java ${javaTicks}`;
        }
    },
    {
        name: 'fresh-durability',
        aspects: () => ['minecraft:max_damage', 'minecraft:damage'],
        java: 'A fresh stack of a damageable item holds its max_damage and starts with its damage worn off, which is none.',
        reference: 'Java DataComponents.MAX_DAMAGE and DAMAGE, and ItemStack.getMaxDamage',
        subjects: () => withComponent('minecraft:max_damage'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const stack = new Item({ name: subject.bedrock, content: serverContent() });
            const max = subject.components['minecraft:max_damage'];
            const damage = Number(subject.components['minecraft:damage'] ?? 0);
            if (stack.getMaxDurability() !== max) {
                return `it holds ${stack.getMaxDurability()} durability, Java ${String(max)}`;
            }
            return stack.durability === Number(max) - damage
                ? undefined
                : `a fresh stack starts at ${stack.durability} durability, Java ${Number(max) - damage}`;
        }
    },
    {
        name: 'mining-damages-tool',
        aspects: () => ['minecraft:max_damage'],
        java: 'Breaking a block with hardness above zero costs a tool the durability its `damage_per_block` names.',
        reference: 'Java Tool.damagePerBlock and ItemStack.mineBlock',
        subjects: () => withComponent('minecraft:tool').filter((item) => 'minecraft:max_damage' in item.components),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld({ hardness: { 'minecraft:stone': 1.5 } });
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatch('onMineBlock', {
                itemStack: stack,
                source: player,
                block: testBlock('minecraft:stone')
            });
            const spent = current.performed('consume-durability')[0];
            const expected = field(subject.components['minecraft:tool'], 'damage_per_block') ?? 1;
            if (spent === undefined) return 'mining a block cost no durability';
            if (spent.amount !== expected)
                return `mining a block cost ${spent.amount}, Java's tool component says ${String(expected)}`;
            return undefined;
        }
    },
    {
        name: 'trim-material-colors-armor',
        aspects: () => ['minecraft:provides_trim_material'],
        java: 'Smithing a trim template, a piece of armor and a trim material gives the armor a trim of that material.',
        reference: 'Java SmithingTrimRecipe.applyTrim and the provides_trim_material component',
        subjects: () => withComponent('minecraft:provides_trim_material'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const material = new Item({ name: subject.bedrock, content });
            const made = content.recipes.matchAll({
                station: 'smithing',
                template: { id: 'minecraft:coast_armor_trim_smithing_template', count: 1 },
                base: { id: 'minecraft:iron_chestplate', count: 1 },
                // The stack as the server's smithing table hands it over, its type's components and all.
                addition: {
                    id: subject.javaId,
                    count: 1,
                    components: Object.fromEntries(material.asPredicateStack().components)
                }
            })[0]?.result;
            if (made === undefined) return 'the smithing table makes nothing with it';
            const trim = field(made.components?.['minecraft:trim'], 'material');
            const expected = subject.components['minecraft:provides_trim_material'];
            return trim === expected ? undefined : `the trim is of ${String(trim)}, Java ${String(expected)}`;
        }
    },
    {
        name: 'pattern-item-in-loom',
        aspects: () => ['minecraft:provides_banner_patterns'],
        java: 'A banner pattern item in a loom offers its patterns for a banner, and stays in its slot.',
        reference: 'Java LoomMenu and the provides_banner_patterns component',
        subjects: () => withComponent('minecraft:provides_banner_patterns'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const content = serverContent();
            const holders = subject.components['minecraft:provides_banner_patterns'];
            const expected =
                typeof holders === 'string' && holders.startsWith('#')
                    ? content.tags.members('banner_pattern', holders.slice(1))
                    : [holders];
            const loom: LoomWindow = {
                inputs: [
                    new Item({ name: 'minecraft:banner', content }),
                    new Item({ name: 'minecraft:red_dye', content }),
                    new Item({ name: subject.bedrock, content })
                ]
            };
            refreshLoom(loom, content);
            const offered = loom.loomSelection?.patterns ?? [];
            if (JSON.stringify(offered) !== JSON.stringify(expected))
                return `the loom offers ${offered.join(', ') || 'nothing'}, Java ${expected.join(', ')}`;
            const pattern = offered[0];
            const layers = takeLoomResult(loom, content)?.getComponents()['minecraft:banner_patterns'];
            if (JSON.stringify(layers) !== JSON.stringify([{ pattern, color: 'red' }]))
                return `the banner comes out with ${JSON.stringify(layers)}, Java one red ${pattern}`;
            return loom.inputs[2]?.getName() === subject.bedrock ? undefined : 'the pattern item leaves its slot';
        }
    },
    {
        name: 'sherd-decorates-pot',
        aspects: () => ['minecraft:provides_pottery_pattern'],
        java: 'A pottery sherd on each side of a decorated pot recipe, in the four middle edge slots of a crafting grid, makes a pot that shows it on every side.',
        reference: 'Java DecoratedPotRecipe.assemble and the pot_decorations component',
        subjects: () => withComponent('minecraft:provides_pottery_pattern'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const sherd = { id: subject.javaId, count: 1 };
            const slots = Array.from({ length: 9 }, (_, slot) => ([1, 3, 5, 7].includes(slot) ? sherd : null));
            const matches = serverContent().recipes.matchAll({
                station: 'crafting',
                grid: { width: 3, height: 3, slots }
            });
            const pot = matches.find((match) => match.result.id === 'minecraft:decorated_pot')?.result;
            if (pot === undefined) return 'four of it make no decorated pot';
            const decorations = pot.components?.['minecraft:pot_decorations'];
            return JSON.stringify(decorations) === JSON.stringify([sherd.id, sherd.id, sherd.id, sherd.id])
                ? undefined
                : `the pot shows ${JSON.stringify(decorations)}, Java four of ${sherd.id}`;
        }
    },
    {
        name: 'container-item-places-its-contents',
        aspects: () => ['minecraft:container'],
        java: 'A block item whose minecraft:container holds stacks places a block holding them in the same slots.',
        reference: 'Java BlockItem.updateCustomBlockEntityTag and BaseContainerBlockEntity.applyImplicitComponents',
        subjects: () => withComponent('minecraft:container'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const placed = javaBlockStateToBedrock(subject.javaId, {});
            if (placed.kind !== 'mapped' && placed.kind !== 'loss') return `${subject.javaId} maps to no Bedrock block`;
            const block = placed.bedrock.name;
            const world = dimensionPlayingParityRelease(createVoxelWorld().overworld);
            const at = { x: 0, y: 1, z: 0 };
            world.set(at, block);
            const stick = new Item({ name: 'minecraft:stick', count: 3 });
            restorePlacedContents(world, at, block, new Item({ name: subject.bedrock }).withContents([stick]));
            const held = world.getBlockData(at)?.items?.[0];
            return held?.identifier === 'minecraft:stick' && held.count === 3
                ? undefined
                : `the placed ${block} holds ${JSON.stringify(held)} in its first slot, not the item's three sticks`;
        }
    },
    {
        name: 'sign-item-places-its-text',
        aspects: () => ['minecraft:sign_text_front', 'minecraft:sign_text_back'],
        java: 'A sign item places a sign whose faces carry what its minecraft:sign_text_front and minecraft:sign_text_back components hold: the lines, the color and whether the text glows.',
        reference: 'Java BlockItem.updateCustomBlockEntityTag and the sign item data in data/minecraft/items',
        subjects: () => withComponent('minecraft:sign_text_front'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            // The Java sign item places the Java block of its own name.
            const placed = javaBlockStateToBedrock(subject.javaId, {});
            if (placed.kind !== 'mapped' && placed.kind !== 'loss') return `${subject.javaId} maps to no Bedrock block`;
            const block = placed.bedrock.name;
            const family = VANILLA_BLOCK_FAMILIES.find((candidate) => candidate.name === behaviorFor(block));
            if (family === undefined) return `no block family runs ${block}`;
            const harness = bindFamily(family, block);
            const at = { x: 0, y: 1, z: 0 };
            harness.dimension.set(at, block);
            harness.place(at);
            const sign = signStateOf(harness.dimension.getBlockData(at));
            const differences = (['front', 'back'] as const).flatMap((side) => {
                const java = subject.components[`minecraft:sign_text_${side}`];
                const lines = field(java, 'messages');
                const text = Array.isArray(lines)
                    ? lines
                          .map((line) => (typeof line === 'string' ? line : String(field(line, 'text') ?? '')))
                          .join('\n')
                    : '';
                const color = field(java, 'color');
                const glowing = field(java, 'has_glowing_text') === true;
                const face = sign[side];
                const wanted = {
                    text: text.replace(/\n+$/, ''),
                    color: typeof color === 'string' ? color : 'black',
                    glowing
                };
                const got = { text: face.text.replace(/\n+$/, ''), color: face.color, glowing: face.glowing };
                return JSON.stringify(got) === JSON.stringify(wanted)
                    ? []
                    : [`its ${side} is ${JSON.stringify(got)}, Java ${JSON.stringify(wanted)}`];
            });
            return differences.length === 0 ? undefined : differences.join('; ');
        }
    },
    {
        name: 'consume-time-and-animation',
        aspects: () => ['minecraft:consumable'],
        java: 'Eating or drinking a consumable takes the seconds its minecraft:consumable names, 1.6 when it names none, and shows its eat or drink animation; the client times the use by what the server tells it.',
        reference: 'Java Consumable.consumeSeconds and animation, read from data/minecraft/items',
        subjects: () => withComponent('minecraft:consumable'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const component = subject.components['minecraft:consumable'];
            const seconds = field(component, 'consume_seconds');
            const javaTicks = Math.round((typeof seconds === 'number' ? seconds : 1.6) * 20);
            const animation = field(component, 'animation');
            const javaAnimation = typeof animation === 'string' ? animation : 'eat';
            const type = (loadedItemTypes ??= loadItemTypes().types).get(subject.bedrock);
            if (type === undefined) return `the server has no item ${subject.bedrock}`;
            const projected = projectItemToBedrock(type);
            const ticks = projected['minecraft:use_duration'];
            const shown = projected['minecraft:use_animation']?.value;
            if (ticks !== javaTicks) return `it takes ${String(ticks)} ticks, Java ${javaTicks}`;
            return shown === javaAnimation
                ? undefined
                : `it shows the ${String(shown)} animation, Java ${javaAnimation}`;
        }
    },
    {
        name: 'consume-applies-effects',
        aspects: () => ['minecraft:consumable'],
        java: 'Finishing a consumable applies the status effects its `apply_effects` consume effects name, with their duration and amplifier.',
        reference: 'Java ApplyStatusEffectsConsumeEffect',
        subjects: () =>
            withComponent('minecraft:consumable').filter((item) =>
                JSON.stringify(field(item.components['minecraft:consumable'], 'on_consume_effects') ?? []).includes(
                    'apply_effects'
                )
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld({ randoms: [0] });
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onConsume', { itemStack: stack, source: player });
            const applied = current.performed('apply-effects').flatMap((action) => action.effects);
            const wanted = (
                field(subject.components['minecraft:consumable'], 'on_consume_effects') as unknown[]
            ).flatMap((entry) =>
                field(entry, 'type') === 'minecraft:apply_effects' && Array.isArray(field(entry, 'effects'))
                    ? (field(entry, 'effects') as unknown[])
                    : []
            );
            for (const effect of wanted) {
                const id = field(effect, 'id');
                const match = applied.find((candidate) => candidate.id === id);
                if (match === undefined) return `${String(id)} was never applied`;
                if (match.durationTicks !== (field(effect, 'duration') ?? 600))
                    return `${String(id)} lasts ${match.durationTicks}, Java says ${String(field(effect, 'duration') ?? 600)}`;
                if ((match.amplifier ?? 0) !== (field(effect, 'amplifier') ?? 0))
                    return `${String(id)} has amplifier ${match.amplifier}, Java says ${String(field(effect, 'amplifier') ?? 0)}`;
            }
            return undefined;
        }
    },
    {
        name: 'use-remainder-returns',
        aspects: () => ['minecraft:use_remainder'],
        java: 'Finishing the last of a stack leaves its `use_remainder` in the slot; finishing one of several hands the remainder over and keeps the rest; a creative player gets none.',
        reference: 'Java UseRemainder.convertIntoRemainder',
        subjects: () => withComponent('minecraft:use_remainder'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const remainder = field(subject.components['minecraft:use_remainder'], 'id');
            if (typeof remainder !== 'string') return 'Java names no remainder';
            const mapped = javaItemToBedrock(remainder);
            if (mapped.kind !== 'mapped') return `the remainder ${remainder} has no Bedrock item`;
            const expected = mapped.bedrock.identifier;
            const finish = (count: number, creative = false) => {
                current = createTestWorld({ state: { creative } });
                const stack = new ItemStack(registry().holder(subject.bedrock), count);
                return stack.type.hooks.dispatchFirst('onConsume', { itemStack: stack, source: player });
            };
            const last = finish(1);
            if (last?.stack?.identifier !== expected)
                return `finishing the last one leaves ${String(last?.stack?.identifier)}, Java ${expected}`;
            const several = finish(2);
            if (several?.stack?.identifier !== subject.bedrock || several.stack.count !== 1)
                return 'finishing one of two does not keep the other';
            if (current.performed('give-item')[0]?.item.identifier !== expected)
                return `finishing one of two hands over no ${expected}`;
            const creative = finish(1, true);
            return creative?.stack?.identifier === subject.bedrock ? undefined : 'a creative player gets the remainder';
        }
    },
    {
        name: 'use-cooldown',
        aspects: () => ['minecraft:use_cooldown'],
        java: 'Using an item with `minecraft:use_cooldown` starts a cooldown of that many seconds.',
        reference: 'Java UseCooldown.apply',
        subjects: () => withComponent('minecraft:use_cooldown'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld({ target: testSource('minecraft:zombie', 2) });
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onUse', { itemStack: stack, source: player, useDuration: 0 });
            stack.type.hooks.dispatchFirst('onUseOn', {
                itemStack: stack,
                source: player,
                useDuration: 0,
                block: testBlock('minecraft:stone'),
                blockFace: 'up',
                faceLocation: { x: 0.5, y: 1, z: 0.5 }
            });
            stack.type.hooks.dispatchFirst('onConsume', { itemStack: stack, source: player });
            const started = current.performed('start-cooldown')[0];
            const seconds = field(subject.components['minecraft:use_cooldown'], 'seconds');
            if (started === undefined) return 'using it started no cooldown';
            return started.ticks === Math.round(Number(seconds) * 20)
                ? undefined
                : `the cooldown is ${started.ticks} ticks, Java says ${String(seconds)} seconds`;
        }
    },
    {
        name: 'item-sounds-play-on-bedrock',
        guard: true,
        java: 'Every sound an item plays is one the client has: a Java sound event Bedrock defines a sound for.',
        reference: 'Java 26.3 SoundEvents against the bedrock-samples sound definitions',
        subjects: javaItems,
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const target = testSource('minecraft:sheep', 7);
            const played: string[] = [];
            const hook = (drive: (stack: ItemStack) => void): void => {
                current = createTestWorld({ target, state: { fallDistance: 6, inWaterOrRain: true } });
                try {
                    drive(stackOf(subject.bedrock));
                } catch {
                    // What a hook does with the bare test world is not what this guard checks.
                }
                played.push(...current.performed('play-sound').map((action) => action.sound));
            };
            const block = testBlock('minecraft:stone');
            const at = { block, blockFace: 'up' as const, faceLocation: { x: 0.5, y: 1, z: 0.5 } };
            hook((stack) => stack.type.hooks.dispatch('onUse', { itemStack: stack, source: player, useDuration: 0 }));
            hook((stack) =>
                stack.type.hooks.dispatch('onUseOn', { itemStack: stack, source: player, useDuration: 0, ...at })
            );
            hook((stack) =>
                stack.type.hooks.dispatch('onCompleteUse', { itemStack: stack, source: player, useDuration: 72_000 })
            );
            hook((stack) =>
                stack.type.hooks.dispatch('onHitEntity', {
                    itemStack: stack,
                    source: player,
                    hitEntity: target,
                    hadEffect: true
                })
            );
            const silent = [...new Set(played)].filter((sound) => javaSoundToBedrock(sound) === undefined);
            return silent.length === 0 ? undefined : `plays ${silent.join(', ')}, which Bedrock has no sound for`;
        }
    },
    {
        name: 'block-transformer-plays-block-sound',
        aspects: () => ['minecraft:block_transformer'],
        java: "A tool that strips, paths or tills a block plays its transformer's sound at the block it changed.",
        reference: 'Java 26.3 BlockTransformer.transform and the data/minecraft/block_transformer files',
        subjects: () => withComponent('minecraft:block_transformer'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const transformer = subject.components['minecraft:block_transformer'];
            if (typeof transformer !== 'string') return 'its Java block transformer is not a registry name';
            const file = join(
                unpackVanillaDatapack(),
                'data',
                'minecraft',
                'block_transformer',
                `${transformer.replace('minecraft:', '')}.json`
            );
            // Parsed JSON boundary: a vanilla block transformer file, a list of rules.
            const rules: unknown = JSON.parse(readFileSync(file, 'utf-8'));
            if (!Array.isArray(rules) || !rules.some((rule) => typeof field(rule, 'sound') === 'string')) {
                return `Java's ${transformer} transformer names no sound`;
            }
            const block = testBlock('minecraft:dirt');
            current = createTestWorld({
                transforms: { [`${transformer}|minecraft:dirt`]: { identifier: 'minecraft:farmland', states: {} } }
            });
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onUseOn', {
                itemStack: stack,
                source: player,
                useDuration: 0,
                block,
                blockFace: 'up',
                faceLocation: { x: 0.5, y: 1, z: 0.5 }
            });
            if (!current.did('place-block')) return 'using it changed no block';
            // Bedrock names none of Java's transform sounds: the client plays the changed block's
            // own use-on sound, which is what Bedrock Dedicated Server sends.
            const sound = current.performed('play-block-sound')[0];
            if (sound === undefined) return 'using it played no sound';
            if (sound.sound !== 'item-use-on') return `it plays the block's ${sound.sound} sound, not its use-on sound`;
            const { x, y, z } = sound.position;
            const at = block.position;
            return x === at.x && y === at.y && z === at.z ? undefined : `the sound plays at ${x},${y},${z}`;
        }
    },
    {
        name: 'block-item-places',
        aspects: () => ['places-block'],
        java: 'An item named for a block places that block when used on another block.',
        reference: 'Java BlockItem.place',
        subjects: () =>
            everyJavaItem().filter((item) => item.javaId in blocksTable.blocks && item.javaId !== 'minecraft:air'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            const mapping = javaBlockStateToBedrock(subject.javaId);
            if (mapping.kind !== 'mapped') return 'the block it names has no Bedrock block';
            const name = mapping.bedrock.name;
            if (BlockRuntimeIds.tryGetByName(name) === null) return `${name} has no runtime id`;
            return blockFromContent(name, serverContent())?.canBePlaced() === true
                ? undefined
                : `the server refuses to place ${name}`;
        }
    },
    {
        name: 'empty-map-makes-map',
        aspects: () => ['use'],
        java: 'Using an empty map spends one and makes a map of the area the player stands in.',
        reference: 'Java 26.3 EmptyMapItem.use and MapItem.create',
        subjects: () => javaItems().filter((item) => item.javaId === 'minecraft:map'),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld();
            const stack = new ItemStack(registry().holder(subject.bedrock), 2);
            const used = stack.type.hooks.dispatchFirst('onUse', { itemStack: stack, source: player, useDuration: 0 });
            const made = current.performed('map')[0];
            if (made === undefined) return 'using it made no map';
            if (made.operation !== 'create') return `using it asks for a map ${made.operation}, Java makes a new map`;
            if (used?.stack?.count !== 1) return `using it leaves ${String(used?.stack?.count)} of 2, Java spends one`;
            return undefined;
        }
    },
    {
        name: 'equips-on-use',
        aspects: () => ['minecraft:equippable'],
        java: 'Using a swappable wearable puts it in the slot its `minecraft:equippable` component names.',
        reference: 'Java Equippable.swapWithEquipmentSlot',
        subjects: () =>
            withComponent('minecraft:equippable').filter(
                (item) => field(item.components['minecraft:equippable'], 'swappable') !== false
            ),
        idOf: (subject) => subject.javaId,
        run: (subject) => {
            current = createTestWorld();
            const stack = stackOf(subject.bedrock);
            stack.type.hooks.dispatchFirst('onUse', { itemStack: stack, source: player, useDuration: 0 });
            const equipped = current.performed('equip')[0];
            const slot = field(subject.components['minecraft:equippable'], 'slot');
            if (equipped === undefined) return 'using it equipped nothing';
            if (equipped.slot !== slot) return `using it equips the ${equipped.slot} slot, Java names ${String(slot)}`;
            if (equipped.fromHand !== true) return 'using it leaves the item in the hand as well as the slot';
            return undefined;
        }
    }
];

describeFamily(
    FAMILIES.itemsBehavior,
    [
        REFERENCES.javaItemRegistry,
        REFERENCES.bedrockBehaviorPack,
        REFERENCES.javaWorldgenData,
        REFERENCES.javaServerJar
    ],
    () => {
        it('exercises each Java item behavior through the real item hooks', { timeout: 180_000 }, () => {
            const rows = measureScenarios(FAMILIES.itemsBehavior, import.meta.filename, scenarioGroup(scenarios));

            reportCoverage(
                FAMILIES.itemsBehavior,
                import.meta.filename,
                Object.keys(itemsTable.items).sort((left, right) => left.localeCompare(right, 'en')),
                rows,
                "No scenario compares this item's Java use, durability, combat or inventory behavior with the server.",
                itemAspects
            );
            expect(rows.length).toBeGreaterThan(0);
            expect(Object.keys(itemsTable.items)).toContain('minecraft:diamond_pickaxe');
            expect(javaItemToBedrock('minecraft:diamond_pickaxe').kind).toBe('mapped');
        });
    },
    { tags: ['real-data'] }
);
