import { javaSoundToBedrock } from '@jsprismarine/mapping/soundMapping';
import { Vector3 } from '@jsprismarine/math';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import type { ProtocolCodec } from '@jsprismarine/protocol';
import type { LevelSoundEvent } from '@jsprismarine/minecraft';
import { LevelEvent, LevelSoundEvent as SoundEvent } from '@jsprismarine/minecraft';
import type { NBTTagCompound } from '@jsprismarine/nbt';
import type Server from '../Server';
import type { ShownActor, ShownEntity } from '../world/ShownActor';
import { isJavaOnlyGameRule, toNetworkGameRule } from '../world/GameRuleManager';
import { Position } from '../world/Position';
import { bedrockMobEffectId } from '../entity/StatusEffect';
import { statusEffectPacket } from './replica/firstSight';
import {
    effectiveViewDistance,
    isInView,
    SOUND_RADIUS,
    toChunk,
    VIEW_MARGIN_CHUNKS,
    WORLD_EVENT_RADIUS
} from '../world/Proximity';
import type { AudienceOptions, World } from '../world/World';
import type { WorldChangeSink } from '../world/WorldChangeSink';
import type { EntityId } from '../world/changelog/ChangeEntry';
import type { OccurrenceEntry, OccurrenceKinds } from '../world/changelog/ChangeEntry';
import { MERCHANT_FIELD } from '../entity/data/trading';
import type { SealedTick } from '../world/changelog/ChangeLog';
import type { EntityView } from '../entity/data/actorView';
import type { BlockPositionKey } from '../world/positionKeys';
import { BlockReplica } from './replica/BlockReplica';
import type { BlockAt, BlockReplicaCounts } from './replica/BlockReplica';
import { EntityReplica } from './replica/EntityReplica';
import type { EntityReplicaCounts } from './replica/EntityReplica';
import { EntityReplication } from './replica/EntityReplication';
import type { EntityReplicationCounts } from './replica/EntityReplication';
import { broadcastSharedBatches } from './MinecraftSession';
import type ClientConnection from './ClientConnection';
import type PlayerSession from '../player/PlayerSession';
import { encodePacketBatchFromBuffersBySize, encodePacketsForCodec, FullFlushFragmentCache } from './encodePacketBatch';
import type { EncodedPacketBatch } from './encodePacketBatch';
import ActorEventPacket from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';
import AnimatePacket from '@jsprismarine/protocol/bedrock/packet/AnimatePacket';
import EmotePacket, { EmoteFlags } from '@jsprismarine/protocol/bedrock/packet/EmotePacket';
import BlockActorDataPacket from '@jsprismarine/protocol/bedrock/packet/BlockActorDataPacket';
import BlockPos from '@jsprismarine/protocol/bedrock/structure/BlockPos';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import UpdateBlockPacket, {
    UpdateBlockFlagsType,
    UpdateBlockLayerType
} from '@jsprismarine/protocol/bedrock/packet/UpdateBlockPacket';
import UpdateSubChunkBlocksPacket from '@jsprismarine/protocol/bedrock/packet/UpdateSubChunkBlocksPacket';
import UpdateSubChunkNetworkBlockInfo from '@jsprismarine/protocol/bedrock/structure/UpdateSubChunkNetworkBlockInfo';
import Vec3 from '@jsprismarine/protocol/bedrock/structure/Vec3';
import BlockEventPacket from '@jsprismarine/protocol/bedrock/packet/BlockEventPacket';
import LevelEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelEventPacket';
import PlaySoundPacket from '@jsprismarine/protocol/bedrock/packet/PlaySoundPacket';
import SpawnParticleEffectPacket from '@jsprismarine/protocol/bedrock/packet/SpawnParticleEffectPacket';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import { wireRuntimeIdOf } from './codec/itemData';
import { blockTranslationFor } from './codec/blockTranslation';
import type { BlockTranslation } from './codec/blockTranslation';
import { CRACK_PARTICLES } from '../entity/playerMining';
import { allSent } from './allSent';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import type {
    SessionPresenter,
    ShownAnimation,
    ShownBiomeChunk,
    ShownBlockChange,
    ShownBlockCracks,
    ShownEntityEvent,
    ShownEntityMove,
    ShownLevelEvent,
    ShownSound
} from '../player/presenter/SessionPresenter';
import { AnimateAction } from '@jsprismarine/protocol/bedrock/wire/definitions/animate';
import { ActorEvent } from '@jsprismarine/minecraft';
import { BlockCracks } from './BlockCracks';
import SubClientConnection from './SubClientConnection';
import { shulkerFacingFromNbt } from '../blockentity/contentRecord';
import { deathAnimationPacket } from '../editions/bedrock/deathAnimation';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { isWaterIdentifier } from '../entity/data/navigationView';

/**
 * The actor type a sound is attributed to, where vanilla sends something other than nothing.
 *
 * Protocol trivia, and the reason it lives here rather than in the world: a break carries a
 * bare `':'` and a place carries an empty string, which is a fact about the wire format and
 * about nothing else.
 */
const SOUND_ACTOR_TYPE: Partial<Record<LevelSoundEvent, string>> = {
    [SoundEvent.BREAK]: ':'
};

/**
 * The actor sounds every client plays itself and is never sent: an actor's hurt sound, which a
 * Bedrock client plays with the hurt animation's actor event and a Java client with the damage
 * event.
 * @bdsSee hurt-and-kill-mob
 * @javaSee LivingEntity.handleDamageEvent
 */
const CLIENT_PLAYED_ACTOR_SOUNDS: ReadonlySet<LevelSoundEvent> = new Set([SoundEvent.HURT]);

/** How far from an explosion a Java client is sent it: `ServerLevel.explode`'s 64 blocks. */
const EXPLOSION_RADIUS = 64;

/** What another edition is shown for a Bedrock animation, by its `Animate` action. */
const SHOWN_ANIMATIONS: Partial<Record<number, ShownAnimation>> = {
    [AnimateAction.Swing]: 'swing',
    [AnimateAction.CriticalHit]: 'critical',
    [AnimateAction.MagicCriticalHit]: 'magic-critical'
};

/** What another edition is shown for a Bedrock actor event; one not listed it is not shown. */
const SHOWN_ENTITY_EVENTS: Partial<Record<number, ShownEntityEvent>> = {
    [ActorEvent.LOVE_HEARTS]: 'love-hearts'
};

/** What another edition is shown for each Bedrock level event at a point that it shows. */
const SHOWN_LEVEL_EVENTS: Partial<Record<number, Exclude<ShownLevelEvent['kind'], 'block-broken'>>> = {
    [LevelEvent.SOUND_ZOMBIE_WOODEN_DOOR]: 'door-knocked',
    [LevelEvent.SOUND_ZOMBIE_DOOR_CRASH]: 'door-broken',
    [LevelEvent.PARTICLES_EYE_OF_ENDER_DEATH]: 'eye-of-ender-shattered'
};

/** A block change waiting for the end of the tick. */
interface BlockChange {
    position: Vector3;
    blockRuntimeId: number;
    /** The storage layer: 0 for the block, 1 for the liquid a waterlogged block holds. */
    layer: 0 | 1;
}

/** A packet grouped for the wire, with a stable identity for this flush's encoding cache. */
interface BlockPacket {
    readonly key: string;
    readonly packet: NetworkPacket<unknown>;
}

/** Builds the actor pose packet once, before the move is fanned out to tracking sessions. */
const movePacketFor = (entity: ShownActor, teleport: boolean): MoveActorAbsolutePacket => {
    const packet = new MoveActorAbsolutePacket();
    packet.runtimeEntityId = entity.getRuntimeId();
    packet.position = entity.getPosition();
    packet.pitch = entity.pitch;
    packet.yaw = entity.yaw;
    packet.headYaw = entity.headYaw;
    packet.flags =
        (entity.isOnGround() ? MoveActorAbsolutePacket.FLAG_ON_GROUND : 0) |
        (teleport ? MoveActorAbsolutePacket.FLAG_TELEPORT : 0);
    return packet;
};

/** A player's animation, as the players that see it are shown it. */
const animatePacketOf = ({ entity, action, data, swingSource }: OccurrenceKinds['animate']): AnimatePacket => {
    const packet = new AnimatePacket();
    packet.runtimeEntityId = entity;
    packet.action = action;
    packet.data = data;
    packet.swingSource = swingSource;
    return packet;
};

/**
 * A player's emote, as the players that see it are shown it: a packet the server encodes itself,
 * with the `ServerSide` flag the docs require on the copy a server sends.
 */
const emotePacketOf = ({
    entity,
    emote,
    lengthTicks,
    xuid,
    platformId,
    flags
}: OccurrenceKinds['emote']): EmotePacket => {
    const packet = new EmotePacket();
    packet.actorRuntimeId = entity;
    packet.emoteId = emote;
    packet.emoteLengthTicks = lengthTicks;
    packet.xuid = xuid;
    packet.platformId = platformId;
    packet.flags = flags | EmoteFlags.ServerSide;
    return packet;
};

/**
 * How the client applies a block change: as network-authored, with the neighboring visuals
 * recalculated, which is what Bedrock Dedicated Server's own block updates carry.
 */
