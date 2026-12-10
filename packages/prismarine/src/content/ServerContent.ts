/**
 * The composition root: every content registry the server runs on, built
 * once from one pack stack.
 *
 * Twenty packages each own one domain and none of them knows the others
 * exist. This module is the only place that does. It loads the stack,
 * registers the vanilla behavior families against the world adapter,
 * resolves each domain's definitions into types, and flattens the hot
 * per-state columns, in the one order those steps allow.
 */
import { itemTypesTable } from '@jsprismarine/items/tables';
import { createHash } from 'node:crypto';

import { AdvancementEngine, parseAdvancement } from '@jsprismarine/advancements';
import {
    item_tags,
    java_entity_attributes,
    java_entity_goals,
    java_entity_navigation
} from '@jsprismarine/bedrock-data';
import { registerVanillaBlockBehaviors } from '@jsprismarine/block-behaviors';
import type { BlockHooks } from '@jsprismarine/blocks';
import type { BlockState, BlockTable, BlockType } from '@jsprismarine/blocks';
import { BlockPalette, flattenBlockStates, resolveBlocks, vanillaBlockPalette } from '@jsprismarine/blocks';
import { BehaviorRegistry, Registry } from '@jsprismarine/content';
import type { Diagnostic } from '@jsprismarine/content';
import { EnchantmentRegistry, createEnchantmentView, parseEnchantment } from '@jsprismarine/enchantments';
import { EntityTypes } from '@jsprismarine/entities';
import type { EntityType, JavaNavigationSource, JavaStatSource } from '@jsprismarine/entities';
import { BrainMobRegistry, registerBrainMobs } from '@jsprismarine/entity-brains';
import { createGoalEntityRegistry } from '@jsprismarine/entity-goals';
import type { EntityComponentRegistry } from '@jsprismarine/entities';
import { deferredItemFactory, registerVanillaItemBehaviors } from '@jsprismarine/item-behaviors';
import type { ItemFacts, ItemHooks, ItemRegistry, ItemType } from '@jsprismarine/items';
import type { BedrockItemTags } from '@jsprismarine/items';
import { flattenItemFacts, loadItemTypes, maxDamage, maxStackSize, vanillaItemDefinitions } from '@jsprismarine/items';
import { defaultItemStackOps } from '@jsprismarine/predicates';
import type { ItemStackOps, ReferenceResolver } from '@jsprismarine/predicates';
import { LootRegistry, bedrockLootTables, javaLootTables } from '@jsprismarine/loot';
import { createPackIdentifierResolver, javaItemToBedrock } from '@jsprismarine/mapping';
import { javaRecipesFromBedrock } from '../crafting/bedrockRecipes';
import type { MaterialReduction } from '../crafting/bedrockRecipes';
import { dyeFireworkRgb, dyeTextureRgb } from '../item/dyeColors';
import { load as loadPacks } from '@jsprismarine/packs';
import type { Definition, Definitions, IdentifierResolver } from '@jsprismarine/packs';
import { loadRecipes } from '@jsprismarine/recipes';
import type { RecipeBook } from '@jsprismarine/recipes';
import { parseSpawnRule } from '@jsprismarine/spawning';
import type { SpawnRule } from '@jsprismarine/spawning';
import { parseTradeTable } from '@jsprismarine/trading';
import type { TradeTable } from '@jsprismarine/trading';

import type { ContentOptions } from './ContentOptions';
import { entityOverlayPackPath, resolvePackStack } from './packStack';
import type { ResolvedPackStack } from './packStack';
import { DEFAULT_JAVA_DATA_TARGET } from '@jsprismarine/packs/javaDataTarget';
import type { JavaDataTarget } from '@jsprismarine/packs/javaDataTarget';
import { parseBlockTransformers } from '../item/blockTransformers';
import type { BlockTransformerRegistry } from '../item/blockTransformers';
import { buildContentTags, contentResolver } from './tags';
import type { ContentTags } from './tags';
import { bedrockEntityTypeTagsFor } from './entityTypeTags';
import { javaBlockTagsForBedrock, javaItemTagsForBedrock } from './javaTags';
import { checkIdentifiers } from './unmappedIdentifiers';
import { RegionalDifficultyView } from '../entity/regionalDifficulty';
import { registerScriptComponentBehaviors, ScriptComponentBridge } from '../scripting/scriptComponents';
import { advancementRewards } from '../advancement/rewards';
import { unwiredWorldSource } from './world/unwired';
import { contentWorldViews } from './world/views';
import type { ContentWorldViews } from './world/views';
import { javaAirSupplies, withJavaAirSupply } from '../entity/javaAirSupply';
import { javaGoalRulings, withJavaGoals } from '../entity/javaGoals';
import { javaBabyFoods, withJavaBabyFood } from '../entity/javaBabyFood';
import { brainGoalsOf, withBrainGoals } from '../entity/brainGoals';
import { withoutMountPathing } from '../entity/data/riderControl';
import { withJavaComponentRules } from '../entity/javaComponentRules';
import { isRecord } from '@jsprismarine/entities';
import { javaSpawnRulings, withJavaSpawnEvents } from '../entity/javaSpawnEvents';
import { javaBreedingFoods, withJavaBreedingFood } from '../entity/javaBreedingFood';
import { javaGoalOverlay } from '../entity/javaGoalArguments';
import { withJavaComponentTuning } from '../entity/javaComponentTuning';
import { withJavaLlamaStrength } from '../entity/javaLlamaStrength';
import { withJavaSkeletonHorseSaddle } from '../entity/javaSkeletonHorseSaddle';
import { withJavaCamelHuskLead } from '../entity/javaCamelHuskLead';
import { withBuiltInComponents } from '../entity/builtInComponents';
import { FALLBACK_PLAYER_FILE, PLAYER_IDENTIFIER, withPlayerOverlay } from '../entity/playerOverlay';
import { PrismarineContentErrors } from '@jsprismarine/errors/prismarine/content';
import { NOTHING_WITHHELD } from './withheldContent';
import type { WithheldContent } from './withheldContent';

