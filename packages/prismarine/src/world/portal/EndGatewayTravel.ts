/**
 * Trips through end gateways: a teleport within the gateway's own world, to the exit its block
 * entity records, which the first trip finds and builds.
 *
 * Java's `EndGatewayBlock.entityInside` starts the gateway's 40 tick cooldown and its beam each
 * time something steps in while it is not cooling down, and the entity's portal processor sends
 * it on the next tick to `TheEndGatewayBlockEntity.getPortalPosition`. A gateway with no exit in
 * the End searches for one there and then, loading every chunk the search reads, builds an island
 * when it finds no end stone, and places the return gateway. This service keeps the cooldowns, and
 * files each trip as {@link DimensionTravel} files a portal trip: the input step lands it once the
 * chunks it reads are loaded, and until then it holds a chunk ticket on them and waits, so no tick
 * waits for a load. The search runs once its chunks are in, its writes land in that input step,
 * and the exit it found is written to the gateway's block entity, so every later trip reuses it.
 *
 * @javaSee EndGatewayBlock.getPortalDestination
 */
import type { BlockPosition } from '@jsprismarine/blocks';
import { isFullCube } from '@jsprismarine/engine-systems';
import { endGateway, endIsland } from '@jsprismarine/features';
import { Vector3 } from '@jsprismarine/math';
import { LegacyRandomSource } from '@jsprismarine/worldgen';

import { writeBlockEntity } from '../../blockentity/blockEntityWrite';
import { blockEntityCompound } from '../../blockentity/contentRecord';
import { readEndGateway, writeEndGatewayExact, writeEndGatewayExit } from '../../blockentity/endGateway';
import type { EndGatewayRecord } from '../../blockentity/endGateway';
import type { StoreActor } from '../../entity/data/storeActors';
import { eyePositionAt } from '../../entity/playerEyes';
import type Server from '../../Server';
import type { ChunkCoordinate } from '../ChunkTickets';
import { chunksOfBlockBox } from '../ChunkTickets';
import { Dimensions } from '../DimensionType';
import { fightFeatureWorld } from '../end/worldFeatureAdapter';
import type { World } from '../World';
import type { PortalBlockRef } from './DimensionTravel';
import type { GatewayTerrain } from './gateway';
import {
    GATEWAY_BEAM_EVENT,
    GATEWAY_COOLDOWN_TICKS,
    PLAN_RADIUS,
    blockPosAsLong,
    exitSearchChunks,
    findExitPosition,
    planExit,
    returnGatewayOf
} from './gateway';
import { END_GATEWAY } from './rules';

/** `findExitPosition`'s radius, which is how far around a known exit the landing reads. */
const EXIT_LANDING_RADIUS = 5;

/** A trip filed in a world's tick and waiting for an input step to land it. */
interface GatewayTrip {
    readonly world: World;
    /** The traveler's runtime id in {@link GatewayTrip.world}. */
    readonly entity: bigint;
    /** The gateway block the traveler stepped into. */
    readonly gateway: BlockPosition;
    /** Who holds the chunk ticket on what the trip reads, until it lands or is dropped. */
    readonly ticket: string;
}

/** What one input step decides for a trip. */
type TripStep =
    { readonly kind: 'wait' } | { readonly kind: 'drop' } | { readonly kind: 'land'; readonly feet: Vector3 };

const WAIT: TripStep = { kind: 'wait' };
const DROP: TripStep = { kind: 'drop' };

/** A block position from a vector, for the geometry that reads integers. */
const blockOf = (at: Vector3): BlockPosition => ({
    x: Math.floor(at.getX()),
    y: Math.floor(at.getY()),
    z: Math.floor(at.getZ())
});

const keyOf = ({ x, y, z }: BlockPosition): string => `${x},${y},${z}`;

/** The chunks within `radius` blocks of a position on x and z. */
const chunksAround = ({ x, z }: BlockPosition, radius: number): ChunkCoordinate[] =>
    chunksOfBlockBox(x - radius, z - radius, x + radius, z + radius);

/** A loaded world as the exit search reads it. */
export const gatewayTerrainOf = (world: World): GatewayTerrain => {
    const { minY, height } = world.getDimension();
    // A chunk's sections run from the dimension floor, and an empty chunk's top section index is
    // the floor's: `Chunk.getTopEmpty` is one past the highest section holding a block.
    const topSection = (x: number, z: number): number | undefined => world.getLoadedChunk(x, z)?.getTopEmpty();
    return {
        minY,
        maxY: minY + height - 1,
        blockAt: (x, y, z) => {
            const block = world.loadedBlockAt(x, y, z);
            return block === undefined ? undefined : { name: block.name, fullBlock: isFullCube(block) };
        },
        columnTop: (x, z) => world.getLoadedChunk(x >> 4, z >> 4)?.getTopStoredY(),
        isChunkEmpty: (x, z) => {
            const top = topSection(x, z);
            return top === undefined ? undefined : top * 16 <= minY;
        },
        chunkTopY: (x, z) => {
            const top = topSection(x, z);
            if (top === undefined) return undefined;
            return top * 16 <= minY ? minY + 15 : top * 16 - 1;
        }
    };
};

