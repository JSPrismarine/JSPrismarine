/**
 * Client-only actors: actors one Bedrock client is shown that no world holds.
 *
 * Some Bedrock features hang off an actor where Java's do not. A Bedrock client keys a boss bar
 * by the actor it is bound to, so a bar that belongs to no entity, such as a script's, needs an
 * actor for the client to bind it to. A client-only actor is that actor: the presenter sends its
 * `AddActor` to its own client and nobody else, and the server never spawns it. Nothing ticks,
 * saves or collides with it, selectors and scripts never see it, and Java clients never hear of
 * it.
 *
 * Use one when a Bedrock packet needs an actor and the thing it shows has none. When the thing is
 * an entity the world has, show that entity instead: it reaches clients through the entity
 * replica's first sight (`network/replica/firstSight.ts`). The Biome rule
 * `.biome/no-raw-add-actor.grit` keeps `AddActorPacket` to those two places.
 *
 * What this module guarantees:
 * - Each actor's id is drawn from the server's one id pool (`entity/entityIds.ts`), which never
 *   hands out an id twice, so no entity the world spawns later can share it.
 * - The session never tracks the actor (`PlayerSession.tracks`), so a decoder drops any packet
 *   that targets it, such as an attack or an interaction, without a special case.
 * - The actor stays near the player: it is placed where the player is, and moved there again once
 *   the player has gone {@link FOLLOW_DISTANCE} blocks from it, so the client never drops it
 *   with the chunk it stood in.
 * - The actor comes back after the client forgets its actors, as it does on a change of
 *   dimension, with whatever its owner sends on top of it.
 *
 * Each Bedrock presenter owns one `ClientOnlyActors`, and its boss bars are the only caller so
 * far. A new feature that needs such an actor uses the presenter's instance and, for a new sort of
 * actor, gives {@link CLIENT_ONLY_KINDS} an entry with its actor type and how it is drawn. Extend
 * this module rather than copying it: when a feature needs an actor to do something it cannot,
 * such as carry a name tag or face a direction, add that here, with a test beside the others.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import { Vector3 } from '@jsprismarine/math';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import AddActorPacket from '@jsprismarine/protocol/bedrock/packet/AddActorPacket';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import RemoveActorPacket from '@jsprismarine/protocol/bedrock/packet/RemoveActorPacket';
import { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';

import { squaredDistance } from '../../../entity/data/DataEntity';
import { entityIds } from '../../../entity/entityIds';
import type { PresenterConnection } from './BedrockPresenter';

/** How one kind of client-only actor is drawn. */
interface ClientOnlyKind {
    /** The actor type the client is told the actor is. Every pinned protocol has to list it. */
    readonly identifier: string;
    /** The actor data it goes out with. */
    readonly metadata: () => Metadata;
}

/**
 * Each kind of client-only actor.
 *
 * `marker` is an actor the player cannot see, hit, collide with or hear: invisible, silent,
 * without AI or gravity, at scale 0 with an empty box. It is a slime because a slime is a mob,
 * so the client has every part of an actor that a boss bar can ask about, and a still slime makes
 * no ambient sound or particles.
 */
export const CLIENT_ONLY_KINDS = {
    marker: {
        identifier: 'minecraft:slime',
        metadata: () => {
            const metadata = new Metadata();
            metadata.setGenericFlag(ActorFlags.INVISIBLE);
            metadata.setGenericFlag(ActorFlags.SILENT);
            metadata.setGenericFlag(ActorFlags.NOAI);
            metadata.setAffectedByGravity(false);
            metadata.setCollidable(false);
            metadata.setScale(0);
            metadata.setBoundingBox(0, 0);
            return metadata;
        }
    }
} as const satisfies Record<string, ClientOnlyKind>;

/** A kind of client-only actor. */
export type ClientOnlyActorKind = keyof typeof CLIENT_ONLY_KINDS;

/**
 * How far, in blocks, the player may move from the client-only actors before they are moved to
 * the player again. Well inside the smallest view distance, so the chunk an actor stands in
 * never leaves the client's view.
 */
export const FOLLOW_DISTANCE = 8;