/** The resolved block domain. */
export interface ServerContentBlocks {
    /** The dense runtime id per state, which indexes {@link ServerContentBlocks.table}. */
    readonly palette: BlockPalette;
    /** One resolved type per block identifier. */
    readonly types: ReadonlyMap<string, BlockType>;
    /** One entry per palette state, in runtime id order. */
    readonly states: readonly BlockState[];
    /** The flattened hot columns, each a typed array indexed by runtime id. */
    readonly table: BlockTable;
    /** The 49 vanilla behavior families, plus whatever a plugin added before the build. */
    readonly behaviors: BehaviorRegistry<BlockHooks>;
}

/** The resolved item domain. */
export interface ServerContentItems {
    /** The registry, with a dense id per item identifier. */
    readonly registry: ItemRegistry;
    /** One resolved type per item identifier. */
    readonly types: ReadonlyMap<string, ItemType>;
    /** Bedrock tags from the captured catalog and loaded item definitions. */
    readonly tags: BedrockItemTags;
    /** The flattened hot columns, each a typed array indexed by the registry id. */
    readonly facts: ItemFacts;
    /** The 47 vanilla behavior families. */
    readonly behaviors: BehaviorRegistry<ItemHooks>;
}

/** The resolved entity domain. */
export interface ServerContentEntities {
    /** The registry, with a dense id per entity identifier. */
    readonly registry: Registry<EntityType>;
    /** The loaded types, which also spawn instances. */
    readonly types: EntityTypes;
    /** The component registry, with all 170 goals registered ahead of the reference components. */
    readonly components: EntityComponentRegistry;
    /** The twenty Java brain mobs, whose behavior has no data form in either edition. */
    readonly brains: BrainMobRegistry;
    /** Java's attribute suppliers for the stats the server decides. */
    readonly javaStats?: JavaStatSource;
    /** Java's navigation classes, path costs, and pushability for each mob. */
    readonly javaNavigation?: JavaNavigationSource;
    /**
     * Each entity file as its pack wrote it, before the Java overlays, by identifier: what a
     * script's entity components read, as on a Bedrock Dedicated Server.
     */
    readonly packData?: ReadonlyMap<string, unknown>;
}

/**
 * Every content registry the server runs on.
 *
 * Built once at startup and replaced whole by a reload. Hold a key or a
 * `Holder`, never a numeric id: ids are positional and a rebuild renumbers
 * them from zero.
 */
export interface ServerContent {
    /** SHA-256 of the effective definition files and built-in content tables used by this build. */
    readonly contentFingerprint: string;
    /** Whether invalid content made the build fail instead of being reported as diagnostics. */
    readonly strict: boolean;
    /** The vanilla content the build left out, because `protocol-content` holds the world to an older release. */
    readonly withheld: WithheldContent;
    /**
     * The Java release the stack's datapacks were loaded for. A level records its data version in
     * `level.dat` and refuses to open under an older one.
     */
    readonly javaTarget: JavaDataTarget;
    /** The composed pack stack, before any domain resolved it. */
    readonly definitions: Definitions;
    /** Everything the load and every resolve reported, in build order. */
    readonly diagnostics: readonly Diagnostic[];
    /** The nine world interfaces the content packages were built against. */
    readonly world: ContentWorldViews;
    readonly blocks: ServerContentBlocks;
    readonly items: ServerContentItems;
    readonly entities: ServerContentEntities;
    /** Java's recipe grammar, with net ids assigned in registry order. */
    readonly recipes: RecipeBook;
    /**
     * The behavior packs' material reduction recipes, in Bedrock's own item names. They break an
     * item into Education Edition elements, which Java has no items for, so they stay out of
     * {@link recipes} and only the crafting packet carries them.
     */
    readonly materialReductions: readonly MaterialReduction[];
    /** Java's loot tables, compiled on first roll. */
    readonly loot: LootRegistry;
    /**
     * Bedrock's loot tables, compiled on first roll, which is what a mob
     * spawns holding: `minecraft:equipment.table` names one of these.
     *
     * Separate from {@link ServerContent.loot} because a registry reads one
     * dialect, and these are the behavior pack's own files rather than a
     * datapack's.
     */
    readonly equipmentLoot: LootRegistry;
    /**
     * The difficulty {@link ServerContent.equipmentLoot}'s `random_regional_difficulty_chance`
     * and `random_difficulty_chance` read. A spawn roll sets the place it rolls for through
     * {@link RegionalDifficultyView.during}; any other roll sees normal difficulty in a fully
     * ramped region.
     */
    readonly equipmentDifficulty: RegionalDifficultyView;
    /** Java's advancements, with their trigger graph built. */
    readonly advancements: AdvancementEngine;
    /** Java's enchantments and their effect components. */
    readonly enchantments: EnchantmentRegistry;
    /** Bedrock's spawn rules, one per parsed `spawn_rules/` file. */
    readonly spawnRules: readonly SpawnRule[];
    /** Java's `block_transformer` registry: what an axe strips, a shovel paths and a hoe tills. */
    readonly blockTransformers: BlockTransformerRegistry;
    /**
     * Where the custom components the content's blocks and items name send their hooks, which
     * behavior pack scripts bind once they have registered the components. Absent in content
     * built without it, which raises no such hook.
     */
    readonly scriptComponents?: ScriptComponentBridge;
    /** Bedrock's trade tables, keyed by the pack-relative path a villager names. */
    readonly tradeTables: ReadonlyMap<string, TradeTable>;
    /** Bedrock's biome definitions, unparsed, keyed by identifier. */
    readonly biomes: Registry<Definition>;
    /** Bedrock's feature definitions, unparsed, keyed by identifier. */
    readonly features: Registry<Definition>;
    /** Bedrock's feature rules, unparsed, keyed by identifier. */
    readonly featureRules: Registry<Definition>;
    /**
     * Structure definitions, unparsed.
     *
     * Empty for now: the templates are NBT rather than JSON and
     * `@jsprismarine/packs` routes no structure registry yet, so the world
     * subsystem reads them itself. The registry is declared so the seam does
     * not move once it does.
     */
    readonly structures: Registry<Definition>;
    /** Every tag file in the stack, merged by Java Edition's rule and split by tagged registry. */
    readonly tags: ContentTags;
}

