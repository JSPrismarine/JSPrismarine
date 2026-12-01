import type { HookBlock } from '@jsprismarine/blocks';
import { TickScheduler, createEngine } from '@jsprismarine/engine-systems';
import type { Engine } from '@jsprismarine/engine-systems';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';
import { createContentBlockGroup } from '@jsprismarine/prismarine/block/contentAdapter';
import { BLOCK_SOUND_EVENTS } from '@jsprismarine/prismarine/content/world/serverSource';
import { javaSoundOf } from '@jsprismarine/prismarine/editions/java/javaSounds';
import type { ShownSound } from '@jsprismarine/prismarine/player/presenter/SessionPresenter';
import type { BlockEntityData, ContentBlock, ContentPosition } from '@jsprismarine/prismarine/content/world/adapter';
import type { ServerWorldAdapter } from '@jsprismarine/prismarine/content/world/adapter';
import { singleDimension } from '@jsprismarine/prismarine/content/world/adapter';
import { buildServerContent } from '@jsprismarine/prismarine/content/ServerContent';
import type { ServerContent } from '@jsprismarine/prismarine/content/ServerContent';
import { entityContentGroups } from '@jsprismarine/prismarine/entity/contentAdapter';
import { EntityRuntime } from '@jsprismarine/prismarine/entity/data/EntityRuntime';
import { TestEntityWorld } from '@jsprismarine/prismarine/entity/data/testing';
import { stub } from '@jsprismarine/prismarine/testing/stub.test.helper';
import { Dimensions } from '@jsprismarine/prismarine/world/DimensionType';
import type { Level } from '@jsprismarine/prismarine/world/Level';
import { contentRedstoneUpdateHandlers } from '@jsprismarine/prismarine/world/redstoneUpdates';
import type { ContentRedstoneUpdateHandlers } from '@jsprismarine/prismarine/world/redstoneUpdates';
import type { World } from '@jsprismarine/prismarine/world/World';

const AIR: ContentBlock = { identifier: 'minecraft:air', states: {} };
const DIMENSION = 'minecraft:overworld';

/** A block state as Java spells it, split into its name and properties. */
export interface JavaState {
    readonly name: string;
    readonly properties: Readonly<Record<string, string>>;
}

/** Splits `minecraft:lever[face=wall,powered=true]` into its name and properties. */
export const parseJavaState = (spelled: string): JavaState => {
    const open = spelled.indexOf('[');
    if (open === -1) return { name: spelled, properties: {} };
    const properties: Record<string, string> = {};
    for (const pair of spelled.slice(open + 1, -1).split(',')) {
        const [key, value] = pair.split('=');
        if (key !== undefined && value !== undefined) properties[key] = value;
    }
    return { name: spelled.slice(0, open), properties };
};

/** Spells a Java state the way `BlockStateParser.serialize` does, its properties in name order. */
export const spellJavaState = ({ name, properties }: JavaState): string => {
    const pairs = Object.entries(properties).sort(([left], [right]) => left.localeCompare(right, 'en'));
    return pairs.length === 0 ? name : `${name}[${pairs.map(([key, value]) => `${key}=${value}`).join(',')}]`;
};

const keyOf = (at: ContentPosition): string => `${at.x} ${at.y} ${at.z}`;

const centerOf = (at: ContentPosition) => ({ x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 });

/** A volume as a sound record spells it, to three places, so 0.3 from a float and from a double agree. */
export const roundVolume = (volume: number): string => String(Math.round(volume * 1000) / 1000);

/** The parts of one circuit's world that start over with each circuit. */
interface CircuitState {
    readonly blocks: Map<string, ContentBlock>;
    readonly blockEntities: Map<string, BlockEntityData>;
    readonly ticks: TickScheduler;
    readonly redstone: ContentRedstoneUpdateHandlers;
    readonly engine: Engine;
}

/**
 * One dimension of the server's own block stack over a map of blocks: the real content build with
 * its block families, the server's neighbor dispatch (`createContentBlockGroup`), the engine that
 * reports redstone power to `onRedstoneUpdate`, the scheduled tick lists the world runs, and the
 * redstone dispatcher the world hands the engine. A circuit replayed here takes the same path a
 * live world's blocks do, without the chunks, light, players or network around them.
 *
 * Built once, since the content build is the expensive part; {@link ServerCircuit.reset} starts
 * each circuit over on an empty world.
 */
export class ServerCircuit {
    private readonly content: ServerContent;
    private readonly world: ServerWorldAdapter;
    private readonly entityWorld = new TestEntityWorld();
    private state!: CircuitState;

