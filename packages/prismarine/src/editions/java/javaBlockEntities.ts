/**
 * Block entities as a Java Edition client is sent them.
 *
 * The world keeps Bedrock's compounds, whose tags differ from Java's for the same block entity:
 * a sign's text is one `Text` string with a line break between lines in Bedrock, and four text
 * components in Java. Only the block entities whose data a Java client draws, and which this
 * server can translate, are sent; a chest or a furnace draws without any.
 */
import type { SignFace } from '@jsprismarine/block-behaviors/rules/sign';
import { SIGN_FIELD, signStateOf } from '@jsprismarine/block-behaviors/rules/sign';
import { BLOCK_FACES } from '@jsprismarine/blocks';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import type { JavaProtocol } from '@jsprismarine/protocol/java/versions/javaRelease';

import { blockEntityRecord } from '../../blockentity/contentRecord';

/** A block entity as Java names and holds it. */
export interface JavaBlockEntity {
    /** The block entity type, such as `minecraft:sign`. */
    readonly type: string;
    /** Its data as Java's block entity saves it for the client. */
    readonly data: NBTTagCompound;
}

/** The Java block entity type of each Bedrock sign block entity id. */
const SIGN_TYPES: Readonly<Record<string, string>> = {
    Sign: 'minecraft:sign',
    HangingSign: 'minecraft:hanging_sign'
};

/** How many lines a Java sign face holds. */
const SIGN_LINES = 4;

/**
 * One face of a sign as Java's `SignText` codec writes it: four messages as plain text, the dye,
 * and whether the text glows.
 * @javaSee SignText.CODEC
 */
const javaSignFace = (name: string, face: SignFace): NBTTagCompound => {
    const lines = face.text.split('\n').slice(0, SIGN_LINES);
    while (lines.length < SIGN_LINES) lines.push('');
    const compound = new NBTTagCompound(name);
    compound.addValue('messages', new Set(lines.map((line) => new Types.StringVal(line))));
    compound.addValue('color', new Types.StringVal(face.color));
    compound.addValue('has_glowing_text', new Types.ByteVal(face.glowing ? 1 : 0));
    return compound;
};

/**
 * A Bedrock block entity compound as Java's client reads it, or undefined for one it is not sent.
 * @param compound - The compound as the world keeps it.
 * @javaSee SignBlockEntity.saveAdditional
 */
export const javaBlockEntityOf = (compound: NBTTagCompound): JavaBlockEntity | undefined => {
    const signType = SIGN_TYPES[compound.getString('id', '')];
    if (signType === undefined) return undefined;
    const sign = signStateOf({ [SIGN_FIELD]: blockEntityRecord(compound)[SIGN_FIELD] });
    const data = new NBTTagCompound('');
    data.addValue('front_text', javaSignFace('front_text', sign.front));
    data.addValue('back_text', javaSignFace('back_text', sign.back));
    data.addValue('is_waxed', new Types.ByteVal(sign.waxed ? 1 : 0));
    return { type: signType, data };
};

/**
 * A Java state with its `facing` set from a Bedrock facing byte, the index of a face in
 * Bedrock's down, up, north, south, west, east order, which is also `BLOCK_FACES`.
 * @param javaId - The Java state id.
 * @param facing - Bedrock's facing byte.
 * @param tables - The release the id is in; the newest when left out.
 * @returns The state's id, or the one given for a state with no `facing` or a byte out of range.
 * @javaSee ShulkerBoxBlock.getStateForPlacement
 */
export const javaStateFacing = (
    javaId: number,
    facing: number,
    { BLOCK_STATES }: JavaProtocol['tables'] = NEWEST_JAVA_RELEASE.tables
): number => {
    const face = BLOCK_FACES[facing];
    const state = BLOCK_STATES.stateOf(javaId);
    if (face === undefined || state === undefined || !('facing' in state.properties)) return javaId;
    return BLOCK_STATES.idOf(state.name, { ...state.properties, facing: face }) ?? javaId;
};