const BLOCK_UPDATE_FLAGS = UpdateBlockFlagsType.Neighbors | UpdateBlockFlagsType.Network;

/** How many blocks a sub chunk spans on each axis. */
const SUB_CHUNK_SIZE = 16;

/** Which sub chunk a position is in, for grouping a tick's changes. */
const subChunkKey = (position: Vector3): string =>
    `${toChunk(position.getX())},${Math.floor(position.getY() / SUB_CHUNK_SIZE)},${toChunk(position.getZ())}`;

/** The origin corner of the sub chunk a position is in, which the packet names it by. */
const subChunkOrigin = (position: Vector3): BlockPos =>
    new BlockPos(
        toChunk(position.getX()) * SUB_CHUNK_SIZE,
        Math.floor(position.getY() / SUB_CHUNK_SIZE) * SUB_CHUNK_SIZE,
        toChunk(position.getZ()) * SUB_CHUNK_SIZE
    );

/** Identifies a change including the fixed flags carried by its wire packet. */
const blockChangeKey = ({ position, blockRuntimeId, layer }: BlockChange): string =>
    `${position.getX()},${position.getY()},${position.getZ()},${blockRuntimeId >>> 0},${BLOCK_UPDATE_FLAGS},${layer}`;

/** One change as an entry of a sub chunk's batch, whichever layer it lists the change under. */
/**
 * The `Sync Message - Entity Unique ID` of a change no actor syncs: -1 as the unsigned field
 * holds it, which protocol 2225's pinned Bedrock Dedicated Server writes on every entry of a fill and of a
 * script's block writes.
 */
const NO_SYNCED_ACTOR = 0xffff_ffff_ffff_ffffn;

const subChunkBlockInfo =
    (toClient: (runtimeId: number) => number) =>
    ({ position, blockRuntimeId }: BlockChange): UpdateSubChunkNetworkBlockInfo =>
        new UpdateSubChunkNetworkBlockInfo(
            new BlockPos(position.getX(), position.getY(), position.getZ()),
            toClient(blockRuntimeId),
            BLOCK_UPDATE_FLAGS,
            NO_SYNCED_ACTOR,
            0
        );

/** The level events whose data is a block runtime id, which the particles are textured with. */
const BLOCK_DATA_EVENTS: ReadonlySet<LevelEvent> = new Set([LevelEvent.PARTICLES_DESTROY_BLOCK, ...CRACK_PARTICLES]);

/**
 * The single-block update, which is shorter than a sub chunk packet holding one change.
 * @param toClient - The id the viewers' release writes for the world's.
 */
const updateBlockPacket = (
    { position, blockRuntimeId, layer }: BlockChange,
    toClient: (runtimeId: number) => number
): UpdateBlockPacket => {
    const packet = new UpdateBlockPacket();
    packet.x = position.getX();
    packet.y = position.getY();
    packet.z = position.getZ();
    packet.blockRuntimeId = toClient(blockRuntimeId);
    packet.flags = BLOCK_UPDATE_FLAGS;
    packet.layer = layer === 1 ? UpdateBlockLayerType.Liquid : UpdateBlockLayerType.Normal;
    return packet;
};

/** A Bedrock move as the plain data another edition's presenter reads. */
const shownMoveOf = (packet: MoveActorAbsolutePacket): ShownEntityMove => ({
    runtimeId: packet.runtimeEntityId,
    position: { x: packet.position.getX(), y: packet.position.getY(), z: packet.position.getZ() },
    yaw: packet.yaw,
    pitch: packet.pitch,
    headYaw: packet.headYaw,
    onGround: (packet.flags & MoveActorAbsolutePacket.FLAG_ON_GROUND) !== 0
});

/** The sub-client id of a split screen player's connection, or 0 for a connection's own player. */
const subClientIdOf = (connection: ClientConnection | undefined): number =>
    connection instanceof SubClientConnection ? connection.subClientId : 0;

/**
 * Turns what happened in one world into packets, and decides who gets them.
 *
 * The whole of the network's knowledge of a world lives here. It is the other half of
 * {@link WorldChangeSink}: the world says "a block changed there", this works out which
 * clients are near enough to care, builds the packet once and puts it on their connections.
 *
 * Before this, the world did all of it - it built `UpdateBlockPacket`s, reached through
 * players into their sessions and into their connections, and ran the shared-batch
 * compression itself.
 */
export class NetworkWorldReplicator implements WorldChangeSink {
    /**
     * Block changes read from the change log since the last flush, keyed by position.
     *
     * The map is the deduplication: physics rewrites the same position several times while a flow
     * settles, and only where it ended up is worth a packet.
     */
    private readonly pendingBlocks = new Map<BlockPositionKey, BlockChange>();
    /** The same as {@link pendingBlocks}, for the second layer, which holds a waterlogged block's water. */
    private readonly pendingLiquids = new Map<BlockPositionKey, BlockChange>();

    /**
     * Block entities whose fields the change log changed since the last flush, keyed by position.
     *
     * Keyed for the same reason {@link pendingBlocks} is, and with more to gain from it: a
     * block entity update carries the whole compound rather than a block's four bytes, so a
     * chest written twice in a tick is two copies of its 27 slots if nothing collapses them.
     */
    private readonly pendingBlockEntities = new Map<BlockPositionKey, BlockAt>();

    /** The block entities of the world's loaded chunks, which a block entity update is folded from. */
    private readonly blocks = new BlockReplica();

    /** The world's entities as the change log has them, and what their clients were sent of them. */
    private readonly entities: EntityReplication;
    /** The occurrences read from the change log since the last flush, in log order. */
    private readonly pendingOccurrences: OccurrenceEntry[] = [];
    /** The slots shown to their owners again since the last owner flush, in log order. */
    private readonly pendingOwnSlots: OccurrenceKinds['slot-shown'][] = [];
    /** The traders whose offers changed since the last owner flush, by entity id. */
    private readonly pendingTraders = new Set<EntityId>();

    /** Last pose for each actor that moved since the world's previous movement flush. */
    private readonly pendingMoves = new Map<number, MoveActorAbsolutePacket>();
    /** The cracks on the world's blocks, which a client of another edition is told stage by stage. */
    private readonly cracks = new BlockCracks();

    public constructor(
        private readonly world: World,
        private readonly server: Server
    ) {
        this.entities = new EntityReplication(new EntityReplica(() => server.getContent()), {
            viewers: () => world.getViewers(),
            viewerOf: (runtimeId) => world.viewerOf(runtimeId),
            identityOf: (runtimeId) => {
                const player = server.getStorePlayers().of(Number(runtimeId));
                if (player === undefined) return undefined;
                return {
                    uuid: player.getUUID(),
                    name: player.getName(),
                    platformChatId: player.platformChatId,
                    device: player.device,
                    subClientId: subClientIdOf(world.viewerOf(runtimeId)?.getConnection()),
                    op: server.getPermissionManager().isOp(player.getSubject()),
                    commandLevel: server.getPermissionManager().commandLevelOf({ subject: player.getSubject() }),
                    ...(player.javaTextures === undefined ? {} : { textures: player.javaTextures }),
                    ...(player.javaSkinParts === undefined ? {} : { skinParts: player.javaSkinParts })
                };
            },
            content: () => server.getContent(),
            compressionLevel: () => server.getConfig().getPacketCompressionLevel(),
            sendToTracked: (runtimeId, packetsForCodec) => this.sendToTrackedEntity(runtimeId, packetsForCodec),
            presentToTracked: (runtimeId, present) => this.presentToTrackers(runtimeId, present),
            queueMove: (packet) => this.queueMove(packet)
        });
    }

    /**
     * Everyone in this world who should be told about something that happened at `position`.
     *
     * The single answer to "who receives this". Every positional broadcast goes through here,
     * so there is one place that decides and one place to change - before this, each call site
     * picked its own collection and several of them reached across worlds.
     * @param {Vector3 | null} position - Where it happened; `null` means the whole world.
     * @param {AudienceOptions} [options] - Narrowing.
     * @returns The recipients' sessions: online, in this world, near enough.
     */
    public getViewers(position: Vector3 | null, options?: AudienceOptions): PlayerSession[] {
        const excluded = options?.exclude;
        const viewers = this.world.getViewers();
        let candidates = viewers;
        if (excluded !== undefined) {
            // By entity id, which is what a session holds of its player.
            const ids = new Set(
                ('getRuntimeId' in excluded ? [excluded] : excluded).map((left) => left.getRuntimeId())
            );
            candidates = viewers.filter((session) => !ids.has(session.runtimeId));
        }

        if (position === null || !this.server.getConfig().getProximityBroadcast()) return candidates;

        // A position carries the world it belongs to, so a caller that built one somewhere
        // else is asking the wrong world. Cheap guard against the class of bug where block
        // placement fanned out across every world on the server.
        if (position instanceof Position && position.getWorld() !== this.world) {
            this.server
                .getLogger()
                .verbose(`Refusing to broadcast into §b${this.world.getName()}§r for a position in another world`);
            return [];
        }

        return candidates.filter((session) =>
            isInView({
                event: position,
                viewer: session.getViewPosition(),
                viewDistance: session.getViewDistance(),
                radius: options?.radius
            })
        );
    }