    public constructor() {
        let content: ServerContent | undefined;
        const lookup = (): ServerContent => {
            if (content === undefined) throw new Error('the circuit was used before the content build finished');
            return content;
        };
        const runtime = new EntityRuntime({
            content: lookup,
            world: this.entityWorld.world,
            host: this.entityWorld.host,
            report: () => undefined
        });
        const group = createContentBlockGroup({
            storage: {
                at: (at) => this.state.blocks.get(keyOf(at)) ?? AIR,
                write: (at, block) => this.write(at, block)
            },
            blockEntities: {
                at: (at) => this.state.blockEntities.get(keyOf(at)),
                put: (at, data) => void this.state.blockEntities.set(keyOf(at), data)
            },
            content: lookup,
            dimension: DIMENSION,
            // The world hands the engine the block it just wrote, by name, as `serverSource` does.
            updateEngineAround: (at, block) => this.state.engine.updateAround(at, block.identifier),
            updateEngineAt: (at, from) => this.state.engine.updates.neighborChanged(at, from.identifier)
        });
        const base = this.entityWorld.world;
        const adapter: ServerWorldAdapter = {
            ...base,
            blocks: { ...base.blocks, ...group },
            // Every sound goes through the Java presenter's own translation, so a sound a Java
            // client would not hear, or would hear as something else, shows as it would play.
            effects: {
                ...base.effects,
                playSound: (at, name, options) =>
                    this.heard(
                        at,
                        {
                            kind: 'named',
                            name,
                            volume: options?.volume ?? 1,
                            pitch: options?.pitch ?? 1,
                            ...centerOf(at)
                        },
                        name,
                        options?.source
                    ),
                playBlockSound: (at, sound, source) => {
                    const stored = this.state.blocks.get(keyOf(at)) ?? AIR;
                    const java = bedrockBlockStateToJava(stored.identifier, stored.states);
                    this.soundBlocks.push(java.kind === 'mapped' ? java.java.name : stored.identifier);
                    this.heard(
                        at,
                        {
                            kind: 'block',
                            event: BLOCK_SOUND_EVENTS[sound],
                            block: this.soundBlocks.length - 1,
                            ...centerOf(at)
                        },
                        sound,
                        source
                    );
                }
            },
            ticks: {
                schedule: (kind, at, type, delay, priority) =>
                    void this.state.ticks.list(kind).schedule(at, type, this.now() + Math.max(1, delay), priority),
                isScheduled: (kind, at, type) => this.state.ticks.list(kind).hasScheduledTick(at, type),
                runsThisTick: (kind, at, type) => this.state.ticks.list(kind).willTickThisTick(at, type)
            },
            ...entityContentGroups(runtime)
        };
        content = buildServerContent({ world: singleDimension(adapter) });
        this.content = content;
        this.world = adapter;
        this.reset();
    }

    /**
     * Each sound played since {@link ServerCircuit.takeSounds} last ran, as a Java client is sent
     * it: `x y z id volume`, with ` predicted` when the player whose use made it is left out.
     */
    private sounds: string[] = [];

    /** The Java block each block sound was of, by the index the sound carries as its block. */
    private readonly soundBlocks: string[] = [];

    private heard(at: ContentPosition, sound: ShownSound, name: string, source: string | undefined): void {
        const played = javaSoundOf(sound, {
            entityTypeOf: () => undefined,
            blockOf: (index) => this.soundBlocks[index]
        });
        const id = played === undefined ? `nothing for ${name}` : `${played.id} ${roundVolume(played.volume)}`;
        this.sounds.push(`${at.x} ${at.y} ${at.z} ${id}${source === undefined ? '' : ' predicted'}`);
    }

    /** The sounds played since the last call, and forgets them. */
    public takeSounds(): readonly string[] {
        const taken = this.sounds;
        this.sounds = [];
        return taken;
    }

    /** Empties the world and its tick lists, for the next circuit. */
    public reset(): void {
        const world = stub<World>({
            loadedBlockAt: (x: number, y: number, z: number) => {
                const block = this.state.blocks.get(keyOf({ x, y, z })) ?? AIR;
                return { name: block.identifier, states: block.states };
            },
            getDimension: () => Dimensions.Overworld,
            getLevel: () => stub<Level>({ name: 'world' })
        });
        const redstone = contentRedstoneUpdateHandlers({
            content: this.content,
            world: () => world,
            report: (identifier, error) => {
                throw error instanceof Error ? error : new Error(`${identifier} threw on a redstone update`);
            }
        });
        const engine = createEngine(this.content.world.engineWorld, {
            onRedstoneUpdate: redstone.dispatch,
            shouldComputeRedstoneUpdate: redstone.shouldDispatch
        });
        this.sounds = [];
        this.soundBlocks.length = 0;
        this.state = {
            blocks: new Map(),
            blockEntities: new Map(),
            ticks: new TickScheduler(),
            redstone,
            engine
        };
    }

