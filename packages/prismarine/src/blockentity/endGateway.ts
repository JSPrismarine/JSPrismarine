/**
 * The fields of an end gateway's block entity this server reads and writes: where the gateway
 * sends a traveler, and whether it sends them to that block exactly.
 *
 * Bedrock files the block entity as `EndGateway` with `Age` and `ExitPortal`. This server writes
 * `ExitPortal` as a compound of `X`, `Y` and `Z`, and adds `ExactTeleport`, which Bedrock does not
 * model and the generic block entity carries through a save untouched.
 */
import type { BlockPosition } from '@jsprismarine/blocks';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';

/** What a gateway's block entity says about its exit. */
export interface EndGatewayRecord {
    /** The block the gateway leads to, or undefined for a gateway whose exit has not been found yet. */
    readonly exit: BlockPosition | undefined;
    /** Whether a traveler lands on the exit block itself rather than on the tallest block near it. */
    readonly exact: boolean;
}

/** Reads a gateway's exit from its block entity, or a gateway with no exit when it has none. */
export const readEndGateway = (tags: NBTTagCompound | null | undefined): EndGatewayRecord => {
    const exact = (tags?.getByte('ExactTeleport', 0) ?? 0) !== 0;
    const exit = tags?.getCompound('ExitPortal', false);
    // A list or any other tag under the name is no exit this server wrote.
    if (!(exit instanceof NBTTagCompound) || !exit.has('X') || !exit.has('Y') || !exit.has('Z'))
        return { exit: undefined, exact };
    return { exit: { x: exit.getNumber('X', 0), y: exit.getNumber('Y', 0), z: exit.getNumber('Z', 0) }, exact };
};

/** Writes a gateway's exit into its block entity compound, starting its `Age` at 0 when it has none. */
export const writeEndGatewayExit = (tags: NBTTagCompound, exit: BlockPosition): void => {
    const compound = new NBTTagCompound('ExitPortal');
    compound.addValue('X', new Types.NumberVal(exit.x));
    compound.addValue('Y', new Types.NumberVal(exit.y));
    compound.addValue('Z', new Types.NumberVal(exit.z));
    tags.addChild(compound);
    if (!tags.has('Age')) tags.addValue('Age', new Types.LongVal(0n));
};

/** Writes whether a gateway sends a traveler to its exit block exactly. */
export const writeEndGatewayExact = (tags: NBTTagCompound, exact: boolean): void => {
    tags.addValue('ExactTeleport', new Types.ByteVal(exact ? 1 : 0));
};