    /**
     * Sends a packet to every player in this world, however far away they are.
     * @param packet - The packet to send.
     * @param {object} [options] - Recipients to leave out.
     */
    public send<T extends NetworkPacket<unknown>>(packet: T, options?: Pick<AudienceOptions, 'exclude'>): void {
        this.sendToAll(this.getViewers(null, options), packet);
    }

    /**
     * Sends a packet to the players near `position`.
     * @param {Vector3} position - Where it happened.
     * @param packet - The packet to send.
     * @param {AudienceOptions} [options] - A tighter radius, or recipients to leave out.
     */
    public sendAround<T extends NetworkPacket<unknown>>(position: Vector3, packet: T, options?: AudienceOptions): void {
        this.sendToAll(this.getViewers(position, options), packet);
    }

    /**
     * Like {@link sendAround}, for a packet that names a block runtime id: built once for each
     * codec among the audience, since an older release writes some blocks differently.
     */
    private sendBlockAround<T extends NetworkPacket<unknown>>(
        position: Vector3,
        build: (toClient: (runtimeId: number) => number) => T,
        options?: AudienceOptions
    ): void {
        const byCodec = new Map<ProtocolCodec, PlayerSession[]>();
        for (const viewer of this.getViewers(position, options)) {
            const codec = viewer.getConnection().codec;
            const audience = byCodec.get(codec);
            if (audience === undefined) byCodec.set(codec, [viewer]);
            else audience.push(viewer);
        }
        for (const [codec, audience] of byCodec) {
            this.sendToAll(audience, build(blockTranslationFor(codec.protocolVersion).toClient));
        }
    }

    /** @inheritdoc */
    public tickSealed(sealed: SealedTick): void {
        const { blocks, liquids, blockEntities } = this.blocks.read(sealed);
        // Keyed by position, so a block written twice before a flush - which liquid physics does
        // constantly, and a cascade of falling sand does by nature - travels once, as whatever it
        // finally settled on.
        for (const [key, { x, y, z, block }] of blocks) {
            this.pendingBlocks.set(key, { position: new Vector3(x, y, z), blockRuntimeId: block, layer: 0 });
            // The cracks were the block's that stood there.
            this.cracks.stopped({ x, y, z });
        }
        for (const [key, { x, y, z, block }] of liquids)
            this.pendingLiquids.set(key, { position: new Vector3(x, y, z), blockRuntimeId: block, layer: 1 });
        for (const [key, at] of blockEntities) this.pendingBlockEntities.set(key, at);
        // Read, and sent by `flushEntities` after the seal.
        this.entities.read(sealed);
        for (const entry of sealed.entries) {
            if (entry.kind === 'occurrence') {
                if (entry.occurrence === 'slot-shown') this.pendingOwnSlots.push(entry.data);
                else this.pendingOccurrences.push(entry);
            } else if (entry.kind === 'field' && entry.field === 'entity' && entry.address.field === MERCHANT_FIELD)
                this.pendingTraders.add(entry.address.entity);
        }
    }

    /**
     * A trader's offers go to every player with a trade screen open on it, whose prices the
     * trade screen works out for that player, and a slot goes to the player that carries it.
     */
    public flushOwnerViews(): void {
        const sends: Promise<void>[] = [];
        for (const { entity, container, slot } of this.pendingOwnSlots.splice(0))
            sends.push(this.world.viewerOf(entity)?.sendOwnSlot(container, slot) ?? Promise.resolve());

        if (this.pendingTraders.size > 0) {
            for (const session of this.world.getViewers()) {
                const trader = session.getOpenBlockContainer()?.trade?.trader;
                if (trader !== undefined && this.pendingTraders.has(trader.getRuntimeId()))
                    sends.push(session.sendTradeOffers());
            }
            this.pendingTraders.clear();
        }

        this.released(sends);
    }

    /**
     * Each occurrence is encoded once for each codec and compression group of its audience, as
     * `sendToAll` does, and the audience is worked out once, here, rather than by the code
     * that made the occurrence.
     */
    public flushOccurrences(): void {
        const occurrences = this.pendingOccurrences.splice(0);
        const sends: Promise<void>[] = [];
        for (const occurrence of occurrences) {
            const send = this.sendOccurrence(occurrence);
            if (send !== undefined) sends.push(send);
        }
        this.showCracks(sends);
        this.released(sends);
    }

    /**
     * Counts a tick of the cracks on the world's blocks, and shows each client of another edition
     * the ones near it whose stage changed, which a Bedrock client works out from the level events.
     */
    private showCracks(sends: Promise<void>[]): void {
        const changed = this.cracks.tick();
        if (changed.length === 0) return;
        const bySession = new Map<PlayerSession, ShownBlockCracks[]>();
        for (const crack of changed) {
            for (const session of this.getViewers(new Vector3(crack.x, crack.y, crack.z), {
                radius: WORLD_EVENT_RADIUS
            })) {
                if (session.presenter.edition === 'bedrock') continue;
                const shown = bySession.get(session);
                if (shown === undefined) bySession.set(session, [crack]);
                else shown.push(crack);
            }
        }
        for (const [session, shown] of bySession) sends.push(session.presenter.showBlockCracks(shown));
    }

    /**
     * Sends one occurrence to its audience.
     * @returns The send, which the flush lets go without waiting, or undefined when there is none.
     */
    private sendOccurrence(entry: OccurrenceEntry): Promise<void> | undefined {
        switch (entry.occurrence) {
            case 'world-effect':
                return this.sendWorldEffect(entry.data);
            case 'block-event':
                return this.sendBlockEvent(entry.data);
            case 'block-sound':
                return this.sendBlockSound(entry.data);
            case 'named-sound':
                return this.sendNamedSound(entry.data);
            case 'named-particle':
                return this.sendNamedParticle(entry.data);
            case 'actor-sound':
                return this.sendActorSound(entry.data);
            case 'actor-event':
                return this.sendActorEvent(entry.data);
            case 'death':
                return this.sendDeath(entry.data);
            case 'animate':
                return this.sendAnimation(entry.data);
            case 'hurt':
                return this.sendHurt(entry.data);
            case 'critical':
                return this.sendCritical(entry.data);
            case 'explosion':
                return this.sendExplosion(entry.data);
            case 'transient-block':
                return this.sendTransientBlock(entry.data);
            case 'impulse':
                // To the client that owns the body's movement, which moves it and says where it went.
                return this.world
                    .viewerOf(entry.data.entity)
                    ?.sendMotion(new Vector3(entry.data.x, entry.data.y, entry.data.z));
            case 'relayed-sound':
                return this.sendRelayedSound(entry.data);
            case 'step':
                return this.sendStep(entry.data);
            case 'emote':
                return this.sendToTrackedEntity(entry.data.entity, () => [emotePacketOf(entry.data)]);
            case 'status-effect':
                return this.sendStatusEffect(entry.data);
            default:
                // A shown block goes out with the block changes, and a vetoed action is a record.
                return undefined;
        }
    }

    /** @inheritdoc */
    public chunkEntered(x: number, z: number, blockEntities: Iterable<NBTTagCompound>): void {
        this.blocks.chunkEntered(x, z, blockEntities);
    }

    /** @inheritdoc */
    public chunkLeft(x: number, z: number): void {
        this.blocks.chunkLeft(x, z);
    }

    /** What the block replica holds and has done, for reports and tests. */
    public blockReplicaCounts(): BlockReplicaCounts {
        return this.blocks.counts();
    }

    /**
     * What a client is shown of one entity, folded from the change log.
     * @param entity - The entity's runtime id.
     * @returns The view, or undefined when no entry of the log has shown the entity entering.
     */
    public entityView(entity: EntityId): EntityView | undefined {
        return this.entities.replica.view(entity, this.entities.playerIdOf);
    }

    /** What the entity replica holds and has done, for reports and tests. */
    public entityReplicaCounts(): EntityReplicaCounts {
        return this.entities.replica.counts();
    }

    /** What entity replication has visited and encoded, for reports and tests. */
    public entityReplicationCounts(): EntityReplicationCounts {
        return this.entities.counts();
    }

