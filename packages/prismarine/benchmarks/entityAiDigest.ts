/**
 * Seeded scenarios for the data-driven entity runtime and the digest of what each one does.
 *
 * Each scenario is driven for its ticks and every mob's position, heading, target and running
 * goals are folded into a SHA-256. Two builds that agree on the digest agree on every mob's
 * behavior, bit for bit. `entityAiDigest.test.ts` pins the digests, and
 * `entityAiDigest.bench.ts` times the scenarios and checks a replay.
 */
import { createHash } from 'node:crypto';

import type { EntityPosition } from '@jsprismarine/entities';
import { BRAIN_MOBS } from '@jsprismarine/entity-brains';
import { javaEntityTypeToBedrock } from '@jsprismarine/mapping';

import { singleDimension } from '@jsprismarine/prismarine/content/world/adapter';
import type {
    ContentBlock,
    ContentEntity,
    ContentItemDrop,
    ContentPosition,
    ContentTickScheduler,
    RandomSource,
    ServerWorldAdapter
} from '@jsprismarine/prismarine/content/world/adapter';
import { buildServerContent } from '@jsprismarine/prismarine/content/ServerContent';
import type { ServerContent } from '@jsprismarine/prismarine/content/ServerContent';
import { entityContentGroups } from '@jsprismarine/prismarine/entity/contentAdapter';
import { EntityRuntime } from '@jsprismarine/prismarine/entity/data/EntityRuntime';
import type { ContentItemEntity, EntityHostFacts, EntityWorldFacts } from '@jsprismarine/prismarine/entity/data/host';

const FLOOR_Y = 63;

const seededRandom = (seed: number): RandomSource => {
    let state = seed >>> 0 || 1;
    const next = () => {
        state ^= state << 13;
        state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state / 0x1_0000_0000;
    };
    return { nextFloat: next, nextInt: (bound) => (bound <= 0 ? 0 : Math.floor(next() * bound)) };
};

const keyOf = (at: ContentPosition): string => `${at.x},${at.y},${at.z}`;

/** Water, a wall, and the night: the same terrain `entityAi.bench.ts` builds with `ENTITY_AI_TERRAIN`. */
const terrainBlock = (at: ContentPosition): ContentBlock | undefined => {
    const localX = ((at.x % 16) + 16) % 16;
    const localZ = ((at.z % 16) + 16) % 16;
    if ((at.y === FLOOR_Y || at.y === FLOOR_Y - 1) && localX >= 2 && localX < 6 && localZ >= 2 && localZ < 6) {
        return { identifier: 'minecraft:water', states: {} };
    }
    if (at.y > FLOOR_Y && at.y <= FLOOR_Y + 3 && localX === 8 && localZ < 12) {
        return { identifier: 'minecraft:stone', states: {} };
    }
    return undefined;
};

const digestWorld = (random: RandomSource, sounds: string[], terrain = false, currentTick: () => number = () => 0) => {
    const dayTime = (): number => (terrain ? (currentTick() * 24) % 24000 : 0);
    const isNight = (): boolean => terrain && dayTime() >= 13000 && dayTime() < 23000;
    const placed = new Map<string, ContentBlock>();
    const chunkIdentities = new Map<string, object>();
    const chunkRevisions = new Map<string, number>();
    let blockRevision = 0;
    const chunkKeyAt = (at: ContentPosition): string => `${at.x >> 4},${at.z >> 4}`;
    const chunkIdentityAt = (at: ContentPosition): object => {
        const key = chunkKeyAt(at);
        let identity = chunkIdentities.get(key);
        if (identity === undefined) {
            identity = {};
            chunkIdentities.set(key, identity);
        }
        return identity;
    };
    const world: EntityWorldFacts = {
        level: {
            dimension: 'minecraft:overworld',
            minY: -64,
            maxY: 320,
            hasSkyLight: true,
            seaLevel: 62,
            seed: 0n,
            gameTime: () => (terrain ? currentTick() : 0),
            dayTime,
            difficulty: () => 'normal',
            weather: () => 'clear',
            isRainingAt: () => false,
            spawnPosition: () => ({ x: 0, y: FLOOR_Y + 1, z: 0 }),
            gameRule: () => undefined
        },
        blocks: {
            get: (at) =>
                placed.get(keyOf(at)) ??
                (terrain ? terrainBlock(at) : undefined) ?? {
                    identifier: at.y > FLOOR_Y ? 'minecraft:air' : 'minecraft:stone',
                    states: {}
                },
            set: (at, block) => {
                placed.set(keyOf(at), block);
                const key = chunkKeyAt(at);
                chunkRevisions.set(key, (chunkRevisions.get(key) ?? 0) + 1);
                blockRevision += 1;
            },
            blockRevision: () => blockRevision,
            blockChunkIdentityAt: chunkIdentityAt,
            blockChunkRevisionAt: (at) => chunkRevisions.get(chunkKeyAt(at)) ?? 0,
            notifyNeighbors: () => undefined,
            data: () => undefined,
            setData: () => undefined,
            light: (at) => (at.y > FLOOR_Y ? (isNight() ? 4 : 15) : 0),
            power: () => 0,
            isLoaded: () => true,
            surfaceY: () => FLOOR_Y + 1,
            biome: () => 'minecraft:plains',
            biomeTags: () => ['minecraft:plains']
        },
        effects: {
            playSound: (_at, sound) => sounds.push(sound),
            spawnParticle: () => undefined,
            emitGameEvent: () => undefined
        },
        random
    };
    return world;
};

