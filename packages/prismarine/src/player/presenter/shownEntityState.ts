/** An entity's state as the plain facts a presenter of another edition shows, read from its Bedrock flags. */
import { Vector3 } from '@jsprismarine/math';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import type { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';

import type { ShownEntityState } from './SessionPresenter';

/** The bed a sleeper lies in, from `BED_POSITION`, which stays in the metadata once it gets up. */
const bedOf = (metadata: Metadata, sleeping: boolean): ShownEntityState['bed'] => {
    const bed = metadata.getPropertyValue(ActorDataID.BED_POSITION);
    if (!(bed instanceof Vector3)) return undefined;
    return sleeping ? { x: bed.getX(), y: bed.getY(), z: bed.getZ() } : null;
};

/**
 * An end crystal's beam from `BLOCK_TARGET`, which only a crystal carries. The zero position is
 * how a Bedrock client is told the beam is gone.
 */
const beamOf = (metadata: Metadata): ShownEntityState['beam'] => {
    const target = metadata.getPropertyValue(ActorDataID.BLOCK_TARGET);
    if (!(target instanceof Vector3)) return undefined;
    if (target.getX() === 0 && target.getY() === 0 && target.getZ() === 0) return null;
    return { x: target.getX(), y: target.getY(), z: target.getZ() };
};

/** Who holds the entity's leash, from `LEASH_HOLDER`, which is -1 for an entity nothing leads. */
const leashHolderOf = (metadata: Metadata): bigint | undefined => {
    const holder = metadata.getPropertyValue(ActorDataID.LEASH_HOLDER);
    return typeof holder === 'bigint' && holder >= 0n ? holder : undefined;
};

/**
 * How an entity carries itself, from the flags replication shows Bedrock clients.
 * @param metadata - The entity's Bedrock metadata.
 */
export const shownEntityStateOf = (metadata: Metadata): ShownEntityState => {
    const sleeping = metadata.getGenericFlag(ActorFlags.SLEEPING);
    const bed = bedOf(metadata, sleeping);
    const beam = beamOf(metadata);
    const leashHolder = leashHolderOf(metadata);
    return {
        onFire: metadata.getGenericFlag(ActorFlags.ONFIRE),
        sneaking: metadata.getGenericFlag(ActorFlags.SNEAKING),
        sprinting: metadata.getGenericFlag(ActorFlags.SPRINTING),
        swimming: metadata.getGenericFlag(ActorFlags.SWIMMING),
        invisible: metadata.getGenericFlag(ActorFlags.INVISIBLE),
        gliding: metadata.getGenericFlag(ActorFlags.GLIDING),
        sleeping,
        baby: metadata.getGenericFlag(ActorFlags.BABY),
        silent: metadata.getGenericFlag(ActorFlags.SILENT),
        ...(bed === undefined ? {} : { bed }),
        ...(beam === undefined ? {} : { beam }),
        ...(leashHolder === undefined ? {} : { leashHolder })
    };
};
