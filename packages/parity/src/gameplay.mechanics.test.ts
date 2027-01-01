import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { JAVA_GAME_RULES } from '@jsprismarine/commands/gamerules';
import type { Difficulty, Weather } from '@jsprismarine/engine-systems';
import { pointsForNextLevel } from '@jsprismarine/prismarine/entity/Experience';
import { effectHealthChange } from '@jsprismarine/prismarine/entity/StatusEffectTick';
import { PlayerComponents } from '@jsprismarine/prismarine/entity/playerComponents';
import { hungerOutcome } from '@jsprismarine/prismarine/entity/playerHunger';
import type { SurvivalPlayer } from '@jsprismarine/prismarine/entity/survivalPlayer';
import { advancementSlotWatcher } from '@jsprismarine/prismarine/advancement/triggers';
import { loadAdvancements } from '@jsprismarine/prismarine/advancement/progress';
import {
    forgetRecipeBook,
    isLearnableRecipe,
    loadRecipeBook,
    recipeBookOf
} from '@jsprismarine/prismarine/crafting/recipeBook';
import HumanInventory from '@jsprismarine/prismarine/inventory/HumanInventory';
import { Item } from '@jsprismarine/prismarine/item/Item';
import { loomResult, pickLoomPattern, refreshLoom, takeLoomResult } from '@jsprismarine/prismarine/crafting/loom';
import {
    biomeWeatherOf,
    precipitationAt,
    PRECIPITATION_ODDS,
    tickPrecipitation
} from '@jsprismarine/prismarine/world/precipitation';
import type { BiomeWeather, PrecipitationWorld } from '@jsprismarine/prismarine/world/precipitation';
import type { ContentBlock, ContentPosition } from '@jsprismarine/prismarine/content/world/adapter';
import type { LoomWindow } from '@jsprismarine/prismarine/crafting/loom';
import { canGlide, canStartGliding } from '@jsprismarine/prismarine/entity/gliding';
import { DamageCause } from '@jsprismarine/prismarine/entity/DamageCause';
import type PlayerSession from '@jsprismarine/prismarine/player/PlayerSession';
import type { Server } from '@jsprismarine/prismarine';
import { enteredStorePlayer, sessionOnPrototype } from '@jsprismarine/prismarine/testing/storePlayer.test.helper';
import { stub } from '@jsprismarine/prismarine/testing/stub.test.helper';
import type { Position } from '@jsprismarine/prismarine/world/Position';
import type { World } from '@jsprismarine/prismarine/world/World';
import { buildNetworkContentPayloads } from '@jsprismarine/prismarine/editions/bedrock/contentPayloads';
import { GameRules } from '@jsprismarine/prismarine/world/GameRuleManager';
import { lootLevelOf } from '@jsprismarine/prismarine/world/lootLevel';
import { blankSavedMap, MAP_SIZE } from '@jsprismarine/prismarine/world/savedMap';
import type { SavedMap } from '@jsprismarine/prismarine/world/savedMap';
import { cartographyResultOf, takeCartographyResult } from '@jsprismarine/prismarine/inventory/workstationTakes';
import { STATION_BY_TYPE, recipeIngredients, recipeResult } from '@jsprismarine/recipes';
import type { Ingredient, Recipe, RecipeInput, RecipeItemStack } from '@jsprismarine/recipes';
import { Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { isDarkOutside } from '@jsprismarine/prismarine/entity/data/bedSleep';
import { bedRuleAllows, bedRuleOf } from '@jsprismarine/prismarine/world/bedRule';
import { PLAYER_REST_PREVENTERS, morningAfter, sleepersNeeded } from '@jsprismarine/prismarine/world/sleeping';
import { VANILLA_DIMENSION_TYPES } from '@jsprismarine/prismarine/world/vanillaDimensionTypes';
import { beaconPowers, validBeaconEffects } from '@jsprismarine/prismarine/world/beacon';
import { WindowTypes } from '@jsprismarine/minecraft';
import { WORKSTATION_LAYOUTS } from '@jsprismarine/prismarine/inventory/workstationWindow';
import { expect, it } from 'vitest';

import { playingParityRelease } from './javaRelease.ts';
import type { BehaviorScenario } from './behaviorScenarios.ts';
import { measureScenarios, reportCoverage, scenarioGroup } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { javaClassChain, javaEntityClassName } from './entityScenarios/javaEntityCode.ts';
import { field, mappedEntity } from './entityScenarios/subjects.ts';
import { javaEntityClasses } from './javaEntityClasses.ts';
import { gameplayAspects, gameplayId, javaDatapackEntries, javaGameplayUniverse } from './javaGameplay.ts';
import { experienceOrbScenarios } from './experienceOrbScenarios.ts';
import { thunderScenarios } from './thunderScenarios.ts';
import { itemEntityScenarios } from './itemEntityScenarios.ts';
import { furnaceExperienceScenarios } from './furnaceExperienceScenarios.ts';
import { furnaceShiftClickScenarios } from './furnaceShiftClickScenarios.ts';
import { brewingScenarios } from './brewingScenarios.ts';
import { advancementGrantingScenario } from './advancementGrantingScenarios.ts';
import { scoreboardCriterionScenario } from './scoreboardCriteriaScenarios.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';
import { unpackVanillaDatapack } from './javaDatapack.ts';
import { isRecord } from './isRecord.ts';
import { loadJavaDamageTypeTag, loadJavaEnchantment, loadJavaEntityAttributes } from './goldens.ts';
import { heldMapOverGrass } from './mapFixture.ts';
import { buildRealStack, realStack, serverContent } from './serverStack.ts';
import { TestEntityWorld } from '@jsprismarine/prismarine/entity/data/testing';
import { noEffects } from '@jsprismarine/entities';
import { attributeContributionOf } from '@jsprismarine/prismarine/enchantment/attributes';
import { meleeEnchantmentBonus, meleePostAttackEffects } from '@jsprismarine/prismarine/enchantment/melee';
import { enchantmentImmunity, enchantmentProtection } from '@jsprismarine/prismarine/enchantment/mitigation';
import { bindFamily, VANILLA_BLOCK_FAMILIES } from '@jsprismarine/block-behaviors';
import { applyUnbreaking, miningSpeed } from '@jsprismarine/item-behaviors';
import {
    BlockRandomPositions,
    DEFAULT_RANDOM_TICK_SPEED,
    RAIN_DELAY,
    RAIN_DURATION,
    THUNDER_DELAY,
    THUNDER_DURATION
} from '@jsprismarine/engine-systems';
import { rollBlockDrops } from '@jsprismarine/prismarine/block/blockLoot';
import { isUnwrittenItemAction } from '@jsprismarine/prismarine/item/actorPort';
import { lootDamageSource, rollMobDrops } from '@jsprismarine/prismarine/entity/mobLoot';
import { behaviorFor } from '@jsprismarine/blocks';
import { canCriticalAttack } from '@jsprismarine/prismarine/entity/criticalHit';
import { armorReduced, INVULNERABILITY_TICKS } from '@jsprismarine/prismarine/entity/Damage';
import { damageSourceOfType } from '@jsprismarine/prismarine/entity/damageTypes';
import { FALL_GRACE, VOID_DAMAGE, VOID_DEPTH, VOID_INTERVAL } from '@jsprismarine/prismarine/entity/Environment';
import { jumpBoostFallAllowance, land, trackFall } from '@jsprismarine/prismarine/entity/playerFall';
import { luckOf } from '@jsprismarine/prismarine/entity/luck';
import type { ServerContent } from '@jsprismarine/prismarine/content/ServerContent';
import { anvilPreview } from '@jsprismarine/prismarine/enchantment/anvil';
import { EnchantmentRegistry, costAt, enchantmentsOf, parseEnchantment } from '@jsprismarine/enchantments';
import { viewablePlayerState } from '@jsprismarine/prismarine/entity/predicateView';
import type { ViewableEntity } from '@jsprismarine/prismarine/entity/predicateView';
import { grindstoneExperience, grindstoneResult } from '@jsprismarine/enchantments/grindstone';
import { enchantingRows } from '@jsprismarine/prismarine/enchantment/enchantingTable';
import { breathe } from '@jsprismarine/prismarine/entity/playerBreath';
import { effectAttackDamage } from '@jsprismarine/prismarine/entity/effectAttackDamage';
import { javaOperations, numericConstants, pinnedJavaClass } from './javaClassFile.ts';

/** One Java mechanic named by a Java registry entry. */
interface Mechanic {
    readonly id: string;
    /** Bedrock's lowercase name for a game rule, when it has one. */
    readonly bedrockName?: string;
}

const REGISTERED_RULES: ReadonlySet<string> = new Set(Object.values(GameRules).map((name) => name.toLowerCase()));

/** Java's profession ids, which name the Bedrock villager's component group for each profession. */
const JAVA_PROFESSIONS = [
    'armorer',
    'butcher',
    'cartographer',
    'cleric',
    'farmer',
    'fisherman',
    'fletcher',
    'leatherworker',
    'librarian',
    'mason',
    'shepherd',
    'toolsmith',
    'weaponsmith'
] as const;

const gameRuleScenario: BehaviorScenario<Mechanic> = {
    name: 'game-rule',
    java: "Every game rule in Java's registry is a rule the server runs, where Bedrock has one.",
    reference: 'Java 26.3 minecraft:game_rule registry and packages/commands/src/gamerules.ts',
    subjects: () =>
        JAVA_GAME_RULES.map((rule) => ({
            id: rule.name,
            ...(rule.bedrockName === undefined ? {} : { bedrockName: rule.bedrockName })
        })),
    idOf: (rule) => rule.id,
    covers: (rule) => gameplayId('game_rule', rule.id),
    aspects: () => ['registered'],
    classify: (rule) =>
        rule.bedrockName === undefined
            ? {
                  kind: 'intentional',
                  reason: 'Bedrock has no counterpart for this Java rule, so the client has no setting to show for it.'
              }
            : undefined,
    run: (rule) =>
        rule.bedrockName === undefined
            ? 'Bedrock has no counterpart rule'
            : REGISTERED_RULES.has(rule.bedrockName.toLowerCase())
              ? undefined
              : `Bedrock's ${rule.bedrockName} rule is not one the server registers`
};

const professionScenario: BehaviorScenario<Mechanic> = {
    name: 'villager-profession-trades',
    java: 'Every Java villager profession that trades has a trade table on the server.',
    reference: 'Java 26.3 minecraft:villager_profession registry; Bedrock trading/*_trades.json',
    subjects: () => JAVA_PROFESSIONS.map((id) => ({ id: `minecraft:${id}` })),
    idOf: (profession) => profession.id,
    covers: () => undefined,
    run: (profession) => {
        // The Bedrock villager names a group for each profession, and that group's trade table
        // names the file, which is not always the profession's name: the mason's is stone_mason.
        const content = serverContent();
        const villager = mappedEntity('minecraft:villager');
        const group = content.entities.registry
            .get(villager?.bedrock ?? '')
            ?.entity.componentGroups.get(profession.id.replace('minecraft:', ''));
        const table = field(group?.get('minecraft:economy_trade_table'), 'table');
        if (typeof table !== 'string') return `the villager has no trade table for the ${profession.id} profession`;
        return content.tradeTables.has(table)
            ? undefined
            : `the server loads no ${table} for the ${profession.id} profession`;
    }
};

/** Where the stand-in world's structure search finds every structure, far from {@link MAP_ORIGIN}. */
const FOUND_STRUCTURE = { x: 1200, y: 63, z: -880 };
const MAP_ORIGIN = { x: 8, y: 64, z: 8 };

/** The vanilla entries of one registry whose JSON runs `exploration_map`. */
const explorationMapEntries = (registry: 'loot_table' | 'villager_trade'): readonly string[] => {
    const root = join(unpackVanillaDatapack(), 'data', 'minecraft', registry);
    return javaDatapackEntries(registry).filter((id) =>
        readFileSync(join(root, `${id.slice('minecraft:'.length)}.json`), 'utf-8').includes('minecraft:exploration_map')
    );
};

/**
 * Why a stack is not the map Java's `ExplorationMapFunction` makes: a `map_id`, and a target
 * decoration where the search found the structure.
 */
const explorerMapDifference = (stack: { readonly components: ReadonlyMap<string, unknown> } | undefined) => {
    if (stack === undefined) return 'the map was discarded';
    if (!stack.components.has('minecraft:map_id')) return 'the map has no map_id';
    const decorations = stack.components.get('minecraft:map_decorations');
    const target = typeof decorations === 'object' && decorations !== null ? Object.values(decorations)[0] : undefined;
    return typeof target === 'object' && target !== null && 'x' in target && target.x === FOUND_STRUCTURE.x
        ? undefined
        : 'the map points at no structure the world found';
};

const explorationMapScenario: BehaviorScenario<{ readonly id: string }> = {
    name: 'exploration-map',
    java: "A loot table's or a trade's explorer map gets a map id and points at the nearest structure its destination names.",
    reference: 'Java 26.3 ExplorationMapFunction and ServerLevel.findNearestMapStructure',
    subjects: () => [
        ...explorationMapEntries('loot_table').map((id) => ({ id: `loot_table/${id}` })),
        ...explorationMapEntries('villager_trade').map((id) => ({ id: `villager_trade/${id}` }))
    ],
    idOf: (entry) => entry.id,
    covers: () => undefined,
    run: (entry) => {
        const content = serverContent();
        let lastMapId = -1;
        // The server's own level view over a world whose search always succeeds, so a row fails
        // only when the roll never asks the world or drops what it answered.
        const level = lootLevelOf({
            getTicks: () => 0,
            getDimension: () => ({ name: 'minecraft:overworld' }),
            locateStructure: () => FOUND_STRUCTURE,
            createMap: () => ++lastMapId
        });
        const [registry, id = ''] = entry.id.split('/minecraft:');

        if (registry === 'villager_trade') {
            const trade = content.definitions.villagerTrades.get(`minecraft:${id}`)?.data;
            const json = isRecord(trade) ? trade : {};
            const gives = json['gives'];
            const item =
                typeof gives === 'object' && gives !== null && 'id' in gives && typeof gives.id === 'string'
                    ? gives.id
                    : 'minecraft:map';
            const modifier = content.loot.itemModifier(json['given_item_modifier'], entry.id);
            const context = content.loot.context(undefined, {
                parameterSet: 'villager_trade',
                parameters: {
                    origin: MAP_ORIGIN,
                    this_entity: { type: 'minecraft:villager', position: MAP_ORIGIN },
                    additional_cost_component_allowed: true
                },
                level
            });
            return explorerMapDifference(modifier({ id: item, count: 1, components: new Map() }, context));
        }

        // A ruin or a camp rolls its map in one chest of several, so a row rolls until a map
        // comes out or a hundred chests have gone by.
        for (let attempt = 0; attempt < 100; attempt++) {
            const rolled = content.loot.roll(`minecraft:${id}`, {
                parameterSet: 'chest',
                parameters: { origin: MAP_ORIGIN },
                level
            });
            const map = rolled.find((stack) => stack.components.has('minecraft:map_decorations'));
            if (map !== undefined) return explorerMapDifference(map);
        }
        return 'no roll in a hundred produced a map';
    }
};

const fallDamageScenario: BehaviorScenario<GameplaySubject> = {
    name: 'player-fall-damage',
    java: "A player landing pays a half-heart for each block fallen past the player's safe fall distance, floored, and Jump Boost adds a block of safe fall a level.",
    reference:
        "Java LivingEntity.calculateFallDamage and calculateFallPower, the player's safe_fall_distance attribute, and MobEffects.JUMP_BOOST's modifier",
    subjects: () => [subject('mechanic', 'fall-damage')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const attributes = loadJavaEntityAttributes()['minecraft:player']?.attributes ?? {};
        const safe = attributes['minecraft:safe_fall_distance'] ?? 3;
        const multiplier = attributes['minecraft:fall_damage_multiplier'] ?? 1;
        if (FALL_GRACE !== safe) return `the server lets a player fall ${FALL_GRACE} blocks free, Java ${safe}`;
        for (const [blocks, jumpBoost] of [
            [3, undefined],
            [4, undefined],
            [11.5, undefined],
            [6, 1],
            [9, 0]
        ] as const) {
            const player = playerAt(20, 20, 5);
            trackFall(player, 200, 200 - blocks, { onGround: false, flying: false });
            const boost = jumpBoost === undefined ? undefined : { amplifier: jumpBoost };
            const free = FALL_GRACE + jumpBoostFallAllowance(boost);
            const paid = land(player, true, () => false, undefined, free) ?? 0;
            const javaFree = safe + (jumpBoost === undefined ? 0 : jumpBoost + 1);
            const java = Math.max(0, Math.floor((blocks + 1e-6 - javaFree) * multiplier));
            if (paid !== java)
                return `a ${blocks}-block fall${boost === undefined ? '' : ` with Jump Boost ${boost.amplifier + 1}`} costs ${paid}, Java ${java}`;
        }
        return undefined;
    }
};

const elytraFlightScenario: BehaviorScenario<GameplaySubject> = {
    name: 'elytra-glide',
    java: 'A player starts gliding only off the ground, out of water and lava, riding nothing, without Levitation and wearing a glider in the slot it equips to that one more use would not break, and stops once it lands, rides, levitates or loses its glider; water and lava stop only the start. Every 20th tick of a glide wears the glider a point, so a glide ends on the tick after its glider is worn to its last point.',
    reference:
        'Java Player.tryToStartFallFlying, LivingEntity.canGlide, LivingEntity.canGlideUsing, LivingEntity.updateFallFlying and ItemStack.hurtAndBreak',
    subjects: () => [subject('mechanic', 'elytra-flight')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        // What Java's checks read, so a release that adds a check fails here.
        const living = pinnedJavaClass('net/minecraft/world/entity/LivingEntity');
        const player = pinnedJavaClass('net/minecraft/world/entity/player/Player');
        const callsOf = (methods: typeof living, name: string): readonly string[] =>
            methods.find((method) => method.name === name)?.calls ?? [];
        const reads = [
            ...callsOf(player, 'tryToStartFallFlying'),
            ...callsOf(living, 'canGlide'),
            ...callsOf(living, 'canGlideUsing')
        ];
        const known = ['.isInLiquid', '.onGround', '.isPassenger', '.hasEffect', '.nextDamageWillBreak'];
        const missing = known.filter((call) => !reads.some((read) => read.endsWith(call)));
        if (missing.length > 0) return `Java's glide checks no longer call ${missing.join(', ')}`;

        const content = serverContent();
        const elytra = new Item({ name: 'minecraft:elytra', content });
        const worn = (stack: Item | null, slot: 'chest' | 'head' = 'chest') => ({
            onGround: false,
            riding: false,
            levitating: false,
            inLiquid: false,
            equipment: (at: string) => (at === slot ? stack : null)
        });
        if (!canStartGliding(worn(elytra))) return 'a player in the air with an elytra on cannot glide';
        const refused: readonly (readonly [string, Parameters<typeof canStartGliding>[0]])[] = [
            ['on the ground', { ...worn(elytra), onGround: true }],
            ['in water', { ...worn(elytra), inLiquid: true }],
            ['riding', { ...worn(elytra), riding: true }],
            ['under Levitation', { ...worn(elytra), levitating: true }],
            ['with the elytra on its head', worn(elytra, 'head')],
            ['with an elytra one use from breaking', worn(elytra.withDurability(1))],
            ['with nothing on', worn(null)]
        ];
        const glides = refused.filter(([, body]) => canStartGliding(body)).map(([how]) => how);
        if (glides.length > 0) return `a player glides ${glides.join(', ')}, where Java's falls`;
        if (canGlide({ ...worn(elytra), onGround: true })) return 'a gliding player keeps gliding once it lands';

        if (!callsOf(living, 'updateFallFlying').some((call) => call.endsWith('.hurtAndBreak')))
            return "Java's glide no longer wears its glider through ItemStack.hurtAndBreak";
        return elytraWearFailure(content);
    }
};

/**
 * Glides a store player on the server with an elytra of `durability` and reports where the wear
 * departs from Java's `LivingEntity.updateFallFlying`: a point on every 20th tick of the glide,
 * and the glide over on the tick after the elytra is down to its last point.
 */
const elytraWearFailure = (content: ReturnType<typeof serverContent>): string | undefined => {
    const stack = realStack();
    const { player, entity } = enteredStorePlayer(stack);
    try {
        stack.runtime.applyClientMovement(entity.id, {
            position: { x: 52_000.5, y: 200, z: 52_000.5 },
            yaw: 0,
            pitch: 0,
            onGround: false
        });
        const inventory = player.getInventory();
        const elytra = new Item({ name: 'minecraft:elytra', content });
        const durability = () => inventory.equipment('chest')?.getDurability();
        inventory.setEquipment('chest', elytra);
        if (!stack.runtime.setPlayerGliding(player, true))
            return 'a store player in the air with an elytra in its chest slot cannot glide';

        const full = elytra.getDurability();
        for (let tick = 1; tick < 20; tick++) stack.runtime.tick(tick);
        if (durability() !== full) return `the elytra wore before the 20th tick of the glide, to ${durability()}`;
        stack.runtime.tick(20);
        if (durability() !== full - 1)
            return `the elytra is at ${durability()} after 20 ticks of gliding, Java ${full - 1}`;

        inventory.setEquipment('chest', elytra.withDurability(2));
        for (let tick = 21; tick <= 40; tick++) stack.runtime.tick(tick);
        if (durability() !== 1) return `an elytra at 2 is at ${durability()} after 20 more ticks of gliding, Java 1`;
        if (!player.isGliding()) return 'the glide ended before the elytra reached its last point';
        stack.runtime.tick(41);
        return player.isGliding() ? 'the glide went on with the elytra at its last point' : undefined;
    } finally {
        if (entity.removed === undefined) stack.runtime.remove(entity.id, 'parity elytra wear scenario complete');
    }
};

const drowningScenario: BehaviorScenario<GameplaySubject> = {
    name: 'player-drowning',
    java: 'A player underwater loses a tick of air a tick from a full bar, takes 2 drowning damage when air reaches -20 and every 20 ticks after, regains its increaseAirSupply amount a tick out of water, and under Water Breathing refills underwater instead.',
    reference: 'Java LivingEntity.baseTick, decreaseAirSupply, increaseAirSupply and getMaxAirSupply',
    subjects: () => [subject('mechanic', 'drowning')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const increase = pinnedJavaClass('net/minecraft/world/entity/LivingEntity').find(
            (method) => method.name === 'increaseAirSupply'
        );
        const regain = increase === undefined ? undefined : numericConstants(increase)[0];
        if (regain === undefined) return "Java's air regain did not read";
        const player = playerAt(20, 20, 5);
        const full = player.components.maxAir();
        if (full !== 300) return `a player's lungs hold ${full} ticks, Java 300`;
        const blows: number[] = [];
        for (let tick = 1; tick <= 340 && blows.length < 2; tick++) {
            if (breathe(player, 'minecraft:water', true) !== undefined) blows.push(tick);
        }
        if (blows[0] !== 320 || blows[1] !== 340)
            return `drowning hurts on ticks ${blows.join(', ')}, Java 320 and 340`;
        player.components.set('vitals.air', 100);
        breathe(player, 'minecraft:air', true);
        if (player.components.get('vitals.air') !== 100 + regain)
            return `a tick out of water regains ${player.components.get('vitals.air') - 100}, Java ${regain}`;
        breathe(player, 'minecraft:water', true, { waterBreathing: true });
        return player.components.get('vitals.air') === 100 + 2 * regain
            ? undefined
            : 'Water Breathing does not keep the bar filling underwater';
    }
};

const burningScenario: BehaviorScenario<GameplaySubject> = {
    name: 'burning',
    java: 'A mob set alight for 8 seconds takes 1 fire damage a second until it goes out, 8 in all, and none under Fire Resistance.',
    reference: 'Java Entity.baseTick (remainingFireTicks % 20) and the is_fire damage type tag Fire Resistance blocks',
    subjects: () => [subject('mechanic', 'burning')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime, world } = realStack();
        const burnFor = (fireResistant: boolean) => {
            const pig = runtime.spawn('minecraft:pig', { x: 63_000.5, y: 64, z: 63_000.5 });
            if (pig === undefined) return undefined;
            try {
                if (fireResistant)
                    pig.body.statusEffects.set('minecraft:fire_resistance', {
                        id: 'minecraft:fire_resistance',
                        amplifier: 0,
                        durationTicks: 1000,
                        ambient: false,
                        showParticles: false,
                        showIcon: false
                    });
                const before = pig.instance.attributes.get('health')?.current ?? 0;
                // Eight seconds of fire, as a fire block leaves behind.
                pig.body.fireTicks = 160;
                for (let tick = 1; tick <= 200; tick++) {
                    world.advance();
                    runtime.tick(tick);
                }
                return before - (pig.instance.attributes.get('health')?.current ?? 0);
            } finally {
                if (pig.removed === undefined) runtime.remove(pig.id, 'parity burning scenario complete');
            }
        };
        const burned = burnFor(false);
        if (burned === undefined) return 'the server spawned no pig';
        if (burned !== 8) return `8 seconds of fire cost ${burned}, Java 8`;
        const resisted = burnFor(true);
        return resisted === 0 ? undefined : `Fire Resistance let the fire cost ${resisted}`;
    }
};

