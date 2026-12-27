/**
 * Every family, exercised through the real seam.
 *
 * The suite builds the vanilla registry once with the behaviors attached, and
 * each case dispatches through the item type's own `HookTable` rather than
 * calling a handler directly. That means the attachment rules, the dispatch
 * order and the first-non-undefined contract are under test too, which is
 * where this package's mistakes would live.
 */
import { BehaviorRegistry } from '@jsprismarine/content';
import type { ItemHooks, ItemRegistry, ItemStack, ItemUseResult } from '@jsprismarine/items';
import { ItemStack as Stack, loadItemTypes } from '@jsprismarine/items';
import { beforeEach, describe, expect, it } from 'vitest';

import { spawnEggBehavior } from './behaviors/placement';
import { deferredItemFactory } from './items';
import { registerVanillaItemBehaviors } from './registry';
import type { TestWorld, TestWorldOptions } from './testing';
import { createTestWorld, testBlock, testSource } from './testing';
import type { AmmoStack, BlockFace, BlockPosition, WorldActions } from './world';

/**
 * The world every bound behavior closes over, forwarding to whichever double
 * the running test installed.
 *
 * Behaviors bind once at load and the registry is expensive to build, so the
 * world has to be swappable rather than rebuilt per case.
 */
let current: TestWorld = createTestWorld();

const world: WorldActions = {
    blockAt: (position) => current.blockAt(position),
    hardnessOf: (block) => current.hardnessOf(block),
    stateOf: (source) => current.stateOf(source),
    // A double with no inventory fires without ammo, as a host that cannot read one does.
    takeAmmo: (source, accepted, keeps, heldOnly) =>
        current.takeAmmo === undefined
            ? { id: 'minecraft:arrow' }
            : current.takeAmmo(source, accepted, keeps, heldOnly),
    environment: () => current.environment(),
    targetOf: (source) => current.targetOf(source),
    boostMount: (source, item) => current.boostMount?.(source, item) ?? false,
    includes: (set, member) => current.includes(set, member),
    transform: (transformer, block, face) => current.transform(transformer, block, face),
    fertilize: (block) => current.fertilize(block),
    effectsOf: (potion) => current.effectsOf(potion),
    random: () => current.random(),
    locate: (destination, origin) => current.locate?.(destination, origin),
    instrumentSound: (instrument) => current.instrumentSound?.(instrument),
    supports: (action) => current.supports?.(action) ?? true,
    placeEndCrystal: (base) => current.placeEndCrystal?.(base) ?? false,
    tieLeashes: (source, fence) => current.tieLeashes?.(source, fence) ?? false,
    hangPainting: (position, face) => current.hangPainting?.(position, face) ?? false,
    // Read through, so a double that leaves one out leaves it out of the world too.
    get viewHit() {
        return current.viewHit;
    },
    get eyesInEntity() {
        return current.eyesInEntity;
    },
    get entityFits() {
        return current.entityFits;
    },
    get equipOnTarget() {
        return current.equipOnTarget;
    },
    perform: (action) => current.perform(action)
};

const behaviors = new BehaviorRegistry<ItemHooks>();
const items = deferredItemFactory();
registerVanillaItemBehaviors(behaviors, { world, items });

const loaded = loadItemTypes({ behaviors, strict: true });
const registry: ItemRegistry = loaded.registry;
items.bind(registry);

const source = testSource();
const stackOf = (identifier: string, count = 1): ItemStack => new Stack(registry.holder(identifier), count);

const use = (stack: ItemStack, useDuration = 0): ItemUseResult | undefined =>
    stack.type.hooks.dispatchFirst('onUse', { itemStack: stack, source, useDuration });

const useOn = (
    stack: ItemStack,
    block = testBlock('minecraft:stone'),
    blockFace: BlockFace = 'up',
    faceLocation: BlockPosition = { x: 0.5, y: 1, z: 0.5 }
): ItemUseResult | undefined =>
    stack.type.hooks.dispatchFirst('onUseOn', {
        itemStack: stack,
        source,
        useDuration: 0,
        block,
        blockFace,
        faceLocation
    });

const completeUse = (stack: ItemStack, useDuration: number): ItemUseResult | undefined =>
    stack.type.hooks.dispatchFirst('onCompleteUse', { itemStack: stack, source, useDuration });

const consume = (stack: ItemStack): ItemUseResult | undefined =>
    stack.type.hooks.dispatchFirst('onConsume', { itemStack: stack, source });

const hitEntity = (stack: ItemStack, hitEntityTarget = testSource('minecraft:zombie', 2), hadEffect = true): void => {
    stack.type.hooks.dispatch('onHitEntity', { itemStack: stack, source, hitEntity: hitEntityTarget, hadEffect });
};

const mineBlock = (stack: ItemStack, block = testBlock('minecraft:stone')): void => {
    stack.type.hooks.dispatch('onMineBlock', { itemStack: stack, source, block });
};

const withWorld = (options: TestWorldOptions = {}): TestWorld => {
    current = createTestWorld(options);
    return current;
};

beforeEach(() => {
    current = createTestWorld();
});

describe('the load', () => {
    it('resolves the whole vanilla table with every behavior attached', () => {
        expect(loaded.diagnostics).toEqual([]);
        expect(loaded.types.size).toBeGreaterThan(1600);
    });

    it('attaches the mining tool to a pickaxe and not to an apple', () => {
        expect(stackOf('minecraft:diamond_pickaxe').type.hooks.contributors('onMineBlock')).toContain(
            'vanilla:mining_tool'
        );
        expect(stackOf('minecraft:apple').type.hooks.has('onMineBlock')).toBe(false);
    });
});

