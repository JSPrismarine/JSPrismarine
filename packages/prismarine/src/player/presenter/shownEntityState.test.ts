import { Vector3 } from '@jsprismarine/math';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import { FlagType, Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import { describe, expect, it } from 'vitest';

import { shownEntityStateOf } from './shownEntityState';

describe('shownEntityStateOf', () => {
    it('reads each state from its Bedrock flag, in either flag long', () => {
        const metadata = new Metadata(false);
        metadata.setGenericFlag(ActorFlags.SNEAKING);
        metadata.setGenericFlag(ActorFlags.ONFIRE);
        metadata.setGenericFlag(ActorFlags.SLEEPING);
        metadata.setGenericFlag(ActorFlags.BABY);
        metadata.setGenericFlag(ActorFlags.SILENT);

        expect(shownEntityStateOf(metadata)).toEqual({
            onFire: true,
            sneaking: true,
            sprinting: false,
            swimming: false,
            invisible: false,
            gliding: false,
            sleeping: true,
            baby: true,
            silent: true
        });
    });

    it("reads an end crystal's beam from its block target, and the zero target as no beam", () => {
        const metadata = new Metadata(false);
        expect(shownEntityStateOf(metadata).beam).toBeUndefined();

        metadata.setPropertyValue(ActorDataID.BLOCK_TARGET, FlagType.POSITION, new Vector3(3, 90, -4));
        expect(shownEntityStateOf(metadata).beam).toEqual({ x: 3, y: 90, z: -4 });

        metadata.setPropertyValue(ActorDataID.BLOCK_TARGET, FlagType.POSITION, new Vector3(0, 0, 0));
        expect(shownEntityStateOf(metadata).beam).toBeNull();
    });

    it('reads who holds the leash from its holder id, and -1 as nobody', () => {
        const metadata = new Metadata(false);
        expect(shownEntityStateOf(metadata).leashHolder).toBeUndefined();

        metadata.setLong(ActorDataID.LEASH_HOLDER, 12n);
        expect(shownEntityStateOf(metadata).leashHolder).toBe(12n);

        metadata.setLong(ActorDataID.LEASH_HOLDER, -1n);
        expect(shownEntityStateOf(metadata).leashHolder).toBeUndefined();
    });
});