/**
 * Compiles every table a loot registry holds and restates what it reported in
 * the shared report shape.
 *
 * `@jsprismarine/loot` reports against a table id and a field path, the way
 * `@jsprismarine/recipes` does, so the pack and the file on disk are looked up
 * here from the registry the tables were loaded into.
 *
 * Nothing here is an error for the vanilla stack: over 1447 Java tables it
 * reports nothing at all, and over 309 Bedrock tables it reports 1484 reviewed
 * gaps, each naming what a roll comes out without. An error means a pack
 * carries grammar nobody has reviewed, which is what `content-strict` refuses.
 *
 * @param registry - The registry to drain. It is validated here, so a strict
 *   one throws rather than returning.
 * @param files - The loader's records for those tables, for the pack and path.
 * @throws {import('@jsprismarine/loot').LootGrammarError} In strict mode, when a table reported an error.
 */
const lootDiagnostics = (registry: LootRegistry, files: ReadonlyMap<string, Definition>): readonly Diagnostic[] => {
    registry.validate();

    return registry.findings.map((finding) => ({
        severity: finding.severity,
        code: finding.severity === 'error' ? 'loot.invalid' : 'loot.unapplied',
        pack: files.get(finding.id)?.pack ?? registry.dialect,
        path: files.get(finding.id)?.path,
        message: `${finding.path}: ${finding.message}`
    }));
};

/** Builds a `Registry<Definition>` straight from one of the loaded registries. */
const registryOf = (name: string, definitions: ReadonlyMap<string, Definition>): Registry<Definition> => {
    const registry = new Registry<Definition>(name);
    registry.rebuild(definitions);
    return registry;
};

/** Stable JSON for the effective runtime data; object and map insertion order cannot change it. */
const stableContentData = (value: unknown, ancestors = new WeakSet<object>()): unknown => {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        return value;
    }
    if (typeof value === 'undefined') return '[undefined]';
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'function') return '[function]';
    if (typeof value !== 'object') return String(value);
    if (ancestors.has(value)) return `[cycle:${value.constructor.name}]`;

    ancestors.add(value);
    let normalized: unknown;
    if (Array.isArray(value)) {
        normalized = value.map((entry) => stableContentData(entry, ancestors));
    } else if (value instanceof Map) {
        normalized = {
            type: 'Map',
            entries: [...value]
                .map(
                    ([key, entry]) => [stableContentData(key, ancestors), stableContentData(entry, ancestors)] as const
                )
                .sort(([left], [right]) => {
                    const leftKey = JSON.stringify(left) ?? '';
                    const rightKey = JSON.stringify(right) ?? '';
                    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
                })
        };
    } else if (value instanceof Set) {
        normalized = [...value]
            .map((entry) => stableContentData(entry, ancestors))
            .sort((left, right) => {
                const leftKey = JSON.stringify(left) ?? '';
                const rightKey = JSON.stringify(right) ?? '';
                return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
            });
    } else {
        const entries: [string, unknown][] = [];
        for (const key of Object.keys(value).sort()) {
            const property = Object.getOwnPropertyDescriptor(value, key);
            if (property !== undefined && 'value' in property) entries.push([key, property.value]);
        }
        normalized = Object.fromEntries(entries.map(([key, entry]) => [key, stableContentData(entry, ancestors)]));
    }
    ancestors.delete(value);
    return normalized;
};