describe('food and consumables', () => {
    it('eats an apple for its nutrition and leaves nothing behind', () => {
        const recording = withWorld({ state: { foodLevel: 10 } });
        const apple = stackOf('minecraft:apple', 3);
        expect(use(apple)).toEqual({});

        const result = consume(apple);
        expect(recording.performed('feed')).toEqual([{ kind: 'feed', target: source, nutrition: 4, saturation: 2.4 }]);
        expect(result?.stack?.count).toBe(2);
    });

    it('refuses to eat on a full hunger bar, and lets a golden apple through', () => {
        withWorld({ state: { foodLevel: 20 } });
        expect(use(stackOf('minecraft:apple'))).toBeUndefined();
        expect(use(stackOf('minecraft:golden_apple'))).toEqual({});

        withWorld({ state: { foodLevel: 12 } });
        expect(use(stackOf('minecraft:apple'))).toEqual({});
    });

    it('applies the golden apple effects the component declares', () => {
        const recording = withWorld();
        consume(stackOf('minecraft:golden_apple'));
        expect(recording.performed('apply-effects')[0]?.effects).toEqual([
            { id: 'minecraft:regeneration', durationTicks: 100, amplifier: 1, showIcon: true },
            { id: 'minecraft:absorption', durationTicks: 2400, amplifier: 0, showIcon: true }
        ]);
    });

    it('rolls the probability on raw chicken', () => {
        const unlucky = withWorld({ randoms: [0.9] });
        consume(stackOf('minecraft:chicken'));
        expect(unlucky.did('apply-effects')).toBe(false);

        const lucky = withWorld({ randoms: [0.1] });
        consume(stackOf('minecraft:chicken'));
        expect(lucky.performed('apply-effects')[0]?.effects[0]?.id).toBe('minecraft:hunger');
    });

    it('teleports on a chorus fruit and starts its cooldown', () => {
        const recording = withWorld();
        const result = consume(stackOf('minecraft:chorus_fruit'));
        expect(recording.performed('teleport-randomly')).toEqual([
            { kind: 'teleport-randomly', target: source, radius: 8 }
        ]);
        expect(result?.cooldownTicks).toBe(20);
        expect(recording.performed('start-cooldown')[0]?.group).toBe('minecraft:chorus_fruit');
    });

    it('clears every effect with milk and hands back the bucket', () => {
        const recording = withWorld();
        const result = consume(stackOf('minecraft:milk_bucket'));
        expect(recording.performed('remove-effects')).toEqual([{ kind: 'remove-effects', target: source }]);
        expect(result?.stack?.identifier).toBe('minecraft:bucket');
    });

    it('removes one named effect with a honey bottle', () => {
        const recording = withWorld();
        consume(stackOf('minecraft:honey_bottle'));
        expect(recording.performed('remove-effects')[0]?.effects).toEqual({
            kind: 'entries',
            entries: ['minecraft:poison']
        });
    });

    it('hands the bottle over when the stack had more than one', () => {
        const recording = withWorld();
        const result = consume(stackOf('minecraft:honey_bottle', 2));
        expect(result?.stack?.count).toBe(1);
        expect(recording.performed('give-item')[0]?.item.identifier).toBe('minecraft:glass_bottle');
    });

    it('drinks a potion for the effects the registry names, scaled and all', () => {
        const recording = withWorld({
            potions: {
                'minecraft:strength': [{ id: 'minecraft:strength', durationTicks: 3600, amplifier: 0, showIcon: true }]
            }
        });
        const potion = stackOf('minecraft:potion');
        potion.set('minecraft:potion_contents', { potion: 'minecraft:strength' });

        const result = consume(potion);
        expect(recording.performed('apply-effects')[0]?.effects).toEqual([
            { id: 'minecraft:strength', durationTicks: 3600, amplifier: 0, showIcon: true }
        ]);
        expect(result?.stack?.identifier).toBe('minecraft:glass_bottle');
    });

    it('eats a suspicious stew for the effects the stack stored', () => {
        const recording = withWorld();
        const stew = stackOf('minecraft:suspicious_stew');
        stew.set('minecraft:suspicious_stew_effects', [{ id: 'minecraft:night_vision', duration: 100 }]);

        consume(stew);
        expect(recording.performed('apply-effects')[0]?.effects).toEqual([
            { id: 'minecraft:night_vision', durationTicks: 100, amplifier: 0, showIcon: true }
        ]);
    });

    it('drinks an ominous bottle for Bad Omen at its amplifier', () => {
        const recording = withWorld();
        const bottle = stackOf('minecraft:ominous_bottle');
        bottle.set('minecraft:ominous_bottle_amplifier', 3);

        consume(bottle);
        expect(recording.performed('apply-effects')[0]?.effects).toEqual([
            { id: 'minecraft:bad_omen', durationTicks: 120_000, amplifier: 3, showIcon: true }
        ]);
    });
});

describe('tools', () => {
    it('spends the tool damage per block and reports when it breaks', () => {
        const recording = withWorld();
        mineBlock(stackOf('minecraft:diamond_pickaxe'));
        expect(recording.performed('consume-durability')).toEqual([
            { kind: 'consume-durability', source, amount: 1, broke: false }
        ]);

        const sword = stackOf('minecraft:diamond_sword');
        mineBlock(sword);
        expect(recording.performed('consume-durability')[1]?.amount).toBe(2);
    });

    it('spends nothing on an instantly broken block', () => {
        const recording = withWorld({ hardness: { 'minecraft:short_grass': 0 } });
        mineBlock(stackOf('minecraft:diamond_pickaxe'), testBlock('minecraft:short_grass'));
        expect(recording.did('consume-durability')).toBe(false);
    });

    it('spends nothing in creative', () => {
        const recording = withWorld({ state: { creative: true } });
        mineBlock(stackOf('minecraft:diamond_pickaxe'));
        expect(recording.did('consume-durability')).toBe(false);
    });

    it('strips a log with an axe and spends a point of durability', () => {
        const recording = withWorld({
            transforms: {
                'minecraft:axe|minecraft:oak_log': { identifier: 'minecraft:stripped_oak_log', states: { axis: 'y' } }
            }
        });
        const axe = stackOf('minecraft:diamond_axe');
        const result = useOn(axe, testBlock('minecraft:oak_log'));

        expect(recording.performed('place-block')[0]?.placement.identifier).toBe('minecraft:stripped_oak_log');
        expect(recording.performed('play-block-sound')).toEqual([
            { kind: 'play-block-sound', sound: 'item-use-on', position: testBlock('minecraft:oak_log').position }
        ]);
        expect(recording.did('play-sound')).toBe(false);
        expect(result?.stack?.get('minecraft:damage')).toBe(1);
    });

    it('declines a block the transformer has no rule for', () => {
        withWorld();
        expect(useOn(stackOf('minecraft:diamond_hoe'), testBlock('minecraft:stone'))).toBeUndefined();
    });

    it('shears an entity and spends a point of durability', () => {
        const target = testSource('minecraft:sheep', 7);
        const recording = withWorld({ target });
        const result = use(stackOf('minecraft:shears'));
        expect(recording.performed('shear-entity')).toEqual([{ kind: 'shear-entity', target }]);
        expect(result?.stack?.get('minecraft:damage')).toBe(1);
    });
});

