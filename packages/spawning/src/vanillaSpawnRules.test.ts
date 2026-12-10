import type { Diagnostic } from '@jsprismarine/entities';
import { evaluateFilter } from '@jsprismarine/entities';
import { parseLenientJson, readBrarchive } from '@jsprismarine/packs';
import { seededRandom } from '@jsprismarine/predicates';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { reportProgress } from '../../../.test/reportProgress';

import { spawnFilterContext } from './conditions';
import { SPAWN_CONSTANTS } from './constants';
import { isRecord } from './isRecord';
import type { SpawnRule } from './rules';
import { SPAWN_RULE_COMPONENTS, parseSpawnRule } from './rules';
import { Spawner } from './spawner';
import type { SpawnPosition, SpawnSiteFlag, SpawnWorld } from './world';

/**
 * Runs the package over the real vanilla spawn rules.
 *
 * It needs the Bedrock Dedicated Server zip or the bedrock-samples checkout
 * that `pnpm --filter @jsprismarine/bedrock-data run fetch:sources` caches, so
 * it only runs with JSP_VANILLA_SPAWN_RULES set. Extracted game files are
 * untrusted input: nothing here executes them, and the lenient JSON parser is
 * the only thing that reads them, because several vanilla spawn rules carry
 * `//` comments.
 */

const enabled = !!process.env.JSP_VANILLA_SPAWN_RULES;

const cacheRoot = join(import.meta.dirname, '..', '..', '..', 'node_modules', '.cache', 'jsprismarine');

const decoder = new TextDecoder();

/**
 * The `behavior_packs` folders of each unpacked BDS in the cache. `JSP_VANILLA_BEHAVIOR_PACK`,
 * which `scripts/real-data-env.mts` points at the default protocol's pinned server, comes first,
 * so the suite reads the pack the server runs rather than whichever version sorts first.
 */
const bedrockServerPackFolders = (): readonly string[] => {
    const root = join(cacheRoot, 'bds');
    const cached = existsSync(root)
        ? readdirSync(root).map((version) => join(root, version, 'unpacked', 'behavior_packs'))
        : [];
    const pinned = process.env.JSP_VANILLA_BEHAVIOR_PACK;
    return pinned === undefined || pinned === '' ? cached : [pinned, ...cached];
};

/** The `vanilla*` layer folders of an unpacked BDS, in the order the engine composes them. */
const bedrockServerLayers = (): readonly string[] => {
    for (const packs of bedrockServerPackFolders()) {
        if (!existsSync(packs)) continue;
        const layers = readdirSync(packs)
            .filter((name) => name === 'vanilla' || name.startsWith('vanilla_'))
            .filter((name) => statSync(join(packs, name)).isDirectory())
            .map((name) => ({ name, parts: (name.split('_')[1] ?? '0').split('.').map(Number) }))
            .sort((a, b) => {
                for (let part = 0; part < 3; part += 1) {
                    const order = (a.parts[part] ?? 0) - (b.parts[part] ?? 0);
                    if (order !== 0) return order;
                }
                return a.name.localeCompare(b.name);
            })
            .map((layer) => join(packs, layer.name));
        if (layers.length > 0) return layers;
    }
    return [];
};

/** The behavior pack folder of a bedrock-samples checkout. */
const bedrockSamplesPack = (): string | undefined => {
    const root = join(cacheRoot, 'bedrock-samples');
    if (!existsSync(root)) return undefined;
    for (const tag of readdirSync(root)) {
        const unpacked = join(root, tag, 'unpacked');
        if (!existsSync(unpacked)) continue;
        for (const checkout of readdirSync(unpacked)) {
            const pack = join(unpacked, checkout, 'behavior_pack');
            if (existsSync(join(pack, 'spawn_rules'))) return pack;
        }
    }
    return undefined;
};

/** Every `<registry>/*.json` of one layer, from its brarchive and from a loose folder. */
const layerFiles = (root: string, registry: 'spawn_rules' | 'biomes'): ReadonlyMap<string, Uint8Array> => {
    const files = new Map<string, Uint8Array>();

    const archive = join(root, '__brarchive', `${registry}.brarchive`);
    if (existsSync(archive)) {
        for (const [member, bytes] of readBrarchive(readFileSync(archive))) files.set(basename(member), bytes);
    }

    const loose = join(root, registry);
    if (existsSync(loose)) {
        for (const name of readdirSync(loose)) {
            if (name.endsWith('.json')) files.set(name, readFileSync(join(loose, name)));
        }
    }

    return files;
};

interface ComposedRule {
    readonly name: string;
    readonly data: unknown;
    readonly pack: string;
}