/** Hashes data files after pack composition plus the repository-owned tables they resolve against. */
const fingerprintContent = (input: unknown): string =>
    createHash('sha256')
        .update(JSON.stringify(stableContentData(input)))
        .digest('hex');

/** The definitions with the withheld blocks, items and entity types left out. */
const withholdDefinitions = (definitions: Definitions, withheld: WithheldContent): Definitions => {
    const without = (registry: ReadonlyMap<string, Definition>, names: ReadonlySet<string>) =>
        new Map([...registry].filter(([identifier]) => !names.has(identifier)));
    return {
        ...definitions,
        blocks: without(definitions.blocks, withheld.blocks),
        items: without(definitions.items, withheld.items),
        entities: without(definitions.entities, withheld.entities)
    };
};

/** The palette without the withheld blocks, or the same palette when none are. */
const withholdBlocks = (palette: BlockPalette, withheld: WithheldContent | undefined): BlockPalette => {
    if (withheld === undefined || !palette.entries.some(({ identifier }) => withheld.blocks.has(identifier))) {
        return palette;
    }
    return new BlockPalette(
        palette.entries
            .filter(({ identifier }) => !withheld.blocks.has(identifier))
            .map(({ identifier, model }) => [identifier, model] as const)
    );
};

/**
 * Builds every content registry from a pack stack.
 *
 * The order is forced by what each step needs. The behavior families are
 * registered before their domain resolves, because resolution attaches them;
 * the item factory is deferred and bound afterwards, because the families
 * are registered before the item registry they build stacks from exists; and
 * the goals are registered before the reference entity components, because
 * the component registration skips names that are already taken and the
 * goals are the implementations the server wants.
 *
 * @throws {import('@jsprismarine/packs').PackLoadError} In strict mode, when
 *   the pack stack reports an error.
 * @throws {import('./unmappedIdentifiers').UnmappedIdentifierError} In strict
 *   mode, when a Java identifier the stack references has no Bedrock mapping
 *   and no reviewed loss entry.
 * @throws {import('@jsprismarine/blocks').BlockLoadError} In strict mode,
 *   when a block definition does not resolve.
 * @throws {import('@jsprismarine/loot').LootGrammarError} In strict mode, when
 *   a loot table carries grammar this server has no reviewed entry for.
 */