    /**
     * One deflate per protocol version rather than one per block. An ocean draining into a cavern changes
     * a few thousand blocks in a tick, and each of those used to be its own batch and its own
     * synchronous zlib pass on the tick thread - which is most of what the tick was doing.
     * Twenty bytes of block update also compress far better in company than alone.
     */
    public flushBlockChanges(): void {
        if (this.pendingBlocks.size === 0 && this.pendingLiquids.size === 0) return;

        const changes = [...this.pendingBlocks.values(), ...this.pendingLiquids.values()];
        this.pendingBlocks.clear();
        this.pendingLiquids.clear();

        const proximity = this.server.getConfig().getProximityBroadcast();
        const viewers: PlayerSession[] = [];
        for (const session of this.world.getViewers()) {
            if (session.presenter.edition === 'bedrock') viewers.push(session);
            else this.showBlocksTo(session, changes, proximity);
        }
        if (viewers.length === 0) return;

        const config = this.server.getConfig();
        const fullFlushFragments = config.getPacketFullFlushFragments?.() ?? false;
        const fragmentCache = fullFlushFragments ? new FullFlushFragmentCache() : undefined;

        // With proximity off every client is told about everything, so the bytes are identical and
        // one compression per protocol version serves every client who speaks it.
        if (!proximity) {
            // Grouped by how each release writes the blocks, since an older one writes some
            // differently; sessions whose ids agree still share one batch per protocol.
            const byTranslation = new Map<BlockTranslation, ClientConnection[]>();
            for (const session of viewers) {
                const connection = session.getConnection();
                const translation = blockTranslationFor(connection.codec.protocolVersion);
                const connections = byTranslation.get(translation);
                if (connections === undefined) byTranslation.set(translation, [connection]);
                else connections.push(connection);
            }
            const broadcasts = [...byTranslation].map(([translation, connections]) =>
                broadcastSharedBatches(
                    connections,
                    this.blockPackets(changes, translation.toClient).map(({ packet }) => packet),
                    this.server.getConfig().getPacketCompressionLevel(),
                    (error) => this.server.getLogger().error(error),
                    // The configured threshold was already negotiated per connection; leave the override unset.
                    undefined,
                    { fullFlushFragments, fragmentCache }
                )
            );
            this.released(broadcasts);
            return;
        }

        const changesByChunk = new Map<string, { readonly order: number; readonly change: BlockChange }[]>();
        for (const [order, change] of changes.entries()) {
            const chunkX = toChunk(change.position.getX());
            const chunkZ = toChunk(change.position.getZ());
            const key = `${chunkX},${chunkZ}`;
            const bucket = changesByChunk.get(key);
            const entry = { order, change };
            if (bucket === undefined) changesByChunk.set(key, [entry]);
            else bucket.push(entry);
        }

        const groupsByCodec = new Map<
            ProtocolCodec,
            Map<
                string,
                {
                    readonly indices: number[];
                    readonly sessions: PlayerSession[];
                    readonly compressionAlgorithm: ClientConnection['compressionAlgorithm'];
                    readonly compressionThreshold: number;
                }
            >
        >();
        for (const session of viewers) {
            const viewer = session.getViewPosition();
            const viewDistance = session.getViewDistance();
            const centerX = toChunk(viewer.getX());
            const centerZ = toChunk(viewer.getZ());
            const reach = effectiveViewDistance(viewDistance) + VIEW_MARGIN_CHUNKS;
            const bucketRadius = Math.ceil(reach);
            const reachSquared = reach * reach;
            const visible: { readonly order: number; readonly change: BlockChange }[] = [];

            for (let offsetX = -bucketRadius; offsetX <= bucketRadius; offsetX++) {
                for (let offsetZ = -bucketRadius; offsetZ <= bucketRadius; offsetZ++) {
                    if (offsetX * offsetX + offsetZ * offsetZ > reachSquared) continue;
                    const bucket = changesByChunk.get(`${centerX + offsetX},${centerZ + offsetZ}`);
                    if (bucket === undefined) continue;

                    for (const entry of bucket) {
                        if (isInView({ event: entry.change.position, viewer, viewDistance })) visible.push(entry);
                    }
                }
            }

            if (visible.length === 0) continue;
            visible.sort((left, right) => left.order - right.order);

            const indices = visible.map(({ order }) => order);
            const connection = session.getConnection();
            const codec = connection.codec;
            let groups = groupsByCodec.get(codec);
            if (groups === undefined) {
                groups = new Map();
                groupsByCodec.set(codec, groups);
            }

            // Compression settings are negotiated per connection, so equal visibility sets
            // only share a frame when their algorithm and threshold also match.
            const signature = `${connection.compressionAlgorithm}:${connection.compressionThreshold}:${indices.join(',')}`;
            const group = groups.get(signature);
            if (group === undefined)
                groups.set(signature, {
                    indices,
                    sessions: [session],
                    compressionAlgorithm: connection.compressionAlgorithm,
                    compressionThreshold: connection.compressionThreshold
                });
            else group.sessions.push(session);
        }

        const compressionLevel = this.server.getConfig().getPacketCompressionLevel();
        const sends: Promise<void>[] = [];

        for (const [codec, groups] of groupsByCodec) {
            const { toClient } = blockTranslationFor(codec.protocolVersion);
            const encodedPackets = new Map<string, { packet: NetworkPacket<unknown>; buffer: Buffer }>();
            for (const group of groups.values()) {
                const visibleChanges = group.indices.map((index) => {
                    const change = changes[index];
                    if (change === undefined) throw new PrismarineNetworkErrors.MissingBlockChange({ index });
                    return change;
                });
                // Viewers can see different sets of chunks while sharing some of them. Cache
                // each complete wire packet so those shared subchunks are encoded once without
                // changing aggregation, visibility, or the per-viewer packet stream.
                const packets: NetworkPacket<unknown>[] = [];
                const buffers: Buffer[] = [];
                for (const { key, packet } of this.blockPackets(visibleChanges, toClient)) {
                    let encoded = encodedPackets.get(key);
                    if (encoded === undefined) {
                        const prepared = encodePacketsForCodec([packet], codec);
                        const preparedPacket = prepared.packets[0];
                        const buffer = prepared.buffers[0];
                        if (preparedPacket === undefined || buffer === undefined)
                            throw new PrismarineNetworkErrors.MissingEncodedBlockPacket();
                        encoded = { packet: preparedPacket, buffer };
                        encodedPackets.set(key, encoded);
                    }
                    packets.push(encoded.packet);
                    buffers.push(encoded.buffer);
                }

                const batch = encodePacketBatchFromBuffersBySize(packets, buffers, {
                    compressionLevel,
                    compressionAlgorithm: group.compressionAlgorithm,
                    compressionThreshold: group.compressionThreshold,
                    fullFlushFragments,
                    fragmentCache,
                    fragmentCodec: codec
                });
                if (batch instanceof Promise) {
                    const failedPacket = packets[0];
                    if (failedPacket === undefined) throw new PrismarineNetworkErrors.EmptyBlockChangeBatch();
                    for (const session of group.sessions) {
                        sends.push(session.getConnection().sendSharedBatchAsync(batch, failedPacket));
                    }
                } else {
                    for (const session of group.sessions) {
                        sends.push(
                            session
                                .getConnection()
                                .sendSharedBatch(batch.content, batch.packets, false, batch.packetBuffers)
                        );
                    }
                }
            }
        }

        this.released(sends);
    }

    /**
     * Hands a client of another edition the block changes it sees as plain data, which its
     * presenter encodes; the shared batches are Bedrock's.
     *
     * One change per block that changed in either layer, as the block now stands: its main
     * state, and whether water shares it. Read from the loaded chunk, since another edition
     * keeps both in one state - Java's `waterlogged` - and water flowing into a slab changes
     * only the second layer. A block whose chunk is gone is sent as its last main-layer change.
     * @param session - The viewer.
     * @param changes - This tick's changes, in the order made.
     * @param proximity - Whether a client sees only the changes in its view, or every one.
     */
    private showBlocksTo(session: PlayerSession, changes: readonly BlockChange[], proximity: boolean): void {
        const viewer = session.getViewPosition();
        const viewDistance = session.getViewDistance();
        const blocks = new Map<string, ShownBlockChange>();
        for (const { position, layer, blockRuntimeId } of changes) {
            if (proximity && !isInView({ event: position, viewer, viewDistance })) continue;
            const x = position.getX();
            const y = position.getY();
            const z = position.getZ();
            const chunk = this.world.getLoadedChunk(x >> 4, z >> 4);
            const key = `${x},${y},${z}`;
            blocks.delete(key);
            if (chunk !== null) {
                const water = BlockRuntimeIds.getState(chunk.getBlockRuntimeId(x, y, z, 1))?.name;
                const blockEntity = chunk.getBlockEntity(x, y, z);
                const facing = blockEntity === null ? undefined : shulkerFacingFromNbt(blockEntity.toNBT());
                blocks.set(key, {
                    x,
                    y,
                    z,
                    runtimeId: chunk.getBlockRuntimeId(x, y, z),
                    waterlogged: isWaterIdentifier(water),
                    ...(facing === undefined ? {} : { facing })
                });
            } else if (layer === 0) blocks.set(key, { x, y, z, runtimeId: blockRuntimeId, waterlogged: false });
        }
        if (blocks.size > 0) this.released([session.presenter.showBlocks([...blocks.values()])]);
    }