    /** Writes a block with no hook and no neighbor told, as world generation would. */
    public fill(at: ContentPosition, javaState: string): void {
        this.write(at, this.bedrockOf(javaState));
    }

    /**
     * Sets a block as `/setblock` does: written, its `onPlace` raised, and its neighbors told.
     *
     * @param placedBy - Whether to raise `onPlace` as a placing player's, for a block Java attaches
     *   only in `setPlacedBy`.
     */
    public set(at: ContentPosition, javaState: string, placedBy = false): void {
        const block = this.bedrockOf(javaState);
        this.world.blocks.set(
            at,
            block,
            true,
            placedBy ? { placedBy: { identifier: 'minecraft:player', entityId: '1', position: at } } : undefined
        );
    }

    /** Removes a block as `/setblock` with air does. */
    public remove(at: ContentPosition): void {
        this.world.blocks.set(at, AIR, true);
    }

    /** Uses a block with an empty hand, as the server's interaction path raises it. */
    public use(at: ContentPosition): void {
        const stored = this.state.blocks.get(keyOf(at)) ?? AIR;
        const block: HookBlock = {
            identifier: stored.identifier,
            position: at,
            dimension: DIMENSION,
            states: stored.states
        };
        this.hooksOf(stored)?.dispatchFirst('onPlayerInteract', {
            block,
            // Java's dumper uses a player allocated without a constructor, whose yaw is 0, facing south.
            player: {
                identifier: 'minecraft:player',
                entityId: '1',
                position: { x: at.x, y: at.y + 1, z: at.z },
                yaw: 0
            },
            sneaking: false,
            face: 'up',
            faceLocation: { x: 0.5, y: 1, z: 0.5 },
            itemStack: undefined
        });
    }

    /** Runs one game tick: the clock, then the block and fluid tick lists, as `WorldSystems.tick` does. */
    public tick(): void {
        this.entityWorld.advance(1);
        const now = this.now();
        this.state.ticks.tick(now, (kind, scheduled) => {
            if (kind !== 'block') return;
            const stored = this.state.blocks.get(keyOf(scheduled.at)) ?? AIR;
            if (stored.identifier !== scheduled.type) return;
            this.hooksOf(stored)?.dispatch('onTick', {
                block: {
                    identifier: stored.identifier,
                    position: scheduled.at,
                    dimension: DIMENSION,
                    states: stored.states
                },
                tick: now
            });
        });
    }

    /**
     * A Java state as the server can hold it: mapped to Bedrock and back. A property Bedrock keeps
     * nowhere, such as a repeater's `locked`, reads as the mapping's default, so a comparison
     * holds the server to what its blocks can say.
     */
    public representable(javaState: string): string {
        const { name, properties } = parseJavaState(javaState);
        const bedrock = javaBlockStateToBedrock(name, properties);
        if (bedrock.kind !== 'mapped') return javaState;
        const back = bedrockBlockStateToJava(bedrock.bedrock.name, bedrock.bedrock.states);
        return back.kind === 'mapped'
            ? spellJavaState({ name: back.java.name, properties: back.java.properties })
            : javaState;
    }

    /** The block at a position as a Java state, or undefined when it maps to none. */
    public javaStateAt(at: ContentPosition): string | undefined {
        const stored = this.state.blocks.get(keyOf(at)) ?? AIR;
        const mapped = bedrockBlockStateToJava(stored.identifier, stored.states);
        if (mapped.kind !== 'mapped') return undefined;
        return spellJavaState({ name: mapped.java.name, properties: mapped.java.properties });
    }

    private now(): number {
        return Number(this.entityWorld.world.level.gameTime());
    }

    private write(at: ContentPosition, block: ContentBlock): void {
        const key = keyOf(at);
        const before = this.state.blocks.get(key) ?? AIR;
        if (block.identifier === AIR.identifier) this.state.blocks.delete(key);
        else this.state.blocks.set(key, block);
        // `WorldSystems.onBlockChanged`: a block that became another forgets the power it last read.
        if (before.identifier !== block.identifier) this.state.redstone.forgetPosition(at);
    }

    private hooksOf(block: ContentBlock) {
        return this.content.blocks.types.get(block.identifier)?.state(block.states).content.hooks;
    }

    private bedrockOf(javaState: string): ContentBlock {
        const { name, properties } = parseJavaState(javaState);
        const mapped = javaBlockStateToBedrock(name, properties);
        if (mapped.kind === 'unknown') throw new Error(`${javaState} maps to no Bedrock block`);
        return { identifier: mapped.bedrock.name, states: mapped.bedrock.states };
    }
}