export const buildServerContent = (options: ContentOptions = {}): ServerContent => {
    const strict = options.strict ?? false;
    const diagnostics: Diagnostic[] = [];

    const resolved: ResolvedPackStack = options.stack
        ? { stack: options.stack, diagnostics: [] }
        : resolvePackStack(options.packs);
    diagnostics.push(...resolved.diagnostics);
    const javaTarget = resolved.java ?? DEFAULT_JAVA_DATA_TARGET;

    // Custom loaders may use a different validator or cache format and must opt into caching themselves.
    const loaded = (options.load ?? loadPacks)(
        resolved.stack,
        options.load === undefined && resolved.cache !== undefined
            ? { strict, cache: resolved.cache, java: javaTarget }
            : { strict, java: javaTarget }
    );
    diagnostics.push(...loaded.diagnostics);
    const withheld = options.withheld;
    const definitions = withheld === undefined ? loaded.definitions : withholdDefinitions(loaded.definitions, withheld);

    // Plan section 5's rule: a Java identifier with no Bedrock mapping and no
    // reviewed loss stops a strict build here, before any domain resolves
    // around the hole it would leave.
    const identifierResolver = options.identifiers ?? createPackIdentifierResolver();
    diagnostics.push(...checkIdentifiers(definitions, { strict, resolver: identifierResolver }));

    const blockPalette = withholdBlocks(options.blockPalette ?? vanillaBlockPalette(), withheld);
    const itemDefinitions = [...(options.itemDefinitions ?? vanillaItemDefinitions())].filter(
        (definition) => withheld?.items.has(definition.identifier) !== true
    );
    const blockIdentifiers = new Set([
        ...blockPalette.entries.map((entry) => entry.identifier),
        ...definitions.blocks.keys()
    ]);
    const itemIdentifiers = new Set([
        ...itemDefinitions.map((definition) => definition.identifier),
        ...definitions.items.keys()
    ]);
    const tags = buildContentTags(definitions.tags, (registry, identifier) =>
        isKnownTagMember(registry, identifier, definitions, identifierResolver, blockIdentifiers, itemIdentifiers)
    );

    // The world views read the built content, and the behavior families read the world, so the
    // two are tied together before either exists. `built` closes the loop: nothing dereferences
    // it until a hook runs, which is after this function has returned.
    let built: ServerContent | undefined;
    const world = contentWorldViews(options.world ?? unwiredWorldSource({ seed: options.seed }), () => {
        if (!built) throw new PrismarineContentErrors.ContentWorldReadDuringBuild();
        return built;
    });

    const blockBehaviors = new BehaviorRegistry<BlockHooks>();
    registerVanillaBlockBehaviors(blockBehaviors, world.blockWorld);
    const itemBehaviors = new BehaviorRegistry<ItemHooks>();
    const scriptComponents = new ScriptComponentBridge();
    registerScriptComponentBehaviors({ blocks: blockBehaviors, items: itemBehaviors }, scriptComponents);
    const blocks = resolveBlocks(definitions.blocks.values(), {
        behaviors: blockBehaviors,
        statePalette: blockPalette,
        javaTags: (identifier, values) => javaBlockTagsForBedrock(tags, identifier, values),
        strict
    });
    diagnostics.push(...blocks.diagnostics);

    const itemFactory = deferredItemFactory();
    registerVanillaItemBehaviors(itemBehaviors, { world: world.itemActions, items: itemFactory });
    const items = loadItemTypes({
        behaviors: itemBehaviors,
        definitions: itemDefinitions,
        bedrockDefinitions: definitions.items.values(),
        bedrockTags: item_tags,
        javaTags: (identifier) => javaItemTagsForBedrock(tags, identifier),
        strict
    });
    itemFactory.bind(items.registry);
    diagnostics.push(...items.diagnostics);

    diagnostics.push(...tags.diagnostics);

    const entityComponents = createGoalEntityRegistry({ world: (entity) => world.goalWorld(entity) });
    const entityTypes = new EntityTypes({
        components: entityComponents,
        tagLookup: (identifier) => bedrockEntityTypeTagsFor(tags, identifier)
    });
    // A stack that declares no player still gets one, since every live player is an entity.
    const playerFallback = definitions.entities.has(PLAYER_IDENTIFIER)
        ? []
        : [{ pack: 'jsprismarine:player', path: 'entities/player.json', data: FALLBACK_PLAYER_FILE }];
    const breedingFoods = javaBreedingFoods(tags);
    const babyFoods = javaBabyFoods(tags);
    const airSupplies = javaAirSupplies();
    const goalRulings = javaGoalRulings();
    const entityFiles = [...definitions.entities.values(), ...playerFallback];
    const brains = new BrainMobRegistry();
    registerBrainMobs(brains);
    const withJavaGoalArguments = javaGoalOverlay(
        entityFiles.map((definition) => definition.data),
        {
            goals: java_entity_goals,
            attributes: java_entity_attributes,
            tags,
            brainOnly: new Set(brains.all.filter((brain) => !brain.alsoRunsGoals).map((brain) => brain.id))
        }
    );
    const brainGoals = brainGoalsOf(brains.all);

    // The entity overlay's own files, read apart from the stack, because a later pack's file for
    // the same type replaced the overlay's in it and the type's host component went with it.
    const entityOverlay = entityOverlayPackPath();
    const builtInEntities = new Map(
        resolved.stack.some((source) => source.kind === 'directory' && source.path === entityOverlay)
            ? [
                  ...loadPacks([{ kind: 'directory', path: entityOverlay }], { java: javaTarget }).definitions.entities
              ].map(([identifier, definition]) => [identifier, definition.data] as const)
            : []
    );

    const spawnRulings = javaSpawnRulings();
    // Java's rules written over each vanilla entity file as it loads, applied in this order: each
    // overlay sees the file the ones before it wrote, so a later, more specific ruling wins.
    const overlays: readonly ((data: unknown) => unknown)[] = [
        withBuiltInComponents(builtInEntities),
        withPlayerOverlay,
        withJavaSkeletonHorseSaddle,
        withJavaCamelHuskLead,
        withJavaLlamaStrength,
        (data) => withJavaBreedingFood(data, breedingFoods),
        (data) => withJavaBabyFood(data, babyFoods),
        (data) => withJavaAirSupply(data, airSupplies),
        withJavaComponentTuning,
        withJavaComponentRules,
        (data) => withBrainGoals(data, brainGoals),
        withoutMountPathing,
        withJavaGoalArguments,
        (data) => withJavaGoals(data, goalRulings),
        (data) => withJavaSpawnEvents(data, spawnRulings)
    ];
    diagnostics.push(
        ...entityTypes.load(
            entityFiles.map((definition) => ({
                pack: definition.pack,
                path: definition.path,
                data: overlays.reduce((data, overlay) => overlay(data), definition.data)
            }))
        )
    );

    // The loader wraps each file in a record carrying its pack and path; the recipe grammar
    // reads the file itself. A behavior pack's Bedrock recipes are restated in Java's grammar
    // and go in after the datapacks', so one that reuses a Java recipe's identifier replaces
    // it. Tags go in because without them every `#tag` ingredient parses as accepting nothing.
    // The durability lookup is what lets two worn tools repair each other, and the two dye
    // tables are what dyed armor and a firework star take their colors from.
    const recipeFiles = new Map<string, { readonly data: unknown; readonly source: Definition }>();
    for (const [id, source] of definitions.recipesJava) recipeFiles.set(id, { data: source.data, source });
    const bedrockRecipes = javaRecipesFromBedrock(definitions.recipes, diagnostics, (tag) =>
        items.bedrockTags.has(tag) ? items.bedrockTags.members(tag) : undefined
    );
    for (const { id, data, source } of bedrockRecipes.recipes) recipeFiles.set(id, { data, source });
    // A material reduction names Bedrock items straight, so it is checked against the item
    // registry here rather than by the Java recipe grammar.
    const materialReductions = bedrockRecipes.materialReductions.filter((reduction) => {
        const unknown = [reduction.input.identifier, ...reduction.outputs.map((output) => output.identifier)].filter(
            (identifier) => items.registry.idOf(identifier) === undefined
        );
        for (const identifier of unknown) {
            diagnostics.push({
                severity: 'error',
                code: 'recipe.invalid',
                pack: reduction.source.pack,
                path: reduction.source.path,
                message: `${reduction.id} names ${identifier}, which is not an item`
            });
        }
        return unknown.length === 0;
    });
    const recipes = loadRecipes(
        [...recipeFiles].map(([id, file]) => [id, file.data] as const),
        {
            tags: (registry, tag) => (tags.has(registry, tag) ? tags.members(registry, tag) : undefined),
            maxDamageOf: (javaId) => {
                const mapped = javaItemToBedrock(javaId);
                if (mapped.kind === 'unknown') return undefined;
                const limit = items.types.get(mapped.bedrock.identifier)?.params(maxDamage);
                return limit === undefined || limit <= 0 ? undefined : limit;
            },
            dyeColorRgb: dyeTextureRgb,
            dyeFireworkRgb,
            // What a craft or a brew leaves of a milk bucket or a dragon's breath, which Java
            // sets in code and the item table reads out of the server jar.
            remainderOf: (javaId) => itemTypesTable.craftRemainders[javaId]
        }
    );
    // `@jsprismarine/recipes` reports against the recipe id and a field path rather than
    // against a pack and a file, so its findings are restated in the shared report shape.
    for (const entry of recipes.diagnostics) {
        diagnostics.push({
            severity: entry.severity,
            code: 'recipe.invalid',
            pack: recipeFiles.get(entry.recipeId)?.source.pack ?? entry.recipeId,
            path: recipeFiles.get(entry.recipeId)?.source.path,
            message: `${entry.recipeId} ${entry.path}: ${entry.message}`
        });
    }

    // What lets a `#tag` inside a criterion or a `supported_items` expand.
    // Without it `#minecraft:stone_tool_materials` in `story/mine_stone`
    // matches nothing, which is most of the advancement corpus: nearly every
    // item predicate in it names a tag rather than an item.
    const resolver = contentResolver(definitions, tags);

    const enchantments = new EnchantmentRegistry({
        definitions: parseEnchantments(definitions.enchantments, resolver, diagnostics),
        tags: enchantmentTagsFor(tags),
        items: { tagsOf: itemTagIndex(tags) }
    });

    // The three seams a loot table reaches that no pack states. Without the
    // enchantment view `enchant_randomly` and `enchant_with_levels` report and
    // leave the stack bare across 25 vanilla tables, and without the item
    // limits a rolled count clamps to 64 whatever the item is. `structures`
    // and `mapIds` stay out: an `exploration_map` searches the world the roll
    // happens in, so it asks the roll's level view (`lootLevelOf`) rather
    // than this server-wide registry.
    const javaLootDefinitions = javaLootTables(definitions.lootTablesJava);
    const bedrockLootDefinitions = bedrockLootTables(definitions.lootTables);
    const loot = new LootRegistry(
        { ...definitions, lootTables: javaLootDefinitions },
        {
            worldSeed: options.seed ?? 0n,
            enchantments: (random) => createEnchantmentView(enchantments, { random }),
            items: itemStackOpsFor(items.types),
            strict
        }
    );

    // The same evaluator over the behavior pack's own tables, which is what a
    // mob spawns holding. Two registries rather than one because a registry
    // reads one dialect, and which dialect is a member of the source rather
    // than a word sitting beside it: `javaLootTables` over this map is the
    // mistake that armed 2000 zombies of 2000, and it no longer compiles.
    const equipmentDifficulty = new RegionalDifficultyView();
    const equipmentLoot = new LootRegistry(
        { ...definitions, lootTables: bedrockLootDefinitions },
        { worldSeed: options.seed ?? 0n, items: itemStackOpsFor(items.types), difficulty: equipmentDifficulty, strict }
    );

    // Both registries compile every table here rather than at the first chest,
    // which is the only thing that makes `strict` mean anything for loot: a
    // table nobody rolls reports nothing, so a strict build that waits for a
    // roll refuses at a random later moment or never. Draining them is also
    // what puts the dialect's reviewed gaps in the content report.
    diagnostics.push(...lootDiagnostics(loot, definitions.lootTablesJava));
    diagnostics.push(...lootDiagnostics(equipmentLoot, definitions.lootTables));

    // The engine evaluates loot conditions, so it needs the same views a loot
    // roll does. Without `items` the `count` of an item predicate and the slot
    // counts of `inventory_changed` report instead of answering; without
    // `enchantments` an `enchantments` item predicate does. The reward hooks
    // are bound in `src/advancement/rewards.ts`, which is where a player can
    // be found again behind the `EntityView` the hook is handed.
    const advancements = new AdvancementEngine({
        items: itemStackOpsFor(items.types),
        enchantments: createEnchantmentView(enchantments),
        rewards: advancementRewards()
    });
    advancements.load(parseAdvancements(definitions.advancements, resolver, diagnostics));

    const effectiveTags = tags.registries.map((registry) => [
        registry,
        tags.tags(registry).map((id) => [id, tags.members(registry, id)])
    ]);
    const contentFingerprint = fingerprintContent({
        version: 1,
        definitions,
        blockPalette: blockPalette.entries.map((entry) => [entry.identifier, entry.firstRuntimeId, entry.model.states]),
        itemDefinitions,
        bedrockItemTags: item_tags,
        javaEntityAttributes: java_entity_attributes,
        javaEntityNavigation: java_entity_navigation,
        javaEntityGoals: java_entity_goals,
        javaLootDefinitions,
        bedrockLootDefinitions,
        effectiveTags,
        resolvedBlockStates: blocks.states.map((state) => ({
            identifier: state.type.identifier,
            index: state.index,
            runtimeId: state.runtimeId,
            values: state.values,
            permutations: state.permutations,
            tags: state.tags,
            javaTags: state.javaTags
        })),
        itemIdentifiers: [...items.registry.keys()],
        entityIdentifiers: [...entityTypes.registry.keys()]
    });

    const content: ServerContent = {
        contentFingerprint,
        strict,
        withheld: withheld ?? NOTHING_WITHHELD,
        javaTarget,
        definitions,
        diagnostics,
        world,
        blocks: {
            palette: blocks.palette,
            types: blocks.types,
            states: blocks.states,
            table: flattenBlockStates(blocks),
            behaviors: blockBehaviors
        },
        items: {
            registry: items.registry,
            types: items.types,
            tags: items.bedrockTags,
            facts: flattenItemFacts(items.registry),
            behaviors: itemBehaviors
        },
        entities: {
            registry: entityTypes.registry,
            types: entityTypes,
            components: entityComponents,
            brains,
            javaStats: java_entity_attributes,
            javaNavigation: java_entity_navigation,
            packData: new Map(
                entityFiles.flatMap(({ data }) => {
                    const body = isRecord(data) ? data['minecraft:entity'] : undefined;
                    const description = isRecord(body) ? body.description : undefined;
                    const identifier = isRecord(description) ? description.identifier : undefined;
                    return typeof identifier === 'string' ? [[identifier, data] as const] : [];
                })
            )
        },
        recipes: recipes.book,
        materialReductions,
        loot,
        equipmentLoot,
        equipmentDifficulty,
        advancements,
        enchantments,
        spawnRules: parseSpawnRules(definitions.spawnRules, diagnostics),
        blockTransformers: parseBlockTransformers(definitions.blockTransformers),
        tradeTables: parseTradeTables(definitions.tradeTables, diagnostics),
        biomes: registryOf('biomes', definitions.biomes),
        features: registryOf('features', definitions.features),
        featureRules: registryOf('feature_rules', definitions.featureRules),
        structures: registryOf('structures', new Map()),
        tags,
        scriptComponents
    };

    built = content;
    return content;
};

