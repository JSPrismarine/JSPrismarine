/**
 * A world's entities, replicated to its clients from the change log
 * ([ADR 0016](../../../../../docs/adr/0016-replication-reads-the-change-log.md)).
 *
 * Each sealed tick is read into the {@link EntityReplica}, and what the tick changed is sent after
 * the seal. An entity that entered is shown to the clients in range as it entered, and one that
 * left is taken off the clients that were shown it. An entity whose fields or slots a tick wrote is
 * visited, and only those: its equipment, its metadata, its health and its pose are sent when they
 * differ from what its viewers were last sent. That comparison is a throttle over the entities the
 * log names, as the breath's is, and it keeps the packets those viewers get the ones a comparison
 * of every entity against its last send used to give them. Nothing here reads a live entity: a
 * first sight is built from the replica too, encoded once for each codec and compression group.
 */
import type { Point3 } from '../../world/Proximity';
import { java_entity_tracking } from '@jsprismarine/bedrock-data';
import type { ProtocolCodec } from '@jsprismarine/protocol';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import { rotationByteOf } from '@jsprismarine/protocol/bedrock/wire/definitions/movement';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import UpdateAttributesPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAttributesPacket';
import { Vector3 } from '@jsprismarine/math';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import { AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { Metadata, MetadataFlag } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import type { SyncedProperties } from '@jsprismarine/protocol/bedrock/wire/structures/SyncedProperties';

import type { ServerContent } from '../../content/ServerContent';
import { applyActorMetadataProjection, sameActorMetadataProjection } from '../../entity/data/actorMetadata';
import type { ActorMetadataProjection } from '../../entity/data/actorMetadata';
import { healthAttributesOf } from '../../entity/data/actorView';
import type { EntityAppearance, ShownHealth, ShownPose } from '../../entity/data/actorView';
import { ITEM_STATE_FIELD, itemStackOfState } from '../../entity/data/droppedItems';
import { EXPERIENCE_ORB } from '../../entity/data/experienceOrbs';
import { FIREWORKS_ROCKET, ROCKET_FIREWORKS, rocketAttachment, rocketState } from '../../entity/data/fireworkRockets';
import { HANGING_STATE_FIELD, hangingFacingOf, paintingSightOf } from '../../entity/data/hangingEntities';
import { PAINTING, PAINTING_STATE_FIELD, paintingState } from '../../entity/data/paintings';
import { boxOf } from '../../entity/data/facts';
import { sameEquipmentItems } from '../../entity/equipment';
import { breathWorthSending } from '../../entity/playerBreath';
import type { ShownBreath } from '../../entity/playerBreath';
import { mayFlyIn } from '../../entity/playerComponents';
import { EYE_HEIGHT } from '../../entity/playerEyes';
import { PLAYER_IDENTIFIER } from '../../entity/playerOverlay';
import { HAND_SLOT_FIELD, HEAD_YAW_FIELD, slotKey } from '../../entity/playerShown';
import type { ShownPlayerState } from '../../entity/playerShown';
import type { ViewableEquipment } from '../../entity/predicateView';
import { restoredItem } from '../../inventory/persistence';
import { itemOfSlotValue } from '../../inventory/slotLog';
import type { EntityId } from '../../world/changelog/ChangeEntry';
import type { SealedTick } from '../../world/changelog/ChangeLog';
import { ACTOR_TRACKING_RANGE_CHUNKS } from '../../world/ShownActor';
import type { ShownEntity, ShownFirework } from '../../world/ShownActor';
import { sameSyncedProperties } from '../../editions/bedrock/actorProperties';
import { encodePacketBatchBySize } from '../encodePacketBatch';
import type { EncodedPacketBatch } from '../encodePacketBatch';
import type PlayerSession from '../../player/PlayerSession';
import { ridersShownTo } from '../../world/ShownActor';
import type { EntityRef, HeldEntity, MembershipChange, PlayerIdOf, ShownKind } from './EntityReplica';
import type { EntityReplica } from './EntityReplica';
import { isAppearanceField } from './EntityReplica';
import { equipmentPackets, firstSightPackets } from './firstSight';
import type { SessionPresenter, ShownEntityState, ShownVillager } from '../../player/presenter/SessionPresenter';
import { shownEntityStateOf } from '../../player/presenter/shownEntityState';
import { shownEquipmentOf } from '../../player/presenter/shownInventory';
import type { FirstSight, SightIdentity } from './firstSight';
import { allSent } from '../allSent';
import { bedrockYawOf } from '../../entity/data/bedrockBoats';
import { PADDLE_LEFT, PADDLE_RIGHT } from '../../entity/data/riding';
import { optionalNumberField } from '../../entity/data/entityFields';

/** The item a firework rocket in flight was, as Bedrock names it. */
const ROCKET_ITEM = 'minecraft:firework_rocket';
/**
 * How far an entity of a type Java does not have has to move before the movement is worth putting
 * on the wire, in blocks, along any one axis. Java's types use {@link SYNC_DISTANCE_SQUARED}.
 */
const MOVEMENT_EPSILON = 1e-4;

/**
 * The squared distance an entity synced on an update interval has to move from where its viewers
 * last saw it before a sync sends its position: Java's `ServerEntity.sendChanges` threshold.
 *
 * @javaSee ServerEntity.sendChanges
 */
const SYNC_DISTANCE_SQUARED = 7.62939453125e-6;

/**
 * The fields that move an entity, which a move is sent for and nothing else reads. A player's head
 * turns apart from its body, so a tick that writes only the head yaw still sends a move.
 */
const POSE_FIELDS: ReadonlySet<string> = new Set([
    'position',
    'yaw',
    'headYaw',
    'pitch',
    'teleports',
    'condition:on_ground',
    HEAD_YAW_FIELD
]);

/** The fields beside the pose and the appearance that change something an entity's viewers are sent. */
const SENT_FIELDS: ReadonlySet<string> = new Set([
    'attribute:health',
    'equipmentInventorySlots',
    HAND_SLOT_FIELD,
    'paddles',
    'standTicks',
    'dashing',
    'vehicle'
]);

/** Whether a write to a field can change anything an entity's viewers are sent. */
const isSentField = (field: string): boolean =>
    POSE_FIELDS.has(field) || SENT_FIELDS.has(field) || isAppearanceField(field);

/**
 * The fields whose writes leave an entity's appearance as it was last sent even when something
 * other than its own fields may have changed it ({@link EntityReplication.drifts}).
 */
const UNSHOWN_FIELDS: ReadonlySet<string> = new Set([
    ...POSE_FIELDS,
    'velocity',
    'statusEffectClock',
    'paddles',
    'dashing'
]);

/** The bit of a shown stance that says a horse stands on its hind legs. */
const STANCE_STANDING = 1;

/** The bit of a shown stance that says a camel dashes. */
const STANCE_DASHING = 2;

/** What a dropped stack's metadata projects to: nothing beyond its box. */
/**
 * What a dropped stack shows of its metadata: whether it burns, which a client draws on it, and
 * nothing else, as the rest of an item's flags are the client's own.
 */
const itemProjectionOf = (projection: ActorMetadataProjection): ActorMetadataProjection => ({
    flags: projection.flags.filter(({ flag }) => flag === MetadataFlag.ONFIRE),
    properties: []
});

/** One first-sight batch, encoded or compressing, with the packet to name if it fails. */
type FirstSightBatch = {
    readonly batch: EncodedPacketBatch | Promise<EncodedPacketBatch>;
    readonly first: NetworkPacket<unknown>;
};

/** What the viewers of one entity were last sent of it. */
type Shown = {
    readonly kind: ShownKind;
    /** The actor metadata as it was last sent, written over as it changes, as a client keeps it. */
    readonly metadata: Metadata;
    /** Whether the content's entity types were replaced since its appearance was last projected. */
    drifted: boolean;
    projection: ActorMetadataProjection;
    properties: SyncedProperties;
    pose: ShownPose;
    /** Whether its viewers were last told it stands on something, which a move carries. */
    onGround: boolean;
    /** A player's head yaw as its viewers were last sent it; undefined for any other entity. */
    headYaw: number | undefined;
    health: ShownHealth | undefined;
    equipment: ViewableEquipment;
    /** A player's breath as its viewers were last told it, which is sent in steps. */
    breath: ShownBreath | undefined;
    /** A villager's outfit and badge as its viewers were last shown them. */
    villager: ShownVillager | undefined;
    /** What it rode when its viewers were last shown its vehicle's riders. */
    vehicle: EntityId | undefined;
    /** A boat's paddles as its viewers were last shown them, as `riding.ts`'s paddle bits. */
    paddles: number;
    /**
     * The tick it was first shown, which its update interval counts from, as Java's
     * `ServerEntity.tickCount` counts from the tick the entity started being tracked.
     */
    readonly shownSince: number;
    /** How often its movement is synced; see {@link syncIntervalOf}. */
    readonly syncInterval: SyncInterval;
    /** Whether a horse stands and a camel dashes, as its viewers were last shown, in stance bits. */
    stance: number;
};

/**
 * How often an entity's movement is synced: every tick (`undefined`), every so many ticks, or
 * never on a schedule (`null`), only when something forces a sync.
 */
type SyncInterval = number | null | undefined;

/**
 * How often an entity's viewers are sent its movement: Java's `EntityType.updateInterval` for its
 * type, so a mob that walks or looks about every tick is synced every third, and a player every
 * second. A type Java does not have, such as one of Bedrock's own, is synced every tick.
 *
 * @javaSee ChunkMap.addEntity
 * @javaSee EntityType.updateInterval()I
 */
const syncIntervalOf = (identifier: string): SyncInterval => java_entity_tracking[identifier]?.updateInterval;

/**
 * How far, in chunks, clients follow an entity of a type: Java's `EntityType.clientTrackingRange`,
 * or {@link ACTOR_TRACKING_RANGE_CHUNKS} for a type Java does not have.
 *
 * @javaSee EntityType.clientTrackingRange()I
 */
const trackingRangeOf = (identifier: string): number =>
    java_entity_tracking[identifier]?.clientTrackingRange ?? ACTOR_TRACKING_RANGE_CHUNKS;

/**
 * The state a presenter of another edition shows, from the shown metadata, the villager data, the
 * paddles and the stance.
 */
const shownStateOf = (shown: Pick<Shown, 'metadata' | 'villager' | 'paddles' | 'stance'>): ShownEntityState => ({
    ...shownEntityStateOf(shown.metadata),
    ...(shown.villager === undefined ? {} : { villager: shown.villager }),
    ...(shown.paddles === 0
        ? {}
        : { paddles: { left: (shown.paddles & PADDLE_LEFT) !== 0, right: (shown.paddles & PADDLE_RIGHT) !== 0 } }),
    ...((shown.stance & STANCE_STANDING) === 0 ? {} : { standing: true }),
    ...((shown.stance & STANCE_DASHING) === 0 ? {} : { dashing: true })
});

/** What entity replication needs of its world and server. */
export interface EntityReplicationPorts {
    /** The sessions of the world's players, which every audience is drawn from. */
    viewers(): readonly PlayerSession[];
    /** The session of the player an entity is, if it is one. */
    viewerOf(runtimeId: bigint): PlayerSession | undefined;
    /** Who a player is, from the session that speaks for it. */
    identityOf(runtimeId: bigint): SightIdentity | undefined;
    /** The content now, which decides the items and the boxes. */
    content(): ServerContent;
    /** The configured compression level for shared batches. */
    compressionLevel(): number;
    /**
     * Shows a change through the presenter of every client of another edition that tracks an
     * entity, but its own; {@link sendToTracked} reaches the Bedrock ones.
     */
    presentToTracked(runtimeId: bigint, present: (presenter: SessionPresenter) => Promise<void>): Promise<void>;
    /** Sends packets built for each codec to every Bedrock client that tracks an entity, but its own. */
    sendToTracked(
        runtimeId: bigint,
        packetsForCodec: (codec: ProtocolCodec) => readonly NetworkPacket<unknown>[]
    ): Promise<void>;
    /** Queues a move for the tick's movement flush. */
    queueMove(packet: MoveActorAbsolutePacket): void;
}

/** What entity replication has done, by count, for reports and tests. */
export type EntityReplicationCounts = {
    /** Entities a flush visited: those a tick wrote something of that their viewers may be sent. */
    readonly visited: number;
    /** First-sight batches encoded, one for each entity, codec and compression group a flush showed it to. */
    readonly firstSightEncodes: number;
    /** First-sight batches handed to a client. */
    readonly firstSights: number;
};

/** The entities of one world, as its clients are shown them from the change log. */
export class EntityReplication {
    private readonly shown = new Map<EntityId, Shown>();
    private memberships: MembershipChange[] = [];
    /** The entities that left, in the order they left, for {@link EntityReplication.flushDepartures}. */
    private readonly departures: EntityId[] = [];
    private fields = new Map<EntityId, Set<string>>();
    private slots = new Map<EntityId, Set<string>>();
    /** The first-sight batches of this flush, by entity, then codec, then compression settings. */
    private readonly sights = new Map<EntityId, Map<ProtocolCodec, Map<string, FirstSightBatch>>>();
    private visited = 0;
    private firstSightEncodes = 0;
    private firstSights = 0;
    /** The tick last read, and the tick the last flush sent, which the update intervals count by. */
    private tick = 0;
    private flushedTick = Number.NEGATIVE_INFINITY;
    /** The entities that need a sync since the last flush, whose movement goes out now ({@link SyncInterval}). */
    private readonly needingSync = new Set<EntityId>();
    /** The entities that moved since their viewers were last sent a move, waiting for their next sync. */
    private readonly unsentPoses = new Set<EntityId>();
    /** The entities {@link EntityReplication.requestPose} named since the last flush. */
    private readonly requestedPoses = new Set<EntityId>();
    /** The entity types the last flush projected from, and which build of them it was. */
    private types: ServerContent['entities']['registry'] | undefined;
    private typesGeneration = 0;

    public constructor(
        public readonly replica: EntityReplica,
        private readonly ports: EntityReplicationPorts
    ) {}

    /**
     * Reads one sealed tick into the replica and keeps what it changed for the next flush. A tick
     * whose flush never ran is sent with the next one.
     */
    public read(sealed: SealedTick): void {
        const changes = this.replica.read(sealed);
        this.tick = sealed.tick;
        this.memberships.push(...changes.memberships);
        for (const { change, entity } of changes.memberships) {
            if (change !== 'leave') continue;
            this.fields.delete(entity);
            this.slots.delete(entity);
            this.unsentPoses.delete(entity);
        }
        for (const entity of changes.needingSync) this.needingSync.add(entity);
        this.fields = merged(this.fields, changes.fields);
        this.slots = merged(this.slots, changes.slots);
        this.sights.clear();
    }

    /**
     * Sends what the ticks read since the last flush changed: each entity that entered, in the
     * order they did, then each written entity's equipment and metadata in the order the replica
     * holds them, then their health. Moves are queued for the movement flush, and the entities
     * that left for {@link EntityReplication.flushDepartures}.
     */
    public flush(): Promise<void> {
        this.noteTypes();
        // Departures a failed tick never sent go first, ahead of anything that enters again.
        const sends = [this.flushDepartures()];
        const memberships = this.memberships;
        const fields = this.fields;
        const slots = this.slots;
        this.memberships = [];
        this.fields = new Map();
        this.slots = new Map();

        for (const [index, membership] of memberships.entries()) {
            // A leaving entity waits for `flushDepartures`, after the tick's occurrences, so an
            // event about it, such as a killing blow's hurt flash, reaches the clients tracking it
            // first. One that enters again later in this flush leaves in order instead.
            const entersAgain =
                membership.change === 'leave' &&
                memberships
                    .slice(index + 1)
                    .some(({ change, entity }) => change === 'enter' && entity === membership.entity);
            if (membership.change === 'leave' && !entersAgain) {
                this.shown.delete(membership.entity);
                this.departures.push(membership.entity);
            } else sends.push(this.showingMembership(membership));
        }
        this.sights.clear();

        // A requested pose waits on its sync like any other move, whether or not the tick wrote it.
        for (const entity of this.requestedPoses) this.unsentPoses.add(entity);
        this.requestedPoses.clear();

        const written = new Set<EntityId>();
        for (const [entity, names] of fields) if (this.concernsViewers(entity, names)) written.add(entity);
        for (const entity of slots.keys()) written.add(entity);
        // A holder that came or went changes the leash every entity it holds shows.
        if (memberships.length > 0) for (const entity of this.replica.leashed()) written.add(entity);
        const visits = [...written].flatMap((entity) => {
            const held = this.replica.held(entity);
            return held === undefined ? [] : [{ entity, held }];
        });
        visits.sort((left, right) => left.held.order - right.held.order);
        this.orderAroundRides(visits, fields);

        const health: (() => Promise<void>)[] = [];
        for (const { entity, held } of visits) {
            this.visited++;
            const changed = this.showChanges(
                entity,
                held,
                fields.get(entity) ?? NONE,
                slots.get(entity) ?? NONE,
                sends
            );
            if (changed !== undefined) health.push(changed);
        }
        // After the equipment and the metadata of every entity, as the attributes always went.
        for (const send of health) sends.push(send());
        this.sights.clear();
        this.showUnsentPoses(written);
        this.flushedTick = this.tick;
        this.needingSync.clear();
        return allSent(sends);
    }

    /**
     * Whether writes to an entity's fields can change anything its viewers are sent. Most ticks
     * write only what no client is shown, such as a dropped stack's age or how far a mob has
     * stepped, and such an entity is not visited.
     */
    private concernsViewers(entity: EntityId, fields: ReadonlySet<string>): boolean {
        if (some(fields, isSentField) || this.unsentPoses.has(entity)) return true;
        const known = this.shown.get(entity);
        return known === undefined || (known.kind !== 'item' && this.drifts(entity, known));
    }

    /**
     * Whether something other than an entity's own fields may have changed its appearance since it
     * was last projected: its leash's holder, which comes and goes, or the content.
     */
    private drifts(entity: EntityId, known: Shown): boolean {
        return known.drifted || this.replica.leashed().has(entity);
    }

    /** Marks every entity shown as drifted when the entity types were replaced since the last flush. */
    private noteTypes(): void {
        const { registry } = this.ports.content().entities;
        if (registry === this.types && registry.generation === this.typesGeneration) return;
        this.types = registry;
        this.typesGeneration = registry.generation;
        for (const shown of this.shown.values()) shown.drifted = true;
    }

    /**
     * Moves the vehicle a rider got on ahead of the rider, and the one it got off behind it, so a
     * client is shown a mount's controls before its rider sits and loses them after the rider is
     * off, as the pinned servers order them.
     * @bdsSee ride-horse
     */
    private orderAroundRides(
        visits: { readonly entity: EntityId; readonly held: HeldEntity }[],
        fields: ReadonlyMap<EntityId, ReadonlySet<string>>
    ): void {
        const riders = visits.filter(({ entity }) => fields.get(entity)?.has('vehicle') === true);
        for (const { entity } of riders) {
            const before = this.shown.get(entity)?.vehicle;
            const now = this.replica.vehicleOf(entity);
            if (before === now) continue;
            for (const [vehicle, ahead] of [
                [now, true],
                [before, false]
            ] as const) {
                if (vehicle === undefined) continue;
                const from = visits.findIndex((visit) => visit.entity === vehicle);
                if (from === -1) continue;
                const [moved] = visits.splice(from, 1);
                if (moved === undefined) continue;
                const at = visits.findIndex((visit) => visit.entity === entity);
                visits.splice(ahead ? at : at + 1, 0, moved);
            }
        }
    }

    /**
     * Has an entity's movement go out at its next sync, from where the replica then holds it,
     * rather than at once. For a caller that announces a move of an entity this replicates, such
     * as a player's client reporting where it walked.
     *
     * @param entity - The entity that moved.
     * @returns Whether this replicates the entity and took the move; when false, the caller sends
     *   the move itself.
     */
    public requestPose(entity: EntityId): boolean {
        if (!this.shown.has(entity)) return false;
        this.requestedPoses.add(entity);
        return true;
    }

    /**
     * Sends the moves this flush's visits left waiting whose sync is now due: an entity that moved
     * between two of its syncs and then stood still is sent where it stopped at the next one.
     */
    private showUnsentPoses(visited: ReadonlySet<EntityId>): void {
        for (const entity of this.unsentPoses) {
            if (visited.has(entity)) continue;
            const known = this.shown.get(entity);
            const held = this.replica.held(entity);
            if (known === undefined || held === undefined) {
                this.unsentPoses.delete(entity);
                continue;
            }
            if (!this.syncDue(known, this.needingSync.has(entity))) continue;
            this.unsentPoses.delete(entity);
            const player = known.kind === 'player' ? this.replica.player(held) : undefined;
            this.showPose(entity, held, known, player, NONE);
        }
    }

    /**
     * Whether an entity's movement goes out this flush: when something forces it, or when a tick
     * its interval syncs on has come since the last flush.
     *
     * @javaSee ServerEntity.sendChanges
     * @javaSee UpdateInterval.periodic
     */
    private syncDue(shown: Shown, forced: boolean): boolean {
        const interval = shown.syncInterval;
        if (forced || interval === undefined) return true;
        if (interval === null) return false;
        const since = shown.shownSince;
        return Math.floor((this.tick - since) / interval) > Math.floor((this.flushedTick - since) / interval);
    }

    /**
     * Takes the entities that left since the last flush off every client: each client forgets
     * them, shown or not, because a stale id left behind would block one from ever being tracked
     * again.
     */
    public flushDepartures(): Promise<void> {
        return allSent(this.departures.splice(0).map((entity) => this.drop(entity)));
    }

    /**
     * Every entity the replica holds, as tracking reads it. Showing one sends what its viewers
     * were last sent of it, from the replica.
     */
    public shownEntities(): ShownEntity[] {
        return [...this.replica.entries()].map(([entity, held]) => this.sightOf(entity, held, this.shown.get(entity)));
    }

    /** What entity replication has done. */
    public counts(): EntityReplicationCounts {
        return { visited: this.visited, firstSightEncodes: this.firstSightEncodes, firstSights: this.firstSights };
    }

    /** The resolver of a leash a player holds, through the sessions of the world's players. */
    public readonly playerIdOf: PlayerIdOf = (identity) => {
        const session = this.ports.viewers().find((candidate) => candidate.identity.uuid === identity);
        return session === undefined ? undefined : Number(session.runtimeId);
    };

    /**
     * {@link showMembership}, with a throw turned into the rejection of its sends. A first sight
     * that cannot be built throws while the flush runs, inside the world's replication, and would
     * otherwise skip the memberships after it and every phase of the world's replication after
     * the entities, block changes and movement among them.
     */
    private showingMembership(membership: MembershipChange): Promise<void> {
        try {
            return this.showMembership(membership);
        } catch (error: unknown) {
            return Promise.reject(error);
        }
    }

    private showMembership(membership: MembershipChange): Promise<void> {
        const { entity } = membership;
        const runtimeId = entity;
        // A first sight encoded for an earlier entry of this flush shows the entity as it entered
        // then; one that enters again is shown as it enters now.
        this.sights.delete(entity);
        if (membership.change === 'leave') {
            this.shown.delete(entity);
            return this.drop(entity);
        }

        const shown = this.firstShown(membership.entering);
        if (shown === undefined) return allSent([]);
        this.shown.set(entity, shown);
        // Everything already here, shown to an arriving player, which the tracker leaves itself out of.
        const sends = [this.ports.viewerOf(runtimeId)?.reconcileTrackedEntities(this.shownEntities()) ?? allSent([])];
        // And the arrival offered to everyone already here, as it entered.
        const sight = this.sightOf(entity, membership.entering, shown);
        for (const session of this.ports.viewers()) {
            if (session.runtimeId !== runtimeId) sends.push(session.considerEntity(sight));
        }
        return allSent(sends);
    }

    /** Has every client forget an entity, whether or not it was shown it. */
    private drop(entity: EntityId): Promise<void> {
        return allSent(this.ports.viewers().map((session) => session.dropEntity({ getRuntimeId: () => entity })));
    }

    /**
     * Sends what one written entity's viewers were not sent yet: its equipment and its metadata
     * now, and its move to the movement flush.
     * @returns Its health update, which goes after every entity's metadata, or undefined.
     */
    private showChanges(
        entity: EntityId,
        held: HeldEntity,
        fields: ReadonlySet<string>,
        slots: ReadonlySet<string>,
        sends: Promise<void>[]
    ): (() => Promise<void>) | undefined {
        const known = this.shown.get(entity);
        if (known === undefined) {
            // Held but never shown: an entity the replica took in before this flush began.
            const shown = this.firstShown(held);
            if (shown !== undefined) this.shown.set(entity, shown);
            return undefined;
        }
        const player = known.kind === 'player' ? this.replica.player(held) : undefined;

        if (known.kind !== 'item' && this.equipmentWritten(held, fields, slots, player)) {
            const worn = this.equipmentOf(held, player);
            if (!sameEquipmentItems(known.equipment, worn)) {
                const offhandEmptied = known.equipment.offhand !== undefined && worn.offhand === undefined;
                known.equipment = worn;
                sends.push(
                    this.ports.sendToTracked(entity, (codec) =>
                        equipmentPackets(entity, worn, codec.context, offhandEmptied)
                    ),
                    this.ports.presentToTracked(entity, (presenter) =>
                        presenter.showEquipment(entity, shownEquipmentOf(worn))
                    )
                );
            }
        }

        // A boat's paddles, a horse's stand and a camel's dash, which only an edition whose clients
        // draw them from entity data shows.
        const paddles = fields.has('paddles') ? this.paddlesOf(held) : known.paddles;
        const stance = fields.has('standTicks') || fields.has('dashing') ? this.stanceOf(held) : known.stance;
        const dataChanged = paddles !== known.paddles || stance !== known.stance;
        known.paddles = paddles;
        known.stance = stance;

        // An entity visited with nothing written is one whose leash holder came or went.
        const leashOnly = fields.size === 0 && slots.size === 0;
        let metadataSent = false;
        if (
            known.kind === 'item'
                ? fields.has('fireTicks')
                : leashOnly ||
                  some(fields, isAppearanceField) ||
                  (this.drifts(entity, known) && some(fields, (field) => !UNSHOWN_FIELDS.has(field)))
        ) {
            metadataSent = this.showMetadata(
                held.identifier,
                known,
                this.replica.appearance(held, this.playerIdOf),
                player
            );
            if (metadataSent) sends.push(this.sendMetadata(entity, known));
        }
        if (dataChanged && !metadataSent) {
            sends.push(
                this.ports.presentToTracked(entity, (presenter) =>
                    presenter.showEntityState(entity, shownStateOf(known))
                )
            );
        }

        if (some(fields, (field) => POSE_FIELDS.has(field)) || this.unsentPoses.has(entity)) {
            // Java syncs between intervals too when the entity needs a sync or teleported, or its
            // synced data changed (`Entity.needsSync`, `SynchedEntityData.isDirty`).
            const forced = fields.has('teleports') || this.needingSync.has(entity) || metadataSent;
            if (this.syncDue(known, forced)) {
                this.unsentPoses.delete(entity);
                this.showPose(entity, held, known, player, fields);
            } else this.unsentPoses.add(entity);
        }
        if (fields.has('vehicle')) this.showRiding(entity, known, sends);

        if (held.identifier === PLAYER_IDENTIFIER || known.kind === 'item' || !fields.has('attribute:health')) return;
        const health = this.replica.health(held);
        if (health === undefined || sameHealth(known.health, health)) return;
        known.health = health;
        return () =>
            this.ports.sendToTracked(entity, () => {
                const packet = new UpdateAttributesPacket();
                packet.runtimeEntityId = entity;
                // The health alone, as it was the one attribute that changed.
                packet.attributes = healthAttributesOf(health)
                    .getAttributes()
                    .filter((attribute) => attribute.getName() === AttributeIds.Health);
                packet.tick = 0n;
                return [packet];
            });
    }

    /**
     * The paddles the replica holds for a boat, as `riding.ts`'s paddle bits, or none for an entity
     * whose body the replica holds no paddles of, such as a player.
     */
    private paddlesOf(held: HeldEntity): number {
        return optionalNumberField('paddles')(this.replica.field(held, 'paddles') ?? null) ?? 0;
    }

    /** Whether the replica holds a horse standing and a camel dashing, in stance bits. */
    private stanceOf(held: HeldEntity): number {
        const standing = (optionalNumberField('standTicks')(this.replica.field(held, 'standTicks') ?? null) ?? 0) > 0;
        const dashing = this.replica.field(held, 'dashing') === true;
        return (standing ? STANCE_STANDING : 0) | (dashing ? STANCE_DASHING : 0);
    }

    /**
     * Shows the riders of the vehicle an entity got off and of the one it got on, each to every
     * client that is shown that vehicle.
     */
    private showRiding(entity: EntityId, known: Shown, sends: Promise<void>[]): void {
        const before = known.vehicle;
        const now = this.replica.vehicleOf(entity);
        if (before === now) return;
        known.vehicle = now;
        for (const vehicle of [before, now]) if (vehicle !== undefined) sends.push(this.presentRiders(vehicle));
    }

    /** Shows one vehicle's riders to every client shown it, each the riders it is shown itself. */
    private presentRiders(vehicle: EntityId): Promise<void> {
        const riders = this.replica.ridersOf(vehicle);
        return allSent(
            this.ports
                .viewers()
                .flatMap((session) =>
                    session.tracks(vehicle)
                        ? [session.presenter.showRiders(vehicle, ridersShownTo(session, riders))]
                        : []
                )
        );
    }

    /** Writes a changed projection and a player's own state into the shown metadata. @returns Whether to send it. */
    private showMetadata(
        identifier: string,
        shown: Shown,
        appearance: EntityAppearance,
        player: ShownPlayerState | undefined
    ): boolean {
        let changed = false;
        shown.drifted = false;
        const projection = shown.kind === 'item' ? itemProjectionOf(appearance.metadata) : appearance.metadata;
        if (!sameActorMetadataProjection(shown.projection, projection)) {
            // The type's box under the projection, which a sleeper's box overrides while it lies
            // in bed and gives back when it gets up.
            const { width, height } = boxOf(this.ports.content().entities.registry, identifier);
            shown.metadata.setBoundingBox(width, height);
            applyActorMetadataProjection(shown, projection);
            shown.projection = projection;
            changed = true;
        }
        // Its profession, biome and level each change the projection too, so this goes out with it.
        shown.villager = appearance.villager;
        if (player !== undefined) {
            const { metadata } = shown;
            const canFly = mayFlyIn(player.gamemode);
            if (
                metadata.sprinting !== player.sprinting ||
                metadata.getGenericFlag(ActorFlags.GLIDING) !== player.gliding ||
                metadata.canFly !== canFly
            )
                changed = true;
            metadata.setSprinting(player.sprinting);
            metadata.setGenericFlag(ActorFlags.GLIDING, player.gliding);
            metadata.setCanFly(canFly);
            const breath = { air: player.air, breathing: player.breathing };
            metadata.setAir(breath.air);
            metadata.setBreathing(breath.breathing);
            if (shown.breath === undefined || breathWorthSending(shown.breath, breath, metadata.maxAir)) {
                shown.breath = breath;
                changed = true;
            }
        }
        if (!sameSyncedProperties(shown.properties, appearance.properties)) {
            shown.properties = appearance.properties;
            changed = true;
        }
        return changed;
    }

    private sendMetadata(entity: EntityId, shown: Shown): Promise<void> {
        const { metadata, properties } = shown;
        const sends = [
            this.ports.sendToTracked(entity, () => {
                const packet = new SetActorDataPacket();
                packet.runtimeEntityId = entity;
                packet.metadata = metadata;
                packet.syncedProperties = properties;
                packet.tick = 0n;
                return [packet];
            })
        ];
        sends.push(
            this.ports.presentToTracked(entity, (presenter) => presenter.showEntityState(entity, shownStateOf(shown)))
        );
        const own = this.ports.viewerOf(entity);
        if (own !== undefined)
            sends.push(
                own.sendMetadataFor({ getRuntimeId: () => entity, metadata, getSyncedProperties: () => properties })
            );
        return allSent(sends);
    }

    /** Queues a move when the entity stands or faces anywhere new since the last one sent. */
    private showPose(
        entity: EntityId,
        held: HeldEntity,
        shown: Shown,
        player: ShownPlayerState | undefined,
        fields: ReadonlySet<string>
    ): void {
        const { identifier } = held;
        const pose = this.replica.pose(held);
        const onGround = this.replica.onGround(held);
        const last = shown.pose;
        const dx = last.x - pose.x;
        const dy = last.y - pose.y;
        const dz = last.z - pose.z;
        const stayed =
            shown.syncInterval === undefined
                ? Math.abs(dx) < MOVEMENT_EPSILON && Math.abs(dy) < MOVEMENT_EPSILON && Math.abs(dz) < MOVEMENT_EPSILON
                : dx * dx + dy * dy + dz * dz < SYNC_DISTANCE_SQUARED;
        // Compared as the bytes the packet carries, as Java compares `Mth.packDegrees`: a turn
        // smaller than a 256th of a circle reaches a client as no turn at all.
        const sameAngle = (before: number | undefined, after: number | undefined): boolean =>
            before === after ||
            (before !== undefined && after !== undefined && rotationByteOf(before) === rotationByteOf(after));
        const still =
            stayed &&
            shown.onGround === onGround &&
            sameAngle(bedrockYawOf(identifier, last.yaw), bedrockYawOf(identifier, pose.yaw)) &&
            sameAngle(last.headYaw, pose.headYaw) &&
            sameAngle(last.pitch, pose.pitch) &&
            sameAngle(shown.headYaw, player?.headYaw);
        if (still) return;
        shown.pose = pose;
        shown.onGround = onGround;
        shown.headYaw = player?.headYaw;

        const packet = new MoveActorAbsolutePacket();
        packet.runtimeEntityId = entity;
        packet.position =
            player === undefined
                ? new Vector3(pose.x, pose.y, pose.z)
                : new Vector3(pose.x, pose.y + EYE_HEIGHT, pose.z);
        packet.pitch = pose.pitch;
        packet.yaw = bedrockYawOf(identifier, pose.yaw);
        packet.headYaw = player?.headYaw ?? pose.headYaw;
        // A dropped stack is never said to be on the ground: the client draws its landing itself.
        packet.flags =
            (shown.kind !== 'item' && onGround ? MoveActorAbsolutePacket.FLAG_ON_GROUND : 0) |
            (fields.has('teleports') ? MoveActorAbsolutePacket.FLAG_TELEPORT : 0);
        this.ports.queueMove(packet);
    }

    /**
     * Whether a tick wrote what an entity is shown holding and wearing: a slot one of its
     * equipment slots reads, a mob's aliases, or a player's hand.
     */
    private equipmentWritten(
        held: EntityRef,
        fields: ReadonlySet<string>,
        slots: ReadonlySet<string>,
        player: ShownPlayerState | undefined
    ): boolean {
        if (player === undefined) {
            if (fields.has('equipmentInventorySlots')) return true;
            if (slots.size === 0) return false;
            const read = new Set(
                [...(this.replica.equipmentAddresses(held)?.values() ?? [])].map((at) => slotKey(at.container, at.slot))
            );
            return some(slots, (slot) => read.has(slot));
        }
        return (
            fields.has(HAND_SLOT_FIELD) ||
            some(slots, (slot) => slot === slotKey('inventory', player.handSlot) || !slot.startsWith('inventory:'))
        );
    }

    /** What an entity is shown holding and wearing, from the slots the replica holds. */
    private equipmentOf(held: EntityRef, player: ShownPlayerState | undefined): ViewableEquipment {
        const content = this.ports.content();
        const item = (container: string, slot: number) =>
            itemOfSlotValue(this.replica.slot(held, container, slot) ?? null, content) ?? undefined;
        if (player === undefined) {
            const worn: ViewableEquipment = {};
            for (const [slot, at] of this.replica.equipmentAddresses(held) ?? []) {
                const found = item(at.container, at.slot);
                if (found !== undefined) worn[slot] = found;
            }
            return worn;
        }
        return {
            mainhand: item('inventory', player.handSlot),
            offhand: item('offhand', 0),
            head: item('armor', 0),
            chest: item('armor', 1),
            legs: item('armor', 2),
            feet: item('armor', 3)
        };
    }

    /**
     * How far clients follow an entity: the range of its type, or of anything riding it, directly
     * or not, whichever is furthest, as Java's `TrackedEntity.getEffectiveRange` reads it. A boat
     * a player sits in is followed as far as the player is.
     *
     * @javaSee ChunkMap$TrackedEntity.getEffectiveRange
     */
    private trackingRange(entity: EntityId, identifier: string, seen = new Set<EntityId>()): number {
        seen.add(entity);
        let range = trackingRangeOf(identifier);
        for (const rider of this.replica.ridersOf(entity)) {
            const held = seen.has(rider) ? undefined : this.replica.held(rider);
            if (held !== undefined) range = Math.max(range, this.trackingRange(rider, held.identifier, seen));
        }
        return range;
    }

    /** What an entity's viewers are sent when they first see it, built from the replica. */
    private firstShown(held: HeldEntity): Shown | undefined {
        const kind = this.replica.kindOf(held);
        if (kind === undefined) return undefined;
        const appearance = this.replica.appearance(held, this.playerIdOf);
        const player = kind === 'player' ? this.replica.player(held) : undefined;

        const metadata = new Metadata();
        const { width, height } = boxOf(this.ports.content().entities.registry, held.identifier);
        metadata.setBoundingBox(width, height);
        const projection = kind === 'item' ? itemProjectionOf(appearance.metadata) : appearance.metadata;
        const shown: Shown = {
            kind,
            metadata,
            drifted: false,
            projection,
            properties: appearance.properties,
            pose: this.replica.pose(held),
            onGround: this.replica.onGround(held),
            headYaw: player?.headYaw,
            health: this.replica.health(held),
            equipment: kind === 'item' ? {} : this.equipmentOf(held, player),
            breath: undefined,
            villager: appearance.villager,
            vehicle: this.replica.vehicleOf(held),
            paddles: this.paddlesOf(held),
            shownSince: this.tick,
            syncInterval: syncIntervalOf(held.identifier),
            stance: this.stanceOf(held)
        };
        applyActorMetadataProjection(shown, projection);
        if (player !== undefined) this.showMetadata(held.identifier, shown, appearance, player);
        return shown;
    }

    /** A firework rocket as the replica holds it: the stack it was, its glider and how it flies. */
    private fireworkOf(held: HeldEntity): ShownFirework {
        const attachment = this.replica.field(held, `component:${rocketAttachment.component}`);
        const flight = this.replica.field(held, `component:${rocketState.component}`);
        return {
            item: {
                name: ROCKET_ITEM,
                count: 1,
                ...(held.fireworks === undefined ? {} : { components: { [ROCKET_FIREWORKS]: held.fireworks } })
            },
            ...(rocketAttachment.is(attachment) ? { attachedTo: BigInt(attachment.entity) } : {}),
            shotAtAngle: rocketState.is(flight) && flight.shotAtAngle
        };
    }

    /** One entity as tracking reads it, showing what `shown` holds of it, or its state now. */
    private sightOf(entity: EntityId, held: HeldEntity, shown: Shown | undefined): ShownEntity {
        const kind = shown?.kind ?? this.replica.kindOf(held);
        const pose = this.replica.pose(held);
        const position: Point3 =
            kind === 'player' ? new Vector3(pose.x, pose.y + EYE_HEIGHT, pose.z) : new Vector3(pose.x, pose.y, pose.z);
        const range = this.trackingRange(entity, held.identifier);
        return {
            getRuntimeId: () => entity,
            getPosition: () => position,
            getTrackingRange: () => range,
            riding: () => {
                const vehicle = this.replica.vehicleOf(held);
                return {
                    ...(vehicle === undefined ? {} : { vehicle, vehicleRiders: this.replica.ridersOf(vehicle) }),
                    riders: this.replica.ridersOf(entity)
                };
            },
            describe: () => {
                const identity = kind === 'player' ? this.ports.identityOf(entity) : undefined;
                const gamemode = identity === undefined ? undefined : this.replica.player(held)?.gamemode;
                const known = shown ?? this.shown.get(entity);
                const equipment =
                    kind === 'item'
                        ? {}
                        : (known?.equipment ??
                          this.equipmentOf(held, kind === 'player' ? this.replica.player(held) : undefined));
                const stack =
                    kind === 'item' ? itemStackOfState(this.replica.field(held, ITEM_STATE_FIELD)) : undefined;
                const facing = hangingFacingOf(this.replica.field(held, HANGING_STATE_FIELD));
                const picture = this.replica.field(held, PAINTING_STATE_FIELD);
                const paintingVariant = paintingState.is(picture) ? picture.variant : undefined;
                const firework = held.identifier === FIREWORKS_ROCKET ? this.fireworkOf(held) : undefined;
                return {
                    type: held.shownIdentifier,
                    ...(stack === undefined ? {} : { item: { name: stack.name, count: stack.count } }),
                    ...(held.shownIdentifier === EXPERIENCE_ORB ? { experience: held.orbValue } : {}),
                    ...(firework === undefined ? {} : { firework }),
                    ...(facing === undefined ? {} : { facing }),
                    ...(paintingVariant === undefined ? {} : { paintingVariant }),
                    feet: { x: pose.x, y: pose.y, z: pose.z },
                    equipment: shownEquipmentOf(equipment),
                    ...(known === undefined ? {} : { state: shownStateOf(known) }),
                    yaw: pose.yaw,
                    pitch: pose.pitch,
                    headYaw: pose.headYaw,
                    ...(identity === undefined
                        ? {}
                        : {
                              player: {
                                  uuid: identity.uuid.toString(),
                                  name: identity.name,
                                  ...(identity.listName === undefined ? {} : { displayName: identity.listName }),
                                  ...(identity.textures === undefined ? {} : { textures: identity.textures }),
                                  ...(identity.skinParts === undefined ? {} : { skinParts: identity.skinParts }),
                                  ...(gamemode === undefined ? {} : { gamemode })
                              }
                          })
                };
            },
            // Builds and queues the batch before it returns, so a batch that cannot be built
            // throws here and the entity is not marked as shown.
            spawnTo: (session) => {
                const known = shown ?? this.shown.get(entity) ?? this.firstShown(held);
                if (known === undefined) return Promise.resolve();
                const sight = this.firstSightBatch(entity, held, known, session);
                if (sight === undefined) return Promise.resolve();
                this.firstSights++;
                const { batch, first } = sight;
                // A large one compresses off the thread, and its place in the queue is held now.
                if (batch instanceof Promise) return session.getConnection().sendSharedBatchAsync(batch, first);
                return session
                    .getConnection()
                    .sendSharedBatch(batch.content, batch.packets, false, batch.packetBuffers);
            }
        };
    }

    /** The first-sight batch of an entity for one session's codec and compression, encoded once a flush. */
    private firstSightBatch(
        entity: EntityId,
        held: HeldEntity,
        shown: Shown,
        session: PlayerSession
    ): FirstSightBatch | undefined {
        const connection = session.getConnection();
        const { codec } = connection;
        let byCodec = this.sights.get(entity);
        if (byCodec === undefined) {
            byCodec = new Map();
            this.sights.set(entity, byCodec);
        }
        let byCompression = byCodec.get(codec);
        if (byCompression === undefined) {
            byCompression = new Map();
            byCodec.set(codec, byCompression);
        }
        const key = `${connection.compressionAlgorithm}:${connection.compressionThreshold}`;
        const cached = byCompression.get(key);
        if (cached !== undefined) return cached;

        const sight = this.sightData(entity, held, shown);
        if (sight === undefined) return undefined;
        const packets = firstSightPackets(sight, codec.context);
        const [first] = packets;
        if (first === undefined) return undefined;
        // A dropped stack carries its item's NBT, so a shulker box full of written books can pass
        // the size that compresses off the thread.
        const batch = encodePacketBatchBySize(packets, codec, {
            compressionLevel: this.ports.compressionLevel(),
            compressionAlgorithm: connection.compressionAlgorithm,
            compressionThreshold: connection.compressionThreshold
        });
        this.firstSightEncodes++;
        const encoded = { batch, first };
        byCompression.set(key, encoded);
        return encoded;
    }

    private sightData(entity: EntityId, held: HeldEntity, shown: Shown): FirstSight | undefined {
        const { metadata } = shown;
        const view = this.replica.viewOf(held, this.playerIdOf);
        if (shown.kind === 'item') {
            const stack = itemStackOfState(this.replica.field(held, ITEM_STATE_FIELD));
            const item = stack === undefined ? null : restoredItem(stack, this.ports.content());
            return { kind: 'item', runtimeId: entity, view, metadata, stack: item ?? undefined };
        }
        const player = shown.kind === 'player' ? this.replica.player(held) : undefined;
        if (held.shownIdentifier === PAINTING) {
            const painting = paintingSightOf(
                view.pose,
                this.replica.field(held, PAINTING_STATE_FIELD),
                this.replica.field(held, HANGING_STATE_FIELD)
            );
            if (painting !== undefined) return { kind: 'painting', runtimeId: entity, painting };
        }
        if (player === undefined)
            return {
                kind: 'actor',
                runtimeId: entity,
                identifier: held.shownIdentifier,
                view,
                metadata,
                equipment: shown.equipment
            };
        const identity = this.ports.identityOf(entity);
        if (identity === undefined) return undefined;
        return { kind: 'player', runtimeId: entity, view, metadata, player, identity, equipment: shown.equipment };
    }
}

const NONE: ReadonlySet<string> = new Set();

/** The writes waiting for a flush with a later tick's added, which are taken over as they are when none wait. */
const merged = (waiting: Map<EntityId, Set<string>>, later: Map<EntityId, Set<string>>): Map<EntityId, Set<string>> => {
    if (waiting.size === 0) return later;
    for (const [entity, names] of later) {
        const known = waiting.get(entity);
        if (known === undefined) waiting.set(entity, names);
        else for (const name of names) known.add(name);
    }
    return waiting;
};

const some = (names: ReadonlySet<string>, test: (name: string) => boolean): boolean => {
    for (const name of names) if (test(name)) return true;
    return false;
};

const sameHealth = (left: ShownHealth | undefined, right: ShownHealth): boolean =>
    left !== undefined && left.current === right.current && left.max === right.max;