    /**
     * The Protocol packets for a set of block changes.
     *
     * One `UpdateSubChunkBlocksPacket` per sub chunk that changed more than one block, which
     * is the packet the protocol has for exactly this and what keeps a `/fill` from becoming
     * twenty thousand packets in one batch - a batch that size disconnects a real client. A
     * sub chunk with one change keeps its `UpdateBlockPacket`, which is the shorter of the two
     * for a single block and what a placement or a break sends.
     *
     * Grouping reorders changes across sub chunks. Nothing reads that order: the pending map
     * is keyed by position, so each position appears once and the result is the same whichever
     * sub chunk lands first.
     * @param {BlockChange[]} changes - What to put in the batch.
     * @param toClient - The id the viewers' release writes for each world id. The cache keys
     *   name the world id, which is right because the caller keeps one cache per codec.
     * @returns Packets and stable cache keys, in sub chunk order.
     */
    private blockPackets(changes: readonly BlockChange[], toClient: (runtimeId: number) => number): BlockPacket[] {
        const bySubChunk = new Map<string, BlockChange[]>();
        for (const change of changes) {
            const key = subChunkKey(change.position);
            const bucket = bySubChunk.get(key);
            if (bucket === undefined) bySubChunk.set(key, [change]);
            else bucket.push(change);
        }

        const packets: BlockPacket[] = [];
        for (const bucket of bySubChunk.values()) {
            const single = bucket.length === 1 ? bucket[0] : undefined;
            if (single !== undefined) {
                packets.push({ key: `block:${blockChangeKey(single)}`, packet: updateBlockPacket(single, toClient) });
                continue;
            }

            const firstChange = bucket[0];
            if (firstChange === undefined) throw new PrismarineNetworkErrors.EmptyBlockChangeSubChunk();
            packets.push({
                key: `subchunk:${subChunkKey(firstChange.position)}:${bucket.map(blockChangeKey).join(';')}`,
                packet: new UpdateSubChunkBlocksPacket({
                    subChunkBlockPosition: subChunkOrigin(firstChange.position),
                    blocksChanged: {
                        standards: bucket.filter(({ layer }) => layer === 0).map(subChunkBlockInfo(toClient)),
                        // The second layer, the water a waterlogged block holds.
                        extras: bucket.filter(({ layer }) => layer === 1).map(subChunkBlockInfo(toClient))
                    }
                })
            });
        }

        return packets;
    }

    /**
     * One `BlockActorDataPacket` per position rather than a shared batch, which is the
     * opposite of what {@link flushBlockChanges} does and right for the opposite reason. The
     * block changes are thousands of twenty-byte packets with the same contents for everyone;
     * these are a handful of whole compounds, and the audience differs per position, so there
     * is nothing for a shared compression to amortize.
     *
     * The audience is {@link getViewers}, whose test is already the disc of chunks the client
     * was streamed - see `world/Proximity.ts`. A client without the chunk has no block entity
     * to replace and drops the packet, and the chunk it gets later carries the new compound in
     * its own payload, so neither order loses the change.
     */
    public flushBlockEntities(): void {
        if (this.pendingBlockEntities.size === 0) return;

        const changes = [...this.pendingBlockEntities.values()];
        this.pendingBlockEntities.clear();

        for (const at of changes) {
            // Null when the block entity is gone: the block change that took it says so.
            const tags = this.blocks.compound(at);
            if (tags === null) continue;
            const packet = new BlockActorDataPacket({
                blockPosition: new BlockPos(at.x, at.y, at.z),
                actorDataTags: tags
            });

            const position = new Vector3(at.x, at.y, at.z);
            this.sendAround(position, packet);
            this.released([this.presentAround(position, {}, (presenter) => presenter.showBlockEntity(at, tags))]);
        }
    }

    /**
     * Sends the light the tick's block changes moved to each client of another edition that
     * holds the chunk, which keeps its own copy of the light. A Bedrock client works its light
     * out itself, so with none in the world the record is only cleared.
     */
    public flushLight(): void {
        const systems = this.world.getSystems();
        const changes = systems.takeLightChanges();
        if (changes.length === 0) return;
        const others = this.world.getViewers().filter((session) => session.presenter.edition !== 'bedrock');
        if (others.length === 0) return;
        const dimension = this.world.getDimension();
        const sends: Promise<void>[] = [];
        for (const { chunkX, chunkZ, sky, block } of changes) {
            // A chunk not written yet carries its light when it is; one already written but still
            // being compressed goes out ahead of this.
            const viewers = others.filter((session) => session.reachesChunk(chunkX, chunkZ));
            if (viewers.length === 0) continue;
            const read = (layer: 'sky' | 'block', sections: ReadonlySet<number>) =>
                new Map(
                    [...sections].map((sectionY) => [
                        sectionY,
                        systems.getSectionLight(layer, chunkX, sectionY, chunkZ)
                    ])
                );
            const light = { chunkX, chunkZ, dimension, sky: read('sky', sky), block: read('block', block) };
            for (const session of viewers) sends.push(session.presenter.showLight(light));
        }
        this.released(sends);
    }

    /**
     * Shows each player the chunks it holds of those whose biomes changed, in one call a player,
     * as vanilla's chunk map does after `/fillbiome`. A player that holds none of them is shown
     * nothing, and a chunk still queued for it carries its biomes when it is sent.
     *
     * A chunk on its way may have been read before the change, so it is sent again whole once it
     * lands, rather than shown: a Java client drops the biomes of a chunk it does not have yet.
     * @param chunks - The chunks whose biomes changed.
     * @javaSee ChunkMap.resendBiomesForChunks
     */
    public showBiomes(chunks: readonly ShownBiomeChunk[]): void {
        if (chunks.length === 0) return;
        const sends: Promise<void>[] = [];
        for (const session of this.world.getViewers()) {
            const held: ShownBiomeChunk[] = [];
            for (const chunk of chunks) {
                const [x, z] = [chunk.getX(), chunk.getZ()];
                if (session.holdsChunk(x, z)) held.push(chunk);
                else if (session.sendingChunk(x, z)) session.resendChunk(x, z);
            }
            if (held.length > 0) sends.push(session.presenter.showBiomes(held));
        }
        this.released(sends);
    }

    /** A block's noise, to the players near it but the one whose own client plays it. */
    private sendBlockSound({ x, y, z, sound, block, except, madeBy }: OccurrenceKinds['block-sound']): Promise<void> {
        const packetFor = (toClient: (runtimeId: number) => number): LevelSoundEventPacket => {
            const packet = new LevelSoundEventPacket();
            packet.sound = sound;

            // Center of the block, not its corner: the sound is placed in the world and a whole
            // block off is audible when it is right next to you. Only the packet is centered - the
            // audience is still resolved at the block itself.
            packet.positionX = x + 0.5;
            packet.positionY = y + 0.5;
            packet.positionZ = z + 0.5;

            packet.extraData = toClient(block); // In this case refers to block runtime Id
            packet.entityType = SOUND_ACTOR_TYPE[sound] ?? '';
            packet.isBabyMob = false;
            packet.disableRelativeVolume = false;
            return packet;
        };

        const audience: AudienceOptions = {
            radius: SOUND_RADIUS,
            ...(except === null ? {} : { exclude: { getRuntimeId: () => except } })
        };
        this.sendBlockAround(new Vector3(x, y, z), packetFor, audience);
        return this.playSoundAround(new Vector3(x, y, z), audience, {
            kind: 'block',
            event: sound,
            block,
            x: x + 0.5,
            y: y + 0.5,
            z: z + 0.5,
            ...(madeBy === null ? {} : { madeBy })
        });
    }

    /**
     * A sound by name, to the players near it.
     *
     * Content names most of its sounds by Java's sound events, such as `minecraft:item.bottle.fill`,
     * and Bedrock defines none of those names: the client plays nothing for a name it has no
     * definition for. A Java sound event goes out as the Bedrock definition it plays as, and a
     * name that is none, such as Bedrock's own `random.fizz`, goes out as it is.
     */
    private sendNamedSound({
        x,
        y,
        z,
        name,
        volume,
        pitch,
        madeBy,
        radius = SOUND_RADIUS,
        follows
    }: OccurrenceKinds['named-sound']): Promise<void> {
        const position = new Vector3(x, y, z);
        const packet = new PlaySoundPacket();
        packet.name = javaSoundToBedrock(name) ?? name;
        packet.position = position;
        packet.volume = volume;
        packet.pitch = pitch;

        this.sendAround(position, packet, { radius });
        const sound: ShownSound = {
            kind: 'named',
            name,
            volume,
            pitch,
            x,
            y,
            z,
            ...(madeBy === null ? {} : { madeBy })
        };
        // A sound from an entity follows it on a client that holds the entity, and stays put on one
        // that does not, as Java's `playSeededSound` falls back to the entity's position.
        return allSent(
            this.getViewers(position, { radius })
                .filter((session) => session.presenter.edition !== 'bedrock')
                .map((session) =>
                    session.presenter.playSound(
                        follows !== undefined && session.tracks(follows) ? { ...sound, entity: follows } : sound
                    )
                )
        );
    }

    /** A particle effect by name, to the players near it. */
    private sendNamedParticle({ x, y, z, name }: OccurrenceKinds['named-particle']): Promise<void> {
        const position = new Vector3(x, y, z);
        const packet = new SpawnParticleEffectPacket();
        packet.dimensionId = this.world.getDimension().bedrockId;
        packet.effectName = name;
        packet.position = position;

        this.sendAround(position, packet, { radius: WORLD_EVENT_RADIUS });
        return this.presentAround(position, { radius: WORLD_EVENT_RADIUS }, (presenter) =>
            presenter.showParticle({ name, x, y, z })
        );
    }