/**
 * Rebinds the seed-dependent loot streams on a snapshot of the resolved content registries.
 *
 * Blocks, items, entities, recipes, behaviors, and world views stay shared with the snapshot.
 * Loot registries are rebuilt because their named random streams are keyed by the current world
 * seed; compiling them here also preserves strict validation before the server starts.
 *
 * @param snapshot - Resolved content captured with a rebindable world source.
 * @param seed - The seed used for this server's loot sequences.
 * @returns A content object that reuses the snapshot registries and owns fresh loot streams.
 */
export const rebindServerContentSeed = (snapshot: ServerContent, seed: bigint): ServerContent => {
    const javaLoot = new LootRegistry(
        { ...snapshot.definitions, lootTables: javaLootTables(snapshot.definitions.lootTablesJava) },
        {
            worldSeed: seed,
            enchantments: (random) => createEnchantmentView(snapshot.enchantments, { random }),
            items: itemStackOpsFor(snapshot.items.types),
            strict: snapshot.strict
        }
    );
    const equipmentLoot = new LootRegistry(
        { ...snapshot.definitions, lootTables: bedrockLootTables(snapshot.definitions.lootTables) },
        {
            worldSeed: seed,
            items: itemStackOpsFor(snapshot.items.types),
            difficulty: snapshot.equipmentDifficulty,
            strict: snapshot.strict
        }
    );
    javaLoot.validate();
    equipmentLoot.validate();

    return { ...snapshot, loot: javaLoot, equipmentLoot };
};