/** A status effect as the server stores one, at an amplifier. */
const effectOf = (id: string, amplifier: number) => ({
    id,
    amplifier,
    durationTicks: 600,
    ambient: false,
    showParticles: true,
    showIcon: true
});

const effectScenarios: readonly BehaviorScenario<GameplaySubject>[] = [
    {
        name: 'mining-effects',
        java: "Haste multiplies a player's mining speed by 1 + 0.2 a level, and Mining Fatigue by 0.3 to the power of its level.",
        reference: 'Java Player.getDestroySpeed and MobEffectUtil.getDigSpeedAmplification',
        subjects: () => ['minecraft:haste', 'minecraft:mining_fatigue'].map((id) => subject('mob_effect', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: (entry) => {
            const destroy = pinnedJavaClass('net/minecraft/world/entity/player/Player').find(
                (method) => method.name === 'getDestroySpeed'
            );
            const constants = destroy === undefined ? [] : numericConstants(destroy);
            const perLevel = constants.find((value) => Math.abs(value - 0.2) < 1e-6);
            const fatigue = constants.find((value) => value === 0.3);
            if (perLevel === undefined || fatigue === undefined) return "Java's mining effect constants did not read";
            for (const amplifier of [0, 1, 2, 4]) {
                const haste = entry.id.endsWith('haste');
                const server = miningSpeed(
                    haste
                        ? { toolSpeed: 8, digSpeedAmplifier: amplifier }
                        : { toolSpeed: 8, miningFatigueAmplifier: amplifier }
                );
                const java = Math.fround(
                    8 *
                        (haste
                            ? Math.fround(1 + Math.fround((amplifier + 1) * perLevel))
                            : Math.fround(fatigue ** (amplifier + 1)))
                );
                if (server !== java) return `level ${amplifier + 1} mines at ${server}, Java ${java}`;
            }
            return undefined;
        }
    },
    {
        name: 'effect-takes-hold',
        java: 'Absorption fills four extra hearts a level and takes them as it ends; Health Boost raises the maximum health four a level and lowers it, holding health under it, as it ends.',
        reference:
            'Java AbsorptionMobEffect.onEffectStarted and the max_absorption and max_health modifiers in MobEffects',
        subjects: () => ['minecraft:absorption', 'minecraft:health_boost'].map((id) => subject('mob_effect', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: (entry) => {
            const { runtime } = realStack();
            const player = runtime.spawn('minecraft:player', { x: 64_000.5, y: 64, z: 64_000.5 });
            if (player === undefined) return 'the server spawned no player';
            try {
                const effect = effectOf(entry.id.slice('mob_effect/'.length), 1);
                const health = () => player.instance.attributes.get('health');
                if (effect.id === 'minecraft:absorption') {
                    const hearts = () => runtime.playerSystems.componentsOf(player).get('attributes.absorption');
                    runtime.effectStarted(player, effect, undefined);
                    if (hearts() !== 8) return `Absorption II gives ${hearts()} extra health, Java 8`;
                    runtime.effectEnded(player, effect);
                    return hearts() === 0 ? undefined : `${hearts()} extra health outlast the effect`;
                }
                const max = health()?.max ?? 0;
                runtime.effectStarted(player, effect, undefined);
                if (health()?.max !== max + 8)
                    return `Health Boost II raises the maximum to ${health()?.max}, Java ${max + 8}`;
                player.instance.attributes.set('health', max + 8);
                runtime.effectEnded(player, effect);
                if (health()?.max !== max) return `the maximum stays ${health()?.max} after Health Boost ends`;
                return health()?.current === max
                    ? undefined
                    : `health is left at ${health()?.current}, over the maximum`;
            } finally {
                if (player.removed === undefined) runtime.remove(player.id, 'parity effect scenario complete');
            }
        }
    },
    {
        name: 'effect-jump-boost-fall',
        java: 'Jump Boost adds a block of safe fall distance a level.',
        reference: 'Java MobEffects.JUMP_BOOST, a safe_fall_distance add_value modifier of 1',
        subjects: () => [subject('mob_effect', 'minecraft:jump_boost')],
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: () => {
            for (const amplifier of [0, 1, 3])
                if (jumpBoostFallAllowance({ amplifier }) !== amplifier + 1)
                    return `Jump Boost ${amplifier + 1} adds ${jumpBoostFallAllowance({ amplifier })} blocks, Java ${amplifier + 1}`;
            return undefined;
        }
    },
    {
        name: 'effect-movement-speed',
        java: "Speed scales a mob's movement_speed by 1 + 0.2 a level and Slowness by 1 - 0.15 a level, each of the total.",
        reference: 'Java MobEffects.SPEED and SLOWNESS, add_multiplied_total modifiers on movement_speed',
        subjects: () => ['minecraft:speed', 'minecraft:slowness'].map((id) => subject('mob_effect', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: (entry) => {
            const { runtime } = realStack();
            const zombie = runtime.spawn('minecraft:zombie', { x: 65_000.5, y: 64, z: 65_000.5 });
            if (zombie === undefined) return 'the server spawned no zombie';
            try {
                const id = entry.id.slice('mob_effect/'.length);
                const base = zombie.body.movement;
                const perLevel = id === 'minecraft:speed' ? 0.2 : -0.15;
                for (const amplifier of [0, 2]) {
                    zombie.body.statusEffects.set(id, effectOf(id, amplifier));
                    const java = base * (1 + perLevel * (amplifier + 1));
                    if (Math.abs(zombie.body.movement - java) > 1e-9)
                        return `level ${amplifier + 1} moves at ${zombie.body.movement}, Java ${java}`;
                }
                return undefined;
            } finally {
                if (zombie.removed === undefined) runtime.remove(zombie.id, 'parity movement effect scenario complete');
            }
        }
    },
    {
        name: 'effect-luck',
        java: 'Luck adds 1 luck a level and Bad Luck takes 1 a level, which a chest a player opens rolls its loot with.',
        reference:
            'Java MobEffects.LUCK and UNLUCK, add_value modifiers on luck, and RandomizableContainer.unpackLootTable',
        subjects: () => ['minecraft:luck', 'minecraft:unluck'].map((id) => subject('mob_effect', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: (entry) => {
            const id = entry.id.slice('mob_effect/'.length);
            const init = pinnedJavaClass('net/minecraft/world/effect/MobEffects').find(
                (method) => method.name === '<clinit>'
            );
            const operations = init === undefined ? [] : javaOperations(init);
            const named = operations.findIndex(
                (operation) =>
                    operation.kind === 'string' && operation.value === `effect.${id.slice('minecraft:'.length)}`
            );
            const amount = operations.slice(named).find((operation) => operation.kind === 'number');
            if (named < 0 || amount?.kind !== 'number') return `Java's ${id} modifier did not read`;
            for (const amplifier of [0, 2]) {
                const server = luckOf([{ id, amplifier }]);
                const java = amount.value * (amplifier + 1);
                if (server !== java) return `level ${amplifier + 1} gives ${server} luck, Java ${java}`;
            }
            return undefined;
        }
    }
];

/**
 * Where the server's beacon differs from Java's: the effects each layer of the pyramid offers,
 * read off `BeaconBlockEntity.BEACON_EFFECTS` in the jar, and the range and duration
 * `applyEffects` gives each level.
 * @returns The first difference, or undefined when there is none.
 */
const beaconMismatch = (): string | undefined => {
    const methods = pinnedJavaClass('net/minecraft/world/level/block/entity/BeaconBlockEntity');
    const init = methods.find((method) => method.name === '<clinit>');
    const tiers: string[][] = [];
    let tier: string[] = [];
    for (const operation of init === undefined ? [] : javaOperations(init)) {
        if (operation.kind === 'field' && operation.target.startsWith('MobEffects.')) {
            tier.push(`minecraft:${operation.target.slice('MobEffects.'.length).toLowerCase()}`);
        } else if (operation.kind === 'call' && operation.target === 'List.of') {
            if (tier.length === 0) break;
            tiers.push(tier);
            tier = [];
        }
    }
    if (tiers.length !== 4) return `Java's beacon offers ${tiers.length} layers of effects`;
    for (const [index, effects] of tiers.entries()) {
        const layer = index + 1;
        for (const effect of effects) {
            const primary = layer < 4;
            if (validBeaconEffects({ primary: effect, secondary: null }, layer) !== primary)
                return `${effect} as the primary on ${layer} layers is ${primary ? 'refused' : 'taken'}`;
            if (validBeaconEffects({ primary: effect, secondary: null }, layer - 1))
                return `${effect} is taken below layer ${layer}`;
            // Beside another primary, only the top layer's effect is a secondary.
            const other = tiers
                .flat()
                .find((candidate) => candidate !== effect && tiers.at(-1)?.includes(candidate) !== true);
            if (validBeaconEffects({ primary: other ?? null, secondary: effect }, 4) !== !primary)
                return `${effect} as the secondary beside ${other} is ${primary ? 'taken' : 'refused'}`;
        }
    }
    // (levels * 10 + 10) blocks and (9 + levels * 2) * 20 ticks.
    const [perLevel, base, , , , seconds, secondsPerLevel, ticks] = numericConstants(
        methods.find((method) => method.name === 'applyEffects')
    );
    for (const levels of [1, 2, 3, 4]) {
        const powers = beaconPowers(levels, { primary: tiers[0]![0]!, secondary: null });
        const range = levels * perLevel! + base!;
        const duration = (seconds! + levels * secondsPerLevel!) * ticks!;
        if (powers?.range !== range || powers.durationTicks !== duration)
            return `${levels} levels reach ${powers?.range} for ${powers?.durationTicks} ticks, Java ${range} for ${duration}`;
    }
    return undefined;
};

/**
 * The vanilla menus a workstation's window is numbered as, by the subject that tracks each: the
 * menu class, the method whose code numbers its slots, and the slots the method's constants name.
 * `quickMoveStack` names the result, the first player slot, the first hotbar slot and the end, as
 * the ranges it moves stacks between. A smithing table's are worked out by `ItemCombinerMenu`, so
 * its own constants are the slot definitions, in which every third number from the first is a
 * slot: the three inputs, then the result.
 */
const WORKSTATION_MENUS = [
    { id: 'stonecutter-menu', screen: WindowTypes.STONECUTTER, menu: 'StonecutterMenu', method: 'quickMoveStack' },
    {
        id: 'smithing-menu',
        screen: WindowTypes.SMITHING_TABLE,
        menu: 'SmithingMenu',
        method: 'createInputSlotDefinitions'
    }
] as const;

/**
 * Where the server numbers a workstation's window otherwise than Java's menu does.
 * @returns The first difference, or undefined when there is none.
 */
const workstationMenuMismatch = (id: string): string | undefined => {
    const entry = WORKSTATION_MENUS.find((candidate) => `mechanic/${candidate.id}` === id);
    const layout = entry === undefined ? undefined : WORKSTATION_LAYOUTS[entry.screen];
    if (entry === undefined || layout === undefined) return `the server lays out no window for ${id}`;
    const method = pinnedJavaClass(`net/minecraft/world/inventory/${entry.menu}`).find(
        (candidate) => candidate.name === entry.method
    );
    const constants = numericConstants(method);
    if (entry.method === 'createInputSlotDefinitions') {
        const slots = constants.filter((_, index) => index % 3 === 0);
        return slots.at(-1) === layout.result
            ? undefined
            : `the result is slot ${layout.result}, Java's slot ${String(slots.at(-1))}`;
    }
    for (const [name, slot] of [
        ['the result', layout.result],
        ['the first player slot', layout.firstOwn],
        ['the first hotbar slot', layout.firstHotbar],
        ['the end', layout.end]
    ] as const) {
        if (!constants.includes(slot)) return `${name} is slot ${slot}, which Java's ${entry.method} never names`;
    }
    return Math.max(...constants) === layout.end
        ? undefined
        : `the window ends at ${layout.end}, Java's at ${Math.max(...constants)}`;
};

/** What the server still does with a Bedrock client's cartography table request. */
const BEDROCK_CARTOGRAPHY_REFUSED = "the server refuses a Bedrock client's cartography table action";

/**
 * Where the server's cartography table differs from Java's `CartographyTableMenu.setupResultSlot`
 * and `MapItem.onCraftedPostProcess`: an empty map clones a map into two, paper zooms an unlocked
 * map out one step up to the widest zoom, and a glass pane locks an unlocked one, each zoomed or
 * locked map saved under a new id.
 * @returns The first difference, or undefined when there is none.
 */
const cartographyMismatch = (): string | undefined => {
    const content = serverContent();
    const maps = new Map<number, SavedMap>();
    const level = {
        getMap: (id: number) => maps.get(id),
        addMap: (saved: SavedMap) => {
            maps.set(maps.size + 1, saved);
            return maps.size;
        }
    };
    const save = (map: SavedMap) => new Item({ name: 'minecraft:filled_map', content }).withMapId(level.addMap(map));
    const table = (map: Item, addition: string) => ({ inputs: [map, new Item({ name: addition, content })] });
    const fresh = blankSavedMap({ dimension: 'minecraft:overworld', x: 0, z: 0, scale: 0 });

    const cloned = takeCartographyResult(table(save(fresh), 'minecraft:empty_map'), level);
    if (cloned?.getAmount() !== 2) return `an empty map clones ${String(cloned?.getAmount())} maps, Java 2`;
    const zoomed = takeCartographyResult(table(save(fresh), 'minecraft:paper'), level);
    const scale = maps.get(zoomed?.getMapId() ?? -1)?.scale;
    if (scale !== 1) return `paper zooms a map to scale ${String(scale)}, Java 1`;
    const locked = takeCartographyResult(table(save(fresh), 'minecraft:glass_pane'), level);
    if (maps.get(locked?.getMapId() ?? -1)?.locked !== true) return 'a glass pane leaves the map unlocked';
    const widest = save({ ...fresh, scale: 4 });
    if (cartographyResultOf(table(widest, 'minecraft:paper'), level) !== undefined)
        return 'paper zooms a map past the widest zoom';
    const lockedMap = save({ ...fresh, locked: true });
    for (const addition of ['minecraft:paper', 'minecraft:glass_pane']) {
        if (cartographyResultOf(table(lockedMap, addition), level) !== undefined)
            return `${addition} changes a locked map`;
    }
    return undefined;
};

const missingStationScenarios: readonly BehaviorScenario<GameplaySubject>[] = [
    {
        name: 'workstation-menus',
        java: "A stonecutter's, a smithing table's and a cartography table's screens number their inputs, result and the player's slots as vanilla's menus do, which a click and a shift-click name.",
        reference: 'Java StonecutterMenu, SmithingMenu and CartographyTableMenu',
        subjects: () => WORKSTATION_MENUS.map(({ id }) => subject('mechanic', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: (entry) => workstationMenuMismatch(entry.id)
    },
    {
        name: 'beacon-and-conduit-powers',
        java: 'A paid beacon gives its powers to players in range every 80 ticks, and an active conduit gives Conduit Power to players in water near its frame.',
        reference: 'Java BeaconBlockEntity.applyEffects, BeaconMenu and ConduitBlockEntity',
        subjects: () => [subject('mechanic', 'beacon'), subject('mechanic', 'conduit')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        classify: () => ({
            kind: 'defect',
            reason: 'The server applies no conduit power.',
            reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4017'
        }),
        run: (entry) => (entry.id === 'mechanic/beacon' ? beaconMismatch() : 'the server applies no conduit power')
    },
    {
        name: 'sleeping-skips-the-night',
        java: 'Players asleep in the share the players_sleeping_percentage rule names skip the night after 100 ticks, waking to morning with the rain stopped; a bed takes a sleeper only at night or in a thunderstorm and with no monster nearby.',
        reference: 'Java Player.startSleepInBed, ServerLevel.tick and SleepStatus',
        subjects: () => [subject('mechanic', 'sleeping')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            // The morning the skip moves the clock to is the day timeline's own marker.
            const day: unknown = JSON.parse(
                readFileSync(join(unpackVanillaDatapack(), 'data/minecraft/timeline/day.json'), 'utf8')
            );
            const markers = isRecord(day) && isRecord(day['time_markers']) ? day['time_markers'] : {};
            const wake = markers['minecraft:wake_up_from_sleep'];
            const period = isRecord(day) ? day['period_ticks'] : undefined;
            if (typeof wake !== 'number' || typeof period !== 'number')
                return "Java's day timeline has no wake-up marker";
            for (const at of [13_000, 18_000, period * 5 + 23_000]) {
                const java = at + ((((wake - (at % period)) % period) + period) % period || period);
                if (morningAfter(at) !== java) return `a skip at ${at} wakes at ${morningAfter(at)}, Java ${java}`;
            }
            // The Overworld's rule lets a player lie down at night and in a storm, and not by day.
            const rule = bedRuleOf('minecraft:bed', VANILLA_DIMENSION_TYPES['minecraft:overworld'].attributes);
            const dark = (dayTime: number, weather: Weather) =>
                bedRuleAllows(
                    rule.canSleep,
                    isDarkOutside({ hasFixedTime: false, dayTime: () => dayTime, weather: () => weather })
                );
            if (dark(6000, 'clear')) return 'a bed takes a sleeper at noon';
            if (!dark(18_000, 'clear')) return 'a bed refuses a sleeper at midnight';
            if (!dark(6000, 'thunder')) return 'a bed refuses a sleeper in a thunderstorm';
            // The monsters that keep a player up are the types whose Java class is a `Monster`.
            const monsters = [...javaEntityClasses()]
                .filter(([id, name]) =>
                    javaClassChain(name ?? javaEntityClassName(id)).some((javaClass) =>
                        javaClass.name.endsWith('/Monster')
                    )
                )
                .map(([id]) => id)
                .sort();
            const server = [...PLAYER_REST_PREVENTERS].sort();
            const missing = monsters.filter((id) => !PLAYER_REST_PREVENTERS.has(id));
            const extra = server.filter((id) => !monsters.includes(id));
            if (missing.length + extra.length > 0)
                return `the monsters that keep a player up miss ${missing.join(', ') || 'none'} and add ${extra.join(', ') || 'none'}`;
            // The share the rule names, rounded up and at least one.
            if (sleepersNeeded(50, 3) !== 2 || sleepersNeeded(0, 4) !== 1)
                return 'the sleepers needed are not the rule share';
            return undefined;
        }
    },
    {
        name: 'grindstone-disenchants',
        java: 'A grindstone strips every enchantment but the curses, gives back half the least enchanting cost of what it took off and a draw below that, and joins two worn items of one kind with both durabilities and 5 % more.',
        reference: 'Java GrindstoneMenu.computeResult, mergeItems and getExperienceAmount',
        subjects: () => [subject('mechanic', 'grindstone')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const content = serverContent();
            const registry = content.enchantments;
            const sword = new Item({ name: 'minecraft:diamond_sword', content }).withEnchantments({
                'minecraft:sharpness': 5,
                'minecraft:vanishing_curse': 1
            });
            const stripped = grindstoneResult(registry, sword.asPredicateStack(), undefined);
            const left = stripped === undefined ? undefined : [...enchantmentsOf(stripped).keys()];
            if (left?.join() !== 'minecraft:vanishing_curse')
                return `a sword ground down keeps ${String(left)}, Java only its vanishing curse`;
            const sharpness = registry.get('minecraft:sharpness');
            if (sharpness === undefined) return 'the server holds no sharpness';
            const half = Math.ceil(costAt(sharpness.minCost, 5) / 2);
            const experience = grindstoneExperience(registry, sword.asPredicateStack(), undefined, () => 0);
            if (experience !== half)
                return `grinding Sharpness V gives ${experience} experience at least, Java ${half}`;
            const worn = new Item({ name: 'minecraft:iron_pickaxe', content });
            const max = worn.getMaxDurability();
            const tool = worn.withDurability(50).asPredicateStack();
            const joined = grindstoneResult(registry, tool, tool);
            const damage = joined?.components.get('minecraft:damage');
            const java = Math.max(max - (100 + Math.trunc((max * 5) / 100)), 0);
            return damage === java ? undefined : `two pickaxes at 50 join with ${String(damage)} damage, Java ${java}`;
        }
    },
    {
        name: 'cartography-table-copies-maps',
        java: 'A cartography table clones a filled map onto an empty one, zooms one out with paper, and locks one with a glass pane.',
        reference: 'Java CartographyTableMenu',
        subjects: () => [subject('mechanic', 'cartography')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        classify: (_, difference) =>
            difference === BEDROCK_CARTOGRAPHY_REFUSED
                ? {
                      kind: 'defect',
                      reason: "A Java client's cartography table works; the server cannot read a Bedrock client's cartography table request, so it does nothing.",
                      reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/3698'
                  }
                : undefined,
        run: () => cartographyMismatch() ?? BEDROCK_CARTOGRAPHY_REFUSED
    },
    {
        name: 'combat-cooldown-and-sweep',
        java: 'A blow is scaled by how charged the attack is, and a fully charged sword blow on the ground sweeps the mobs beside the target.',
        reference: 'Java Player.attack and Player.getAttackStrengthScale',
        subjects: () => [subject('mechanic', 'attack-cooldown'), subject('mechanic', 'sweeping')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        classify: () => ({
            kind: 'deferred',
            reason: "The server fights with Bedrock's combat model until the decision on Java's attack cooldown and sweep is made.",
            reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4021'
        }),
        run: () => 'the server has no attack cooldown or sweep'
    },
    {
        name: 'precipitation-freezes-and-snows',
        java: "Each chunk's precipitation tick freezes still water a cold biome allows, piles snow up to snow_accumulation_height while it snows, and fills a cauldron out in the rain or snow.",
        reference:
            'Java ServerLevel.tickPrecipitation, Biome.shouldFreeze and shouldSnow, and Block.handlePrecipitation',
        subjects: () => [
            subject('mechanic', 'snow-and-ice'),
            subject('game_rule', 'minecraft:max_snow_accumulation_height')
        ],
        idOf: (entry) => entry.id,
        aspects: (entry) => (entry.id.startsWith('mechanic/') ? ['behavior'] : ['effect']),
        run: (entry) => {
            const tickChunk = pinnedJavaClass('net/minecraft/server/level/ServerLevel').find(
                (method) => method.name === 'tickChunk'
            );
            const odds =
                tickChunk === undefined
                    ? []
                    : javaOperations(tickChunk).flatMap((operation) =>
                          operation.kind === 'number' ? [operation.value] : []
                      );
            if (!odds.includes(PRECIPITATION_ODDS)) return `Java's tickChunk no longer rolls ${PRECIPITATION_ODDS}`;

            const worldgen = serverContent().definitions.worldgen;
            const snowy = biomeWeatherOf(worldgen, 'minecraft:ice_plains');
            const plains = biomeWeatherOf(worldgen, 'minecraft:plains');
            if (snowy === undefined || plains === undefined) return 'the server reads no weather for its biomes';
            const blocks = new Map<string, ContentBlock>();
            const key = ({ x, y, z }: ContentPosition) => `${x},${y},${z}`;
            const column = (weather: BiomeWeather, maxSnow: number): PrecipitationWorld => ({
                random: { nextFloat: () => 0, nextInt: () => 0 },
                raining: () => true,
                seaLevel: 63,
                minY: -64,
                maxY: 320,
                motionBlockingY: () => 64,
                weatherAt: () => weather,
                blockAt: (at) => blocks.get(key(at)) ?? { identifier: 'minecraft:air', states: {} },
                liquidAt: () => undefined,
                blockLight: () => 0,
                snowSurvives: () => true,
                maxSnowAccumulation: () => maxSnow,
                setBlock: (at, block) => void blocks.set(key(at), block)
            });
            if (entry.id.startsWith('game_rule/')) {
                for (let tick = 0; tick < 5; tick++) tickPrecipitation(column(snowy, 3), 0, 0);
                const height = blocks.get('0,64,0')?.states['height'];
                return height === 2
                    ? undefined
                    : `snow piles to height ${String(height)} under a rule of 3, Java 3 layers`;
            }
            blocks.set('0,63,0', { identifier: 'minecraft:water', states: { liquid_depth: 0 } });
            tickPrecipitation(column(snowy, 1), 0, 0);
            if (blocks.get('0,63,0')?.identifier !== 'minecraft:ice')
                return 'still water in a snowy biome does not freeze';
            if (blocks.get('0,64,0')?.identifier !== 'minecraft:snow_layer') return 'no snow settles in a snowy biome';
            blocks.clear();
            blocks.set('0,63,0', {
                identifier: 'minecraft:cauldron',
                states: { fill_level: 0, cauldron_liquid: 'water' }
            });
            tickPrecipitation(column(plains, 1), 0, 0);
            const filled = blocks.get('0,63,0')?.states;
            return filled?.['cauldron_liquid'] === 'water' && filled['fill_level'] === 2
                ? undefined
                : `a cauldron in the rain holds ${JSON.stringify(filled)}, Java one level of water`;
        }
    },
    {
        name: 'rain-needs-a-rain-biome',
        java: "It rains at a position only where the biome's precipitation there is rain, so a snowy biome snows and a dry one has nothing, and fire and mobs there are not rained on.",
        reference: 'Java Level.isRainingAt and Biome.getPrecipitationAt',
        subjects: () => [subject('mechanic', 'rain-by-biome')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const level = pinnedJavaClass('net/minecraft/world/level/Level');
            const callsOf = (name: string): readonly string[] => {
                const method = level.find((candidate) => candidate.name === name);
                return method === undefined
                    ? []
                    : javaOperations(method).flatMap((operation) =>
                          operation.kind === 'call' ? [operation.target] : []
                      );
            };
            if (!callsOf('isRainingAt').includes('Level.precipitationAt'))
                return "Java's isRainingAt no longer asks for the precipitation at the position";
            if (!callsOf('precipitationAt').includes('Biome.getPrecipitationAt'))
                return "Java's Level.precipitationAt no longer reads the biome";

            const worldgen = serverContent().definitions.worldgen;
            const at = { x: 0, y: 64, z: 0 };
            const fallsIn = (biome: string): string | undefined => {
                const weather = biomeWeatherOf(worldgen, biome);
                return weather === undefined ? 'unknown' : precipitationAt(weather, at, 63);
            };
            const plains = fallsIn('minecraft:plains');
            const snowy = fallsIn('minecraft:ice_plains');
            const desert = fallsIn('minecraft:desert');
            if (plains !== 'rain') return `a plains has ${String(plains)} falling, Java rain`;
            if (snowy !== 'snow') return `a snowy plains has ${String(snowy)} falling, Java snow`;
            return desert === undefined ? undefined : `a desert has ${desert} falling, Java nothing`;
        }
    },
    {
        name: 'loom-applies-patterns',
        java: "A loom puts the chosen pattern on a banner in the dye's color, spends the dye, and keeps a pattern item.",
        reference: 'Java LoomMenu',
        subjects: () => [subject('mechanic', 'loom')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const content = serverContent();
            const loom: LoomWindow = {
                inputs: [
                    new Item({ name: 'minecraft:banner', count: 2, content }),
                    new Item({ name: 'minecraft:red_dye', count: 2, content }),
                    null
                ]
            };
            refreshLoom(loom, content);
            const stripe = loom.loomSelection?.patterns.indexOf('minecraft:stripe_top') ?? -1;
            if (!pickLoomPattern(loom, stripe)) return 'the loom offers no stripe_top without a pattern item';
            const made = takeLoomResult(loom, content);
            const layers = made?.getComponents()['minecraft:banner_patterns'];
            if (JSON.stringify(layers) !== JSON.stringify([{ pattern: 'minecraft:stripe_top', color: 'red' }]))
                return `the banner comes out with ${JSON.stringify(layers)}, Java one red stripe_top`;
            if (loom.inputs.some((item, slot) => slot < 2 && item?.getAmount() !== 1))
                return 'the loom does not spend one banner and one dye';
            const full = new Item({ name: 'minecraft:banner', content }).withComponents({
                'minecraft:banner_patterns': Array.from({ length: 6 }, () => ({
                    pattern: 'minecraft:cross',
                    color: 'blue'
                }))
            });
            return loomResult([full, loom.inputs[1] ?? null, null], 'minecraft:stripe_top') === undefined
                ? undefined
                : 'the loom puts a seventh layer on a banner';
        }
    }
];

const knockbackScenario: BehaviorScenario<GameplaySubject> = {
    name: 'knockback',
    java: 'A blow shoves a standing mob 0.4 away from where it came from and lifts it 0.4, times one less its knockback resistance; a sprint or Knockback level shoves again, halving what the first left.',
    reference: 'Java LivingEntity.knockback, LivingEntity.hurtServer (dealDefaultKnockback 0.4) and Player.attack',
    subjects: () => [subject('mechanic', 'knockback')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime } = realStack();
        const shoved = (levels: number) => {
            const cow = runtime.spawn('minecraft:cow', { x: 66_000.5, y: 64, z: 66_000.5 });
            if (cow === undefined) return undefined;
            try {
                cow.body.velocity = { x: 0, y: 0, z: 0 };
                cow.body.conditions.add('on_ground');
                runtime.damage({
                    target: cow.id,
                    cause: 'entity_attack',
                    amount: 1,
                    source: {
                        route: 'command',
                        graced: true,
                        knockback: { origin: { x: 66_001.5, y: 64, z: 66_000.5 }, levels }
                    }
                });
                return { velocity: cow.body.velocity, resistance: cow.facts.knockbackResistance };
            } finally {
                if (cow.removed === undefined) runtime.remove(cow.id, 'parity knockback scenario complete');
            }
        };
        const plain = shoved(0);
        if (plain === undefined) return 'the server spawned no cow';
        const keep = 1 - plain.resistance;
        // Java passes both pushes as floats, `0.4F` and `0.5F` a level, widened to doubles.
        const base = Math.fround(0.4) * keep;
        const near = (a: number, b: number) => Math.abs(a - b) < 1e-12;
        if (!near(plain.velocity.x, -base) || !near(plain.velocity.y, Math.min(0.4, base)))
            return `a plain blow leaves velocity ${JSON.stringify(plain.velocity)}, Java x ${-base} and y ${Math.min(0.4, base)}`;
        // Java's second shove halves the first and adds the Knockback level's push.
        const strong = shoved(1);
        const java = -base / 2 - Math.fround(0.5) * keep;
        return strong !== undefined && near(strong.velocity.x, java)
            ? undefined
            : `Knockback I leaves x ${String(strong?.velocity.x)}, Java ${java}`;
    }
};

const suffocationScenario: BehaviorScenario<GameplaySubject> = {
    name: 'suffocation',
    java: 'A player whose eyes are inside a solid block takes 1 in_wall damage a tick, which the hurt grace holds to one blow in 10 ticks.',
    reference:
        'Java LivingEntity.baseTick (isInWall, in_wall 1) and LivingEntity.hurtServer (invulnerableTime 20, a blow no bigger than the last waits 10)',
    subjects: () => [subject('mechanic', 'suffocation')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime, world } = realStack();
        const at = { x: 67_000.5, y: 64, z: 67_000.5 };
        const player = runtime.spawn('minecraft:player', at);
        if (player === undefined) return 'the server spawned no player';
        const eyes = { x: 67_000, y: 65, z: 67_000 };
        try {
            world.setBlock(eyes, 'minecraft:stone');
            const from = world.commits.length;
            for (let tick = 1; tick <= 40; tick++) {
                world.advance();
                runtime.tick(tick);
            }
            // Count the blows rather than the health, which natural regeneration tops up between them.
            const blows = world.commits
                .slice(from)
                .filter((commit) => commit.target.id === player.id && commit.taken > 0)
                .map((commit) => `${commit.intent.cause} ${commit.taken}`);
            return blows.length === 4 && blows.every((blow) => blow === 'suffocation 1')
                ? undefined
                : `40 ticks in a wall land ${blows.join(', ') || 'no blows'}, Java four of in_wall 1`;
        } finally {
            world.setBlock(eyes, 'minecraft:air');
            if (player.removed === undefined) runtime.remove(player.id, 'parity suffocation scenario complete');
        }
    }
};

const weatherScenario: BehaviorScenario<GameplaySubject> = {
    name: 'weather-cycle-ranges',
    java: 'Clear spells last 12000 to 180000 ticks before rain, rain 12000 to 24000, quiet skies 12000 to 180000 before thunder, and thunder 3600 to 15600.',
    reference:
        "Java ServerLevel.RAIN_DELAY, RAIN_DURATION, THUNDER_DELAY and THUNDER_DURATION, read from the class's static initializer",
    subjects: () => [subject('mechanic', 'weather')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const init = pinnedJavaClass('net/minecraft/server/level/ServerLevel').find(
            (method) => method.name === '<clinit>'
        );
        const operations = init === undefined ? [] : javaOperations(init);
        const rangeOf = (field: string): readonly [number, number] | undefined => {
            const at = operations.findIndex(
                (operation) =>
                    operation.kind === 'field' && operation.write && operation.target === `ServerLevel.${field}`
            );
            const numbers = operations
                .slice(0, at)
                .flatMap((operation) => (operation.kind === 'number' ? [operation.value] : []))
                .slice(-2);
            return at < 0 || numbers.length < 2 ? undefined : [numbers[0] ?? 0, numbers[1] ?? 0];
        };
        for (const [field, server] of [
            ['RAIN_DELAY', RAIN_DELAY],
            ['RAIN_DURATION', RAIN_DURATION],
            ['THUNDER_DELAY', THUNDER_DELAY],
            ['THUNDER_DURATION', THUNDER_DURATION]
        ] as const) {
            const java = rangeOf(field);
            if (java === undefined) return `Java's ${field} did not read`;
            if (server.min !== java[0] || server.max !== java[1])
                return `${field} is ${server.min} to ${server.max}, Java ${java[0]} to ${java[1]}`;
        }
        return undefined;
    }
};

const freezingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'freezing',
    java: 'A mob in powder snow freezes through in 140 ticks and then takes 1 freezing damage every 40 ticks, unless it wears a piece of freeze_immune_wearables, which is leather armor.',
    reference: 'Java LivingEntity.aiStep, LivingEntity.canFreeze and the freeze_immune_wearables item tag',
    subjects: () => [subject('mechanic', 'freezing')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime, world } = realStack();
        const cell = { x: 68_000, y: 64, z: 68_000 };
        const blows = (boots?: string) => {
            for (const y of [0, 1]) world.setBlock({ ...cell, y: cell.y + y }, 'minecraft:powder_snow');
            const pig = runtime.spawn('minecraft:pig', { x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5 });
            if (pig === undefined) return undefined;
            try {
                if (boots !== undefined) pig.body.inventory.setEquipment('feet', new Item({ name: boots }));
                const from = world.commits.length;
                for (let tick = 1; tick <= 160; tick++) {
                    world.advance();
                    runtime.tick(tick);
                }
                return world.commits
                    .slice(from)
                    .filter(
                        (commit) =>
                            commit.target.id === pig.id && commit.intent.cause === 'freezing' && commit.taken > 0
                    )
                    .map((commit) => commit.taken);
            } finally {
                if (pig.removed === undefined) runtime.remove(pig.id, 'parity freezing scenario complete');
                for (const y of [0, 1]) world.setBlock({ ...cell, y: cell.y + y }, 'minecraft:air');
            }
        };
        const bare = blows();
        if (bare === undefined) return 'the server spawned no pig';
        if (bare.join() !== '1')
            return `160 ticks in powder snow land ${bare.join(', ') || 'nothing'}, Java one blow of 1`;
        const leather = blows('minecraft:leather_boots');
        return leather?.length === 0 ? undefined : `a pig in leather boots took ${leather?.join(', ')}, Java nothing`;
    }
};

const anvilScenario: BehaviorScenario<GameplaySubject> = {
    name: 'anvil-combines',
    java: 'An anvil joins two worn tools of one kind into one holding both their durability and another 12 % of the maximum, never more than whole.',
    reference: 'Java AnvilMenu.createResult',
    subjects: () => [subject('mechanic', 'anvil')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const content = serverContent();
        const worn = (left: number) => {
            const pickaxe = new Item({ name: 'minecraft:iron_pickaxe', content });
            pickaxe.durability = left;
            return pickaxe;
        };
        const max = worn(1).getMaxDurability();
        for (const [a, b] of [
            [40, 60],
            [200, 200]
        ] as const) {
            const joined = anvilPreview(content.enchantments, { base: worn(a), addition: worn(b) }).stack;
            if (joined === undefined) return 'the anvil refuses to join two iron pickaxes';
            // Java: the sum of what both have left and `max * 12 / 100`, capped at the maximum.
            const java = Math.min(max, a + b + Math.floor((max * 12) / 100));
            if (joined.durability !== java)
                return `pickaxes at ${a} and ${b} join at ${joined.durability} durability, Java ${java}`;
        }
        return undefined;
    }
};

const enchantingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'enchanting-table-costs',
    java: "Each of an enchanting table's three rows draws its own cost, the last never under twice the bookshelves around it, so fifteen bookshelves always offer 30 levels in the last row; with none, no row costs more than 8, and a row cheaper than its own number is blank.",
    reference: 'Java EnchantmentHelper.getEnchantmentCost and EnchantmentMenu.slotsChanged',
    subjects: () => [subject('mechanic', 'enchanting')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const content = serverContent();
        const pickaxe = new Item({ name: 'minecraft:diamond_pickaxe', content });
        for (let seed = 1; seed <= 40; seed++) {
            const full = enchantingRows(content.enchantments, pickaxe, seed, 15).map((row) => row.cost);
            if (full[2] !== 30)
                return `fifteen bookshelves offer ${full.join(', ')} with seed ${seed}, Java ends at 30`;
            const bare = enchantingRows(content.enchantments, pickaxe, seed, 0).map((row) => row.cost);
            // `EnchantmentMenu` blanks a row whose cost is under its number, counting from 1.
            if (bare.some((cost, row) => cost !== 0 && (cost > 8 || cost < row + 1)))
                return `no bookshelves offer ${bare.join(', ')} with seed ${seed}, Java a blank or up to 8`;
        }
        return undefined;
    }
};

/** One recipe a station mechanic runs, by its Java recipe file, and the input that should make it. */
const STATION_RECIPES: Readonly<
    Record<string, { readonly recipe: string; readonly input: Parameters<ServerContent['recipes']['matchAll']>[0] }>
> = {
    crafting: {
        recipe: 'crafting_table',
        input: {
            station: 'crafting',
            grid: {
                width: 2,
                height: 2,
                slots: Array.from({ length: 4 }, () => ({ id: 'minecraft:oak_planks', count: 1 }))
            }
        }
    },
    smelting: {
        recipe: 'iron_ingot_from_smelting_iron_ore',
        input: { station: 'smelting', item: { id: 'minecraft:iron_ore', count: 1 } }
    },
    'campfire-cooking': {
        recipe: 'cooked_beef_from_campfire_cooking',
        input: { station: 'campfire_cooking', item: { id: 'minecraft:beef', count: 1 } }
    },
    stonecutting: {
        recipe: 'stone_slab_from_stone_stonecutting',
        input: { station: 'stonecutting', item: { id: 'minecraft:stone', count: 1 } }
    }
};

const stationScenario: BehaviorScenario<GameplaySubject> = {
    name: 'station-makes-its-recipe',
    java: 'Each station makes what its Java recipe names, as many as it names, and a cooking recipe takes its cooking time and gives its experience.',
    reference: "Java's recipe types and the vanilla datapack's recipe files",
    subjects: () => Object.keys(STATION_RECIPES).map((id) => subject('mechanic', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: (entry) => {
        const station = STATION_RECIPES[entry.id.slice('mechanic/'.length)];
        if (station === undefined) return 'no recipe is chosen for this station';
        const file = join(unpackVanillaDatapack(), 'data', 'minecraft', 'recipe', `${station.recipe}.json`);
        // Parsed JSON boundary: a vanilla recipe file.
        const java: unknown = JSON.parse(readFileSync(file, 'utf-8'));
        const result = isRecord(java) ? java['result'] : undefined;
        const javaId = isRecord(result) ? result['id'] : undefined;
        const javaCount = isRecord(result) && typeof result['count'] === 'number' ? result['count'] : 1;
        const matched = serverContent()
            .recipes.matchAll(station.input)
            .find((match) => match.recipe.id === `minecraft:${station.recipe}`);
        if (matched === undefined) return `the station makes nothing of the input for ${station.recipe}`;
        if (matched.result.id !== javaId || matched.result.count !== javaCount)
            return `it makes ${matched.result.count} ${matched.result.id}, Java ${javaCount} ${String(javaId)}`;
        if (isRecord(java) && typeof java['cookingtime'] === 'number') {
            const { recipe } = matched;
            const cooking = 'cookingTime' in recipe ? recipe.cookingTime : undefined;
            const experience = 'experience' in recipe ? recipe.experience : undefined;
            if (cooking !== java['cookingtime'])
                return `it cooks for ${String(cooking)} ticks, Java ${java['cookingtime']}`;
            if (experience !== java['experience'])
                return `it gives ${String(experience)} experience, Java ${String(java['experience'])}`;
        }
        return undefined;
    }
};

const smithingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'smithing-upgrades',
    java: "A netherite upgrade template, a diamond sword and a netherite ingot make a netherite sword that keeps the diamond sword's enchantments.",
    reference: 'Java SmithingTransformRecipe.assemble and the netherite_sword_smithing recipe',
    subjects: () => [subject('mechanic', 'smithing')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const content = serverContent();
        const sword = new Item({ name: 'minecraft:diamond_sword', content }).withEnchantments({
            'minecraft:sharpness': 3
        });
        const made = content.recipes.matchAll({
            station: 'smithing',
            template: { id: 'minecraft:netherite_upgrade_smithing_template', count: 1 },
            // The sword as the server's smithing table hands it over, its enchantments and all.
            base: {
                id: 'minecraft:diamond_sword',
                count: 1,
                components: Object.fromEntries(sword.asPredicateStack().components)
            },
            addition: { id: 'minecraft:netherite_ingot', count: 1 }
        })[0]?.result;
        if (made === undefined) return 'the smithing table makes nothing of the three';
        if (made.id !== 'minecraft:netherite_sword') return `it makes ${made.id}, Java a minecraft:netherite_sword`;
        const enchantments = made.components?.['minecraft:enchantments'];
        const levels = isRecord(enchantments) ? enchantments['levels'] : undefined;
        return isRecord(levels) && levels['minecraft:sharpness'] === 3
            ? undefined
            : 'the upgraded sword loses its Sharpness III';
    }
};

const mobGriefingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'creeper-griefing-rule',
    java: 'A creeper that explodes carves a hole while mob_griefing holds, and with the rule off breaks nothing, though the blast still goes off.',
    reference: 'Java Creeper.explodeCreeper and the mob_griefing game rule',
    subjects: () => [subject('game_rule', 'minecraft:mob_griefing'), subject('mechanic', 'mob-griefing')],
    idOf: (entry) => entry.id,
    aspects: (entry) => (entry.id.startsWith('mechanic/') ? ['behavior'] : ['effect']),
    run: () => {
        const { runtime, world } = realStack();
        const floor = { x: 71_000, y: 63, z: 71_000 };
        const carved = (on: boolean) => {
            world.gameRules.set('minecraft:mob_griefing', on);
            world.setBlock(floor, 'minecraft:dirt');
            const creeper = runtime.spawn('minecraft:creeper', { x: floor.x + 0.5, y: floor.y + 1, z: floor.z + 0.5 });
            if (creeper === undefined) return undefined;
            runtime.explode(creeper.body);
            if (creeper.removed === undefined) runtime.remove(creeper.id, 'parity griefing scenario complete');
            return world.world.blocks.get(floor)?.identifier !== 'minecraft:dirt';
        };
        try {
            const on = carved(true);
            if (on === undefined) return 'the server spawned no creeper';
            if (!on) return 'an exploding creeper broke nothing with the rule on';
            return carved(false) ? 'an exploding creeper broke the dirt with the rule off' : undefined;
        } finally {
            world.gameRules.delete('minecraft:mob_griefing');
            world.setBlock(floor, 'minecraft:air');
        }
    }
};

const randomTickScenario: BehaviorScenario<GameplaySubject> = {
    name: 'random-tick-positions',
    java: 'Each tick a chunk section draws random_tick_speed positions, 3 by default, from the level state stepped as state * 3 + 1013904223, with x from bits 2 to 5, z from 10 to 13 and y from 18 to 21.',
    reference: 'Java Level.getBlockRandomPos and ServerLevel.tickChunk',
    subjects: () => [subject('mechanic', 'random-ticks')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        if (DEFAULT_RANDOM_TICK_SPEED !== 3)
            return `a section draws ${DEFAULT_RANDOM_TICK_SPEED} positions a tick, Java 3`;
        const method = pinnedJavaClass('net/minecraft/world/level/Level').find(
            (candidate) => candidate.name === 'getBlockRandomPos'
        );
        const [multiplier, increment] = method === undefined ? [] : numericConstants(method);
        if (multiplier === undefined || increment === undefined) return "Java's step did not read";
        let java = 0;
        const positions = new BlockRandomPositions(0);
        for (let draw = 0; draw < 64; draw++) {
            java = (Math.imul(java, multiplier) + increment) | 0;
            const value = java >> 2;
            const expected = { x: value & 15, y: (value >> 16) & 15, z: (value >> 8) & 15 };
            const drawn = positions.next(0, 0, 0);
            if (drawn.x !== expected.x || drawn.y !== expected.y || drawn.z !== expected.z)
                return `draw ${draw} lands at ${JSON.stringify(drawn)}, Java ${JSON.stringify(expected)}`;
        }
        return undefined;
    }
};

const shieldScenario: BehaviorScenario<GameplaySubject> = {
    name: 'shield-blocks-from-the-front',
    java: 'A raised shield takes the whole of a blow from in front once its block delay has passed, and nothing of a blow from behind.',
    reference: 'Java LivingEntity.applyItemBlocking and the shield blocks_attacks component',
    subjects: () => [subject('mechanic', 'shield-blocking')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime, world } = realStack();
        const at = { x: 72_000.5, y: 64, z: 72_000.5 };
        const player = runtime.spawn('minecraft:player', at);
        if (player === undefined) return 'the server spawned no player';
        try {
            player.body.inventory.setEquipment(
                'offhand',
                new Item({ name: 'minecraft:shield', content: serverContent() })
            );
            runtime.playerSystems.componentsOf(player).set('movement.sneakingSince', world.world.level.gameTime());
            // Past the shield's quarter second of block delay.
            for (let tick = 0; tick < 10; tick++) world.advance();
            const taken = (dz: number) => {
                player.instance.attributes.set('health', 20);
                runtime.damage({
                    target: player.id,
                    cause: 'entity_attack',
                    amount: 6,
                    source: {
                        route: 'command',
                        mitigated: true,
                        knockback: { origin: { x: at.x, y: at.y, z: at.z + dz }, levels: 0 }
                    }
                });
                return 20 - (player.instance.attributes.get('health')?.current ?? 20);
            };
            const facing = player.body.yaw;
            // A Bedrock yaw of 0 faces south, toward +z.
            const front = taken(Math.cos((facing * Math.PI) / 180) >= 0 ? 2 : -2);
            if (front !== 0) return `a blow from in front took ${front}, Java blocks it whole`;
            const back = taken(Math.cos((facing * Math.PI) / 180) >= 0 ? -2 : 2);
            return back > 0 ? undefined : 'a blow from behind was blocked too';
        } finally {
            if (player.removed === undefined) runtime.remove(player.id, 'parity shield scenario complete');
        }
    }
};

const pvpScenario: BehaviorScenario<GameplaySubject> = {
    name: 'pvp-rule-stops-projectiles',
    java: 'With the pvp game rule off a player takes nothing from a blow another player is answerable for, an arrow they shot included, and everything from a mob.',
    reference: 'Java ServerPlayer.hurtServer and ServerPlayer.canHarmPlayer',
    subjects: () => [subject('game_rule', 'minecraft:pvp')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const { runtime, world } = realStack();
        const at = { x: 74_000.5, y: 64, z: 74_000.5 };
        const victim = runtime.spawn('minecraft:player', at);
        const shooter = runtime.spawn('minecraft:player', at);
        const skeleton = runtime.spawn('minecraft:skeleton', at);
        if (victim === undefined || shooter === undefined || skeleton === undefined)
            return 'the server spawned no body';
        try {
            const taken = (attacker: number, pvp: boolean) => {
                world.gameRules.set('pvp', pvp);
                victim.instance.attributes.set('health', 20);
                runtime.damage({
                    target: victim.id,
                    attacker,
                    cause: 'projectile',
                    amount: 4,
                    source: { route: 'projectile' }
                });
                return 20 - (victim.instance.attributes.get('health')?.current ?? 20);
            };
            if (taken(shooter.id, true) === 0) return 'an arrow of a player hurts nobody with pvp on';
            const spared = taken(shooter.id, false);
            if (spared !== 0) return `an arrow of a player takes ${spared} with pvp off, Java nothing`;
            return taken(skeleton.id, false) > 0 ? undefined : 'pvp off spares a player the arrow of a skeleton too';
        } finally {
            world.gameRules.delete('pvp');
            for (const body of [victim, shooter, skeleton])
                if (body.removed === undefined) runtime.remove(body.id, 'parity pvp scenario complete');
        }
    }
};

const craftRemainderScenario: BehaviorScenario<GameplaySubject> = {
    name: 'craft-leaves-remainders',
    java: 'A cake crafted from three milk buckets leaves the three buckets in the grid.',
    reference:
        'Java Item.getCraftingRemainder (Items.MILK_BUCKET leaves Items.BUCKET) and CraftingRecipe.getRemainingItems',
    subjects: () => [subject('mechanic', 'crafting')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const stack = (id: string) => ({ id, count: 1 });
        const slots = [
            ...['minecraft:milk_bucket', 'minecraft:milk_bucket', 'minecraft:milk_bucket'],
            ...['minecraft:sugar', 'minecraft:egg', 'minecraft:sugar'],
            ...['minecraft:wheat', 'minecraft:wheat', 'minecraft:wheat']
        ].map(stack);
        const cake = serverContent()
            .recipes.matchAll({ station: 'crafting', grid: { width: 3, height: 3, slots } })
            .find((match) => match.result.id === 'minecraft:cake');
        if (cake === undefined) return 'the grid makes no cake';
        const left = cake.remainder.slice(0, 3).map((remainder) => remainder?.id);
        return left.every((id) => id === 'minecraft:bucket')
            ? undefined
            : `the milk buckets leave ${JSON.stringify(left)}, Java three buckets`;
    }
};

const mapScenario: BehaviorScenario<GameplaySubject> = {
    name: 'map-fills-in',
    java: 'A held map fills in over sixteen ticks from the loaded chunks around its holder, flat grass at normal brightness, leaves the rest blank, and draws the holder as an arrow at its position.',
    reference: 'Java 26.3 MapItem.update and MapItemSavedData.tickCarriedBy',
    subjects: () => [subject('mechanic', 'maps')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { colors, decorations } = heldMapOverGrass();
        // The map is centered on the origin, so the loaded chunk is pixels 64 to 79.
        const at = (x: number, z: number) => colors[x + z * MAP_SIZE];
        // Java's packed id for grass at normal brightness: `MapColor.GRASS` is id 1 and
        // `Brightness.NORMAL` id 1, so `1 << 2 | 1`.
        const grass = 5;
        if (at(70, 70) !== grass) return `the holder's chunk is drawn as packed color ${at(70, 70)}, Java ${grass}`;
        if (at(30, 30) !== 0) return 'a pixel in a chunk that is not loaded is drawn';
        // Java's marker is in half pixels from the center: 8.5 blocks is 17.
        const marker = decorations[0];
        if (marker?.type !== 'minecraft:player' || marker.x !== 17 || marker.y !== 17) {
            return `the holder is marked ${JSON.stringify(marker)}, Java a minecraft:player at 17, 17`;
        }
        return undefined;
    }
};

/** One gameplay identifier a scenario compares, such as `mechanic/hunger`. */
interface GameplaySubject {
    readonly id: string;
}

const subject = (kind: Parameters<typeof gameplayId>[0], id: string): GameplaySubject => ({ id: gameplayId(kind, id) });

/** A player double over real components, at a health and a food bar a scenario sets. */
const playerAt = (health: number, food: number, saturation: number): SurvivalPlayer => {
    const components = new PlayerComponents(new Attributes(Attributes.getPlayerDefaults()), () => {});
    components.set('vitals.food', food);
    components.set('vitals.saturation', saturation);
    return { components, vulnerable: () => true, alive: () => true, health: () => health, maxHealth: () => 20 };
};

/** Java's `Player.getXpNeededForNextLevel`. */
const javaPointsForNextLevel = (level: number): number =>
    level >= 30 ? 112 + (level - 30) * 9 : level >= 15 ? 37 + (level - 15) * 5 : 7 + level * 2;

/** Java's health-changing effects and what their `applyEffectTick` does at an amplifier on a tick it applies. */
const JAVA_HEALTH_EFFECTS: Readonly<
    Record<string, { readonly interval?: number; readonly change: (amplifier: number, health: number) => number }>
> = {
    // InstantenousMobEffect: heal(max(4 << amplifier, 0)) and hurt(6 << amplifier).
    'minecraft:instant_health': { change: (amplifier) => Math.max(4 << amplifier, 0) },
    'minecraft:instant_damage': { change: (amplifier) => -(6 << amplifier) },
    // RegenerationMobEffect heals 1 every 50 >> amplifier ticks while hurt.
    'minecraft:regeneration': { interval: 50, change: (_, health) => (health < 20 ? 1 : 0) },
    // PoisonMobEffect hurts 1 every 25 >> amplifier ticks while above 1 health.
    'minecraft:poison': { interval: 25, change: (_, health) => (health > 1 ? -1 : 0) },
    // WitherMobEffect hurts 1 every 40 >> amplifier ticks.
    'minecraft:wither': { interval: 40, change: () => -1 }
};

const javaDifficulties: readonly Difficulty[] = ['peaceful', 'easy', 'normal', 'hard'];

const playerScenarios: readonly BehaviorScenario<GameplaySubject>[] = [
    {
        name: 'experience-curve',
        java: 'A level costs 2L + 7 points up to level 15, 5L - 38 up to 30 and 9L - 158 after.',
        reference: 'Java Player.getXpNeededForNextLevel',
        subjects: () => [subject('mechanic', 'experience-levels')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            for (let level = 0; level <= 1000; level++) {
                const server = pointsForNextLevel(level);
                const java = javaPointsForNextLevel(level);
                if (server !== java) return `level ${level} costs ${server} points, Java ${java}`;
            }
            return undefined;
        }
    },
    {
        name: 'effect-health-tick',
        java: 'Instant health heals 4 << level, instant damage hurts 6 << level, and regeneration, poison and wither change health by 1 every 50, 25 and 40 ticks shifted right by the level.',
        reference:
            'Java InstantenousMobEffect, RegenerationMobEffect, PoisonMobEffect and WitherMobEffect applyEffectTick',
        subjects: () => Object.keys(JAVA_HEALTH_EFFECTS).map((id) => subject('mob_effect', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: (entry) => {
            const id = entry.id.slice('mob_effect/'.length);
            const java = JAVA_HEALTH_EFFECTS[id];
            if (java === undefined) return 'no Java rule is recorded for this effect';
            for (let amplifier = 0; amplifier <= 4; amplifier++) {
                for (const health of [1, 10, 20]) {
                    for (let clock = 1; clock <= 100; clock++) {
                        const interval = java.interval === undefined ? 1 : java.interval >> amplifier;
                        const applies = interval <= 0 || clock % interval === 0;
                        const wanted = applies ? java.change(amplifier, health) : 0;
                        const change = effectHealthChange(id, amplifier, clock, health, 20);
                        const got = change === undefined ? 0 : change.kind === 'heal' ? change.amount : -change.amount;
                        if (got !== wanted) {
                            return `at level ${amplifier + 1}, health ${health} and tick ${clock} it changes health by ${got}, Java ${wanted}`;
                        }
                    }
                }
            }
            return undefined;
        }
    },
    {
        name: 'effect-attack-damage',
        java: "Strength adds 3 attack damage a level and weakness takes 4 away, as ADD_VALUE modifiers on the attacker's ATTACK_DAMAGE that the attack's damage is read from.",
        reference: 'Java MobEffects registrations, read from the pinned jar, and MobEffect.addAttributeModifiers',
        subjects: () => ['minecraft:strength', 'minecraft:weakness'].map((id) => subject('mob_effect', id)),
        idOf: (entry) => entry.id,
        aspects: () => ['effect'],
        run: (entry) => {
            const id = entry.id.slice('mob_effect/'.length);
            const init = pinnedJavaClass('net/minecraft/world/effect/MobEffects').find(
                (method) => method.name === '<clinit>'
            );
            if (init === undefined) return 'the pinned MobEffects has no static initializer';
            const operations = javaOperations(init);
            // The modifier's id is `effect.<name>`, and its amount is the first number after it.
            const named = operations.findIndex(
                (operation) =>
                    operation.kind === 'string' && operation.value === `effect.${id.slice('minecraft:'.length)}`
            );
            const amount =
                named === -1 ? undefined : operations.slice(named).find((operation) => operation.kind === 'number');
            if (amount?.kind !== 'number') return `the pinned MobEffects gives ${id} no attack damage modifier`;
            for (let amplifier = 0; amplifier <= 4; amplifier++) {
                const server = effectAttackDamage([{ id, amplifier }]);
                if (server !== amount.value * (amplifier + 1))
                    return `level ${amplifier + 1} adds ${server} attack damage, Java ${amount.value * (amplifier + 1)}`;
            }
            return undefined;
        }
    },
    {
        name: 'armor-absorbs',
        java: 'Armor lets through 1 - clamp(armor - damage / (2 + toughness / 4), armor / 5, 20) / 25 of a blow, so toughness keeps a hard hit from cutting through.',
        reference: 'Java CombatRules.getDamageAfterAbsorb, read from the pinned jar',
        subjects: () => [subject('mechanic', 'armor')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const method = pinnedJavaClass('net/minecraft/world/damagesource/CombatRules').find(
                (candidate) => candidate.name === 'getDamageAfterAbsorb'
            );
            const numbers =
                method === undefined
                    ? []
                    : javaOperations(method).flatMap((operation) =>
                          operation.kind === 'number' ? [operation.value] : []
                      );
            for (const constant of [4, Math.fround(0.2), 20, 25]) {
                if (!numbers.includes(constant)) return `Java's getDamageAfterAbsorb no longer uses ${constant}`;
            }
            const f = Math.fround;
            const java = (damage: number, armor: number, toughness: number) => {
                const softened = f(armor - f(damage / f(2 + f(toughness / 4))));
                const effective = Math.min(Math.max(softened, f(armor * f(0.2))), 20);
                return f(damage * f(1 - f(effective / 25)));
            };
            for (let damage = 0; damage <= 40; damage += 0.5) {
                for (let armor = 0; armor <= 30; armor++) {
                    for (const toughness of [0, 2, 3, 8, 12]) {
                        const server = armorReduced(damage, armor, toughness);
                        const wanted = java(damage, armor, toughness);
                        if (Math.abs(server - wanted) > 1e-4)
                            return `a ${damage} blow through ${armor} armor and ${toughness} toughness leaves ${server}, Java ${wanted}`;
                    }
                }
            }
            return undefined;
        }
    },
    {
        name: 'critical-hits',
        java: 'A player falling, off the ground and not on a climbable block, in water, blinded, riding or sprinting, lands a critical hit worth 1.5 times the blow.',
        reference: 'Java Player.attack and canCriticalAttack, read from the pinned jar',
        subjects: () => [subject('mechanic', 'critical-hits')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const player = pinnedJavaClass('net/minecraft/world/entity/player/Player');
            const attack = player.find((method) => method.name === 'attack');
            const can = player.find((method) => method.name === 'canCriticalAttack');
            if (attack === undefined || can === undefined)
                return 'the pinned Player has no attack or canCriticalAttack';
            if (!javaOperations(attack).some((operation) => operation.kind === 'number' && operation.value === 1.5))
                return "Java's Player.attack no longer multiplies a critical hit by 1.5";
            const calls = javaOperations(can).flatMap((operation) =>
                operation.kind === 'call' ? [operation.target] : []
            );
            for (const call of [
                'Player.onGround',
                'Player.onClimbable',
                'Player.isInWater',
                'Player.isMobilityRestricted',
                'Player.isPassenger',
                'Player.isSprinting'
            ]) {
                if (!calls.includes(call)) return `Java's canCriticalAttack no longer asks ${call}`;
            }
            const falling = { onGround: false, fallDistance: 1, flying: false, sprinting: false, effects: [] };
            if (!canCriticalAttack(falling)) return 'a falling player landed no critical hit';
            if (canCriticalAttack({ ...falling, onGround: true }))
                return 'a player on the ground landed a critical hit';
            if (canCriticalAttack({ ...falling, fallDistance: 0 }))
                return 'a player rising through a jump landed a critical hit';
            if (canCriticalAttack({ ...falling, sprinting: true })) return 'a sprinting player landed a critical hit';
            return canCriticalAttack({ ...falling, effects: [{ id: 'minecraft:blindness' }] })
                ? 'a blinded player landed a critical hit'
                : undefined;
        }
    },
    {
        name: 'void-damage',
        java: 'A living entity more than 64 blocks below the bottom of the world takes 4 damage from falling out of it, as often as its hurt cooldown lets a blow through.',
        reference: 'Java Entity.checkBelowWorld and LivingEntity.onBelowWorld, read from the pinned jar',
        subjects: () => [subject('mechanic', 'void-damage')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const numbersOf = (className: string, name: string) => {
                const method = pinnedJavaClass(className).find((candidate) => candidate.name === name);
                return method === undefined
                    ? []
                    : javaOperations(method).flatMap((operation) =>
                          operation.kind === 'number' ? [operation.value] : []
                      );
            };
            const depth = numbersOf('net/minecraft/world/entity/Entity', 'checkBelowWorld');
            if (!depth.includes(VOID_DEPTH)) return `Java's checkBelowWorld is not ${VOID_DEPTH} below the floor`;
            const damage = numbersOf('net/minecraft/world/entity/LivingEntity', 'onBelowWorld');
            if (!damage.includes(VOID_DAMAGE)) return `Java's onBelowWorld does not deal ${VOID_DAMAGE}`;
            return VOID_INTERVAL === INVULNERABILITY_TICKS
                ? undefined
                : `the void hurts every ${VOID_INTERVAL} ticks, not as often as the ${INVULNERABILITY_TICKS}-tick hurt cooldown allows`;
        }
    },
    {
        name: 'starvation-damage',
        java: 'An empty food bar hurts a player 1 every 80 ticks while above 10 health, or above 1 on Normal, or always on Hard.',
        reference: 'Java FoodData.tick',
        subjects: () => [subject('mechanic', 'starvation')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            for (const difficulty of javaDifficulties) {
                for (let health = 1; health <= 20; health++) {
                    const java = health > 10 || difficulty === 'hard' || (health > 1 && difficulty === 'normal');
                    const outcome = hungerOutcome(playerAt(health, 0, 0), 80, true, difficulty);
                    const server = outcome?.kind === 'starve';
                    if (server !== java) {
                        return `at ${health} health on ${difficulty} it ${server ? 'starves' : 'spares'} the player, Java ${java ? 'starves' : 'spares'}`;
                    }
                }
            }
            return undefined;
        }
    },
    {
        name: 'saturated-regeneration',
        java: 'A hurt player with a full food bar and saturation left heals min(saturation, 6) / 6 every 10 ticks, and otherwise 1 every 80 ticks at 18 food or more.',
        reference: 'Java FoodData.tick',
        subjects: () => [subject('mechanic', 'natural-regeneration')],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            let healed = 0;
            for (let tick = 1; tick <= 80; tick++) {
                const outcome = hungerOutcome(playerAt(10, 20, 5), tick, true, 'normal');
                if (outcome?.kind === 'regenerate') healed += outcome.amount;
            }
            // Eight heals of 5 / 6 in Java's 80 ticks.
            const java = 8 * (5 / 6);
            return Math.abs(healed - java) < 1e-6
                ? undefined
                : `it heals ${healed} in 80 ticks, Java ${java.toFixed(2)}`;
        }
    }
];

/** Bedrock cause names a blow carries, and the Java damage type each stands for. */
const HURT_CAUSES: readonly (readonly [cause: string, javaType: string])[] = [
    ['entity_attack', 'mob_attack'],
    ['projectile', 'arrow'],
    ['entity_explosion', 'explosion'],
    ['lava', 'lava'],
    ['fire', 'in_fire'],
    ['fire_tick', 'on_fire'],
    ['fall', 'fall'],
    ['drowning', 'drown'],
    ['magic', 'magic'],
    ['starve', 'starve']
];

/** A Java damage type's declared exhaustion, read from the vanilla datapack. */
const javaDamageExhaustion = (type: string): number => {
    const file = join(unpackVanillaDatapack(), 'data', 'minecraft', 'damage_type', `${type}.json`);
    // Parsed JSON boundary: a vanilla damage type file.
    const data = JSON.parse(readFileSync(file, 'utf-8')) as { readonly exhaustion?: number };
    return data.exhaustion ?? 0;
};

const hurtExhaustionScenario: BehaviorScenario<GameplaySubject> = {
    name: 'hurt-exhaustion',
    java: "A blow that takes a player's health costs the exhaustion its damage type declares: 0.1 for a blow, 0 for a fall, drowning, magic or starving.",
    reference: 'Java Player.actuallyHurt and DamageSource.getFoodExhaustion; data/minecraft/damage_type',
    subjects: () => [subject('mechanic', 'hunger')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime } = realStack();
        const player = runtime.spawn('minecraft:player', { x: 41_000.5, y: 64, z: 41_000.5 });
        if (player === undefined) return 'the server spawned no player';
        try {
            const components = runtime.playerSystems.componentsOf(player);
            for (const [cause, type] of HURT_CAUSES) {
                player.instance.attributes.set('health', 20);
                components.set('vitals.exhaustion', 0);
                runtime.damage({ target: player.id, cause, amount: 1, source: { route: 'command' } });
                const charged = components.get('vitals.exhaustion');
                const java = javaDamageExhaustion(type);
                if (Math.abs(charged - java) > 1e-6) {
                    return `a ${cause} blow costs ${charged} exhaustion, Java's ${type} ${java}`;
                }
            }
            return undefined;
        } finally {
            if (player.removed === undefined) runtime.remove(player.id, 'parity hurt exhaustion complete');
        }
    }
};

/** A Java damage type's declared scaling, read from the vanilla datapack. */
const javaDamageScaling = (type: string): string => {
    const file = join(unpackVanillaDatapack(), 'data', 'minecraft', 'damage_type', `${type}.json`);
    // Parsed JSON boundary: a vanilla damage type file.
    const data = JSON.parse(readFileSync(file, 'utf-8')) as { readonly scaling?: string };
    return data.scaling ?? 'never';
};

const damageTypeScenario: BehaviorScenario<GameplaySubject> = {
    name: 'damage-type-blow',
    java: "A blow of each damage type, with nobody behind it, takes what its type's scaling makes of it on Hard - half again for `always`, unchanged for `never` and for a mob's type with no mob - and costs the exhaustion its type declares.",
    reference:
        'Java Player.hurtServer, DamageSource.scalesWithDifficulty and getFoodExhaustion; data/minecraft/damage_type',
    subjects: () => javaDatapackEntries('damage_type').map((id) => subject('damage_type', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['damage'],
    run: (entry) => {
        const type = entry.id.slice('damage_type/'.length);
        const name = type.replace(/^minecraft:/, '');
        const { runtime, world } = realStack();
        const player = runtime.spawn('minecraft:player', { x: 43_000.5, y: 64, z: 43_000.5 });
        const before = world.difficulty;
        try {
            if (player === undefined) return 'the server spawned no player';
            world.difficulty = 'hard';
            const source = damageSourceOfType(serverContent(), type);
            const components = runtime.playerSystems.componentsOf(player);
            player.instance.attributes.set('health', 20);
            components.set('vitals.exhaustion', 0);
            runtime.damage({
                target: player.id,
                cause: source.cause,
                amount: 4,
                source: {
                    route: 'command',
                    damageType: type,
                    ...(source.tags === undefined ? {} : { tags: [...source.tags] })
                }
            });
            const taken = 20 - (player.instance.attributes.get('health')?.current ?? 20);
            const wanted = javaDamageScaling(name) === 'always' ? 6 : 4;
            if (Math.abs(taken - wanted) > 1e-6) return `a 4 blow took ${taken} on Hard, Java ${wanted}`;
            const charged = components.get('vitals.exhaustion');
            const java = javaDamageExhaustion(name);
            return Math.abs(charged - java) > 1e-6 ? `it cost ${charged} exhaustion, Java ${java}` : undefined;
        } finally {
            world.difficulty = before;
            if (player !== undefined && player.removed === undefined)
                runtime.remove(player.id, 'parity damage type scenario complete');
        }
    }
};

/** The damage rules, each with a damage type whose blows it covers. */
const PLAYER_DAMAGE_RULE_TYPES: Readonly<Record<string, string>> = {
    'minecraft:drowning_damage': 'minecraft:drown',
    'minecraft:fall_damage': 'minecraft:fall',
    'minecraft:fire_damage': 'minecraft:in_fire',
    'minecraft:freeze_damage': 'minecraft:freeze'
};

const damageRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'damage-rule-spares-players',
    java: 'With drowning_damage, fall_damage, fire_damage or freeze_damage off, a player takes no blow of the damage types in its tag; a mob takes them whatever the rule says.',
    reference: 'Java Player.isInvulnerableTo and the is_drowning, is_fall, is_fire and is_freezing damage type tags',
    subjects: () => Object.keys(PLAYER_DAMAGE_RULE_TYPES).map((id) => subject('game_rule', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: (entry) => {
        const rule = entry.id.slice('game_rule/'.length);
        const type = PLAYER_DAMAGE_RULE_TYPES[rule];
        if (type === undefined) return 'no damage type is recorded for this rule';
        const { runtime, world } = realStack();
        const player = runtime.spawn('minecraft:player', { x: 44_000.5, y: 64, z: 44_000.5 });
        const zombie = runtime.spawn('minecraft:zombie', { x: 44_003.5, y: 64, z: 44_000.5 });
        const source = damageSourceOfType(serverContent(), type);
        const blowTo = (target: NonNullable<typeof player>) => {
            target.instance.attributes.set('health', 20);
            runtime.damage({
                target: target.id,
                cause: source.cause,
                amount: 4,
                source: {
                    route: 'command',
                    damageType: type,
                    ...(source.tags === undefined ? {} : { tags: [...source.tags] })
                }
            });
            return 20 - (target.instance.attributes.get('health')?.current ?? 20);
        };
        try {
            if (player === undefined || zombie === undefined) return 'the server spawned no player or zombie';
            world.gameRules.set(rule, false);
            if (blowTo(player) !== 0) return `a ${type} blow hurt a player with ${rule} off`;
            if (blowTo(zombie) === 0)
                return `a ${type} blow spared a zombie with ${rule} off, which Java's rule does not`;
            world.gameRules.set(rule, true);
            return blowTo(player) > 0 ? undefined : `a ${type} blow spared a player with ${rule} on`;
        } finally {
            world.gameRules.delete(rule);
            for (const entity of [player, zombie]) {
                if (entity !== undefined && entity.removed === undefined)
                    runtime.remove(entity.id, 'parity damage rule scenario complete');
            }
        }
    }
};

const regenerationRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'natural-regeneration-rule',
    java: 'A hurt player with a full food bar heals over time while natural_health_regeneration holds, and not at all once it is off.',
    reference: 'Java FoodData.tick and the natural_health_regeneration game rule',
    subjects: () => [subject('game_rule', 'minecraft:natural_health_regeneration')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const { runtime, world } = realStack();
        const player = runtime.spawn('minecraft:player', { x: 45_000.5, y: 64, z: 45_000.5 });
        const healed = (on: boolean) => {
            if (player === undefined) return 0;
            world.gameRules.set('minecraft:natural_health_regeneration', on);
            const components = runtime.playerSystems.componentsOf(player);
            player.instance.attributes.set('health', 10);
            components.set('vitals.food', 20);
            components.set('vitals.saturation', 5);
            for (let tick = 1; tick <= 100; tick++) runtime.tick(tick);
            return (player.instance.attributes.get('health')?.current ?? 10) - 10;
        };
        try {
            if (player === undefined) return 'the server spawned no player';
            if (healed(true) <= 0) return 'a fed player did not heal with the rule on';
            return healed(false) > 0 ? 'a fed player healed with the rule off' : undefined;
        } finally {
            world.gameRules.delete('minecraft:natural_health_regeneration');
            if (player !== undefined && player.removed === undefined)
                runtime.remove(player.id, 'parity regeneration rule scenario complete');
        }
    }
};

const mobDropsRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'mob-drops-rule',
    java: 'A mob that dies drops its loot while mob_drops holds, a cow its beef, and nothing once the rule is off.',
    reference: 'Java LivingEntity.dropAllDeathLoot and the mob_drops game rule',
    subjects: () => [subject('game_rule', 'minecraft:mob_drops')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const { runtime, world } = realStack();
        const dropsOnDeath = (on: boolean) => {
            world.gameRules.set('minecraft:mob_drops', on);
            const cow = runtime.spawn('minecraft:cow', { x: 46_000.5, y: 64, z: 46_000.5 });
            if (cow === undefined) return undefined;
            const before = world.drops.length;
            runtime.damage({ target: cow.id, cause: 'self_destruct', amount: 1000, source: { route: 'command' } });
            const dropped = world.drops.slice(before).filter(({ item }) => item.identifier.endsWith('beef'));
            if (cow.removed === undefined) runtime.remove(cow.id, 'parity mob drops scenario complete');
            return dropped.length;
        };
        try {
            const on = dropsOnDeath(true);
            if (on === undefined) return 'the server spawned no cow';
            if (on === 0) return 'a cow dropped no beef with the rule on';
            return dropsOnDeath(false) === 0 ? undefined : 'a cow dropped beef with the rule off';
        } finally {
            world.gameRules.delete('minecraft:mob_drops');
        }
    }
};

const entityDropsRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'entity-drops-rule',
    java: 'A broken boat drops its boat item while entity_drops holds, and nothing once the rule is off.',
    reference: 'Java VehicleEntity.destroy and the entity_drops game rule',
    subjects: () => [subject('game_rule', 'minecraft:entity_drops')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const { runtime, world } = realStack();
        const dropsWhenBroken = (on: boolean) => {
            world.gameRules.set('minecraft:entity_drops', on);
            const boat = runtime.spawn('minecraft:boat', { x: 69_000.5, y: 64, z: 69_000.5 });
            if (boat === undefined) return undefined;
            const before = world.drops.length;
            for (let blow = 0; blow < 5 && boat.removed === undefined; blow++)
                runtime.damage({ target: boat.id, cause: 'entity_attack', amount: 20, source: { route: 'command' } });
            const broken = boat.removed !== undefined;
            if (!broken) runtime.remove(boat.id, 'parity entity drops scenario complete');
            return broken
                ? world.drops.slice(before).filter(({ item }) => item.identifier.endsWith('boat')).length
                : -1;
        };
        try {
            const on = dropsWhenBroken(true);
            if (on === undefined) return 'the server spawned no boat';
            if (on < 0) return 'the boat never broke';
            if (on === 0) return 'a broken boat dropped nothing with the rule on';
            return dropsWhenBroken(false) === 0 ? undefined : 'a broken boat dropped its item with the rule off';
        } finally {
            world.gameRules.delete('minecraft:entity_drops');
        }
    }
};

const crammingRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'entity-cramming-rule',
    java: 'A living body sharing its space with max_entity_cramming or more pushable bodies takes cramming damage now and then; fewer than that, or the rule at 0, leaves the crowd unhurt.',
    reference: 'Java LivingEntity.pushEntities and the max_entity_cramming game rule',
    subjects: () => [subject('game_rule', 'minecraft:max_entity_cramming')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        // The shared stack's random answers the same draw every time, and cramming rolls one in
        // four; a spread of draws lets the roll land as a live world's would.
        const { runtime, world } = buildRealStack(
            playingParityRelease(
                new TestEntityWorld({
                    random: Array.from({ length: 200_000 }, (_, index) => (index * 0.618_033_988_7) % 1)
                })
            )
        );
        const hurtIn = (pigs: number, rule: number | undefined, x: number) => {
            if (rule === undefined) world.gameRules.delete('minecraft:max_entity_cramming');
            else world.gameRules.set('minecraft:max_entity_cramming', rule);
            const crowd = Array.from({ length: pigs }, () => runtime.spawn('minecraft:pig', { x, y: 64, z: 47_000.5 }));
            for (let tick = 1; tick <= 40; tick++) runtime.tick(tick);
            const hurt = crowd.filter(
                (pig) =>
                    pig !== undefined &&
                    (pig.removed !== undefined || (pig.instance.attributes.get('health')?.current ?? 10) < 10)
            ).length;
            for (const pig of crowd)
                if (pig !== undefined && pig.removed === undefined)
                    runtime.remove(pig.id, 'parity cramming scenario complete');
            return hurt;
        };
        try {
            if (hurtIn(30, undefined, 47_000.5) === 0)
                return 'thirty pigs in one block went unhurt under the default rule';
            if (hurtIn(20, undefined, 47_010.5) > 0) return 'twenty pigs, under the default limit, were hurt';
            return hurtIn(30, 0, 47_020.5) > 0 ? 'thirty pigs were hurt with the rule at 0' : undefined;
        } finally {
            world.gameRules.delete('minecraft:max_entity_cramming');
        }
    }
};

const pearlsVanishRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'pearls-vanish-on-death-rule',
    java: 'The ender pearls a player threw vanish when the player dies while ender_pearls_vanish_on_death holds, and fly on once it is off.',
    reference: 'Java ThrownEnderpearl.tick and the ender_pearls_vanish_on_death game rule',
    subjects: () => [subject('game_rule', 'minecraft:ender_pearls_vanish_on_death')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const { runtime, world } = realStack();
        const pearlLeft = (on: boolean, x: number) => {
            world.gameRules.set('minecraft:ender_pearls_vanish_on_death', on);
            const player = runtime.spawn('minecraft:player', { x, y: 64, z: 50_000.5 });
            const pearl = runtime.spawn('minecraft:ender_pearl', { x, y: 80, z: 50_000.5 });
            if (player === undefined || pearl === undefined) return undefined;
            pearl.body.owner = player.id;
            runtime.damage({ target: player.id, cause: 'self_destruct', amount: 1000, source: { route: 'command' } });
            const left = pearl.removed === undefined;
            for (const entity of [player, pearl])
                if (entity.removed === undefined) runtime.remove(entity.id, 'parity pearl scenario complete');
            return left;
        };
        try {
            const on = pearlLeft(true, 50_000.5);
            if (on === undefined) return 'the server spawned no player or pearl';
            if (on) return "a dead player's pearl flew on with the rule on";
            return pearlLeft(false, 50_010.5) ? undefined : "a dead player's pearl vanished with the rule off";
        } finally {
            world.gameRules.delete('minecraft:ender_pearls_vanish_on_death');
        }
    }
};

const forgiveRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'forgive-dead-players-rule',
    java: 'A neutral mob angry at a player forgets the player and calms when the player dies, while forgive_dead_players holds, and stays angry once it is off.',
    reference: 'Java ServerPlayer.tellNeutralMobsThatIDied and the forgive_dead_players game rule',
    subjects: () => [subject('game_rule', 'minecraft:forgive_dead_players')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const { runtime, world } = realStack();
        const stillAngry = (on: boolean, x: number) => {
            world.gameRules.set('minecraft:forgive_dead_players', on);
            const player = runtime.spawn('minecraft:player', { x, y: 64, z: 51_000.5 });
            const piglin = runtime.spawn('minecraft:zombie_pigman', { x: x + 2, y: 64, z: 51_000.5 });
            if (player === undefined || piglin === undefined) return undefined;
            try {
                // The piglin's own angry group, aimed at the player, as a blow from a player adds it.
                const angry = [...piglin.instance.type.groups.keys()].filter((group) =>
                    piglin.instance.type.groups
                        .get(group)
                        ?.components.some((component) => component.name === 'minecraft:angry')
                );
                piglin.instance.applyEffects({ ...noEffects('parity.anger'), addGroups: angry });
                piglin.target = player.id;
                if (!piglin.instance.hasComponent('minecraft:angry')) return 'unprovoked';
                runtime.damage({
                    target: player.id,
                    cause: 'self_destruct',
                    amount: 1000,
                    source: { route: 'command' }
                });
                return piglin.target === player.id;
            } finally {
                for (const entity of [player, piglin])
                    if (entity.removed === undefined) runtime.remove(entity.id, 'parity forgive scenario complete');
            }
        };
        try {
            const on = stillAngry(true, 51_000.5);
            if (on === undefined) return 'the server spawned no player or zombified piglin';
            if (on === 'unprovoked') return "a zombified piglin's angry group did not anger it";
            if (on) return 'a zombified piglin stayed on a dead player with the rule on';
            return stillAngry(false, 51_100.5) === true
                ? undefined
                : 'a zombified piglin forgot a dead player with the rule off';
        } finally {
            world.gameRules.delete('minecraft:forgive_dead_players');
        }
    }
};

const tntExplodesRuleScenario: BehaviorScenario<GameplaySubject> = {
    name: 'tnt-explodes-rule',
    java: 'TNT that power reaches lights while tnt_explodes holds, and with the rule off it does not light at all: the block stays.',
    reference: 'Java TntBlock.prime and the tnt_explodes game rule',
    subjects: () => [subject('game_rule', 'minecraft:tnt_explodes')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const family = VANILLA_BLOCK_FAMILIES.find((candidate) => candidate.name === behaviorFor('minecraft:tnt'));
        if (family === undefined) return 'no family runs TNT';
        const at = { x: 0, y: 5, z: 0 };
        const lit = (on: boolean) => {
            const harness = bindFamily(family, 'minecraft:tnt');
            Object.assign(harness.dimension, { tntExplodes: () => on });
            harness.dimension.set(at, 'minecraft:tnt', { explode_bit: false });
            harness.redstone(at, 15);
            return harness.dimension.identifierAt(at) !== 'minecraft:tnt';
        };
        if (!lit(true)) return 'powered TNT did not light with the rule on';
        return lit(false) ? 'powered TNT lit with the rule off' : undefined;
    }
};

/** The `linear` value of an enchantment file's first effect of a component, read from the vanilla datapack. */
const javaEnchantmentLinear = (id: string, component: string): ((level: number) => number) | undefined => {
    const file = join(
        unpackVanillaDatapack(),
        'data',
        'minecraft',
        'enchantment',
        `${id.replace(/^minecraft:/, '')}.json`
    );
    // Parsed JSON boundary: a vanilla enchantment file.
    const data = JSON.parse(readFileSync(file, 'utf-8')) as {
        readonly effects?: Readonly<Record<string, ReadonlyArray<{ readonly effect?: { readonly value?: unknown } }>>>;
    };
    const value = data.effects?.[component]?.[0]?.effect?.value;
    if (typeof value === 'number') return () => value;
    if (typeof value !== 'object' || value === null) return undefined;
    const base = Reflect.get(value, 'base');
    const step = Reflect.get(value, 'per_level_above_first');
    return typeof base === 'number' && typeof step === 'number' ? (level) => base + step * (level - 1) : undefined;
};

/** Each damage enchantment, with a mob its bonus reaches. */
const MELEE_ENCHANTMENTS: Readonly<Record<string, string>> = {
    'minecraft:sharpness': 'minecraft:cow',
    'minecraft:smite': 'minecraft:zombie',
    'minecraft:bane_of_arthropods': 'minecraft:spider',
    'minecraft:impaling': 'minecraft:cod'
};

/** Each protection enchantment, with a cause it answers and one it does not, where there is one. */
const PROTECTION_ENCHANTMENTS: Readonly<Record<string, readonly [DamageCause, DamageCause | undefined]>> = {
    'minecraft:protection': [DamageCause.Attack, undefined],
    'minecraft:fire_protection': [DamageCause.Fire, DamageCause.Attack],
    'minecraft:blast_protection': [DamageCause.Explosion, DamageCause.Attack],
    'minecraft:projectile_protection': [DamageCause.Projectile, DamageCause.Attack],
    'minecraft:feather_falling': [DamageCause.Fall, DamageCause.Attack]
};

const placedAt = (type: string) => ({
    getType: () => type,
    getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 })
});

const enchantmentEffectScenario: BehaviorScenario<GameplaySubject> = {
    name: 'enchantment-damage-and-protection',
    java: "Knockback adds its file's knockback levels to a blow, each damage enchantment adds its file's damage at each level to a blow against the mobs it names and nothing against others, and each protection enchantment adds its file's protection at each level against the damage it names and nothing against other damage.",
    reference: 'Java EnchantmentHelper.modifyDamage and getDamageProtection over data/minecraft/enchantment',
    subjects: () =>
        [...Object.keys(MELEE_ENCHANTMENTS), ...Object.keys(PROTECTION_ENCHANTMENTS), 'minecraft:knockback'].map((id) =>
            subject('enchantment', id)
        ),
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: (entry) => {
        const id = entry.id.slice('enchantment/'.length);
        const content = serverContent();
        if (id === 'minecraft:knockback') {
            const java = javaEnchantmentLinear(id, 'minecraft:knockback');
            if (java === undefined) return 'the vanilla knockback file gives no linear knockback';
            for (let level = 1; level <= 2; level++) {
                const weapon = new Item({ name: 'minecraft:diamond_sword', enchantments: { [id]: level } });
                const levels = meleeEnchantmentBonus(
                    {
                        content,
                        weapon,
                        victim: placedAt('minecraft:cow'),
                        source: { cause: DamageCause.Attack, attacker: null, projectile: null }
                    },
                    7
                ).knockbackLevels;
                if (Math.abs(levels - java(level)) > 1e-6)
                    return `level ${level} adds ${levels} knockback, Java ${java(level)}`;
            }
            return undefined;
        }
        const reaches = MELEE_ENCHANTMENTS[id];
        if (reaches !== undefined) {
            const java = javaEnchantmentLinear(id, 'minecraft:damage');
            if (java === undefined) return `the vanilla ${id} file gives no linear damage`;
            for (let level = 1; level <= 5; level++) {
                const weapon = new Item({ name: 'minecraft:diamond_sword', enchantments: { [id]: level } });
                const bonusOn = (victim: string) =>
                    meleeEnchantmentBonus(
                        {
                            content,
                            weapon,
                            victim: placedAt(victim),
                            source: { cause: DamageCause.Attack, attacker: null, projectile: null }
                        },
                        7
                    ).damage;
                if (Math.abs(bonusOn(reaches) - java(level)) > 1e-6)
                    return `level ${level} adds ${bonusOn(reaches)} against ${reaches}, Java ${java(level)}`;
                if (id !== 'minecraft:sharpness' && bonusOn('minecraft:cow') !== 0)
                    return `level ${level} adds ${bonusOn('minecraft:cow')} against a cow, Java nothing`;
            }
            return undefined;
        }
        const causes = PROTECTION_ENCHANTMENTS[id];
        if (causes === undefined) return 'no case is recorded for this enchantment';
        const java = javaEnchantmentLinear(id, 'minecraft:damage_protection');
        if (java === undefined) return `the vanilla ${id} file gives no linear protection`;
        for (let level = 1; level <= 4; level++) {
            const equipment = {
                chest: new Item({ name: 'minecraft:diamond_chestplate', enchantments: { [id]: level } })
            };
            const against = (cause: DamageCause) =>
                enchantmentProtection({
                    content,
                    victim: placedAt('minecraft:player'),
                    equipment,
                    source: { cause, attacker: null, projectile: null }
                });
            if (Math.abs(against(causes[0]) - java(level)) > 1e-6)
                return `level ${level} protects ${against(causes[0])} against ${causes[0]}, Java ${java(level)}`;
            if (causes[1] !== undefined && against(causes[1]) !== 0)
                return `level ${level} protects ${against(causes[1])} against ${causes[1]}, Java nothing`;
        }
        return undefined;
    }
};

/**
 * Java's `LevelBasedValue` at a level, for the types the vanilla enchantment files use, written
 * apart from the server's reader so the two can be compared.
 */
const javaLevelValue = (value: unknown, level: number): number | undefined => {
    if (typeof value === 'number') return value;
    if (typeof value !== 'object' || value === null) return undefined;
    const field = (name: string): unknown => Reflect.get(value, name);
    switch (field('type')) {
        case 'minecraft:linear': {
            const base = field('base');
            const step = field('per_level_above_first');
            return typeof base === 'number' && typeof step === 'number' ? base + step * (level - 1) : undefined;
        }
        case 'minecraft:levels_squared': {
            const added = field('added');
            return typeof added === 'number' ? level * level + added : undefined;
        }
        case 'minecraft:clamped': {
            const inner = javaLevelValue(field('value'), level);
            const min = field('min');
            const max = field('max');
            return inner === undefined || typeof min !== 'number' || typeof max !== 'number'
                ? undefined
                : Math.min(Math.max(inner, min), max);
        }
        case 'minecraft:fraction': {
            const numerator = javaLevelValue(field('numerator'), level);
            const denominator = javaLevelValue(field('denominator'), level);
            return numerator === undefined || denominator === undefined || denominator === 0
                ? undefined
                : numerator / denominator;
        }
        case 'minecraft:lookup': {
            const values = field('values');
            if (!Array.isArray(values)) return undefined;
            return level <= values.length
                ? javaLevelValue(values[level - 1], level)
                : javaLevelValue(field('fallback'), level);
        }
        default:
            return undefined;
    }
};

/** The vanilla enchantment files that carry a `minecraft:attributes` effect. */
const attributeEnchantments = (): readonly string[] =>
    javaDatapackEntries('enchantment').filter((id) => {
        const file = join(
            unpackVanillaDatapack(),
            'data',
            'minecraft',
            'enchantment',
            `${id.replace(/^minecraft:/, '')}.json`
        );
        // Parsed JSON boundary: a vanilla enchantment file.
        const data = JSON.parse(readFileSync(file, 'utf-8')) as {
            readonly effects?: Readonly<Record<string, unknown>>;
        };
        return data.effects?.['minecraft:attributes'] !== undefined;
    });

const enchantmentAttributeScenario: BehaviorScenario<GameplaySubject> = {
    name: 'enchantment-attributes',
    java: "An enchantment with attribute effects adds, at each level, the amount its file's level-based value gives to the attribute it names, by the operation it names.",
    reference: 'Java EnchantmentAttributeEffect over data/minecraft/enchantment',
    subjects: () => attributeEnchantments().map((id) => subject('enchantment', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: (entry) => {
        const id = entry.id.slice('enchantment/'.length);
        const file = join(
            unpackVanillaDatapack(),
            'data',
            'minecraft',
            'enchantment',
            `${id.replace(/^minecraft:/, '')}.json`
        );
        // Parsed JSON boundary: a vanilla enchantment file.
        const data = JSON.parse(readFileSync(file, 'utf-8')) as {
            readonly max_level: number;
            readonly effects: { readonly 'minecraft:attributes': ReadonlyArray<Readonly<Record<string, unknown>>> };
        };
        const registry = serverContent().enchantments;
        for (let level = 1; level <= data.max_level; level++) {
            const stack = new Item({
                name: 'minecraft:diamond_boots',
                enchantments: { [id]: level }
            }).asPredicateStack();
            for (const effect of data.effects['minecraft:attributes']) {
                const attribute = effect['attribute'];
                const operation = effect['operation'];
                const java = javaLevelValue(effect['amount'], level);
                if (typeof attribute !== 'string' || java === undefined)
                    return `the vanilla file's ${String(attribute)} amount is not one this test reads`;
                const got = attributeContributionOf(registry, stack, attribute);
                const server =
                    operation === 'add_value'
                        ? got.addValue
                        : operation === 'add_multiplied_base'
                          ? got.addMultipliedBase
                          : got.addMultipliedTotal;
                if (Math.abs(server - java) > 1e-5)
                    return `level ${level} gives ${attribute} ${String(operation)} ${server}, Java ${java}`;
            }
        }
        return undefined;
    }
};

/**
 * Whether one `damage_immunity` entry's requirements match a damage type, for the one shape the
 * vanilla files write: a `damage_source_properties` over the type's tags. Undefined for any other.
 */
const javaImmunityMatches = (entry: unknown, type: string): boolean | undefined => {
    const requirements = field(entry, 'requirements');
    if (field(requirements, 'type') !== 'minecraft:damage_source_properties') return undefined;
    const tags = field(field(requirements, 'predicate'), 'tags');
    if (!Array.isArray(tags)) return undefined;
    return tags.every((test) => {
        const id = field(test, 'id');
        return typeof id === 'string' && loadJavaDamageTypeTag(id).has(type) === (field(test, 'expected') === true);
    });
};

/** The equipment slot a slot group names first, where the scenario puts the enchanted item. */
const SLOT_OF_GROUP: Readonly<Record<string, 'mainhand' | 'offhand' | 'feet' | 'legs' | 'chest' | 'head' | 'body'>> = {
    any: 'mainhand',
    mainhand: 'mainhand',
    hand: 'mainhand',
    offhand: 'offhand',
    feet: 'feet',
    legs: 'legs',
    chest: 'chest',
    head: 'head',
    armor: 'chest',
    body: 'body'
};

const enchantmentImmunityScenario: BehaviorScenario<GameplaySubject> = {
    name: 'enchantment-damage-immunity',
    java: "An enchantment with a damage_immunity effect spares whoever has it equipped in one of its slots every damage type its file's requirements match, and no other; Frost Walker spares its wearer a magma block's hot_floor.",
    reference:
        'Java LivingEntity.isInvulnerableTo, EnchantmentHelper.isImmuneToDamage and Enchantment.isImmuneToDamage over data/minecraft/enchantment; issue #4318',
    subjects: () =>
        javaDatapackEntries('enchantment')
            .filter((id) => field(field(loadJavaEnchantment(id), 'effects'), 'minecraft:damage_immunity') !== undefined)
            .map((id) => subject('enchantment', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: (entry) => {
        const id = entry.id.slice('enchantment/'.length);
        const data = loadJavaEnchantment(id);
        const entries = field(field(data, 'effects'), 'minecraft:damage_immunity');
        const slots = field(data, 'slots');
        const group = Array.isArray(slots) ? slots[0] : undefined;
        const slot = typeof group === 'string' ? SLOT_OF_GROUP[group] : undefined;
        if (!Array.isArray(entries) || slot === undefined)
            return "the vanilla file's slots are not ones this test reads";
        const content = serverContent();
        const item = new Item({ name: 'minecraft:diamond_boots', enchantments: { [id]: 1 } });
        for (const type of javaDatapackEntries('damage_type')) {
            const matches = entries.map((immunity) => javaImmunityMatches(immunity, type));
            if (matches.includes(undefined)) return "the vanilla file's requirements are not ones this test reads";
            const java = matches.includes(true);
            const immune = enchantmentImmunity({
                content,
                victim: placedAt('minecraft:player'),
                equipment: { [slot]: item },
                source: { cause: DamageCause.Generic, attacker: null, projectile: null, damageType: type }
            });
            if (immune !== java)
                return `in its ${slot} slot it ${immune ? 'spares' : 'does not spare'} ${type}, where Java ${java ? 'spares it' : 'does not'}`;
        }
        return undefined;
    }
};

const unbreakingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'unbreaking-chance',
    java: 'Unbreaking spares each point of wear at the chance its file gives at each level, one fraction for armor and another for everything else.',
    reference: 'Java RemoveBinomial over data/minecraft/enchantment/unbreaking.json',
    subjects: () => [subject('enchantment', 'minecraft:unbreaking')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const file = join(unpackVanillaDatapack(), 'data', 'minecraft', 'enchantment', 'unbreaking.json');
        // Parsed JSON boundary: a vanilla enchantment file.
        const data = JSON.parse(readFileSync(file, 'utf-8')) as {
            readonly max_level: number;
            readonly effects: {
                readonly 'minecraft:item_damage': ReadonlyArray<{
                    readonly effect: { readonly chance: unknown };
                    readonly requirements: { readonly type: string };
                }>;
            };
        };
        for (const entry of data.effects['minecraft:item_damage']) {
            const armor = entry.requirements.type !== 'minecraft:inverted';
            for (let level = 1; level <= data.max_level; level++) {
                const chance = javaLevelValue(entry.effect.chance, level);
                if (chance === undefined) return 'the vanilla unbreaking chance is not one this test reads';
                const spent = (draw: number) => applyUnbreaking(1, level, armor, () => draw);
                if (spent(chance - 1e-4) !== 0 || spent(chance + 1e-4) !== 1)
                    return `level ${level} ${armor ? 'armor' : 'gear'} spares wear at another chance than Java's ${chance}`;
            }
        }
        return undefined;
    }
};

/** A seeded stream of draws, mulberry32, for loot rolls a scenario wants to repeat exactly. */
const seededRandom = (seed: number) => {
    let state = seed >>> 0;
    const nextFloat = (): number => {
        state = (state + 0x6d_2b_79_f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
    return { nextFloat, nextInt: (bound: number) => Math.floor(nextFloat() * bound) };
};

const lootEnchantmentScenario: BehaviorScenario<GameplaySubject> = {
    name: 'silk-touch-and-fortune',
    java: "Silk touch takes diamond ore and stone themselves rather than a diamond and cobblestone; Fortune III multiplies diamond ore's one diamond by one plus max(0, nextInt(5) - 1), so 1 to 4 with a mean of 2.2.",
    reference: 'Java ApplyBonusCount ore_drops and the silk touch branches of data/minecraft/loot_table/blocks',
    subjects: () => ['minecraft:silk_touch', 'minecraft:fortune'].map((id) => subject('enchantment', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: (entry) => {
        const content = serverContent();
        const tool = (enchantments: Record<string, number>) =>
            new Item({ name: 'minecraft:diamond_pickaxe', enchantments }).asPredicateStack();
        const roll = (block: string, enchantments: Record<string, number>, random = seededRandom(7)) =>
            rollBlockDrops(content, { identifier: block, states: {} }, { tool: tool(enchantments), random });
        if (entry.id.endsWith('silk_touch')) {
            for (const [block, plain] of [
                ['minecraft:diamond_ore', 'diamond'],
                ['minecraft:stone', 'cobblestone']
            ] as const) {
                const silk = roll(block, { 'minecraft:silk_touch': 1 }).map((drop) => drop.identifier);
                if (!silk.some((name) => name === block)) return `silk touch on ${block} dropped ${silk.join(', ')}`;
                const bare = roll(block, {}).map((drop) => drop.identifier);
                if (!bare.some((name) => name.endsWith(plain)))
                    return `a plain pickaxe on ${block} dropped ${bare.join(', ')}`;
            }
            return undefined;
        }
        const random = seededRandom(11);
        const counts = Array.from({ length: 2000 }, () =>
            roll('minecraft:diamond_ore', { 'minecraft:fortune': 3 }, random)
                .filter((drop) => drop.identifier.endsWith('diamond'))
                .reduce((total, drop) => total + drop.count, 0)
        );
        const mean = counts.reduce((total, count) => total + count, 0) / counts.length;
        if (Math.min(...counts) !== 1 || Math.max(...counts) !== 4)
            return `Fortune III dropped ${Math.min(...counts)} to ${Math.max(...counts)} diamonds, Java 1 to 4`;
        return Math.abs(mean - 2.2) < 0.1 ? undefined : `Fortune III dropped ${mean} diamonds on average, Java 2.2`;
    }
};

const lootingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'looting-on-mob-loot',
    java: 'A zombie a player kills drops 0 to 2 rotten flesh, and Looting III adds round(3 times a uniform draw) more, so 0 to 5 with a mean of 2.5 against 1 without it.',
    reference: 'Java EnchantedCountIncreaseFunction over data/minecraft/loot_table/entities/zombie.json',
    subjects: () => [subject('enchantment', 'minecraft:looting')],
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: () => {
        const content = serverContent();
        const flesh = (enchantments: Record<string, number>, random: ReturnType<typeof seededRandom>) => {
            const sword = new Item({ name: 'minecraft:diamond_sword', enchantments });
            const player = {
                getType: () => 'minecraft:player',
                getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }),
                n: () => ({ getItemInHand: () => sword })
            };
            const damage = lootDamageSource(content, { cause: DamageCause.Attack, attacker: player, projectile: null });
            return rollMobDrops(content, 'minecraft:zombie', { ...(damage === undefined ? {} : { damage }), random })
                .filter((drop) => drop.identifier.endsWith('rotten_flesh'))
                .reduce((total, drop) => total + drop.count, 0);
        };
        const sample = (enchantments: Record<string, number>, seed: number) => {
            const random = seededRandom(seed);
            return Array.from({ length: 3000 }, () => flesh(enchantments, random));
        };
        const mean = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0) / counts.length;
        const bare = sample({}, 3);
        if (Math.abs(mean(bare) - 1) > 0.1) return `a plain kill dropped ${mean(bare)} rotten flesh on average, Java 1`;
        const looted = sample({ 'minecraft:looting': 3 }, 5);
        if (Math.max(...looted) !== 5 || Math.min(...looted) !== 0)
            return `Looting III dropped ${Math.min(...looted)} to ${Math.max(...looted)} rotten flesh, Java 0 to 5`;
        return Math.abs(mean(looted) - 2.5) < 0.1
            ? undefined
            : `Looting III dropped ${mean(looted)} on average, Java 2.5`;
    }
};

/** The entity an `enchanted_damage` requirement can name, which `Enchantment.damageContext` fills. */
const DAMAGE_CONTEXT_ENTITIES = ['this', 'attacker', 'direct_attacker'] as const;

const enchantmentDamageContextScenario: BehaviorScenario<GameplaySubject> = {
    name: 'enchantment-damage-context-player-flags',
    java: "A requirement in an enchantment's enchanted_damage context reads the entity hit, the attacker and the direct attacker as the entities themselves, so a minecraft:flags is_sneaking check matches a sneaking player in each of those places and not a standing one.",
    reference: 'Java Enchantment.damageContext and EntityFlagsPredicate.matches; issue #4324',
    subjects: () => [subject('mechanic', 'enchantment-damage-context')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const content = serverContent();
        const java = javaEnchantmentLinear('minecraft:protection', 'minecraft:damage_protection');
        if (java === undefined) return 'the vanilla protection file gives no linear protection';
        const vanilla = loadJavaEnchantment('minecraft:protection');
        const entries = field(field(vanilla, 'effects'), 'minecraft:damage_protection');
        if (!isRecord(vanilla) || !Array.isArray(entries))
            return 'the vanilla protection file has no damage_protection';

        const stack = realStack();
        const people = [enteredStorePlayer(stack), enteredStorePlayer(stack)];
        const [hit, hitter] = people.map(({ player }) => {
            const view: ViewableEntity = {
                getType: () => 'minecraft:player',
                getPosition: () => player.getPosition(),
                getPlayerState: () => viewablePlayerState(player)
            };
            return { player, view };
        });
        if (hit === undefined || hitter === undefined) return 'the stack entered no store players';
        try {
            for (const entity of DAMAGE_CONTEXT_ENTITIES) {
                // Vanilla Protection, with each entry also asking that `entity` sneaks: a datapack
                // edit, since no vanilla enchantment reads a player flag on a blow.
                const sneaky = {
                    ...vanilla,
                    effects: {
                        'minecraft:damage_protection': entries.map((entry: unknown) => ({
                            effect: field(entry, 'effect'),
                            requirements: {
                                type: 'minecraft:all_of',
                                terms: [
                                    field(entry, 'requirements'),
                                    {
                                        type: 'minecraft:entity_properties',
                                        entity,
                                        predicate: { 'minecraft:flags': { is_sneaking: true } }
                                    }
                                ]
                            }
                        }))
                    }
                };
                const parsed = parseEnchantment('minecraft:protection', sneaky);
                if (parsed.value === undefined) return `the edited protection file does not parse for ${entity}`;
                const sneakyContent = {
                    ...content,
                    enchantments: new EnchantmentRegistry({
                        definitions: [parsed.value],
                        items: content.enchantments.items
                    })
                };
                const sneaker = entity === 'this' ? hit.player : hitter.player;
                for (const sneaking of [true, false]) {
                    sneaker.getComponents().set('movement.sneaking', sneaking);
                    const protection = enchantmentProtection({
                        content: sneakyContent,
                        victim: hit.view,
                        equipment: {
                            chest: new Item({
                                name: 'minecraft:diamond_chestplate',
                                enchantments: { 'minecraft:protection': 4 }
                            })
                        },
                        source: { cause: DamageCause.Attack, attacker: hitter.view, projectile: null }
                    });
                    const expected = sneaking ? java(4) : 0;
                    if (Math.abs(protection - expected) > 1e-6)
                        return `a ${sneaking ? 'sneaking' : 'standing'} ${entity} gets ${protection} protection from an is_sneaking requirement, Java ${expected}`;
                }
                sneaker.getComponents().set('movement.sneaking', false);
            }
            return undefined;
        } finally {
            for (const { entity } of people)
                if (entity.removed === undefined)
                    stack.runtime.remove(entity.id, 'parity damage context scenario complete');
        }
    }
};

const postAttackScenario: BehaviorScenario<GameplaySubject> = {
    name: 'post-attack-enchantments',
    java: "A landed blow from a Fire Aspect weapon sets the victim alight for its file's 4 seconds a level, and Thorns on the victim's armor hurts the attacker for 1 to 5 at a chance of 15 percent a level.",
    reference:
        'Java EnchantmentHelper.doPostAttackEffects over data/minecraft/enchantment fire_aspect.json and thorns.json',
    subjects: () => ['minecraft:fire_aspect', 'minecraft:thorns'].map((id) => subject('enchantment', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['effect'],
    run: (entry) => {
        const content = serverContent();
        const source = { cause: DamageCause.Attack, attacker: null, projectile: null };
        if (entry.id.endsWith('fire_aspect')) {
            for (const level of [1, 2]) {
                const weapon = new Item({
                    name: 'minecraft:diamond_sword',
                    enchantments: { 'minecraft:fire_aspect': level }
                });
                const runs = meleePostAttackEffects({ content, weapon, victim: placedAt('minecraft:zombie'), source });
                const ignite = runs.find((run) => run.effect.type === 'ignite');
                if (ignite === undefined || ignite.affected !== 'victim')
                    return `Fire Aspect ${level} set nothing alight`;
                if (ignite.effect.type === 'ignite' && ignite.effect.duration !== 4 * level)
                    return `Fire Aspect ${level} burns ${ignite.effect.duration} seconds, Java ${4 * level}`;
            }
            return undefined;
        }
        const chest = new Item({ name: 'minecraft:diamond_chestplate', enchantments: { 'minecraft:thorns': 3 } });
        let hits = 0;
        const trials = 4000;
        const random = seededRandom(13);
        for (let trial = 0; trial < trials; trial++) {
            const runs = meleePostAttackEffects(
                {
                    content,
                    weapon: undefined,
                    victim: placedAt('minecraft:player'),
                    victimEquipment: { chest },
                    source
                },
                random
            );
            const hurt = runs.find((run) => run.effect.type === 'damage_entity');
            if (hurt === undefined) continue;
            if (hurt.affected !== 'attacker') return 'Thorns hurt someone other than the attacker';
            if (hurt.effect.type === 'damage_entity' && (hurt.effect.minDamage !== 1 || hurt.effect.maxDamage !== 5))
                return `Thorns hurts for ${hurt.effect.minDamage} to ${hurt.effect.maxDamage}, Java 1 to 5`;
            hits++;
        }
        return Math.abs(hits / trials - 0.45) < 0.04
            ? undefined
            : `Thorns III hurt the attacker ${hits / trials} of the time, Java 0.45`;
    }
};

const fishingScenario: BehaviorScenario<GameplaySubject> = {
    name: 'fishing',
    java: 'A fishing rod casts a hook that bites after a wait Lure shortens, and reels in a catch from the fishing loot tables that Luck of the Sea improves.',
    reference: 'Java FishingRodItem.use and FishingHook',
    subjects: () => [
        subject('mechanic', 'fishing'),
        subject('enchantment', 'minecraft:lure'),
        subject('enchantment', 'minecraft:luck_of_the_sea')
    ],
    idOf: (entry) => entry.id,
    aspects: (entry) => (entry.id.startsWith('mechanic/') ? ['behavior'] : ['effect']),
    classify: () => ({
        kind: 'defect',
        reason: 'The server has no fishing system: a fishing rod asks for the fishing action and nothing performs it.',
        reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4010'
    }),
    run: () => (isUnwrittenItemAction('fishing') ? 'the server performs no fishing action' : undefined)
};

const totemScenario: BehaviorScenario<GameplaySubject> = {
    name: 'totem-saves-its-holder',
    java: 'A lethal blow that does not bypass invulnerability leaves a living entity holding a totem of undying alive at 1 health with Regeneration, Absorption and Fire Resistance, and uses the totem; the void still kills.',
    reference: 'Java LivingEntity.checkTotemDeathProtection and the totem_of_undying death_protection component',
    subjects: () => [subject('mechanic', 'totem')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime } = realStack();
        // A pig rather than an undead mob, which Java's `canBeAffected` keeps from Regeneration.
        const holdingTotem = (x: number) => {
            const pig = runtime.spawn('minecraft:pig', { x, y: 64, z: 54_000.5 });
            pig?.body.inventory.setEquipment('mainhand', new Item({ name: 'minecraft:totem_of_undying' }));
            return pig;
        };
        const saved = holdingTotem(54_000.5);
        const voided = holdingTotem(54_010.5);
        try {
            if (saved === undefined || voided === undefined) return 'the server spawned no pig';
            const outcome = runtime.damage({
                target: saved.id,
                cause: 'entity_attack',
                amount: 40,
                source: { route: 'command' }
            });
            if (outcome.committed && outcome.died) return 'the holder died with a totem in hand';
            const health = saved.instance.attributes.get('health')?.current;
            if (health !== 1) return `the holder was left at ${String(health)} health, Java 1`;
            for (const effect of ['minecraft:regeneration', 'minecraft:absorption', 'minecraft:fire_resistance'])
                if (!saved.body.statusEffects.has(effect)) return `the saved holder has no ${effect}`;
            if (saved.body.inventory.equipment('mainhand') !== null) return 'the totem was not used up';
            const fall = runtime.damage({ target: voided.id, cause: 'void', amount: 40, source: { route: 'void' } });
            return fall.committed && fall.died ? undefined : 'a totem saved its holder from the void';
        } finally {
            for (const pig of [saved, voided])
                if (pig !== undefined && pig.removed === undefined)
                    runtime.remove(pig.id, 'parity totem scenario complete');
        }
    }
};

/** Java's `Player.hurtServer` scaling of a mob's blow, per difficulty. */
const JAVA_DIFFICULTY_SCALING: Readonly<Record<Difficulty, (amount: number) => number>> = {
    peaceful: () => 0,
    easy: (amount) => Math.min(amount / 2 + 1, amount),
    normal: (amount) => amount,
    hard: (amount) => (amount * 3) / 2
};

const difficultyScenario: BehaviorScenario<GameplaySubject> = {
    name: 'mob-blow-difficulty',
    java: "A mob's blow to a player is 0 on Peaceful, min(d / 2 + 1, d) on Easy, d on Normal and 1.5 d on Hard, unrounded.",
    reference:
        'Java Player.hurtServer and DamageSource.scalesWithDifficulty; data/minecraft/damage_type/mob_attack.json',
    subjects: () => [subject('mechanic', 'difficulty')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const { runtime, world } = realStack();
        const player = runtime.spawn('minecraft:player', { x: 42_000.5, y: 64, z: 42_000.5 });
        const zombie = runtime.spawn('minecraft:zombie', { x: 42_002.5, y: 64, z: 42_000.5 });
        const before = world.difficulty;
        try {
            if (player === undefined || zombie === undefined) return 'the server spawned no player or zombie';
            for (const difficulty of javaDifficulties) {
                world.difficulty = difficulty;
                for (const amount of [1, 3, 7]) {
                    player.instance.attributes.set('health', 20);
                    runtime.damage({
                        target: player.id,
                        attacker: zombie.id,
                        cause: 'entity_attack',
                        amount,
                        source: { route: 'command' }
                    });
                    const taken = 20 - (player.instance.attributes.get('health')?.current ?? 20);
                    const java = JAVA_DIFFICULTY_SCALING[difficulty](amount);
                    if (Math.abs(taken - java) > 1e-6) {
                        return `a zombie's ${amount} takes ${taken} on ${difficulty}, Java ${java}`;
                    }
                }
            }
            return undefined;
        } finally {
            world.difficulty = before;
            for (const entity of [player, zombie]) {
                if (entity !== undefined && entity.removed === undefined)
                    runtime.remove(entity.id, 'parity difficulty scenario complete');
            }
        }
    }
};

let advertised: ReadonlySet<string> | undefined;

/** The ids of the recipes the server advertises to a joining client, which are the ones a client can make. */
const advertisedRecipes = (): ReadonlySet<string> => {
    if (advertised !== undefined) return advertised;
    // Every id a crafting or smithing entry carries, with the Java recipes it stands for.
    const { recipesByNetId } = buildNetworkContentPayloads(serverContent());
    advertised = new Set([...recipesByNetId.values()].flat());
    return advertised;
};

/** One stack of an ingredient's first item, which any matcher must accept. */
const stackOf = (ingredient: Ingredient | null | undefined): RecipeItemStack | null => {
    const id = ingredient?.items[0];
    return id === undefined ? null : { id, count: 1 };
};

/** The input a player gives a recipe's station: its own ingredients, laid out as the recipe asks. */
const inputFor = (recipe: Recipe): RecipeInput | undefined => {
    const ingredients = recipeIngredients(recipe);
    switch (recipe.type) {
        case 'minecraft:crafting_shaped':
            return {
                station: 'crafting',
                grid: {
                    width: recipe.pattern.width,
                    height: recipe.pattern.height,
                    slots: recipe.pattern.cells.map(stackOf)
                }
            };
        case 'minecraft:crafting_shapeless':
            return {
                station: 'crafting',
                grid: { width: 3, height: 3, slots: Array.from({ length: 9 }, (_, slot) => stackOf(ingredients[slot])) }
            };
        case 'minecraft:smelting':
        case 'minecraft:blasting':
        case 'minecraft:smoking':
        case 'minecraft:campfire_cooking':
        case 'minecraft:stonecutting':
            return { station: STATION_BY_TYPE[recipe.type], item: stackOf(ingredients[0]) };
        case 'minecraft:smithing_transform':
            return {
                station: 'smithing',
                template: stackOf(ingredients[0]),
                base: stackOf(ingredients[1]),
                addition: stackOf(ingredients[2])
            };
        default:
            return undefined;
    }
};

/**
 * Java fills the recipe book from the `recipes/` advancements: each one rewards the recipe it is
 * named for, and `ServerRecipeBook.addRecipes` skips a recipe whose `isSpecial` is true. So the
 * recipes the server lets into the book are exactly the ones an advancement rewards.
 */
const recipeBookScenario: BehaviorScenario<GameplaySubject> = {
    name: 'recipe-book-unlocks',
    java: 'Every recipe the book can hold is rewarded by an advancement, and no advancement rewards one it cannot.',
    reference: 'Java ServerRecipeBook.addRecipes and Recipe.isSpecial; data/minecraft/advancement/recipes',
    subjects: () => [subject('mechanic', 'recipe-book')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        const content = serverContent();
        const rewarded = new Set(
            javaDatapackEntries('advancement').flatMap((id) => content.advancements.get(id)?.rewards.recipes ?? [])
        );
        const learnable = content.recipes.recipes.filter(isLearnableRecipe).map((recipe) => recipe.id);
        const unrewarded = learnable.filter((id) => !rewarded.has(id));
        const unlearnable = [...rewarded].filter((id) => {
            const recipe = content.recipes.get(id);
            return recipe === undefined || !isLearnableRecipe(recipe);
        });
        if (unrewarded.length > 0) return `no advancement rewards ${unrewarded.slice(0, 5).join(', ')}`;
        if (unlearnable.length > 0) return `the book refuses the rewarded ${unlearnable.slice(0, 5).join(', ')}`;
        return undefined;
    }
};

/** The `recipes/` advancement that unlocks oak planks once the player holds a log. */
const OAK_PLANKS_ADVANCEMENT = 'minecraft:recipes/building_blocks/oak_planks';

/** Each recipe-from-a-slot run's player name, since the recipe book is kept by it. */
let slotRunPlayer = 0;

/**
 * A player whose inventory raises advancement triggers as a session's does, over the real
 * content, with the recipe book a join loads.
 */
const advancingPlayer = () => {
    const content = serverContent();
    const inventory = new HumanInventory();
    const server = stub<Server>({ getContent: () => content, getJavaEnglish: () => new Map() });
    const world = stub<World>({ getViewers: () => [], getServer: () => server });
    const position = () => stub<Position>({ getX: () => 0, getY: () => 64, getZ: () => 0 });
    const player: PlayerSession = sessionOnPrototype({
        getType: () => 'minecraft:player',
        getName: () => `slots-${slotRunPlayer++}`,
        getXUID: () => null,
        getPosition: position,
        getServer: () => server,
        getWorld: () => world,
        getInventory: () => inventory,
        getEquipment: () => ({}),
        getStatusEffects: () => [],
        gamemode: 0,
        isSneaking: () => false,
        isFlying: () => false,
        getFood: () => 20,
        getSaturation: () => 5
    });
    loadAdvancements(player.keyed(), undefined);
    loadRecipeBook(player.keyed(), [], undefined, () => []);
    // No unit is open, so each write raises at once.
    inventory.observe({ slot: advancementSlotWatcher(player, (work) => work()), handSlot: () => {} });
    return { player, inventory };
};

/**
 * Java raises `inventory_changed` from `ServerPlayer`'s container listener for each slot of the
 * player's `Inventory` that changes, whatever changed it. So an ingredient taken out of a chest
 * or a furnace's output unlocks its recipe, and one carried on the cursor does not yet.
 */
const recipeFromSlotScenario: BehaviorScenario<GameplaySubject> = {
    name: 'recipe-book-from-any-slot',
    java: "An ingredient reaching any slot of the player's inventory, armor or offhand unlocks its recipe; one on the cursor or in the ender chest does not.",
    reference: 'Java ServerPlayer.containerListener and InventoryChangeTrigger.trigger',
    subjects: () => [subject('mechanic', 'recipe-book')],
    idOf: (entry) => entry.id,
    aspects: () => ['behavior'],
    run: () => {
        if (serverContent().advancements.get(OAK_PLANKS_ADVANCEMENT) === undefined)
            return `the server loaded no ${OAK_PLANKS_ADVANCEMENT}`;
        const log = () => new Item({ name: 'minecraft:oak_log' });
        const unlocked = (player: PlayerSession): boolean => {
            const book = recipeBookOf(player.keyed());
            forgetRecipeBook(player.keyed());
            return book.includes('minecraft:oak_planks');
        };

        for (const container of ['cursor', 'ender_chest'] as const) {
            const { player, inventory } = advancingPlayer();
            inventory.container(container).set(0, log());
            if (unlocked(player)) return `a log in the ${container} unlocked oak planks`;
        }
        for (const container of ['inventory', 'armor', 'offhand'] as const) {
            const { player, inventory } = advancingPlayer();
            inventory.container(container).set(0, log());
            if (!unlocked(player)) return `a log in the ${container} left oak planks locked`;
        }
        return undefined;
    }
};

/** The stations whose recipes a Bedrock client makes from the recipe list the server advertises. */
const ADVERTISED_STATIONS: ReadonlySet<string> = new Set(['crafting', 'stonecutting', 'smithing']);

const recipeScenario: BehaviorScenario<GameplaySubject> = {
    name: 'recipe-crafts',
    java: "A player makes each recipe at its station from the recipe's own ingredients and gets its result.",
    reference: 'Java 26.3 data/minecraft/recipe and RecipeManager.getRecipeFor',
    subjects: () => javaDatapackEntries('recipe').map((id) => subject('recipe', id)),
    idOf: (entry) => entry.id,
    aspects: () => ['crafts'],
    classify: () => ({
        kind: 'defect',
        reason: 'The server advertises no recipe of this kind to the client, so no player can make it.',
        reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/3690'
    }),
    run: (entry) => {
        const id = entry.id.slice('recipe/'.length);
        const content = serverContent();
        const recipe = content.recipes.get(id);
        if (recipe === undefined) return 'the server loaded no such recipe';
        if (ADVERTISED_STATIONS.has(recipe.station) && !advertisedRecipes().has(id)) {
            return `the server does not advertise it to the client, so no player can make it (${recipe.type})`;
        }
        const input = inputFor(recipe);
        // A recipe whose result depends on what goes in, such as a firework star or a dyed
        // armor piece, has no input of its own to try; being advertised is all a row can check.
        if (input === undefined) return undefined;
        const wanted = recipeResult(recipe);
        const matches = content.recipes.matchAll(input);
        if (matches.length === 0) return 'its own ingredients match no recipe on the server';
        // A stonecutter offers every recipe its input matches; every other station makes the first.
        const made = recipe.station === 'stonecutting' ? matches : matches.slice(0, 1);
        const right = made.some(
            (match) =>
                match.recipe.id === id ||
                (match.result.id === wanted?.id && match.result.count === (wanted?.count ?? 1))
        );
        return right
            ? undefined
            : `its own ingredients make ${made.map((match) => `${match.result.count} ${match.result.id}`).join(' or ')}, Java ${wanted?.count ?? 1} ${wanted?.id ?? 'nothing'}`;
    }
};

describeFamily(
    FAMILIES.gameplayMechanics,
    [REFERENCES.javaWorldgenData, REFERENCES.bedrockBehaviorPack, REFERENCES.javaServerJar],
    () => {
        it('runs each Java game rule and villager profession on the server', { timeout: 180_000 }, () => {
            const rows = measureScenarios(
                FAMILIES.gameplayMechanics,
                import.meta.filename,
                scenarioGroup([gameRuleScenario]),
                scenarioGroup([professionScenario]),
                scenarioGroup(playerScenarios),
                scenarioGroup([recipeScenario]),
                scenarioGroup([recipeBookScenario, recipeFromSlotScenario]),
                scenarioGroup([explorationMapScenario]),
                scenarioGroup([mapScenario]),
                scenarioGroup([fallDamageScenario]),
                scenarioGroup([elytraFlightScenario]),
                scenarioGroup([drowningScenario]),
                scenarioGroup([burningScenario]),
                scenarioGroup(effectScenarios),
                scenarioGroup(missingStationScenarios),
                scenarioGroup([knockbackScenario]),
                scenarioGroup([suffocationScenario]),
                scenarioGroup([weatherScenario]),
                scenarioGroup([freezingScenario]),
                scenarioGroup([anvilScenario]),
                scenarioGroup([smithingScenario]),
                scenarioGroup([mobGriefingScenario]),
                scenarioGroup([randomTickScenario]),
                scenarioGroup([shieldScenario]),
                scenarioGroup([pvpScenario]),
                scenarioGroup([enchantingScenario]),
                scenarioGroup([stationScenario]),
                scenarioGroup([craftRemainderScenario]),
                scenarioGroup([hurtExhaustionScenario]),
                scenarioGroup([difficultyScenario]),
                scenarioGroup([damageTypeScenario]),
                scenarioGroup([damageRuleScenario]),
                scenarioGroup([regenerationRuleScenario]),
                scenarioGroup([mobDropsRuleScenario]),
                scenarioGroup([entityDropsRuleScenario]),
                scenarioGroup([crammingRuleScenario]),
                scenarioGroup([pearlsVanishRuleScenario]),
                scenarioGroup([forgiveRuleScenario]),
                scenarioGroup([tntExplodesRuleScenario]),
                scenarioGroup([enchantmentEffectScenario]),
                scenarioGroup([enchantmentAttributeScenario]),
                scenarioGroup([enchantmentImmunityScenario]),
                scenarioGroup([enchantmentDamageContextScenario]),
                scenarioGroup([unbreakingScenario]),
                scenarioGroup([lootEnchantmentScenario]),
                scenarioGroup([lootingScenario]),
                scenarioGroup([postAttackScenario]),
                scenarioGroup([fishingScenario]),
                scenarioGroup([totemScenario]),
                scenarioGroup(experienceOrbScenarios),
                scenarioGroup(thunderScenarios),
                scenarioGroup(itemEntityScenarios),
                scenarioGroup(furnaceExperienceScenarios),
                scenarioGroup(furnaceShiftClickScenarios),
                scenarioGroup(brewingScenarios),
                scenarioGroup([scoreboardCriterionScenario]),
                scenarioGroup([advancementGrantingScenario])
            );

            reportCoverage(
                FAMILIES.gameplayMechanics,
                import.meta.filename,
                javaGameplayUniverse(),
                rows,
                'No scenario compares this Java gameplay with the server.',
                gameplayAspects
            );

            expect(
                rows.some((row) => row.id === 'game-rule:minecraft:keep_inventory' && row.difference === undefined)
            ).toBe(true);
        });
    },
    { tags: ['real-data'] }
);