/** Composes one vanilla registry: a later layer replaces an earlier file of the same name. */
const composeVanilla = (registry: 'spawn_rules' | 'biomes'): readonly ComposedRule[] => {
    const layers = bedrockServerLayers();
    const roots = layers.length > 0 ? layers : [bedrockSamplesPack()].filter((path) => path !== undefined);
    const files = new Map<string, ComposedRule>();

    for (const root of roots) {
        for (const [name, bytes] of layerFiles(root, registry)) {
            const text = decoder.decode(bytes);
            // The nine binary `\x7fMCB` trade files have no spawn rule
            // counterpart, but guard anyway so one unreadable file names itself.
            if (text.startsWith('\u007fMCB')) continue;
            files.set(name, { name, data: parseLenientJson(text), pack: root });
        }
    }

    return [...files.values()];
};

/** The entity overlay's spawn rules, which replace vanilla's files of the same name. */
const overlaySpawnRules = join(import.meta.dirname, '..', '..', 'entities', 'vanilla_overlay', 'spawn_rules');

interface BiomeTags {
    readonly identifier: string;
    readonly tags: readonly string[];
}

/** The identifier and `minecraft:tags` of one parsed biome definition. */
const biomeTagsOf = (data: unknown): BiomeTags | undefined => {
    const biome = isRecord(data) ? data['minecraft:biome'] : undefined;
    if (!isRecord(biome)) return undefined;
    const description = biome['description'];
    const components = biome['components'];
    const identifier = isRecord(description) ? description['identifier'] : undefined;
    const component = isRecord(components) ? components['minecraft:tags'] : undefined;
    const tags = isRecord(component) ? component['tags'] : undefined;
    if (typeof identifier !== 'string' || !Array.isArray(tags)) return undefined;
    return { identifier, tags: tags.filter((tag) => typeof tag === 'string') };
};

/** Whether any condition of a rule passes its biome filter in a biome, snow-covered or not. */
const admits = (rule: SpawnRule, biome: BiomeTags, snowy: boolean): boolean => {
    const world = {
        ...permissiveWorld,
        site: (flag: SpawnSiteFlag) => flag === 'snow_covered' && snowy,
        biomeTags: () => biome.tags,
        biome: () => biome.identifier
    } satisfies SpawnWorld;
    const context = spawnFilterContext(world, { x: 0, y: 0, z: 0 });
    return rule.conditions.some(
        (condition) => condition.biomeFilter === undefined || evaluateFilter(condition.biomeFilter, context)
    );
};

/** A world that answers yes to everything, so the loop exercises every rule. */
const permissiveWorld = {
    site: (flag: SpawnSiteFlag, at: SpawnPosition) => (at.y >= 64 ? flag === 'surface' : flag === 'underground'),
    block: () => 'minecraft:grass_block',
    light: () => 7,
    biomeTags: () => ['plains', 'overworld', 'ocean', 'monster', 'animal', 'nether', 'mesa'],
    biome: () => 'minecraft:plains',
    // A flat floor at y=63 supports the surface pass.
    solid: (at: SpawnPosition) => at.y === 63,
    surfaceY: () => 64,
    minY: () => -64,
    players: () => [{ position: { x: 0, y: 64, z: 0 } }],
    poolCount: () => 0,
    typeCount: () => 0,
    difficulty: () => 'normal' as const,
    weather: () => 'clear' as const,
    age: () => 100_000,
    mobEventActive: () => true,
    villageBorderDistance: () => 4
} satisfies SpawnWorld;