/**
 * The predicate grammar's stack operations, answering the two per-item limits
 * out of the resolved item types instead of the package's 64-and-indestructible
 * defaults.
 *
 * `inventory_changed` counts full slots with `maxStackSize` and the anvil reads
 * `maxDamage`, so a default of 64 for an ender pearl and 0 for a pickaxe is the
 * difference between those answering and answering wrong.
 */
const itemStackOpsFor = (types: ReadonlyMap<string, ItemType>): ItemStackOps => ({
    ...defaultItemStackOps,
    maxStackSize: (stack) => types.get(stack.id)?.params(maxStackSize) ?? DEFAULT_MAX_STACK_SIZE,
    maxDamage: (stack) => types.get(stack.id)?.params(maxDamage) ?? 0
});

/** What an item that names no `minecraft:max_stack_size` stacks to, which is Java's default. */
const DEFAULT_MAX_STACK_SIZE = 64;

/** Parses every advancement file, reporting rather than throwing on a bad one. */
const parseAdvancements = (
    definitions: ReadonlyMap<string, Definition>,
    resolver: ReferenceResolver,
    diagnostics: Diagnostic[]
) => {
    const parsed = [];
    for (const [id, definition] of definitions) {
        const result = parseAdvancement(id, definition.data, { resolver });
        for (const entry of result.diagnostics) {
            diagnostics.push({
                severity: 'error',
                code: 'advancement.invalid',
                pack: definition.pack,
                path: definition.path,
                message: `${entry.path}: ${entry.message}`
            });
        }
        if (result.value) parsed.push(result.value);
    }
    return parsed;
};