describe('weapons', () => {
    it('spends the weapon damage per attack', () => {
        const recording = withWorld();
        hitEntity(stackOf('minecraft:diamond_sword'));
        expect(recording.performed('consume-durability')).toEqual([
            { kind: 'consume-durability', source, amount: 1, broke: false }
        ]);
    });

    it('spends nothing on a hit that did not land', () => {
        const recording = withWorld();
        hitEntity(stackOf('minecraft:diamond_sword'), testSource('minecraft:zombie', 2), false);
        expect(recording.did('consume-durability')).toBe(false);
    });

    it('disables the shield on an axe hit for the five seconds the component says', () => {
        const target = testSource('minecraft:player', 9);
        const recording = withWorld();
        hitEntity(stackOf('minecraft:diamond_axe'), target);
        expect(recording.performed('disable-shield')).toEqual([{ kind: 'disable-shield', target, ticks: 100 }]);
    });

    it('sounds the mace smash only after a real fall', () => {
        const grounded = withWorld({ state: { fallDistance: 0 } });
        hitEntity(stackOf('minecraft:mace'));
        expect(grounded.did('play-sound')).toBe(false);

        const falling = withWorld({ state: { fallDistance: 6 } });
        hitEntity(stackOf('minecraft:mace'));
        expect(falling.performed('play-sound')[0]?.sound).toBe('minecraft:item.mace.smash_ground_heavy');
    });

    it('throws a trident after a long enough draw and keeps it on a short one', () => {
        const short = withWorld();
        expect(completeUse(stackOf('minecraft:trident'), 5)).toBeUndefined();
        expect(short.did('launch-projectile')).toBe(false);

        const thrown = withWorld();
        const result = completeUse(stackOf('minecraft:trident'), 20);
        expect(thrown.performed('launch-projectile')[0]?.identifier).toBe('minecraft:thrown_trident');
        expect(result?.stack?.count).toBe(0);
    });

    it('riptides instead of throwing, and only in water or rain', () => {
        const trident = stackOf('minecraft:trident');
        trident.set('minecraft:enchantments', { 'minecraft:riptide': 2 });

        const dry = withWorld({ state: { inWaterOrRain: false } });
        expect(completeUse(trident, 20)).toBeUndefined();
        expect(dry.did('launch-projectile')).toBe(false);

        const wet = withWorld({ state: { inWaterOrRain: true } });
        const result = completeUse(trident, 20);
        expect(wet.performed('play-sound')[0]?.sound).toBe('minecraft:item.trident.riptide_2');
        expect(wet.did('launch-projectile')).toBe(false);
        expect(result?.stack?.count).toBe(1);
    });

    it('raises a shield for the delay the component states', () => {
        const recording = withWorld();
        expect(use(stackOf('minecraft:shield'))).toEqual({});
        expect(recording.performed('blocking')).toEqual([{ kind: 'blocking', source, active: true, delayTicks: 5 }]);
    });

    it('sounds a spear when its charge starts', () => {
        const recording = withWorld();
        expect(use(stackOf('minecraft:copper_spear'))).toEqual({});
        expect(recording.did('play-sound')).toBe(true);
    });
});

describe('armor and equipment', () => {
    it('swaps a chestplate into the chest slot', () => {
        const recording = withWorld();
        expect(use(stackOf('minecraft:diamond_chestplate'))).toEqual({});
        expect(recording.performed('equip')[0]).toMatchObject({ target: source, slot: 'chest', fromHand: true });
    });

    it('puts a saddle on an entity that allows it, and takes one off the stack', () => {
        const target = testSource('minecraft:pig', 4);
        const recording = withWorld({ target, tags: { 'minecraft:can_equip_saddle': ['minecraft:pig'] } });
        const result = use(stackOf('minecraft:saddle', 2));
        expect(recording.performed('equip')[0]).toMatchObject({ target, slot: 'saddle' });
        expect(result?.stack?.count).toBe(1);
    });

    it('keeps a saddle that the entity turns down, as a wild horse does (#4156)', () => {
        const target = testSource('minecraft:horse', 6);
        const recording = withWorld({
            target,
            tags: { 'minecraft:can_equip_saddle': ['minecraft:horse'] },
            equipOnTarget: false
        });
        expect(use(stackOf('minecraft:saddle'))).toBeUndefined();
        expect(recording.did('equip')).toBe(false);
    });

    it('leaves an entity the equipment does not allow alone', () => {
        const target = testSource('minecraft:cow', 5);
        withWorld({ target, tags: { 'minecraft:can_equip_saddle': ['minecraft:pig'] } });
        expect(use(stackOf('minecraft:saddle'))).toBeUndefined();
    });

    it('does not swap a shield in, because its component says it is not swappable', () => {
        const recording = withWorld();
        use(stackOf('minecraft:shield'));
        expect(recording.did('equip')).toBe(false);
    });
});