    /** A sound a client made, to the players near it but that client. */
    private sendRelayedSound(relayed: OccurrenceKinds['relayed-sound']): Promise<void> {
        const packet = new LevelSoundEventPacket();
        packet.sound = relayed.sound;
        packet.positionX = relayed.x;
        packet.positionY = relayed.y;
        packet.positionZ = relayed.z;
        packet.extraData = relayed.data;
        packet.entityType = relayed.type;
        packet.isBabyMob = relayed.baby;
        packet.disableRelativeVolume = relayed.global;
        packet.entityUniqueId = relayed.actor;
        packet.fireAtPosition =
            relayed.firedAt === null ? null : new Vector3(relayed.firedAt.x, relayed.firedAt.y, relayed.firedAt.z);

        const position = new Vector3(relayed.x, relayed.y, relayed.z);
        const audience: AudienceOptions = { radius: SOUND_RADIUS, exclude: { getRuntimeId: () => relayed.sender } };
        this.sendAround(position, packet, audience);
        // Only a sound of the server's enum has a name to look up, and only a positive extra
        // data can be the block a step or a placement is of. A Java client is sent the steps the
        // server works out for every walker, `step` occurrences, rather than the client's own.
        if (relayed.sound < 0 || relayed.sound === SoundEvent.STEP) return allSent([]);
        return this.playSoundAround(position, audience, {
            kind: 'entity',
            event: relayed.sound,
            entityType: relayed.type,
            ...(relayed.data > 0 ? { block: relayed.data } : {}),
            x: relayed.x,
            y: relayed.y,
            z: relayed.z
        });
    }

    /**
     * A walking entity's step, to the clients of another edition near it but the stepping
     * player's own, whose client plays it, as Java's `Player.playSound` leaves the player out. A
     * Bedrock client works the steps of what it sees out itself.
     * @javaSee Player.playSound(Lnet/minecraft/sounds/SoundEvent;FF)V
     */
    private sendStep({ entity, x, y, z, type, sounds }: OccurrenceKinds['step']): Promise<void> {
        const audience: AudienceOptions = { radius: SOUND_RADIUS, exclude: { getRuntimeId: () => entity } };
        return this.presentAround(new Vector3(x, y, z), audience, (presenter) =>
            allSent(sounds.map((sound) => presenter.playSound({ kind: 'step', entityType: type, sound, x, y, z })))
        );
    }

    /** An entity's noise, to the players near where it stood. */
    private sendActorSound({ entity, x, y, z, sound, type }: OccurrenceKinds['actor-sound']): Promise<void> {
        const packet = new LevelSoundEventPacket();
        packet.sound = sound;
        packet.positionX = x;
        packet.positionY = y;
        packet.positionZ = z;

        // Not a block runtime id here - for an actor sound the extra data is a pitch adjustment,
        // and -1 means "whatever this mob's own sound is". A zero would be read as a block.
        packet.extraData = -1;

        // Which mob is making it, so the client picks the zombie's grunt rather than a generic
        // thud. A player is deliberately the empty string: the client uses its own player sounds,
        // and naming `minecraft:player` here plays them twice.
        packet.entityType = this.world.viewerOf(entity) === undefined ? type : '';
        packet.entityUniqueId = entity;
        packet.isBabyMob = false;
        packet.disableRelativeVolume = false;

        if (CLIENT_PLAYED_ACTOR_SOUNDS.has(sound)) return allSent([]);
        this.sendAround(new Vector3(x, y, z), packet, { radius: SOUND_RADIUS });
        return this.playSoundAround(
            new Vector3(x, y, z),
            { radius: SOUND_RADIUS },
            { kind: 'entity', event: sound, entityType: type, x, y, z }
        );
    }

    /**
     * Plays a sound through the presenter of every client of another edition near it, which the
     * Bedrock sound packets sent beside it do not reach.
     */
    private playSoundAround(position: Vector3, audience: AudienceOptions, sound: ShownSound): Promise<void> {
        return this.presentAround(position, audience, (presenter) => presenter.playSound(sound));
    }

    /** Shows something through the presenter of every client of another edition near a point. */
    private presentAround(
        position: Vector3,
        audience: AudienceOptions,
        present: (presenter: SessionPresenter) => Promise<void>
    ): Promise<void> {
        return allSent(
            this.getViewers(position, audience)
                .filter((session) => session.presenter.edition !== 'bedrock')
                .map((session) => present(session.presenter))
        );
    }

    /**
     * A numbered level event, at a point or to the whole world, and what a client of another
     * edition near it is shown for it.
     */
    private sendWorldEffect({ position, effect, data, madeBy }: OccurrenceKinds['world-effect']): Promise<void> {
        if (position !== null && effect === LevelEvent.START_BLOCK_CRACKING) this.cracks.started(position, data);
        else if (position !== null && effect === LevelEvent.STOP_BLOCK_CRACKING) this.cracks.stopped(position);
        const protocolPosition = position === null ? null : new Vec3(position.x, position.y, position.z);
        // Without this every event played at the world origin: the sound arrived with no
        // direction to it and the particles were nowhere near the block.
        const packet = new LevelEventPacket({ eventId: effect, position: protocolPosition, data });

        if (position === null) {
            this.send(packet);
            return allSent([]);
        }

        const at = new Vector3(position.x, position.y, position.z);
        if (BLOCK_DATA_EVENTS.has(effect)) {
            this.sendBlockAround(
                at,
                (toClient) =>
                    new LevelEventPacket({ eventId: effect, position: protocolPosition, data: toClient(data) }),
                { radius: WORLD_EVENT_RADIUS }
            );
        } else this.sendAround(at, packet, { radius: WORLD_EVENT_RADIUS });

        const shown: ShownLevelEvent | undefined =
            effect === LevelEvent.PARTICLES_DESTROY_BLOCK
                ? { kind: 'block-broken', ...position, block: data, ...(madeBy == null ? {} : { madeBy }) }
                : SHOWN_LEVEL_EVENTS[effect] === undefined
                  ? undefined
                  : { kind: SHOWN_LEVEL_EVENTS[effect], ...position };
        if (shown === undefined) return allSent([]);
        return this.presentAround(at, { radius: WORLD_EVENT_RADIUS }, (presenter) => presenter.showLevelEvent(shown));
    }

    /** A block-defined event, such as a chest lid opening, to the players near the block. */
    private sendBlockEvent({ x, y, z, type, value }: OccurrenceKinds['block-event']): Promise<void> {
        const packet = new BlockEventPacket({
            blockPosition: new BlockPos(x, y, z),
            eventType: type,
            eventValue: value
        });
        const at = new Vector3(x + 0.5, y + 0.5, z + 0.5);
        const viewers = this.getViewers(at, { radius: WORLD_EVENT_RADIUS });
        this.sendToAll(viewers, packet);
        const others = viewers.filter((session) => session.presenter.edition !== 'bedrock');
        if (others.length === 0) return allSent([]);
        // Another edition names the block it happened to, which only a loaded chunk can say.
        const block = this.world.getLoadedChunk(x >> 4, z >> 4)?.getBlockRuntimeId(x, y, z);
        if (block === undefined) return allSent([]);
        return allSent(others.map((session) => session.presenter.showBlockEvent({ x, y, z, type, value, block })));
    }

    /**
     * An entity's animation, to the players tracking it: the Bedrock packet to each Bedrock
     * client, and the animation it stands for to each client of another edition.
     */
    private sendAnimation(animation: OccurrenceKinds['animate']): Promise<void> {
        const sends = [this.sendToTrackedEntity(animation.entity, () => [animatePacketOf(animation)])];
        const shown = SHOWN_ANIMATIONS[animation.action];
        if (shown !== undefined)
            sends.push(
                this.presentToTrackers(animation.entity, (presenter) =>
                    presenter.showAnimation(animation.entity, shown)
                )
            );
        return allSent(sends);
    }

    /**
     * A blow that hurt an entity, to the players tracking it and to its own client: the hurt
     * animation's actor event to a Bedrock client, and the hurt itself to a client of another
     * edition, which plays its own sound and tilts its own player's camera.
     */
    private sendHurt({ entity, damageType, cause, direct, yaw }: OccurrenceKinds['hurt']): Promise<void> {
        const sends = [
            this.sendActorEvent({ entity, event: ActorEvent.HURT_ANIMATION, data: 0 }),
            this.presentToTrackersAndSelf(entity, (presenter) =>
                presenter.showHurt({
                    runtimeId: entity,
                    damageType,
                    ...(cause === null ? {} : { cause }),
                    ...(direct === null ? {} : { direct }),
                    yaw
                })
            )
        ];
        return allSent(sends);
    }

    /**
     * A critical hit's stars, or a magic critical's. A Bedrock client is sent a critical hit's
     * stars as a level event at the target, as it always was, and no magic critical; a client of
     * another edition is shown the animation on the target, as Java's `Player.crit` and
     * `Player.magicCrit` send it to the attacker's trackers and the attacker.
     * @javaSee Player.crit
     * @javaSee Player.magicCrit
     */
    private sendCritical({ attacker, target, x, y, z, critical, magic }: OccurrenceKinds['critical']): Promise<void> {
        if (critical)
            this.sendAround(
                new Vector3(x, y, z),
                new LevelEventPacket({ eventId: LevelEvent.PARTICLES_CRIT, position: new Vec3(x, y, z), data: 0 }),
                { radius: WORLD_EVENT_RADIUS }
            );
        const sends: Promise<void>[] = [];
        if (critical)
            sends.push(
                this.presentToTrackersAndSelf(attacker, (presenter) => presenter.showAnimation(target, 'critical'))
            );
        if (magic)
            sends.push(
                this.presentToTrackersAndSelf(attacker, (presenter) =>
                    presenter.showAnimation(target, 'magic-critical')
                )
            );
        return allSent(sends);
    }