/** Parses every enchantment file, reporting rather than throwing on a bad one. */
const parseEnchantments = (
    definitions: ReadonlyMap<string, Definition>,
    resolver: ReferenceResolver,
    diagnostics: Diagnostic[]
) => {
    const parsed = [];
    for (const [id, definition] of definitions) {
        const result = parseEnchantment(id, definition.data, { resolver });
        for (const entry of result.diagnostics) {
            diagnostics.push({
                severity: 'error',
                code: 'enchantment.invalid',
                pack: definition.pack,
                path: definition.path,
                message: `${entry.path}: ${entry.message}`
            });
        }
        parsed.push(result.value);
    }
    return parsed;
};

/**
 * The merged `enchantment` tags, which are what `EnchantmentRegistry.tags`
 * holds: `in_enchanting_table`, `treasure`, `curse` and the twelve others that
 * carry behavior no enchantment file states about itself.
 *
 * These used to be built from the `item` registry instead, which put every
 * item tag under a name no enchantment tag has. `membersOf` then found nothing
 * for `in_enchanting_table`, so an enchanting table drew from an empty pool.
 */
const enchantmentTagsFor = (tags: ContentTags): ReadonlyMap<string, readonly string[]> =>
    new Map(tags.tags('enchantment').map((tag) => [tag, tags.members('enchantment', tag)]));

/** Whether one loaded content domain or the Java registry census declares this tag member. */
const isKnownTagMember = (
    registry: string,
    identifier: string,
    definitions: Definitions,
    resolver: IdentifierResolver,
    blocks: ReadonlySet<string>,
    items: ReadonlySet<string>
): boolean => {
    const declared = (() => {
        switch (registry) {
            case 'block':
                return blocks.has(identifier);
            case 'item':
                return items.has(identifier);
            case 'entity_type':
                return definitions.entities.has(identifier);
            case 'enchantment':
                return definitions.enchantments.has(identifier);
            case 'damage_type':
                return definitions.damageTypes.has(identifier);
            case 'worldgen/biome':
                return definitions.biomes.has(identifier);
            case 'loot_table':
                return definitions.lootTablesJava.has(identifier);
            case 'recipe':
                return definitions.recipesJava.has(identifier);
            case 'advancement':
                return definitions.advancements.has(identifier);
            case 'predicate':
                return definitions.predicates.has(identifier);
            case 'item_modifier':
                return definitions.itemModifiers.has(identifier);
            case 'slot_source':
                return definitions.slotSources.has(identifier);
            case 'block_sound_set':
                return definitions.blockSoundSets.has(identifier);
            case 'function':
                return definitions.functions.has(identifier);
            default:
                return undefined;
        }
    })();
    if (declared === true) return true;
    if (declared === false && !identifier.startsWith('minecraft:')) return false;
    return resolver.resolve(registry, identifier) !== 'unknown';
};

/**
 * Item id to the `item` tags it carries, inverted once per content build.
 *
 * This is `ItemView.tagsOf`, the seam that decides whether an enchantment
 * supports a stack at all: every vanilla `supported_items` names a
 * `#minecraft:enchantable/...` tag rather than listing items, so without it
 * `registry.supports` answers false for all 43 enchantments.
 */
const itemTagIndex = (tags: ContentTags): ((itemId: string) => readonly string[]) => {
    let index: Map<string, string[]> | undefined;
    return (itemId) => {
        if (index === undefined) {
            index = new Map();
            for (const tag of tags.tags('item')) {
                for (const member of tags.members('item', tag)) {
                    const held = index.get(member);
                    if (held) held.push(tag);
                    else index.set(member, [tag]);
                }
            }
        }
        return index.get(itemId) ?? [];
    };
};

/** Parses every spawn rule file, reporting rather than throwing on a bad one. */
const parseSpawnRules = (definitions: ReadonlyMap<string, Definition>, diagnostics: Diagnostic[]): SpawnRule[] => {
    const rules: SpawnRule[] = [];
    for (const definition of definitions.values()) {
        const rule = parseSpawnRule(definition.data, {
            pack: definition.pack,
            path: definition.path,
            report: (diagnostic) => diagnostics.push(diagnostic)
        });
        if (rule) rules.push(rule);
    }
    return rules;
};

/** Parses every trade table, keyed by the pack-relative path a villager's component names. */
const parseTradeTables = (
    definitions: ReadonlyMap<string, Definition>,
    diagnostics: Diagnostic[]
): ReadonlyMap<string, TradeTable> => {
    const tables = new Map<string, TradeTable>();
    for (const [identifier, definition] of definitions) {
        const table = parseTradeTable(definition.data, {
            pack: definition.pack,
            path: definition.path,
            report: (diagnostic) => diagnostics.push(diagnostic)
        });
        if (table) tables.set(identifier, table);
    }
    return tables;
};