describe('launchers and throwables', () => {
    it('shoots an arrow with the power the draw earned', () => {
        const recording = withWorld();
        const result = completeUse(stackOf('minecraft:bow'), 20);
        const shot = recording.performed('launch-projectile')[0];
        expect(shot?.identifier).toBe('minecraft:arrow');
        expect(shot?.power).toBe(3);
        expect(shot?.data).toMatchObject({ critical: true });
        expect(result?.stack?.get('minecraft:damage')).toBe(1);
    });

    it('shoots nothing without ammo, takes an arrow, and keeps a plain arrow for Infinity', () => {
        const recording = withWorld();
        const quiver: string[] = [];
        let left = 0;
        Object.assign(recording, {
            takeAmmo: (_source: unknown, accepted: readonly string[], keeps: (identifier: string) => boolean) => {
                if (left === 0) return undefined;
                const ammo = quiver[0] ?? 'minecraft:arrow';
                if (!accepted.includes(ammo)) return undefined;
                if (!keeps(ammo)) left--;
                return { id: ammo };
            }
        });
        expect(completeUse(stackOf('minecraft:bow'), 20)).toBeUndefined();
        expect(recording.did('launch-projectile')).toBe(false);

        left = 2;
        completeUse(stackOf('minecraft:bow'), 20);
        expect(left).toBe(1);

        const infinity = stackOf('minecraft:bow');
        infinity.set('minecraft:enchantments', { 'minecraft:infinity': 1 });
        completeUse(infinity, 20);
        expect(left).toBe(1);
        quiver.push('minecraft:spectral_arrow');
        completeUse(infinity, 20);
        expect(left).toBe(0);
    });

    it('charges a crossbow only with ammo, and loads a rocket held in a hand', () => {
        const recording = withWorld();
        let found: AmmoStack | undefined;
        const asked: (readonly string[] | undefined)[] = [];
        Object.assign(recording, {
            takeAmmo: (
                _source: unknown,
                _accepted: readonly string[],
                _keeps: unknown,
                heldOnly?: readonly string[]
            ) => {
                asked.push(heldOnly);
                return found;
            }
        });
        expect(completeUse(stackOf('minecraft:crossbow'), 30)).toBeUndefined();

        found = { id: 'minecraft:firework_rocket' };
        const charged = completeUse(stackOf('minecraft:crossbow'), 30);
        expect(charged?.stack?.get('minecraft:charged_projectiles')).toEqual([
            { id: 'minecraft:firework_rocket', count: 1 }
        ]);
        expect(asked.at(-1)).toEqual(['minecraft:firework_rocket']);
    });

    it("loads a rocket with its explosions and fires it straight at Java's 1.6", () => {
        const explosions = { flight_duration: 2, explosions: [{ shape: 'star', colors: [0x3b511a] }] };
        const loading = withWorld({
            ammo: [{ id: 'minecraft:firework_rocket', components: { 'minecraft:fireworks': explosions } }]
        });
        const charged = completeUse(stackOf('minecraft:crossbow'), 30)?.stack;
        expect(charged?.get('minecraft:charged_projectiles')).toEqual([
            { id: 'minecraft:firework_rocket', components: { 'minecraft:fireworks': explosions }, count: 1 }
        ]);
        if (charged === undefined) throw new Error('the crossbow did not charge');

        use(charged);
        const [shot] = loading.performed('launch-projectile');
        expect(shot?.identifier).toBe('minecraft:firework_rocket');
        expect(shot?.power).toBe(1.6);
        expect(shot?.data?.['minecraft:fireworks']).toEqual(explosions);
    });

    it("fires a plain rocket with its type's own flight", () => {
        const loading = withWorld({ ammo: ['minecraft:firework_rocket'] });
        const charged = completeUse(stackOf('minecraft:crossbow'), 30)?.stack;
        if (charged === undefined) throw new Error('the crossbow did not charge');

        use(charged);
        expect(loading.performed('launch-projectile')[0]?.data?.['minecraft:fireworks']).toEqual({
            flight_duration: 1
        });
    });

    it('starts drawing a bow or charging a crossbow only with ammo, or for a creative player', () => {
        withWorld({ ammo: [] });
        expect(use(stackOf('minecraft:bow'))).toBeUndefined();
        expect(use(stackOf('minecraft:crossbow'))).toBeUndefined();

        withWorld({ ammo: ['minecraft:firework_rocket'] });
        expect(use(stackOf('minecraft:bow'))).toBeUndefined();
        expect(use(stackOf('minecraft:crossbow'))).toEqual({});

        const quiver = withWorld({ ammo: ['minecraft:arrow'] });
        expect(use(stackOf('minecraft:bow'))).toEqual({});
        // Starting the draw finds the arrow without spending it.
        expect(quiver.takeAmmo?.(source, ['minecraft:arrow'], () => false)).toEqual({ id: 'minecraft:arrow' });

        withWorld({ ammo: [], state: { creative: true } });
        expect(use(stackOf('minecraft:bow'))).toEqual({});
    });

    it('refuses a draw too short to matter', () => {
        const recording = withWorld();
        expect(completeUse(stackOf('minecraft:bow'), 1)).toBeUndefined();
        expect(recording.did('launch-projectile')).toBe(false);
    });

    it('charges a crossbow and then fires what it holds', () => {
        const charging = withWorld();
        const charged = completeUse(stackOf('minecraft:crossbow'), 25)?.stack;
        expect(charged?.get('minecraft:charged_projectiles')).toEqual([{ id: 'minecraft:arrow', count: 1 }]);
        expect(charging.performed('play-sound')[0]?.sound).toBe('minecraft:item.crossbow.loading_end');

        const firing = withWorld();
        const fired = use(charged!);
        expect(firing.performed('launch-projectile')).toHaveLength(1);
        expect(fired?.stack?.get('minecraft:charged_projectiles')).toEqual([]);
    });

    it('takes Quick Charge off the crossbow draw', () => {
        withWorld();
        const quick = stackOf('minecraft:crossbow');
        quick.set('minecraft:enchantments', { 'minecraft:quick_charge': 3 });
        expect(completeUse(quick, 10)).toBeDefined();
        expect(completeUse(stackOf('minecraft:crossbow'), 10)).toBeUndefined();
    });

    it('fires three bolts with Multishot', () => {
        const recording = withWorld();
        const multishot = stackOf('minecraft:crossbow');
        multishot.set('minecraft:enchantments', { 'minecraft:multishot': 1 });
        multishot.set('minecraft:charged_projectiles', [{ id: 'minecraft:arrow', count: 1 }]);
        use(multishot);
        expect(recording.performed('launch-projectile')).toHaveLength(3);
    });

    it('throws a snowball and takes one off the stack', () => {
        const recording = withWorld();
        const result = use(stackOf('minecraft:snowball', 16));
        expect(recording.performed('launch-projectile')[0]?.identifier).toBe('minecraft:snowball');
        expect(result?.stack?.count).toBe(15);
    });

    it("throws an ice ball at Java's snowball speed and takes one off the stack", () => {
        const recording = withWorld();
        const result = use(stackOf('minecraft:ice_ball', 16));
        const thrown = recording.performed('launch-projectile')[0];
        expect(thrown?.identifier).toBe('minecraft:ice_ball');
        expect(thrown?.power).toBe(1.5);
        expect(result?.stack?.count).toBe(15);
    });

    it('carries the potion contents onto a thrown splash potion', () => {
        const recording = withWorld();
        const splash = stackOf('minecraft:splash_potion');
        splash.set('minecraft:potion_contents', { potion: 'minecraft:harming' });
        use(splash);
        expect(recording.performed('launch-projectile')[0]?.data).toEqual({
            'minecraft:potion_contents': { potion: 'minecraft:harming' }
        });
    });

    it('waits out the ender pearl cooldown', () => {
        const ready = withWorld();
        expect(use(stackOf('minecraft:ender_pearl'))?.cooldownTicks).toBe(20);
        expect(ready.performed('start-cooldown')[0]?.group).toBe('minecraft:ender_pearl');

        withWorld({ state: { cooldownGroups: ['minecraft:ender_pearl'] } });
        expect(use(stackOf('minecraft:ender_pearl'))).toBeUndefined();
    });

    it('sets a firework rocket off from a block just off the face it was used on', () => {
        const standing = withWorld();
        const result = useOn(
            stackOf('minecraft:firework_rocket', 2),
            testBlock('minecraft:stone', { x: 4, y: 64, z: 9 })
        );
        const [launch] = standing.performed('launch-firework');
        expect(launch?.attached).toBe(false);
        expect(launch?.source).toEqual(source);
        expect(launch?.position).toEqual({ x: 4.5, y: 65.15, z: 9.5 });
        expect(launch?.fireworks).toEqual({ flight_duration: 1 });
        expect(result?.stack?.count).toBe(1);
    });

    it('boosts a glider with a rocket used in the air, and does nothing for anyone else', () => {
        const gliding = withWorld({ state: { gliding: true } });
        const result = use(stackOf('minecraft:firework_rocket', 2));
        expect(gliding.performed('launch-firework')[0]?.attached).toBe(true);
        expect(result?.stack?.count).toBe(1);

        const walking = withWorld();
        expect(use(stackOf('minecraft:firework_rocket', 2))).toBeUndefined();
        expect(walking.performed('launch-firework')).toEqual([]);
    });

    it('sets no rocket off from a block while gliding', () => {
        const gliding = withWorld({ state: { gliding: true } });
        expect(useOn(stackOf('minecraft:firework_rocket'))).toBeUndefined();
        expect(gliding.performed('launch-firework')).toEqual([]);
    });

    it('keeps the rocket a creative player sets off', () => {
        withWorld({ state: { creative: true } });
        expect(useOn(stackOf('minecraft:firework_rocket', 2))?.stack?.count).toBe(2);
    });

    it("boosts a steered mount for Java's durability, and does nothing without one", () => {
        const riding = withWorld({ boosts: true });
        const carrot = use(stackOf('minecraft:carrot_on_a_stick'));
        expect(carrot?.stack?.get('minecraft:damage')).toBe(7);
        expect(riding.performed('consume-durability')[0]?.amount).toBe(7);
        expect(use(stackOf('minecraft:warped_fungus_on_a_stick'))?.stack?.get('minecraft:damage')).toBe(1);

        const walking = withWorld({ boosts: false });
        expect(use(stackOf('minecraft:carrot_on_a_stick'))).toBeUndefined();
        expect(walking.performed('consume-durability')).toEqual([]);
    });

    it('turns a steering item a boost wears out into a fishing rod', () => {
        withWorld({ boosts: true });
        const worn = stackOf('minecraft:carrot_on_a_stick').set('minecraft:damage', 24);
        expect(use(worn)?.stack?.identifier).toBe('minecraft:fishing_rod');
    });

    it('casts and then reels in a fishing rod', () => {
        const casting = withWorld();
        const cast = use(stackOf('minecraft:fishing_rod'));
        expect(casting.performed('fishing')).toEqual([{ kind: 'fishing', source, cast: true }]);
        expect(cast?.stack?.get('minecraft:damage')).toBe(0);

        const reeling = withWorld({ state: { cooldownGroups: ['minecraft:fishing_rod'] } });
        const reeled = use(stackOf('minecraft:fishing_rod'));
        expect(reeling.performed('fishing')[0]?.cast).toBe(false);
        expect(reeled?.stack?.get('minecraft:damage')).toBe(1);
    });
});