const digestHost = (players: readonly ContentEntity[], drops: string[]) => {
    const lying = new Map<number, ContentItemEntity>();
    let nextItemId = 1;
    const host: EntityHostFacts = {
        players: () => players,
        drop: (position, item: ContentItemDrop) => {
            drops.push(`${item.identifier}x${item.count}@${keyOf(position)}`);
            lying.set(nextItemId, { id: nextItemId, position, item });
            nextItemId += 1;
        },
        items: () => [...lying.values()],
        takeItem: (id) => {
            const found = lying.get(id);
            lying.delete(id);
            return found?.item;
        },
        hurt: (id, amount, cause) => drops.push(`hurt:${id}:${amount}:${cause}`),
        mobEventActive: () => false
    };
    return host;
};

const ticks: ContentTickScheduler = { schedule: () => undefined, isScheduled: () => false, runsThisTick: () => false };

/** One scenario: a mob mix, a spread and a seed. */
export interface Scenario {
    readonly name: string;
    readonly mobs: readonly string[];
    readonly count: number;
    readonly spread: number;
    readonly players: number;
    readonly seed: number;
    readonly ticks: number;
    /** Whether the world has a pond, a wall, a night and a block placed and broken every tick. */
    readonly terrain?: boolean;
    readonly extras?: readonly { readonly identifier: string; readonly position: EntityPosition }[];
}

/** Bedrock identifiers for the twenty Java brain definitions, including renamed mobs. */
const brainMobIdentifiers = BRAIN_MOBS.map(({ id }) => {
    const mapped = javaEntityTypeToBedrock(id);
    return mapped.kind === 'mapped' ? mapped.bedrock : id;
});

/**
 * The five goal scenarios cover behaviors that read the neighbor scan.
 *
 * Two hostile scenes where `nearest_attackable_target` picks a victim out of
 * `mobs()`, one farm where `breed` and `follow_parent` do, one crowd dense
 * enough that many mobs sit at the same distance from each other, which is
 * where a sort that is not stable would diverge, and one sparse scene.
 */
export const SCENARIOS: readonly Scenario[] = [
    {
        name: 'hostile',
        mobs: ['minecraft:zombie', 'minecraft:skeleton', 'minecraft:creeper', 'minecraft:spider'],
        count: 60,
        spread: 48,
        players: 2,
        seed: 11,
        ticks: 1000
    },
    {
        name: 'farm',
        mobs: ['minecraft:cow', 'minecraft:sheep', 'minecraft:pig', 'minecraft:chicken'],
        count: 60,
        spread: 32,
        players: 1,
        seed: 22,
        ticks: 1000
    },
    {
        name: 'mixed',
        mobs: [
            'minecraft:zombie',
            'minecraft:cow',
            'minecraft:skeleton',
            'minecraft:sheep',
            'minecraft:creeper',
            'minecraft:pig',
            'minecraft:spider',
            'minecraft:chicken'
        ],
        count: 100,
        spread: 64,
        players: 2,
        seed: 1234,
        ticks: 1000
    },
    {
        // Every mob on one block, so every pair is at distance zero and the
        // order `mobs()` returns is decided entirely by the sort's stability.
        name: 'stacked',
        mobs: ['minecraft:zombie', 'minecraft:cow', 'minecraft:sheep'],
        count: 24,
        spread: 0,
        players: 1,
        seed: 33,
        ticks: 400
    },
    {
        name: 'sparse',
        mobs: ['minecraft:zombie', 'minecraft:cow', 'minecraft:villager_v2'],
        count: 20,
        spread: 192,
        players: 3,
        seed: 44,
        ticks: 120
    },
    {
        // Every registered brain mob appears twice, so the context caches cover every brain
        // implementation while the dense neighborhood exercises the live entity views.
        name: 'brain-mix',
        mobs: brainMobIdentifiers,
        count: 40,
        spread: 48,
        players: 4,
        seed: 55,
        ticks: 300
    },
    {
        // Water, a wall, a night and a block write every tick, so the navigation caches see what a
        // running server gives them. A night is 240 ticks at the compressed clock.
        name: 'terrain',
        mobs: ['minecraft:zombie', 'minecraft:cow', 'minecraft:villager', 'minecraft:skeleton', 'minecraft:sheep'],
        count: 40,
        spread: 40,
        players: 3,
        seed: 77,
        ticks: 600,
        terrain: true
    },
    {
        name: 'collision-base',
        mobs: ['minecraft:cow'],
        count: 48,
        spread: 8,
        players: 0,
        seed: 66,
        ticks: 120
    },
    {
        name: 'collision-dragon',
        mobs: ['minecraft:cow'],
        count: 48,
        spread: 8,
        players: 0,
        seed: 66,
        ticks: 120,
        extras: [{ identifier: 'minecraft:ender_dragon', position: { x: 0, y: FLOOR_Y + 1, z: 0 } }]
    }
];