describe.runIf(enabled)('the vanilla spawn rules', { tags: ['real-data'] }, () => {
    const files = composeVanilla('spawn_rules');
    const diagnostics: Diagnostic[] = [];
    const rules: SpawnRule[] = [];

    for (const file of files) {
        const rule = parseSpawnRule(file.data, {
            pack: file.pack,
            path: `spawn_rules/${file.name}`,
            report: (diagnostic) => diagnostics.push(diagnostic)
        });
        if (rule !== undefined) rules.push(rule);
    }

    it('composes the vanilla spawn rules', () => {
        expect(files.length).toBeGreaterThan(0);
        expect(rules.length).toBeGreaterThan(0);
        reportProgress(`Parsed ${rules.length} spawn rules from ${files.length} composed files.`);
    });

    it('parses every file with no diagnostic at all', () => {
        expect(diagnostics).toEqual([]);
    });

    it('uses components declared by the schema', () => {
        const used = new Set<string>();
        for (const file of files) {
            const body = file.data as { 'minecraft:spawn_rules'?: { conditions?: Record<string, unknown>[] } };
            for (const condition of body['minecraft:spawn_rules']?.conditions ?? [])
                for (const key of Object.keys(condition)) used.add(key);
        }

        expect(used.size).toBeGreaterThan(0);
        for (const key of used) expect(SPAWN_RULE_COMPONENTS).toContain(key);
        reportProgress(`Vanilla spawn rules use ${used.size} declared components.`);
    });

    it('reports the population pool composition', () => {
        const pools = new Map<string, number>();
        for (const rule of rules) {
            const pool = rule.populationControl ?? 'none';
            pools.set(pool, (pools.get(pool) ?? 0) + 1);
        }

        reportProgress(
            `Spawn rules by population pool: ${Object.entries(Object.fromEntries(pools))
                .map(([pool, count]) => `${pool}=${count}`)
                .join(', ')}.`
        );
    });

    it('spawns cod and salmon from their vanilla rules in surface water', () => {
        const fishRules = rules.filter(
            (rule) => rule.identifier === 'minecraft:cod' || rule.identifier === 'minecraft:salmon'
        );
        const ocean = {
            ...permissiveWorld,
            site: (flag: SpawnSiteFlag, at: SpawnPosition) => {
                if (flag === 'underwater') return at.y === 63;
                if (flag === 'underground') return at.y < 64;
                return flag === 'surface' && at.y >= 64;
            },
            biomeTags: () => ['ocean', 'overworld'],
            solid: () => false,
            surfaceY: () => 64,
            minY: () => 63,
            players: () => [{ position: { x: 0, y: 64, z: 0 } }]
        } satisfies SpawnWorld;
        const spawner = new Spawner({
            rules: fishRules,
            world: ocean,
            random: seededRandom(17),
            constants: {
                ...SPAWN_CONSTANTS,
                spawnRadiusChunks: 0,
                chunksPerCycle: 1,
                positionsPerChunk: 100,
                herdRadius: 0,
                minimumSpawnDistance: 0
            }
        });

        const spawned = spawner.cycle('water_animal', 0);

        expect(spawned.length).toBeGreaterThan(0);
        expect(spawned.every((request) => request.position.y === 63)).toBe(true);
        expect(
            spawned.every(
                (request) => request.identifier === 'minecraft:cod' || request.identifier === 'minecraft:salmon'
            )
        ).toBe(true);
    });

    it('reports rules without conditions', () => {
        const bare = rules.filter((rule) => rule.conditions.length === 0).map((rule) => rule.identifier);

        reportProgress(`Spawn rules without conditions: ${bare.sort().join(', ') || 'none'}.`);
    });

    it('runs the whole rule set through one cycle of every pool', () => {
        const spawner = new Spawner({ rules, world: permissiveWorld, random: seededRandom(1234) });
        const spawned = spawner.pools.flatMap((pool) => spawner.cycle(pool, 0));

        expect(spawned.length).toBeGreaterThan(0);
        for (const request of spawned) expect(request.identifier.startsWith('minecraft:')).toBe(true);
    });

    it('answers every biome filter test the rules write', () => {
        const unanswered: string[] = [];
        const spawner = new Spawner({
            rules,
            world: permissiveWorld,
            random: seededRandom(99),
            onUnanswered: (test, reason) => unanswered.push(`${test.test}:${reason}`)
        });
        for (const pool of spawner.pools) spawner.cycle(pool, 0);

        expect([...new Set(unanswered)]).toEqual([]);
    });

    it("admits each overlay rule's mob in every vanilla biome the rule it replaces admits it in", () => {
        const overlay = new Map<string, SpawnRule>();
        for (const name of readdirSync(overlaySpawnRules)) {
            const rule = parseSpawnRule(parseLenientJson(readFileSync(join(overlaySpawnRules, name), 'utf8')), {
                pack: overlaySpawnRules,
                path: `spawn_rules/${name}`,
                report: (diagnostic) => diagnostics.push(diagnostic)
            });
            if (rule !== undefined) overlay.set(rule.identifier, rule);
        }
        const biomes = composeVanilla('biomes').flatMap((file) => {
            const biome = biomeTagsOf(file.data);
            return biome === undefined ? [] : [biome];
        });
        expect(overlay.size).toBeGreaterThan(0);
        expect(biomes.length).toBeGreaterThan(0);

        // The overlay copies Mojang's file and widens it. A copy taken from an older layer
        // silently drops whatever a newer layer added, as when 1.26.70 put skeletons in the
        // ice caves.
        const narrowed: string[] = [];
        for (const [identifier, replacement] of overlay) {
            const vanilla = rules.find((rule) => rule.identifier === identifier);
            if (vanilla === undefined) continue;
            for (const biome of biomes)
                for (const snowy of [false, true])
                    if (admits(vanilla, biome, snowy) && !admits(replacement, biome, snowy))
                        narrowed.push(`${identifier} in ${biome.identifier}${snowy ? ' under snow' : ''}`);
        }
        expect(narrowed).toEqual([]);
    });

    it('keeps the constants table honest about its provenance', () => {
        expect(SPAWN_CONSTANTS.provenance).toContain('no cap value');
    });
});