/**
 * What an actor's owner sends on top of it, after each `AddActor`: the first, and each one that
 * shows it again. It has to queue its packets before it returns, so they follow the `AddActor`.
 */
export type OnShown = (actorId: bigint) => Promise<void>;

/** One client-only actor the client has been shown. */
interface ShownActor {
    readonly kind: ClientOnlyActorKind;
    readonly onShown: OnShown | undefined;
}

/** The client-only actors one Bedrock client has been shown. */
export class ClientOnlyActors {
    private readonly actors = new Map<bigint, ShownActor>();
    /** Where the actors stand: where the player was when they last moved, or undefined before the player had a position. */
    private anchor: EntityPosition | undefined;

    /**
     * @param connection - The client's connection.
     * @param nextId - Draws an id for a new actor. Defaults to the server's id pool, which every
     *   entity draws from, so no entity shares one.
     */
    public constructor(
        private readonly connection: PresenterConnection,
        private readonly nextId: () => bigint = () => BigInt(entityIds.next())
    ) {}

    /**
     * Shows the client a new actor where the player is.
     * @param kind - How it is drawn.
     * @param onShown - What its owner sends on top of it, after this `AddActor` and each one that
     *   shows it again.
     * @returns The actor's id, and a promise that settles once its packets are framed.
     */
    public add(kind: ClientOnlyActorKind, onShown?: OnShown): { readonly id: bigint; readonly sent: Promise<void> } {
        const id = this.nextId();
        const actor: ShownActor = { kind, onShown };
        this.actors.set(id, actor);
        return { id, sent: this.show(id, actor) };
    }

    /** Takes an actor off the client. An id this client was not shown is left alone. */
    public remove(id: bigint): Promise<void> {
        if (!this.actors.delete(id)) return Promise.resolve();
        const packet = new RemoveActorPacket();
        packet.uniqueEntityId = id;
        return this.connection.sendDataPacket(packet);
    }

    /** Whether the client has been shown this actor and not told it went. */
    public has(id: bigint): boolean {
        return this.actors.has(id);
    }

    /**
     * Keeps the actors near the player. The first position the player has, and every one
     * {@link FOLLOW_DISTANCE} blocks or more from where the actors stand, moves them there.
     * @param position - Where the player is.
     */
    public follow(position: EntityPosition): Promise<void> {
        const { anchor } = this;
        if (anchor !== undefined && squaredDistance(anchor, position) < FOLLOW_DISTANCE * FOLLOW_DISTANCE) {
            return Promise.resolve();
        }
        this.anchor = position;
        return Promise.all([...this.actors.keys()].map((id) => this.move(id, position))).then(() => undefined);
    }

    /**
     * Shows every actor again where the player now is, for a client that forgot its actors, as
     * it does on a change of dimension. Each owner sends what it put on top of its actor again.
     * @param position - Where the player is.
     */
    public showAgain(position: EntityPosition): Promise<void> {
        this.anchor = position;
        return Promise.all([...this.actors].map(([id, actor]) => this.show(id, actor))).then(() => undefined);
    }

    /** Sends an actor's `AddActor` where the player is, then what its owner puts on top of it. */
    private show(id: bigint, { kind, onShown }: ShownActor): Promise<void> {
        const { x, y, z } = this.anchor ?? { x: 0, y: 0, z: 0 };
        const packet = new AddActorPacket();
        packet.runtimeEntityId = id;
        packet.type = CLIENT_ONLY_KINDS[kind].identifier;
        packet.position = new Vector3(x, y, z);
        packet.pitch = 0;
        packet.yaw = 0;
        packet.headYaw = 0;
        packet.metadata = CLIENT_ONLY_KINDS[kind].metadata();
        const sends = [this.connection.sendDataPacket(packet)];
        if (onShown !== undefined) sends.push(onShown(id));
        return Promise.all(sends).then(() => undefined);
    }

    /** Teleports an actor to a point. */
    private move(id: bigint, { x, y, z }: EntityPosition): Promise<void> {
        const packet = new MoveActorAbsolutePacket();
        packet.runtimeEntityId = id;
        packet.flags = MoveActorAbsolutePacket.FLAG_TELEPORT;
        packet.position = new Vector3(x, y, z);
        return this.connection.sendDataPacket(packet);
    }
}