describe('buckets', () => {
    it('picks a water source up and becomes a water bucket', () => {
        const recording = withWorld();
        const result = useOn(stackOf('minecraft:bucket'), testBlock('minecraft:water'));
        expect(recording.did('break-block')).toBe(true);
        expect(result?.stack?.identifier).toBe('minecraft:water_bucket');
    });

    it('leaves a flow alone, which has no source to give', () => {
        const recording = withWorld();
        const flow = testBlock('minecraft:flowing_water', undefined, { liquid_depth: 3 });
        expect(useOn(stackOf('minecraft:bucket'), flow)).toBeUndefined();
        expect(recording.did('break-block')).toBe(false);
    });

    it('declines a block that holds no fluid', () => {
        withWorld();
        expect(useOn(stackOf('minecraft:bucket'), testBlock('minecraft:stone'))).toBeUndefined();
    });

    it('empties a lava bucket against the face and hands back the bucket', () => {
        const recording = withWorld();
        const result = useOn(stackOf('minecraft:lava_bucket'), testBlock('minecraft:stone'), 'up');
        expect(recording.performed('place-block')[0]).toMatchObject({
            position: { x: 0, y: 65, z: 0 },
            placement: { identifier: 'minecraft:lava' }
        });
        expect(result?.stack?.identifier).toBe('minecraft:bucket');
    });

    it('keeps the filled bucket in creative', () => {
        withWorld({ state: { creative: true } });
        expect(useOn(stackOf('minecraft:water_bucket'), testBlock('minecraft:stone'))?.stack?.identifier).toBe(
            'minecraft:water_bucket'
        );
    });

    it('pours powder snow out of its own bucket', () => {
        const recording = withWorld();
        useOn(stackOf('minecraft:powder_snow_bucket'), testBlock('minecraft:stone'));
        expect(recording.performed('place-block')[0]?.placement.identifier).toBe('minecraft:powder_snow');
    });

    it('releases a bucketed fish with its stored data', () => {
        const recording = withWorld();
        const bucket = stackOf('minecraft:tropical_fish_bucket');
        bucket.set('minecraft:bucket_entity_data', { Variant: 65536 });

        const result = useOn(bucket, testBlock('minecraft:stone'));
        expect(recording.performed('place-block')[0]?.placement.identifier).toBe('minecraft:water');
        expect(recording.performed('spawn-entity')[0]).toMatchObject({
            identifier: 'minecraft:tropical_fish',
            data: { Variant: 65536 }
        });
        expect(result?.stack?.identifier).toBe('minecraft:bucket');
    });

    it('pours water away where it evaporates, but still pours lava and releases a fish', () => {
        const nether = { environment: { waterEvaporates: true } };
        const water = withWorld(nether);
        const emptied = useOn(stackOf('minecraft:water_bucket'), testBlock('minecraft:netherrack'));
        expect(water.did('place-block')).toBe(false);
        expect(water.performed('play-sound')[0]?.sound).toBe('minecraft:block.fire.extinguish');
        expect(emptied?.stack?.identifier).toBe('minecraft:bucket');

        const fish = withWorld(nether);
        useOn(stackOf('minecraft:cod_bucket'), testBlock('minecraft:netherrack'));
        expect(fish.did('place-block')).toBe(false);
        expect(fish.performed('spawn-entity')[0]?.identifier).toBe('minecraft:cod');

        const lava = withWorld(nether);
        useOn(stackOf('minecraft:lava_bucket'), testBlock('minecraft:netherrack'));
        expect(lava.performed('place-block')[0]?.placement.identifier).toBe('minecraft:lava');
    });

    it('fills a glass bottle from water', () => {
        withWorld();
        expect(useOn(stackOf('minecraft:glass_bottle'), testBlock('minecraft:water'))?.stack?.identifier).toBe(
            'minecraft:potion'
        );
    });
});

describe('fire, fertilizing and the other engine interactions', () => {
    it('lights a block with flint and steel and spends a point of durability', () => {
        const recording = withWorld();
        const result = useOn(stackOf('minecraft:flint_and_steel'), testBlock('minecraft:netherrack'));
        expect(recording.performed('ignite')).toEqual([
            { kind: 'ignite', position: { x: 0, y: 64, z: 0 }, face: 'up' }
        ]);
        expect(result?.stack?.get('minecraft:damage')).toBe(1);
    });

    it('lights a block with a fire charge and spends the charge', () => {
        withWorld();
        expect(useOn(stackOf('minecraft:fire_charge', 4), testBlock('minecraft:netherrack'))?.stack?.count).toBe(3);
    });

    it('fertilizes with bone meal', () => {
        const recording = withWorld();
        const result = useOn(stackOf('minecraft:bone_meal', 8), testBlock('minecraft:wheat'));
        expect(recording.fertilized.map((block) => block.identifier)).toEqual(['minecraft:wheat']);
        expect(result?.stack?.count).toBe(7);
    });

    it("keeps the bone meal when the block is no target, as Java's BoneMealItem does", () => {
        withWorld({ fertilize: () => false });
        expect(useOn(stackOf('minecraft:bone_meal', 8), testBlock('minecraft:stone'))).toBeUndefined();
    });

    it('names an entity with a name tag that has a name', () => {
        const target = testSource('minecraft:cow', 3);
        const recording = withWorld({ target });

        const blank = stackOf('minecraft:name_tag');
        expect(use(blank)).toBeUndefined();

        const named = stackOf('minecraft:name_tag');
        named.set('minecraft:custom_name', 'Bessie');
        use(named);
        expect(recording.performed('name-entity')).toEqual([{ kind: 'name-entity', target, name: 'Bessie' }]);
    });

    it('leashes an entity and knots a lead on a fence', () => {
        const target = testSource('minecraft:cow', 3);
        const leashing = withWorld({ target });
        use(stackOf('minecraft:lead'));
        expect(leashing.performed('attach-lead')).toEqual([{ kind: 'attach-lead', source, target }]);

        // On a fence it ties the mobs the player leads, and with none to tie it does nothing.
        const fences = { 'minecraft:fences': ['minecraft:oak_fence'] };
        const tied: BlockPosition[] = [];
        withWorld({ tags: fences, tieLeashes: (_source, fence) => tied.push(fence) > 0 });
        expect(useOn(stackOf('minecraft:lead'), testBlock('minecraft:oak_fence'))).toEqual({});
        expect(tied).toEqual([{ x: 0, y: 64, z: 0 }]);

        withWorld({ tags: fences, tieLeashes: () => false });
        expect(useOn(stackOf('minecraft:lead'), testBlock('minecraft:oak_fence'))).toBeUndefined();
    });

    it('dyes an entity the color the component names', () => {
        const target = testSource('minecraft:sheep', 6);
        const recording = withWorld({ target });
        const result = use(stackOf('minecraft:red_dye', 3));
        expect(recording.performed('dye-entity')).toEqual([{ kind: 'dye-entity', target, color: 'red' }]);
        expect(result?.stack?.count).toBe(2);
    });

    it('waxes copper when the transformer has a rule', () => {
        const recording = withWorld({
            transforms: {
                'minecraft:honeycomb|minecraft:copper_block': {
                    identifier: 'minecraft:waxed_copper_block',
                    states: {}
                }
            }
        });
        useOn(stackOf('minecraft:honeycomb'), testBlock('minecraft:copper_block'));
        expect(recording.performed('place-block')[0]?.placement.identifier).toBe('minecraft:waxed_copper_block');
    });

    it('brushes a block and spends durability only when the stroke finishes', () => {
        const recording = withWorld();
        const brush = stackOf('minecraft:brush');
        expect(useOn(brush, testBlock('minecraft:suspicious_sand'))).toEqual({});
        expect(recording.performed('brush')).toHaveLength(1);
        expect(recording.did('consume-durability')).toBe(false);

        expect(completeUse(brush, 10)?.stack?.get('minecraft:damage')).toBe(1);
    });
});

