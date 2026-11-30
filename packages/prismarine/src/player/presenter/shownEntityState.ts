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
 * How an entity carries itself, from the flags replication shows Bedrock clients.
 * @param metadata - The entity's Bedrock metadata.
 */
export const shownEntityStateOf = (metadata: Metadata): ShownEntityState => {
    const sleeping = metadata.getGenericFlag(ActorFlags.SLEEPING);
    const bed = bedOf(metadata, sleeping);
    return {
        onFire: metadata.getGenericFlag(ActorFlags.ONFIRE),
        sneaking: metadata.getGenericFlag(ActorFlags.SNEAKING),
        sprinting: metadata.getGenericFlag(ActorFlags.SPRINTING),
        swimming: metadata.getGenericFlag(ActorFlags.SWIMMING),
        invisible: metadata.getGenericFlag(ActorFlags.INVISIBLE),
        gliding: metadata.getGenericFlag(ActorFlags.GLIDING),
        sleeping,
        ...(bed === undefined ? {} : { bed })
    };
};