/** One number's exact bits, so a digest catches a change below printed precision. */
const bits = (value: number): string => {
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, value);
    return view.getBigUint64(0).toString(16);
};

export const digestOf = (
    scenario: Scenario
): { readonly outputDigest: string; readonly tickDigests: readonly string[] } => {
    const hash = createHash('sha256');
    const sounds: string[] = [];
    const drops: string[] = [];
    const tickDigests: string[] = [];
    const random = seededRandom(scenario.seed);
    let currentTick = 0;
    const world = digestWorld(random, sounds, scenario.terrain === true, () => currentTick);
    // The players walk, so their positions are written each tick.
    const players: (Omit<ContentEntity, 'position'> & { position: ContentPosition })[] = Array.from(
        { length: scenario.players },
        (_unused, index) => ({
            id: 100_000 + index,
            identifier: 'minecraft:player',
            position: { x: 0, y: FLOOR_Y + 1, z: 0 }
        })
    );
    const host = digestHost(players, drops);

    // The runtime takes a content getter because the content is built from the runtime's own
    // adapter, so it exists only once the runtime does.
    let built: ServerContent | undefined;
    const runtime = new EntityRuntime({
        content: () => {
            if (built === undefined) throw new Error('the runtime was read before the content was built');
            return built;
        },
        world,
        host,
        report: (message) => hash.update(`report ${message}\n`)
    });

    const adapter: ServerWorldAdapter = { ...world, ticks, ...entityContentGroups(runtime) };
    built = buildServerContent({ world: singleDimension(adapter) });

    const layout = seededRandom(scenario.seed * 7919 + 13);
    for (let index = 0; index < scenario.count; index += 1) {
        const at: EntityPosition = {
            x: (layout.nextFloat() - 0.5) * scenario.spread,
            y: FLOOR_Y + 1,
            z: (layout.nextFloat() - 0.5) * scenario.spread
        };
        runtime.spawn(scenario.mobs[index % scenario.mobs.length]!, at);
    }
    for (const extra of scenario.extras ?? []) runtime.spawn(extra.identifier, extra.position);

    let recordedSounds = 0;
    let recordedDrops = 0;
    for (let tick = 0; tick < scenario.ticks; tick += 1) {
        currentTick = tick;
        if (scenario.terrain === true) {
            world.blocks.set(
                { x: 6 + (tick % 10), y: FLOOR_Y + 1, z: 6 },
                { identifier: 'minecraft:stone', states: {} },
                false
            );
            world.blocks.set(
                { x: 6 + ((tick + 9) % 10), y: FLOOR_Y + 1, z: 6 },
                { identifier: 'minecraft:air', states: {} },
                false
            );
        }
        for (const [index, player] of players.entries()) {
            const angle = tick / 40 + (index * 2 * Math.PI) / Math.max(1, scenario.players);
            player.position = {
                x: Math.cos(angle) * (scenario.spread / 4 + 4),
                y: FLOOR_Y + 1,
                z: Math.sin(angle) * (scenario.spread / 4 + 4)
            };
        }
        runtime.tick(tick);

        // Keep the old whole-run digest and also hash each tick separately, so a replay check
        // can name the first state where the same seeded workload diverged.
        const tickHash = createHash('sha256');
        for (const entity of runtime.entities().toArray()) {
            const state =
                [
                    tick,
                    entity.id,
                    entity.identifier,
                    bits(entity.position.x),
                    bits(entity.position.y),
                    bits(entity.position.z),
                    bits(entity.body.yaw),
                    bits(entity.body.pitch),
                    entity.target ?? '-',
                    entity.body.inventory.equipment('mainhand')?.getName() ?? '-',
                    entity.body.sitting ? 's' : '-',
                    entity.body.sleeping ? 'z' : '-',
                    entity.body.loveTicks,
                    entity.instance.goals.runningGoals().join(','),
                    entity.instance.attributes.get('health')?.current ?? '-'
                ].join('|') + '\n';
            hash.update(state);
            tickHash.update(state);
        }

        tickHash.update(`sounds ${sounds.slice(recordedSounds).join(',')}\n`);
        tickHash.update(`drops ${drops.slice(recordedDrops).join(',')}\n`);
        recordedSounds = sounds.length;
        recordedDrops = drops.length;
        tickDigests.push(tickHash.digest('hex'));
    }

    hash.update(`sounds ${sounds.join(',')}\n`);
    hash.update(`drops ${drops.join(',')}\n`);
    return { outputDigest: hash.digest('hex'), tickDigests };
};