describe('navigation', () => {
    it('binds a compass to a lodestone', () => {
        withWorld();
        const bound = useOn(stackOf('minecraft:compass'), testBlock('minecraft:lodestone'))?.stack;
        expect(bound?.get('minecraft:lodestone_tracker')).toMatchObject({ tracked: true });
        expect(useOn(stackOf('minecraft:compass'), testBlock('minecraft:stone'))).toBeUndefined();
    });

    it('sounds the spyglass but leaves the zoom to the client', () => {
        const recording = withWorld();
        expect(use(stackOf('minecraft:spyglass'))).toEqual({});
        expect(recording.performed('play-sound')[0]?.sound).toBe('minecraft:item.spyglass.use');
    });

    it('throws an eye of ender toward the stronghold the world locates', () => {
        const throwing = withWorld({ structures: { '#minecraft:eye_of_ender_located': { x: 400, y: 0, z: -96 } } });
        const result = use(stackOf('minecraft:ender_eye', 2));
        expect(throwing.performed('signal')[0]).toMatchObject({
            source,
            target: { x: 400, y: 0, z: -96 },
            item: { identifier: 'minecraft:ender_eye', count: 1 }
        });
        expect(result?.stack?.count).toBe(1);
    });

    it('keeps the eye when no stronghold is in range, and spends none in creative', () => {
        // Java's `EnderEyeItem.use` answers CONSUME when `findNearestMapStructure` finds
        // nothing: the click is taken, nothing flies, nothing is spent.
        const nowhere = withWorld();
        expect(use(stackOf('minecraft:ender_eye', 2))).toEqual({});
        expect(nowhere.did('signal')).toBe(false);

        withWorld({
            state: { creative: true },
            structures: { '#minecraft:eye_of_ender_located': { x: 40, y: 0, z: 0 } }
        });
        expect(use(stackOf('minecraft:ender_eye', 2))?.stack?.count).toBe(2);
    });

    it('leaves a frame to the block family', () => {
        // The portal block family's `onPlayerInteract` takes the click on a frame before any
        // item hook runs, so the item declines a frame rather than filling it a second way.
        const filling = withWorld();
        const frame = testBlock('minecraft:end_portal_frame', { x: 1, y: 64, z: 1 }, { end_portal_eye_bit: false });
        expect(useOn(stackOf('minecraft:ender_eye', 2), frame)).toBeUndefined();
        expect(filling.performed('place-block')).toHaveLength(0);
    });

    it('creates a map from an empty one and leaves a filled one alone', () => {
        const recording = withWorld();
        const result = use(stackOf('minecraft:empty_map', 2));
        expect(recording.performed('map')[0]?.operation).toBe('create');
        expect(result?.stack?.count).toBe(1);

        withWorld();
        expect(use(stackOf('minecraft:filled_map'))).toBeUndefined();
    });
});