    /**
     * The block a falling block came to rest as, to each client of another edition that tracks the
     * falling block, as Java's `FallingBlockEntity.tick` sends it before discarding the entity.
     * @javaSee FallingBlockEntity.tick
     */
    private sendTransientBlock({ entity, x, y, z }: OccurrenceKinds['transient-block']): Promise<void> {
        const chunk = this.world.getLoadedChunk(x >> 4, z >> 4);
        if (chunk === null) return allSent([]);
        const block: ShownBlockChange = {
            x,
            y,
            z,
            runtimeId: chunk.getBlockRuntimeId(x, y, z),
            waterlogged: isWaterIdentifier(BlockRuntimeIds.getState(chunk.getBlockRuntimeId(x, y, z, 1))?.name)
        };
        return this.presentToTrackers(entity, (presenter) => presenter.showTransientBlock(block));
    }

    /**
     * An explosion: its level event to the Bedrock clients near it, and the explosion to each
     * client of another edition within `ServerLevel.explode`'s 64 blocks.
     * @javaSee ServerLevel.explode
     */
    private sendExplosion({ x, y, z, radius, blockCount, large }: OccurrenceKinds['explosion']): Promise<void> {
        const at = new Vector3(x, y, z);
        this.sendAround(
            at,
            new LevelEventPacket({ eventId: LevelEvent.PARTICLES_EXPLOSION, position: new Vec3(x, y, z), data: 0 }),
            {
                radius: WORLD_EVENT_RADIUS
            }
        );
        return this.presentAround(at, { radius: EXPLOSION_RADIUS }, (presenter) =>
            presenter.showExplosion({ x, y, z, radius, blockCount, large })
        );
    }

    /**
     * A status effect change of one entity, to the players tracking it, which share one encode
     * for each group, and to its own client, whose packet carries the tick of its last input.
     */
    private sendStatusEffect({ entity, change, effect }: OccurrenceKinds['status-effect']): Promise<void> {
        if (bedrockMobEffectId(effect.id) === undefined) return allSent([]);
        const sends = [
            this.sendToTrackedEntity(entity, () => {
                const packet = statusEffectPacket(entity, effect, change, 0n);
                return packet === undefined ? [] : [packet];
            })
        ];
        const own = this.world.viewerOf(entity);
        if (own !== undefined) {
            sends.push(
                own.sendStatusEffect({ getRuntimeId: () => entity }, effect, change),
                own.sendMovementAfter(effect, change)
            );
        }
        return allSent(sends);
    }

    /** Something that happened to one entity, to the players tracking it and to its own client. */
    private sendActorEvent({ entity, event, data, item }: OccurrenceKinds['actor-event']): Promise<void> {
        const packetForViewer = (codec: ProtocolCodec): ActorEventPacket => {
            const packet = new ActorEventPacket();
            packet.runtimeEntityId = entity;
            packet.event = event;
            packet.data = item === undefined ? data : wireRuntimeIdOf(codec.itemData, item, data);
            return packet;
        };
        const sends = [this.sendToTrackedEntity(entity, (codec) => [packetForViewer(codec)])];
        const own = this.world.viewerOf(entity);
        if (own?.presenter.edition === 'bedrock') sends.push(own.send(packetForViewer(own.getConnection().codec)));
        const shown = SHOWN_ENTITY_EVENTS[event];
        if (shown !== undefined)
            sends.push(this.presentToTrackersAndSelf(entity, (presenter) => presenter.showEntityEvent(entity, shown)));
        return allSent(sends);
    }

    /**
     * A step of an entity's death, to the players tracking it in each one's edition. The dying
     * reaches the entity's own client too, which plays its own player's death; the vanishing does
     * not, since a client never holds its own player as an entity it was shown.
     *
     * A revival shows the player to its trackers again, as vanilla does when it puts a new player
     * entity in the dead one's place: hidden and shown from the replica, which already holds the
     * player alive. A client that saw the death has no other way to stand the body up again.
     */
    private sendDeath({ entity, stage }: OccurrenceKinds['death']): Promise<void> {
        if (stage === 'revived') {
            const sight = this.entities.shownEntities().find((shown) => shown.getRuntimeId() === entity);
            if (sight === undefined) return allSent([]);
            // Both queued before either is awaited, so nothing about the player goes between them.
            return allSent(
                this.world
                    .getViewers()
                    .filter((session) => session.runtimeId !== entity && session.tracks(entity))
                    .flatMap((session) => [session.dropEntity(sight), session.considerEntity(sight)])
            );
        }

        const sends = [
            this.presentToTrackers(entity, (presenter) =>
                stage === 'dying' ? presenter.showEntityDying(entity) : presenter.showEntityGone(entity)
            )
        ];
        if (stage === 'dying') {
            sends.push(this.sendToTrackedEntity(entity, () => [deathAnimationPacket(entity)]));
            const own = this.world.viewerOf(entity);
            if (own !== undefined) sends.push(own.presenter.showEntityDying(entity));
            sends.push(this.playDeathSound(entity));
        }
        return allSent(sends);
    }

    /**
     * Plays an entity's death sound to the clients of another edition near it. A Bedrock client
     * plays it with the death animation, and is sent none.
     * @bdsSee hurt-and-kill-mob
     */
    private playDeathSound(entity: EntityId): Promise<void> {
        const dying = this.world.getActor(entity);
        if (dying === null) return allSent([]);
        const at = dying.getPosition();
        return this.playSoundAround(
            new Vector3(at.getX(), at.getY(), at.getZ()),
            { radius: SOUND_RADIUS },
            {
                kind: 'entity',
                event: SoundEvent.DEATH,
                entityType: dying.getType(),
                x: at.getX(),
                y: at.getY(),
                z: at.getZ()
            }
        );
    }

    /** Shows a change through the presenter of every client of another edition that tracks an entity, and its own. */
    private presentToTrackersAndSelf(
        runtimeId: bigint,
        present: (presenter: SessionPresenter) => Promise<void>
    ): Promise<void> {
        return allSent(
            this.world
                .getViewers()
                .filter((session) => session.presenter.edition !== 'bedrock' && session.tracks(runtimeId))
                .map((session) => present(session.presenter))
        );
    }

    /** Shows a change through the presenter of every client of another edition that tracks an entity, but its own. */
    private presentToTrackers(
        runtimeId: bigint,
        present: (presenter: SessionPresenter) => Promise<void>
    ): Promise<void> {
        return allSent(
            this.world
                .getViewers()
                .filter(
                    (session) =>
                        session.presenter.edition !== 'bedrock' &&
                        session.runtimeId !== runtimeId &&
                        session.tracks(runtimeId)
                )
                .map((session) => present(session.presenter))
        );
    }

    /**
     * {@inheritDoc WorldChangeSink.entityMoved}
     *
     * A move of an entity the entity replication shows goes out at the entity's next sync, as its
     * own writes do, and a teleport at once.
     */
    public entityMoved(entity: ShownActor, teleport = false): void {
        if (!teleport && this.entities.requestPose(entity.getRuntimeId())) return;
        this.queueMove(movePacketFor(entity, teleport));
    }

    /**
     * Keeps one final pose per actor for the tick. Its packet is encoded once for each protocol
     * codec, then viewers join their own visible subset from those shared bytes.
     */
    private queueMove(packet: MoveActorAbsolutePacket): void {
        const runtimeId = Number(packet.runtimeEntityId);
        const previous = this.pendingMoves.get(runtimeId);
        // Preserve a teleport flag until flush so later ordinary movement in this same tick
        // cannot turn a required snap into interpolation from the stale pre-teleport pose.
        if (previous !== undefined && (previous.flags & MoveActorAbsolutePacket.FLAG_TELEPORT) !== 0)
            packet.flags |= MoveActorAbsolutePacket.FLAG_TELEPORT;
        this.pendingMoves.set(runtimeId, packet);
    }

    /** @inheritdoc */
    public timeChanged(): void {
        // Each session reads its level's clock, which holds the time this change set.
        this.released(this.world.getViewers().map((session) => session.sendTime()));
    }

    /** @inheritdoc */
    public gameRuleChanged(name: string, value: boolean | number, editable: boolean): void {
        // A Java-only rule has no name a Bedrock client could match on.
        if (isJavaOnlyGameRule(name)) return;
        const rule = toNetworkGameRule(name, value, editable);
        this.released(this.world.getViewers().map((session) => session.sendGameRules([rule])));
    }

    /** @inheritdoc */
    public flushEntities(): void {
        this.released([this.entities.flush()]);
    }

    /** @inheritdoc */
    public flushDepartures(): void {
        this.released([this.entities.flushDepartures()]);
    }

    /** @inheritdoc */
    public reconcile(): void {
        const entities = this.entities.shownEntities();
        this.released(this.world.getViewers().map((session) => session.reconcileTrackedEntities(entities)));
    }

    /** @inheritdoc */
    public shownEntities(): readonly ShownEntity[] {
        return this.entities.shownEntities();
    }