/** The end gateway travel of one server. */
export class EndGatewayTravel {
    /** The trips filed and not landed yet, in the order they started. */
    private trips: GatewayTrip[] = [];
    /** The tick each cooling gateway takes travelers again at, by world and position. */
    private readonly cooldowns = new WeakMap<World, Map<string, number>>();
    /** Numbers each trip's chunk ticket. */
    private nextTicket = 0;

    public constructor(private readonly server: Server) {}

    /**
     * Whether a gateway still refuses travelers after its last use: Java's `isCoolingDown`, which
     * is true for the 39 ticks after the tick it was used in.
     *
     * Java counts `teleportCooldown` down from 40 in the block entity's tick, which runs after the
     * entities of the same tick. Holding the tick it ends at instead keeps no state per tick.
     *
     * @javaSource TheEndGatewayBlockEntity.isCoolingDown
     */
    public isCoolingDown(world: World, gateway: BlockPosition): boolean {
        const cooling = this.cooldowns.get(world);
        const until = cooling?.get(keyOf(gateway));
        if (until === undefined) return false;
        if (world.getTicks() < until) return true;
        cooling?.delete(keyOf(gateway));
        return false;
    }

    /**
     * Java's `triggerCooldown`: the gateway refuses travelers for 40 ticks, and the clients near it
     * draw its beam from the block event it raises.
     *
     * @javaSource TheEndGatewayBlockEntity.triggerCooldown
     */
    public triggerCooldown(world: World, gateway: BlockPosition): void {
        let cooling = this.cooldowns.get(world);
        if (cooling === undefined) {
            cooling = new Map();
            this.cooldowns.set(world, cooling);
        }
        cooling.set(keyOf(gateway), world.getTicks() + GATEWAY_COOLDOWN_TICKS);
        world.sendBlockEvent(gateway, GATEWAY_BEAM_EVENT.type, GATEWAY_BEAM_EVENT.value);
    }

    /**
     * Files a trip through the gateway an entity's contact ran out in. The entity's update calls
     * this inside its world's tick, and it never waits: {@link EndGatewayTravel.admit} lands the
     * trip at an input step.
     *
     * @returns Always true: whether the gateway leads anywhere is read when the trip lands.
     */
    public depart(entity: StoreActor, portal: PortalBlockRef): boolean {
        this.trips.push({
            world: portal.world,
            entity: entity.getRuntimeId(),
            gateway: blockOf(portal.position),
            ticket: `gateway:${this.nextTicket++}`
        });
        return true;
    }

    /** Whether an entity has a gateway trip filed that has not landed yet. */
    public isDeparting(entity: StoreActor): boolean {
        const world = entity.getWorld();
        const id = entity.getRuntimeId();
        return this.trips.some((trip) => trip.world === world && trip.entity === id);
    }

    /** How many trips wait for an input step to land them. */
    public get pending(): number {
        return this.trips.length;
    }

    /**
     * The input step's share: lands every trip whose exit is known and whose landing chunks are
     * loaded, in the order the trips started, and keeps the rest for a later step.
     *
     * A trip whose gateway has no exit yet searches for one first, which reads the chunks along
     * the gateway's line out of the island and then those around what the search found. Each read
     * waits for its chunks under the trip's ticket, so the search goes as far as the loaded chunks
     * let it at each step. A trip whose traveler left the world, or whose gateway is gone, is
     * dropped, as is one through a gateway with no exit outside the End.
     *
     * @returns How many trips landed.
     */
    public admit(): number {
        const due = this.trips;
        this.trips = [];
        let landed = 0;
        for (const trip of due) {
            const traveler = trip.world.getActor(trip.entity);
            if (traveler === null) {
                this.release(trip);
                continue;
            }

            let step: TripStep;
            try {
                step = this.stepOf(trip);
            } catch (error: unknown) {
                this.release(trip);
                this.server.getLogger().error(`A trip through the end gateway at ${keyOf(trip.gateway)} failed`);
                this.server.getLogger().error(error);
                continue;
            }

            if (step.kind === 'wait') {
                this.trips.push(trip);
                continue;
            }
            this.release(trip);
            if (step.kind === 'land') {
                this.teleport(traveler, step.feet);
                landed += 1;
            }
        }
        return landed;
    }

    private release(trip: GatewayTrip): void {
        trip.world.chunkTickets().release(trip.ticket);
    }