describe('placement', () => {
    it('spawns what a spawn egg names, against the face', () => {
        const recording = withWorld();
        const result = useOn(stackOf('minecraft:zombie_spawn_egg', 5));
        expect(recording.performed('spawn-entity')[0]).toMatchObject({
            identifier: 'minecraft:zombie',
            position: { x: 0.5, y: 65, z: 0.5 }
        });
        expect(result?.stack?.count).toBe(4);
    });

    it("spawns a spawn egg's mob inside the water source it was used at, as Java's SpawnEggItem.use does", () => {
        const recording = withWorld();
        useOn(
            stackOf('minecraft:cod_spawn_egg'),
            testBlock('minecraft:water', { x: 0, y: 64, z: 0 }, { liquid_depth: 0 })
        );
        expect(recording.performed('spawn-entity')[0]).toMatchObject({
            identifier: 'minecraft:cod',
            position: { x: 0.5, y: 64, z: 0.5 }
        });

        // A flow is no source, and the ray goes on past it, so the click lands against its face.
        const flowing = withWorld();
        useOn(
            stackOf('minecraft:cod_spawn_egg'),
            testBlock('minecraft:water', { x: 0, y: 64, z: 0 }, { liquid_depth: 3 })
        );
        expect(flowing.performed('spawn-entity')[0]?.position).toEqual({ x: 0.5, y: 65, z: 0.5 });
    });

    it('leaves a boat that names its entity, as from 26.4, to the entity placement behavior', () => {
        const context = {
            world,
            items,
            components: { 'minecraft:entity_data': { id: 'minecraft:oak_chest_boat' } }
        };
        expect(spawnEggBehavior.create({ ...context, identifier: 'minecraft:oak_chest_boat' })).toEqual({});
        expect(Object.keys(spawnEggBehavior.create({ ...context, identifier: 'minecraft:pig_spawn_egg' }))).toEqual([
            'onUse',
            'onUseOn'
        ]);
    });

    it('spawns a boat with the wood it is made of as a variant', () => {
        const recording = withWorld();
        useOn(stackOf('minecraft:oak_chest_boat'));
        expect(recording.performed('spawn-entity')[0]).toMatchObject({
            identifier: 'minecraft:chest_boat',
            data: { variant: 'oak' }
        });
    });

    it('puts a minecart only on a rail, as the entity its item names, raised on a slope', () => {
        const recording = withWorld({ tags: { 'minecraft:rails': ['minecraft:rail', 'minecraft:golden_rail'] } });
        expect(useOn(stackOf('minecraft:hopper_minecart'))).toBeUndefined();

        useOn(stackOf('minecraft:hopper_minecart'), testBlock('minecraft:rail', { x: 2, y: 64, z: 3 }));
        useOn(
            stackOf('minecraft:minecart'),
            testBlock('minecraft:golden_rail', { x: 0, y: 64, z: 0 }, { rail_direction: 2 })
        );
        expect(recording.performed('spawn-entity')).toMatchObject([
            { identifier: 'minecraft:hopper_minecart', position: { x: 2.5, y: 64.0625, z: 3.5 } },
            { identifier: 'minecraft:minecart', position: { x: 0.5, y: 64.5625, z: 0.5 } }
        ]);
    });

    it('lands a boat where the click hit, an armor stand centered, and a cushion only on top', () => {
        const recording = withWorld();
        useOn(stackOf('minecraft:oak_boat'), testBlock('minecraft:stone'), 'up', { x: 0.25, y: 1, z: 0.75 });
        useOn(stackOf('minecraft:armor_stand'), testBlock('minecraft:stone'), 'north', { x: 0.25, y: 0.5, z: 0 });
        expect(recording.performed('spawn-entity')).toMatchObject([
            { identifier: 'minecraft:boat', position: { x: 0.25, y: 65, z: 0.75 } },
            { identifier: 'minecraft:armor_stand', position: { x: 0.5, y: 64, z: -0.5 } }
        ]);
    });

    it("puts a boat on the water its user looks at, facing the user's way, as Java's BoatItem.use does", () => {
        const water = testBlock('minecraft:water', { x: 3, y: 62, z: -4 }, { liquid_depth: 0 });
        const surface = { x: 3.4, y: 62 + 8 / 9, z: -3.7 };
        const recording = withWorld({ viewHit: { block: water, face: 'up', location: surface }, state: { yaw: 135 } });
        const result = use(stackOf('minecraft:spruce_boat', 2));

        expect(recording.performed('spawn-entity')).toEqual([
            {
                kind: 'spawn-entity',
                identifier: 'minecraft:boat',
                position: surface,
                yaw: 135,
                data: { variant: 'spruce' }
            }
        ]);
        expect(result?.stack?.count).toBe(1);
    });

    it('runs a click on a block through the view, so the water in front of it takes the boat', () => {
        const water = testBlock('minecraft:water', { x: 0, y: 63, z: 0 }, { liquid_depth: 0 });
        const surface = { x: 0.5, y: 63 + 8 / 9, z: 0.5 };
        const recording = withWorld({ viewHit: { block: water, face: 'up', location: surface } });
        useOn(stackOf('minecraft:bamboo_chest_raft'), testBlock('minecraft:sand', { x: 0, y: 60, z: 0 }));

        expect(recording.performed('spawn-entity')[0]).toMatchObject({
            identifier: 'minecraft:chest_boat',
            position: surface,
            data: { variant: 'bamboo' }
        });
    });

    it('places no boat when the view meets nothing, the eyes are in an entity, or the boat would not fit, and takes a click for the view', () => {
        const hit = { block: testBlock('minecraft:stone'), face: 'up' as const, location: { x: 0.5, y: 65, z: 0.5 } };

        const nothing = withWorld({ viewHit: null });
        expect(use(stackOf('minecraft:oak_boat'))).toBeUndefined();
        expect(nothing.did('spawn-entity')).toBe(false);
        // A click names a point of its own, which stands in for a view that meets nothing.
        useOn(stackOf('minecraft:oak_boat'), testBlock('minecraft:water'), 'up', { x: 0.5, y: 1, z: 0.25 });
        expect(nothing.performed('spawn-entity')[0]?.position).toEqual({ x: 0.5, y: 65, z: 0.25 });

        const inside = withWorld({ viewHit: hit, eyesInEntity: true });
        expect(use(stackOf('minecraft:oak_boat'))).toBeUndefined();
        expect(inside.did('spawn-entity')).toBe(false);

        const checked: string[] = [];
        const blocked = withWorld({
            viewHit: hit,
            entityFits: (identifier) => {
                checked.push(identifier);
                return false;
            }
        });
        expect(use(stackOf('minecraft:oak_chest_boat'))).toBeUndefined();
        expect(blocked.did('spawn-entity')).toBe(false);
        expect(checked).toEqual(['minecraft:chest_boat']);
    });

    it('keeps the boat in creative and names the boat and the cart after the stack', () => {
        const hit = { block: testBlock('minecraft:stone'), face: 'up' as const, location: { x: 0.5, y: 65, z: 0.5 } };
        const recording = withWorld({
            viewHit: hit,
            state: { creative: true },
            tags: { 'minecraft:rails': ['minecraft:rail'] }
        });
        const boat = stackOf('minecraft:oak_boat');
        boat.set('minecraft:custom_name', 'Dinghy');
        expect(use(boat)?.stack?.count).toBe(1);

        const cart = stackOf('minecraft:tnt_minecart');
        cart.set('minecraft:custom_name', 'Boom');
        useOn(cart, testBlock('minecraft:rail'));

        expect(recording.performed('spawn-entity').map(({ identifier, name }) => [identifier, name])).toEqual([
            ['minecraft:boat', 'Dinghy'],
            ['minecraft:tnt_minecart', 'Boom']
        ]);
    });

    it('places every boat and raft item as a boat or chest boat carrying the wood its name gives', () => {
        const boats = registry.keys().filter((identifier) => /_(?:chest_)?(?:boat|raft)$/.test(identifier));
        expect(boats.length).toBeGreaterThan(0);
        for (const identifier of boats) {
            const recording = withWorld({
                viewHit: { block: testBlock('minecraft:stone'), face: 'up', location: { x: 0.5, y: 65, z: 0.5 } }
            });
            use(stackOf(identifier));
            const spawned = recording.performed('spawn-entity')[0];
            const chest = identifier.includes('_chest_');
            const wood = typeof spawned?.data?.['variant'] === 'string' ? spawned.data['variant'] : '';
            expect(spawned?.identifier, identifier).toBe(chest ? 'minecraft:chest_boat' : 'minecraft:boat');
            expect(identifier.startsWith(`minecraft:${wood}_`), identifier).toBe(true);
        }
    });

    it('lets the host validate end crystal placement before consuming the stack', () => {
        const bases: BlockPosition[] = [];
        withWorld({
            placeEndCrystal: (base) => {
                bases.push(base);
                return true;
            }
        });
        const result = useOn(
            stackOf('minecraft:end_crystal', 3),
            testBlock('minecraft:obsidian', { x: 4, y: 63, z: -2 })
        );

        expect(bases).toEqual([{ x: 4, y: 63, z: -2 }]);
        expect(result?.stack?.count).toBe(2);

        withWorld({ placeEndCrystal: () => false });
        expect(useOn(stackOf('minecraft:end_crystal'))).toBeUndefined();
    });

    it('hangs a painting only on a wall face, and keeps the stack when no picture fits', () => {
        const hung: (readonly [BlockPosition, BlockFace])[] = [];
        withWorld({
            hangPainting: (position, face) => {
                hung.push([position, face]);
                return true;
            }
        });
        const block = testBlock('minecraft:stone', { x: 4, y: 64, z: -2 });
        expect(useOn(stackOf('minecraft:painting', 3), block, 'north')?.stack?.count).toBe(2);
        expect(useOn(stackOf('minecraft:painting', 3), block, 'up')).toBeUndefined();
        expect(useOn(stackOf('minecraft:painting', 3), block, 'down')).toBeUndefined();
        expect(hung).toEqual([[{ x: 4, y: 64, z: -3 }, 'north']]);

        withWorld({ hangPainting: () => false });
        expect(useOn(stackOf('minecraft:painting'), block, 'north')).toBeUndefined();
    });

    it('places a standing banner on a top face and a wall banner on a side', () => {
        const standing = withWorld();
        useOn(stackOf('minecraft:banner'), testBlock('minecraft:stone'), 'up');
        expect(standing.performed('place-block')[0]?.placement.identifier).toBe('minecraft:standing_banner');

        const wall = withWorld();
        useOn(stackOf('minecraft:banner'), testBlock('minecraft:stone'), 'north');
        expect(wall.performed('place-block')[0]?.placement.identifier).toBe('minecraft:wall_banner');
    });
});

