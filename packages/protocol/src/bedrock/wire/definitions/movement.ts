/**
 * The packets that say where something is and how fast it is going.
 *
 * {@link https://mojang.github.io/bedrock-protocol-docs/1.26.51/#packets}
 */
import { definePacket } from '../../../wire/define';
import * as t from '../../../wire/fieldTypes';
import { vector3 } from '../structureTypes';

import type { PayloadOf } from '../../../wire/define';
import type { WireType } from '../../../wire/fieldTypes';

/** `Teleport Data`: why a teleport happened, carried only when the move is a teleport. */
export interface TeleportData {
    /** `Teleportation Cause`. */
    cause: number;
    /** `Source Actor Type`: the actor type that caused the teleport. */
    sourceActorType: number;
}

const teleportData: WireType<TeleportData> = t.custom(
    'TeleportationData',
    (stream, value) => {
        t.li32.write(stream, value.cause);
        t.li32.write(stream, value.sourceActorType);
    },
    (stream) => ({ cause: t.li32.read(stream), sourceActorType: t.li32.read(stream) })
);

/**
 * The byte an angle in degrees goes on the wire as: a 256th of a turn.
 *
 * The rounding and the mask are load-bearing: angles accumulate freely either side of
 * `[0, 360)`, and the raw division would hand `writeByte` a fraction or a number out of range.
 * Two angles with the same byte reach a client as the same angle.
 *
 * @param degrees - The angle, any number of turns either side of zero.
 * @returns The byte, from 0 to 255.
 */
export const rotationByteOf = (degrees: number): number => Math.round(degrees / (360 / 256)) & 0xff;

/**
 * An angle as the single byte the movement packets carry it in. The conversion is lossy in both
 * directions; see {@link rotationByteOf}.
 */
export const byteRotation: WireType<number> = t.custom(
    'byte rotation',
    (stream, value) => t.uint8.write(stream, rotationByteOf(value)),
    (stream) => t.uint8.read(stream) * (360 / 256)
);

/** The `MovePlayerPacket` field list. */
export const movePlayerPacket = definePacket('MovePlayerPacket', {
    /** `Player Runtime ID`. */
    runtimeEntityId: t.varuint64,
    /** `Position`. */
    position: vector3,
    /** `Rotation` pitch. */
    pitch: t.lf32,
    /** `Rotation` yaw. */
    yaw: t.lf32,
    /** `Y-Head Rotation`. */
    headYaw: t.lf32,
    /** `Position Mode`: 0 Normal, 1 Respawn, 2 Teleport, 3 OnlyHeadRot. */
    mode: t.uint8,
    /** `On Ground`. */
    onGround: t.bool,
    /** `Riding Runtime ID`. */
    ridingEntityRuntimeId: t.varuint64,
    /** `Teleport Data`, set only when the mode is Teleport. */
    teleportData: t.optional(teleportData),
    /** `Tick`. */
    tick: t.varuint64
});

/** Updates a player's position, rotation, ground state, riding actor, and movement tick. */
export type MovePlayerPayload = PayloadOf<typeof movePlayerPacket>;

/** The `MoveActorAbsolutePacket` field list, one `MoveActorAbsoluteData`. */
export const moveActorAbsolutePacket = definePacket('MoveActorAbsolutePacket', {
    /** `ActorRuntimeID`. */
    runtimeEntityId: t.varuint64,
    /** `Header`: on ground 0x01, teleport 0x02, force move local 0x04, force completion 0x08. */
    flags: t.uint8,
    /** `Position`. */
    position: vector3,
    /** `Rotation X`, the pitch, in degrees. */
    pitch: byteRotation,
    /** `Rotation Y`, the body yaw, in degrees. */
    yaw: byteRotation,
    /** `Rotation Y Head`, the head yaw, in degrees. */
    headYaw: byteRotation
});

/** Sets an actor's absolute position, rotation, and movement flags. */
export type MoveActorAbsolutePayload = PayloadOf<typeof moveActorAbsolutePacket>;

/** The `SetActorMotionPacket` field list. */
export const setActorMotionPacket = definePacket('SetActorMotionPacket', {
    /** `Target Runtime ID`. */
    runtimeEntityId: t.varuint64,
    /** `Motion`. */
    motion: vector3,
    /** `Tick`, a `PlayerInputTick`. */
    tick: t.varuint64
});

/** Sets an actor's velocity and the input tick associated with the change. */
export type SetActorMotionPayload = PayloadOf<typeof setActorMotionPacket>;