    /**
     * Where a trip goes this step: Java's `getPortalPosition`, which lands an exact gateway's
     * traveler on the exit block and anybody else on the tallest block near it.
     *
     * @javaSource TheEndGatewayBlockEntity.getPortalPosition
     */
    private stepOf(trip: GatewayTrip): TripStep {
        const { world, gateway } = trip;
        // The block entity goes with the block, and Java finds no destination without it.
        if (world.loadedBlockAt(gateway.x, gateway.y, gateway.z)?.name !== END_GATEWAY) return DROP;

        const record = this.recordOf(world, gateway);
        let exit = record.exit;
        if (exit === undefined) {
            // A gateway with no exit searches only in the End, and leads nowhere anywhere else.
            if (world.getDimension().id !== Dimensions.TheEnd.id) return DROP;
            exit = this.createExit(trip, record);
            if (exit === undefined) return WAIT;
        }

        const landing = record.exact ? chunksAround(exit, 0) : chunksAround(exit, EXIT_LANDING_RADIUS);
        if (!world.chunkTickets().request(trip.ticket, landing)) return WAIT;
        const at = record.exact ? exit : findExitPosition(gatewayTerrainOf(world), exit);
        // `Vec3.atBottomCenterOf`.
        return { kind: 'land', feet: new Vector3(at.x + 0.5, at.y, at.z + 0.5) };
    }

    /** What the gateway's block entity says, or a gateway with no exit when there is none. */
    private recordOf(world: World, gateway: BlockPosition): EndGatewayRecord {
        const chunk = world.getLoadedChunk(gateway.x >> 4, gateway.z >> 4);
        return readEndGateway(chunk?.getBlockEntity(gateway.x, gateway.y, gateway.z)?.toNBT());
    }

    /**
     * Java's `findOrCreateValidTeleportPos` and the return gateway after it, once the chunks they
     * read are loaded: builds the island when the search found no end stone, places the return
     * gateway leading back here, and records it as this gateway's exit.
     *
     * The island's random is seeded with the island's own position, as Java's is
     * (`RandomSource.create(pos.asLong())`), so the same gateway builds the same island.
     *
     * @returns The exit, or undefined while a chunk the search reads is still loading.
     */
    private createExit(trip: GatewayTrip, record: EndGatewayRecord): BlockPosition | undefined {
        const { world, gateway } = trip;
        const tickets = world.chunkTickets();
        const line = exitSearchChunks(gateway);
        if (!tickets.request(trip.ticket, line)) return undefined;

        const terrain = gatewayTerrainOf(world);
        const plan = planExit(terrain, gateway);
        if ('missing' in plan) {
            tickets.request(trip.ticket, [...line, plan.missing]);
            return undefined;
        }
        if (!tickets.request(trip.ticket, [...line, ...chunksAround(plan.spawn, PLAN_RADIUS)])) return undefined;

        const features = fightFeatureWorld(world);
        if (plan.island !== undefined)
            endIsland().place(features, new LegacyRandomSource(blockPosAsLong(plan.island)), plan.island);
        const exit = returnGatewayOf(terrain, plan);
        // `EndGatewayFeature.knownExit(pos, false)`: the return gateway leads back here, not exactly.
        endGateway(gateway, false).place(features, new LegacyRandomSource(blockPosAsLong(exit)), exit);
        this.server.getLogger().debug(`The end gateway at ${keyOf(gateway)} leads to ${keyOf(exit)}`);

        const chunk = world.getLoadedChunk(gateway.x >> 4, gateway.z >> 4);
        const tags = blockEntityCompound(
            chunk?.getBlockEntity(gateway.x, gateway.y, gateway.z) ?? null,
            gateway,
            END_GATEWAY
        );
        writeEndGatewayExit(tags, exit);
        writeEndGatewayExact(tags, record.exact);
        writeBlockEntity(world, tags);
        return exit;
    }

    /**
     * Moves the traveler within its world, keeping its facing as Java's `Relative.ROTATION` does,
     * and starts its portal cooldown, which Java's `Entity.handlePortal` sets before every trip:
     * half a second for a player and fifteen seconds for anything else.
     *
     * A player goes through `PlayerSession.setPlayerPosition` as a teleport, which tells its own
     * client in whatever edition it plays and holds the client's moves until it has taken the
     * teleport, and the client keeps its own motion. Anything else moves through its store's
     * teleport, which shows clients a teleport and stops the entity, where Java's
     * `Relative.DELTA` keeps its motion.
     *
     * @javaSee Entity.handlePortal
     */
    private teleport(traveler: StoreActor, feet: Vector3): void {
        traveler.setPortalCooldown();
        const session = traveler.getWorld().viewerOf(traveler.getRuntimeId());
        if (session !== undefined) {
            session.released(session.setPlayerPosition({ position: eyePositionAt(feet), type: 'teleport' }));
            return;
        }
        traveler.entity.body.teleportTo({ x: feet.getX(), y: feet.getY(), z: feet.getZ() });
    }
}