describe('books, horns and bundles', () => {
    it('opens the editor for a book and quill', () => {
        const recording = withWorld();
        expect(use(stackOf('minecraft:writable_book'))).toEqual({});
        expect(recording.performed('open-screen')[0]?.screen).toBe('minecraft:book_edit');
    });

    it('opens a written book for reading', () => {
        const recording = withWorld();
        use(stackOf('minecraft:written_book'));
        expect(recording.performed('open-screen')[0]?.screen).toBe('minecraft:book_read');
    });

    it('plays a goat horn and then waits out its cooldown', () => {
        const ready = withWorld({ instruments: { 'minecraft:ponder_goat_horn': 'minecraft:item.goat_horn.sound.0' } });
        expect(use(stackOf('minecraft:goat_horn'))?.cooldownTicks).toBe(140);
        expect(ready.performed('play-sound')[0]?.sound).toBe('minecraft:item.goat_horn.sound.0');

        withWorld({ state: { cooldownGroups: ['minecraft:goat_horn'] } });
        expect(use(stackOf('minecraft:goat_horn'))).toBeUndefined();
    });

    it('opens a bundle as a container', () => {
        const recording = withWorld();
        use(stackOf('minecraft:bundle'));
        expect(recording.performed('open-screen')[0]?.screen).toBe('minecraft:bundle');
    });

    it('empties one item from a held bundle each tick', () => {
        withWorld();
        const bundle = stackOf('minecraft:bundle', 1);
        bundle.set('minecraft:bundle_contents', [{ id: 'minecraft:dirt', count: 5 }]);
        const result = use(bundle, 1);
        expect(result?.stack).toBe(bundle);
        expect(bundle.get('minecraft:bundle_contents')).toEqual([{ id: 'minecraft:dirt', count: 4 }]);
    });

    it('takes the last count of a held bundle stack', () => {
        withWorld();
        const bundle = stackOf('minecraft:bundle', 1);
        bundle.set('minecraft:bundle_contents', [{ id: 'minecraft:dirt', count: 1 }]);
        use(bundle, 1);
        expect(bundle.get('minecraft:bundle_contents')).toEqual([]);
    });

    it('keeps a creative players bundle full while held', () => {
        withWorld({ state: { creative: true } });
        const bundle = stackOf('minecraft:bundle', 1);
        bundle.set('minecraft:bundle_contents', [{ id: 'minecraft:dirt', count: 5 }]);
        use(bundle, 1);
        expect(bundle.get('minecraft:bundle_contents')).toEqual([{ id: 'minecraft:dirt', count: 5 }]);
    });
});

describe('an action the host lacks', () => {
    // The rule every consuming behavior follows: ask `supports` before spending the item on
    // an action, and when the host says no, take the click and leave the stack as it was.
    // Nothing is performed, so the host is never asked to do what it said it cannot.

    it('keeps the empty map when the host has no map system', () => {
        const recording = withWorld({ unsupported: ['map'] });
        expect(use(stackOf('minecraft:empty_map', 2))).toEqual({});
        expect(recording.actions).toEqual([]);
    });

    it('grants the recipes a knowledge book carries and spends it', () => {
        const recording = withWorld();
        const book = stackOf('minecraft:written_book', 2);
        book.set('minecraft:recipes', ['minecraft:cake']);
        const result = use(book);
        expect(recording.performed('open-screen')[0]?.screen).toBe('minecraft:recipe_unlock');
        expect(result?.stack?.count).toBe(1);
    });

    it('keeps the knowledge book when the host opens no screen', () => {
        const recording = withWorld({ unsupported: ['open-screen'] });
        const book = stackOf('minecraft:written_book', 2);
        book.set('minecraft:recipes', ['minecraft:cake']);
        expect(use(book)).toEqual({});
        expect(recording.actions).toEqual([]);
    });

    it('keeps the snowball when the host launches no projectiles', () => {
        const recording = withWorld({ unsupported: ['launch-projectile'] });
        expect(use(stackOf('minecraft:snowball', 16))).toEqual({});
        expect(recording.actions).toEqual([]);
    });

    it('keeps a crossbow loaded when the host launches no projectiles', () => {
        withWorld();
        const charged = completeUse(stackOf('minecraft:crossbow'), 25)?.stack;

        const firing = withWorld({ unsupported: ['launch-projectile'] });
        expect(use(charged!)).toEqual({});
        expect(firing.actions).toEqual([]);
    });

    it('spends nothing on shears when the host cannot shear', () => {
        const recording = withWorld({ target: testSource('minecraft:sheep', 7), unsupported: ['shear-entity'] });
        expect(use(stackOf('minecraft:shears'))).toEqual({});
        expect(recording.actions).toEqual([]);
    });

    it('casts no line when the host has no fishing', () => {
        const recording = withWorld({ unsupported: ['fishing'] });
        expect(use(stackOf('minecraft:fishing_rod'))).toEqual({});
        expect(recording.actions).toEqual([]);
    });

    it('spends the item when the host does not say what it supports', () => {
        // A `WorldActions` without `supports` is taken to perform everything, which is what
        // every host before the query did.
        const recording = withWorld();
        expect(use(stackOf('minecraft:empty_map', 2))?.stack?.count).toBe(1);
        expect(recording.performed('map')).toHaveLength(1);
    });
});

describe('items with no behavior', () => {
    it('leaves a plain material and a block item with no hooks at all', () => {
        for (const identifier of ['minecraft:iron_ingot', 'minecraft:stone', 'minecraft:oak_planks']) {
            const type = registry.get(identifier)!;
            for (const hook of ['onUse', 'onUseOn', 'onConsume', 'onHitEntity', 'onMineBlock'] as const) {
                expect(type.hooks.has(hook), `${identifier} ${hook}`).toBe(false);
            }
        }
    });
});