    /**
     * Sends viewer-independent state to trackers, encoding one packet set per negotiated codec.
     * A player entity's own connection is left to its PlayerSession method so prediction packets
     * retain that client's input tick; observer packets use tick zero and share safely.
     * @param runtimeId - The runtime id of the entity whose state changed.
     * @param packetsForCodec - Builds the packet values with the selected codec's context.
     */
    private sendToTrackedEntity(
        runtimeId: bigint,
        packetsForCodec: (codec: ProtocolCodec) => readonly NetworkPacket<unknown>[]
    ): Promise<void> {
        const playersByCodec = new Map<ProtocolCodec, ClientConnection[]>();
        for (const session of this.world.getViewers()) {
            // By id, not by object: `tracks` answers yes for a client's own entity, and a player
            // in the entity store is shown through an actor, not the object its session holds.
            if (session.runtimeId === runtimeId || !session.tracks(runtimeId)) continue;
            // A client of another edition is shown the change through its presenter instead.
            if (session.presenter.edition !== 'bedrock') continue;

            const connection = session.getConnection();
            const group = playersByCodec.get(connection.codec);
            if (group === undefined) playersByCodec.set(connection.codec, [connection]);
            else group.push(connection);
        }

        const compressionLevel = this.server.getConfig().getPacketCompressionLevel();
        return allSent(
            [...playersByCodec].map(([codec, connections]) =>
                broadcastSharedBatches(connections, packetsForCodec(codec), compressionLevel, (error) =>
                    this.server.getLogger().error(error)
                )
            )
        );
    }

    /**
     * Lets sends that are already queued go without waiting for the transport, and logs each one
     * that fails. The flushes queue every packet before they return, in the order the tick
     * calls them.
     */
    private released(sends: readonly Promise<void>[]): void {
        for (const send of sends) void send.catch((error: unknown) => this.server.getLogger().error(error));
    }

    /**
     * Whether a client is sent a move: one of an entity it is shown, but not of its own player, nor
     * of the vehicle its player steers, which its client moved itself.
     */
    private seesMove(session: PlayerSession, packet: MoveActorAbsolutePacket): boolean {
        const runtimeId = packet.runtimeEntityId;
        if (runtimeId === session.runtimeId || !session.tracks(runtimeId)) return false;
        const steeredBy = this.entities.replica.field(runtimeId, 'steeredBy');
        return typeof steeredBy !== 'number' || BigInt(steeredBy) !== session.runtimeId;
    }

    /** @inheritdoc */
    public flushMovement(): void {
        if (this.pendingMoves.size === 0) return;

        const pendingMoves = [...this.pendingMoves.entries()];
        this.pendingMoves.clear();
        const sessionsByCodec = new Map<ProtocolCodec, PlayerSession[]>();
        for (const session of this.world.getViewers()) {
            // A client of another edition is handed the moves it sees as plain data, and its
            // presenter encodes them; the shared batches below are Bedrock's.
            if (session.presenter.edition !== 'bedrock') {
                const visible = pendingMoves.filter(([, packet]) => this.seesMove(session, packet));
                if (visible.length > 0)
                    this.released([session.presenter.moveEntities(visible.map(([, packet]) => shownMoveOf(packet)))]);
                continue;
            }
            const codec = session.getConnection().codec;
            const sessions = sessionsByCodec.get(codec);
            if (sessions === undefined) sessionsByCodec.set(codec, [session]);
            else sessions.push(session);
        }

        const compressionLevel = this.server.getConfig().getPacketCompressionLevel();
        const fullFlushFragments = this.server.getConfig().getPacketFullFlushFragments?.() ?? false;
        const fragmentCache = fullFlushFragments ? new FullFlushFragmentCache() : undefined;
        const sends: Promise<void>[] = [];

        for (const [codec, sessions] of sessionsByCodec) {
            // Resolve visibility once per viewer, then encode only the union. This keeps the
            // tracker checks linear in viewers × moved actors instead of rescanning viewers
            // once for every moved actor.
            const visibleMovesBySession = new Map<PlayerSession, (typeof pendingMoves)[number][]>();
            const visibleRuntimeIds = new Set<number>();
            for (const session of sessions) {
                const visibleMoves = pendingMoves.filter(([, packet]) => this.seesMove(session, packet));
                if (visibleMoves.length === 0) continue;
                visibleMovesBySession.set(session, visibleMoves);
                for (const [runtimeId] of visibleMoves) visibleRuntimeIds.add(runtimeId);
            }

            const sharedMoves = pendingMoves.filter(([runtimeId]) => visibleRuntimeIds.has(runtimeId));
            if (sharedMoves.length === 0) continue;

            const encoded = encodePacketsForCodec(
                sharedMoves.map(([, packet]) => packet),
                codec
            );
            const packetByRuntimeId = new Map<
                number,
                { readonly packet: NetworkPacket<unknown>; readonly buffer: Buffer }
            >();
            for (const [index, [runtimeId]] of sharedMoves.entries()) {
                const packet = encoded.packets[index];
                const buffer = encoded.buffers[index];
                if (packet === undefined || buffer === undefined) {
                    throw new PrismarineNetworkErrors.MissingEncodedMovement({ runtimeId });
                }
                packetByRuntimeId.set(runtimeId, { packet, buffer });
            }

            const visibleGroups = new Map<
                string,
                {
                    readonly packets: NetworkPacket<unknown>[];
                    readonly buffers: Buffer[];
                    readonly connections: ClientConnection[];
                    readonly compressionAlgorithm: ClientConnection['compressionAlgorithm'];
                    readonly compressionThreshold: number;
                }
            >();
            for (const [session, visibleMoves] of visibleMovesBySession) {
                const connection = session.getConnection();

                const signature = `${connection.compressionAlgorithm}:${connection.compressionThreshold}:${visibleMoves
                    .map(([runtimeId]) => runtimeId)
                    .join(',')}`;
                let group = visibleGroups.get(signature);
                if (group === undefined) {
                    const packets: NetworkPacket<unknown>[] = [];
                    const buffers: Buffer[] = [];
                    for (const [runtimeId] of visibleMoves) {
                        const encodedMove = packetByRuntimeId.get(runtimeId);
                        if (encodedMove === undefined)
                            throw new PrismarineNetworkErrors.MissingMovementBytes({ runtimeId });
                        packets.push(encodedMove.packet);
                        buffers.push(encodedMove.buffer);
                    }
                    group = {
                        packets,
                        buffers,
                        connections: [],
                        compressionAlgorithm: connection.compressionAlgorithm,
                        compressionThreshold: connection.compressionThreshold
                    };
                    visibleGroups.set(signature, group);
                }
                group.connections.push(session.getConnection());
            }

            const batchByVisibility = new Map<string, EncodedPacketBatch | Promise<EncodedPacketBatch>>();
            for (const [signature, group] of visibleGroups) {
                let batch = batchByVisibility.get(signature);
                if (batch === undefined) {
                    batch = encodePacketBatchFromBuffersBySize(group.packets, group.buffers, {
                        compressionLevel,
                        compressionAlgorithm: group.compressionAlgorithm,
                        compressionThreshold: group.compressionThreshold,
                        fullFlushFragments,
                        fragmentCache,
                        fragmentCodec: codec
                    });
                    batchByVisibility.set(signature, batch);
                }

                if (batch instanceof Promise) {
                    const failedPacket = group.packets[0];
                    if (failedPacket === undefined) throw new PrismarineNetworkErrors.EmptyMovementBatch();
                    for (const connection of group.connections) {
                        sends.push(connection.sendSharedBatchAsync(batch, failedPacket));
                    }
                } else {
                    for (const connection of group.connections) {
                        sends.push(
                            connection.sendSharedBatch(batch.content, batch.packets, false, batch.packetBuffers)
                        );
                    }
                }
            }
        }

        this.released(sends);
    }

    /**
     * Puts one packet on several connections, compressing it once.
     *
     * Recipients on the same protocol version get the same bytes, so each version's packet
     * layouts are encoded and compressed once, then framed for everyone on that version.
     *
     * The buffer is safe to share: `getBuffer()` returns a fresh copy on the write path,
     * RakNet only reads it, and fragmentation takes read-only slices of it.
     * @param audience - The sessions that receive it.
     * @param packet - The packet to send.
     */
    private sendToAll<T extends NetworkPacket<unknown>>(audience: PlayerSession[], packet: T): void {
        if (audience.length === 0) return;

        // One recipient is the common case for anything happening near a single player, and
        // the ordinary path already does exactly this.
        if (audience.length === 1) {
            void audience[0]!.send(packet);
            return;
        }

        broadcastSharedBatches(
            audience.map((session) => session.getConnection()),
            [packet],
            this.server.getConfig().getPacketCompressionLevel(),
            (error) => this.server.getLogger().error(error)
        );
    }
}

/**
 * The replicator for each world, built on first use.
 *
 * Network-side membership, deliberately: a world does not keep a list of the clients watching
 * it, it keeps the players in it. Which of those has a connection, and what that connection
 * has been told, is the network layer's own bookkeeping.
 */
export class WorldReplicators {
    private readonly byWorld = new WeakMap<World, NetworkWorldReplicator>();

    public constructor(private readonly server: Server) {}

    /**
     * The replicator for one world.
     * @param {World} world - The world.
     * @returns {NetworkWorldReplicator} Its replicator, created on first request.
     */
    public for(world: World): NetworkWorldReplicator {
        const existing = this.byWorld.get(world);
        if (existing) return existing;

        const replicator = new NetworkWorldReplicator(world, this.server);
        this.byWorld.set(world, replicator);
        return replicator;
    }
}
