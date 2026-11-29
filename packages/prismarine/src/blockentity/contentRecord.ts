/**
 * The translation between a content block entity record and the NBT a chunk holds.
 *
 * The behaviors share an open record, {@link BlockEntityData}: `items`, `capacity`, `text`,
 * `sealed` and whatever else a family decided to keep under its index signature. A chunk holds
 * Bedrock's own block entities, NBT compounds written by every version and behavior pack a world
 * has seen. Neither shape can be derived from the other, so this module states the mapping.
 *
 * A container's `items` becomes Bedrock's own `Items` list, so a chest filled by a behavior is
 * the same compound a vanilla tool reads and the client is sent. `inventory/itemNbt.ts` states
 * what one stack in that list looks like, and a player data record writes its stacks through
 * the same module: a chest and a player's own inventory keep enchantments, durability, an
 * anvil name and lore the same way. Every other field of the record is JSON under one string
 * tag, {@link CONTENT_DATA_TAG}, because Bedrock has no schema for them and inventing an NBT
 * width per field would lose the difference between 1 and 1.0 on the way back. Anything the
 * compound already carried is left where it is, which is the rule {@link BlockEntity} is built
 * around: a world is full of tags this server does not model.
 */
import type { CommandBlockState } from '@jsprismarine/block-behaviors/families/commandBlock';
import { COMMAND_BLOCK_FIELD } from '@jsprismarine/block-behaviors/families/commandBlock';
import { SIGN_FIELD, signStateOf } from '@jsprismarine/block-behaviors/rules/sign';
import type { SignFace, SignState } from '@jsprismarine/block-behaviors/rules/sign';
import { bedrockSignTextColorOf, javaSignTextColorOf } from '@jsprismarine/mapping';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';

import type { BlockEntityData, ContentPosition } from '../content/world/adapter';
import {
    DISABLED_SLOTS_FIELD,
    disabledSlotBits,
    disabledSlotsOf,
    slotsOfDisabledBits
} from '../inventory/crafterSlots';
import { ITEMS_TAG, itemSlotsFromNbt, itemSlotsToNbt } from '../inventory/itemNbt';
import { itemDropOf, storedItemDrop } from '../inventory/persistence';
import type { BlockEntity } from './BlockEntity';
import { bedrockBlockEntityIdOf } from './bedrockBlockEntityIds';

/** The tag holding every field of a record that `Items` does not cover, as JSON. */
export const CONTENT_DATA_TAG = 'jsprismarine:data';

/**
 * The record field the container family records a chest's other half under, and Bedrock's own
 * three tags for the same thing.
 *
 * The field is read back through `pairedPosition` in `@jsprismarine/block-behaviors`, and the
 * tags are what the client reads to draw a double chest as one screen.
 */
const PAIRED_WITH_FIELD = 'pairedWith';
const PAIR_X_TAG = 'pairx';
const PAIR_Z_TAG = 'pairz';
const PAIR_LEAD_TAG = 'pairlead';

/**
 * The record field a bed's or banner's color index is read into, and the Bedrock tag that holds
 * it for each block entity id.
 *
 * Bedrock has one `bed` and one pair of banner blocks where Java has sixteen of each, and keeps
 * the color in the block entity: the bed's `color` byte and the banner's `Base` int. The record
 * carries the number as Bedrock stores it; `@jsprismarine/mapping` turns it back into the Java
 * block, which is what picks the loot table a broken bed or banner rolls.
 */
export const DYE_INDEX_FIELD = 'dyeIndex';

/** The record field the head family keeps a head's rotation in, and Bedrock's tag for it. */
const SKULL_ROTATION_FIELD = 'rotation';
const SKULL_ROTATION_TAG = 'Rotation';
const DYE_INDEX_TAGS: Readonly<Record<string, { readonly tag: string; readonly width: 'byte' | 'int' }>> = {
    Bed: { tag: 'color', width: 'byte' },
    Banner: { tag: 'Base', width: 'int' }
};

/** One stack of a container, as the record carries one. */
type RecordItem = NonNullable<NonNullable<BlockEntityData['items']>[number]>;

/** The record's own fields, keyed by name, with `items` taken out. */
type RecordFields = Record<string, unknown>;

/** The slots of a container, read back out of Bedrock's `Items` list. */
const itemsFromNbt = (nbt: NBTTagCompound, capacity: number): readonly (RecordItem | undefined)[] | undefined => {
    if (nbt.getList(ITEMS_TAG, false) === null) return undefined;

    const placed = itemSlotsFromNbt(nbt, ITEMS_TAG);

    // Vanilla writes only the filled slots, so the list length is not the slot count. The record
    // is sparse by slot index, and its length is the capacity when the record states one.
    let size = capacity;
    for (const { slot } of placed) size = Math.max(size, slot + 1);

    const items = new Array<RecordItem | undefined>(size).fill(undefined);
    for (const { slot, stack } of placed) items[slot] = itemDropOf(stack);

    return items;
};

/** Bedrock's `Items` list for the slots a record holds, with the empty ones left out. */
const itemsToNbt = (items: readonly (RecordItem | undefined)[]): Set<NBTTagCompound> =>
    itemSlotsToNbt(items.map((item) => (item === undefined ? null : storedItemDrop(item))));

/** The fields under {@link CONTENT_DATA_TAG}, or nothing when the tag is absent or malformed. */
const fieldsFromNbt = (nbt: NBTTagCompound): RecordFields => {
    const encoded = nbt.getString(CONTENT_DATA_TAG, '');
    if (encoded === '') return {};

    try {
        // Parsed JSON, which the compiler cannot see the shape of. The record it feeds declares
        // an index signature of `unknown`, so nothing downstream reads a field without checking.
        const parsed: unknown = JSON.parse(encoded);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as RecordFields) : {};
    } catch {
        // A tag some other writer put there under the same name. The container's items are still
        // readable, and losing the rest beats refusing to open the chest.
        return {};
    }
};

/**
 * The chest half a compound is paired with, out of Bedrock's own tags.
 *
 * `pairx` and `pairz` are how vanilla records a double chest, and how the client learns to draw
 * one screen of 54 slots over two blocks. The y is the block's own: the two halves of a double
 * chest are side by side, never stacked.
 */
const pairFromNbt = (nbt: NBTTagCompound): { x: number; y: number; z: number } | undefined => {
    if (!nbt.has(PAIR_X_TAG) || !nbt.has(PAIR_Z_TAG)) return undefined;

    return { x: nbt.getNumber(PAIR_X_TAG, 0), y: nbt.getNumber('y', 0), z: nbt.getNumber(PAIR_Z_TAG, 0) };
};

/** Bedrock's static piston actor fields, read only from its `PistonArm` compounds. */
const pistonArmFromNbt = (nbt: NBTTagCompound): NonNullable<BlockEntityData['pistonArm']> | undefined => {
    if (nbt.getString('id', '') !== 'PistonArm') return undefined;
    if (!['Progress', 'LastProgress', 'NewState', 'State', 'Sticky'].some((tag) => nbt.has(tag))) return undefined;

    return {
        progress: nbt.getFloat('Progress', 0),
        lastProgress: nbt.getFloat('LastProgress', 0),
        newState: nbt.getByte('NewState', 0),
        state: nbt.getByte('State', 0),
        sticky: nbt.getByte('Sticky', 0) !== 0
    };
};

/** The block entity id Bedrock files every command block's compound under. */
const COMMAND_BLOCK_ID = 'CommandBlock';

/**
 * The tag a command block a Java client set keeps its dialect under. Neither edition writes it.
 */
const COMMAND_DIALECT_TAG = 'JSPrismarineCommandDialect';

/**
 * Each field of a command block's state and the Bedrock tag that holds it, as the game writes a
 * `CommandBlock` compound and the client reads one to fill its command block screen.
 */
const COMMAND_BLOCK_TAGS: readonly {
    readonly field: Exclude<keyof CommandBlockState, 'dialect'>;
    readonly tag: string;
    readonly width: 'string' | 'byte' | 'int';
}[] = [
    { field: 'command', tag: 'Command', width: 'string' },
    { field: 'customName', tag: 'CustomName', width: 'string' },
    { field: 'lastOutput', tag: 'LastOutput', width: 'string' },
    { field: 'trackOutput', tag: 'TrackOutput', width: 'byte' },
    { field: 'successCount', tag: 'SuccessCount', width: 'int' },
    { field: 'auto', tag: 'auto', width: 'byte' },
    { field: 'powered', tag: 'powered', width: 'byte' },
    { field: 'conditionMet', tag: 'conditionMet', width: 'byte' },
    { field: 'tickDelay', tag: 'TickDelay', width: 'int' },
    { field: 'executeOnFirstTick', tag: 'ExecuteOnFirstTick', width: 'byte' }
];

/**
 * A command block's state out of its compound's own tags, or undefined for any other compound.
 * A tag the compound lacks is left out, so the family's defaults fill it.
 */
const commandBlockFromNbt = (nbt: NBTTagCompound): Partial<Record<keyof CommandBlockState, unknown>> | undefined => {
    if (nbt.getString('id', '') !== COMMAND_BLOCK_ID) return undefined;
    const state: Partial<Record<keyof CommandBlockState, unknown>> = {};
    if (nbt.getString(COMMAND_DIALECT_TAG, '') === 'java') state.dialect = 'java';
    for (const { field, tag, width } of COMMAND_BLOCK_TAGS) {
        if (!nbt.has(tag)) continue;
        state[field] =
            width === 'string'
                ? nbt.getString(tag, '')
                : width === 'byte'
                  ? nbt.getByte(tag, 0) !== 0
                  : nbt.getNumber(tag, 0);
    }
    return state;
};

/** Writes a command block's state under the compound's own tags. */
const applyCommandBlockToNbt = (nbt: NBTTagCompound, state: unknown): void => {
    if (typeof state !== 'object' || state === null) return;
    // Only a Java command needs the tag, so a block Bedrock wrote keeps the compound Bedrock writes.
    if (Reflect.get(state, 'dialect') === 'java') nbt.addValue(COMMAND_DIALECT_TAG, new Types.StringVal('java'));
    else nbt.remove(COMMAND_DIALECT_TAG);
    for (const { field, tag, width } of COMMAND_BLOCK_TAGS) {
        const value: unknown = Reflect.get(state, field);
        if (width === 'string' && typeof value === 'string') nbt.addValue(tag, new Types.StringVal(value));
        else if (width === 'byte' && typeof value === 'boolean') nbt.addValue(tag, new Types.ByteVal(value ? 1 : 0));
        else if (width === 'int' && typeof value === 'number') nbt.addValue(tag, new Types.NumberVal(value));
    }
};

/** The color index a bed or banner compound holds, or undefined for any other compound. */
const dyeIndexFromNbt = (nbt: NBTTagCompound): number | undefined => {
    const native = DYE_INDEX_TAGS[nbt.getString('id', '')];
    if (native === undefined || !nbt.has(native.tag)) return undefined;

    return native.width === 'byte' ? nbt.getByte(native.tag, 0) : nbt.getNumber(native.tag, 0);
};

/**
 * The block entity id of a shulker box, the record field its facing is kept in, and Bedrock's
 * tag for it. The byte is the face's index in Bedrock's own order, down 0, up 1, then north,
 * south, west and east, which is how the record holds it too; the field is written by the
 * container family in `@jsprismarine/block-behaviors`.
 */
const SHULKER_BOX_ID = 'ShulkerBox';
const SHULKER_FACING_FIELD = 'facing';

/** The facing a shulker box compound holds, or undefined for any other compound or a box without one. */
export const shulkerFacingFromNbt = (nbt: NBTTagCompound): number | undefined => {
    if (nbt.getString('id', '') !== SHULKER_BOX_ID || !nbt.has(SHULKER_FACING_FIELD)) return undefined;
    return nbt.getByte(SHULKER_FACING_FIELD, 1);
};

/** The block entity id of a crafter, and Bedrock's tag for the slots it has turned off. */
const CRAFTER_ID = 'Crafter';
const DISABLED_SLOTS_TAG = 'disabled_slots';

/**
 * The slots a crafter compound has turned off, out of Bedrock's short, or undefined for any other
 * compound or a crafter without the tag.
 */
const disabledSlotsFromNbt = (nbt: NBTTagCompound): number[] | undefined => {
    if (nbt.getString('id', '') !== CRAFTER_ID || !nbt.has(DISABLED_SLOTS_TAG)) return undefined;
    return slotsOfDisabledBits(nbt.getShort(DISABLED_SLOTS_TAG, 0));
};

/** The two block entities a sign keeps its faces in, a standing or wall sign's and a hanging one's. */
const SIGN_IDS: ReadonlySet<string> = new Set(['Sign', 'HangingSign']);

/** Bedrock's `SignTextColor` for a face nobody colored, which is black. */
const BLACK_SIGN_TEXT = 0xff000000 | 0;

/** One of a sign's faces out of Bedrock's `FrontText` or `BackText`. */
const signFaceFromNbt = (face: NBTTagCompound | null): SignFace => ({
    text: face?.getString('Text', '') ?? '',
    color: javaSignTextColorOf(face?.getNumber('SignTextColor', BLACK_SIGN_TEXT) ?? BLACK_SIGN_TEXT) ?? 'black',
    glowing: (face?.getByte('IgnoreLighting', 0) ?? 0) === 1
});

/** A sign's faces and wax out of Bedrock's own tags, or undefined for any other block entity. */
const signFromNbt = (nbt: NBTTagCompound): SignState | undefined => {
    if (!SIGN_IDS.has(nbt.getString('id', ''))) return undefined;
    return {
        waxed: nbt.getByte('IsWaxed', 0) === 1,
        front: signFaceFromNbt(nbt.getCompound('FrontText', false)),
        back: signFaceFromNbt(nbt.getCompound('BackText', false))
    };
};

/** Writes one face into its compound, leaving the tags of it the record does not describe. */
const applySignFaceToNbt = (nbt: NBTTagCompound, tag: string, face: SignFace): void => {
    const compound = nbt.getCompound(tag, false) ?? new NBTTagCompound(tag);
    compound.addValue('Text', new Types.StringVal(face.text));
    compound.addValue('SignTextColor', new Types.NumberVal(bedrockSignTextColorOf(face.color) ?? BLACK_SIGN_TEXT));
    compound.addValue('IgnoreLighting', new Types.ByteVal(face.glowing ? 1 : 0));
    nbt.addValue(tag, compound);
};

/**
 * The record a behavior reads, out of the compound a chunk holds.
 *
 * @returns The record, with `items` present only when the compound carries an `Items` list.
 */
export const blockEntityRecord = (nbt: NBTTagCompound): BlockEntityData => {
    const fields = fieldsFromNbt(nbt);
    const capacity = typeof fields['capacity'] === 'number' ? fields['capacity'] : 0;
    const items = itemsFromNbt(nbt, capacity);

    // A chest the game itself paired, in a world this server did not write. The field the
    // behaviors read is the same one either way, so a vanilla double chest is a double chest
    // here without the family having to pair it again.
    const paired = fields[PAIRED_WITH_FIELD] === undefined ? pairFromNbt(nbt) : undefined;
    const withPair = paired === undefined ? fields : { ...fields, [PAIRED_WITH_FIELD]: paired };
    const pistonArm = pistonArmFromNbt(nbt);
    const withPistonArm = pistonArm === undefined ? withPair : { ...withPair, pistonArm };
    const dyeIndex = dyeIndexFromNbt(nbt);
    const withDye = dyeIndex === undefined ? withPistonArm : { ...withPistonArm, [DYE_INDEX_FIELD]: dyeIndex };
    // A command block's own tags are the state, whoever wrote the compound; the success count is
    // also what a comparator reads.
    const commandBlock = commandBlockFromNbt(nbt);
    const withCommandBlock =
        commandBlock === undefined
            ? withDye
            : {
                  ...withDye,
                  [COMMAND_BLOCK_FIELD]: commandBlock,
                  ...(typeof commandBlock.successCount === 'number' ? { analogOutput: commandBlock.successCount } : {})
              };

    // A sign's faces are its own tags, which a client edited the text of as often as a family did.
    const sign = signFromNbt(nbt);
    const withSign = sign === undefined ? withCommandBlock : { ...withCommandBlock, [SIGN_FIELD]: sign };

    // A crafter's slots that are off are Bedrock's own short, which the client draws the grid from.
    const disabledSlots = disabledSlotsFromNbt(nbt);
    const withCrafter = disabledSlots === undefined ? withSign : { ...withSign, [DISABLED_SLOTS_FIELD]: disabledSlots };

    const facing = shulkerFacingFromNbt(nbt);
    const withFacing = facing === undefined ? withCrafter : { ...withCrafter, [SHULKER_FACING_FIELD]: facing };

    return items === undefined ? withFacing : { ...withFacing, items };
};

/**
 * Writes a record into a compound, leaving every tag the record does not describe alone.
 *
 * @param nbt - The compound to write into, which is mutated.
 * @param data - The whole record, not a patch: a field the record dropped is removed here too.
 */
export const applyBlockEntityRecord = (nbt: NBTTagCompound, data: BlockEntityData): void => {
    const { items, pistonArm, [DYE_INDEX_FIELD]: dyeIndex, ...fields } = data;

    if (items === undefined) {
        nbt.remove(ITEMS_TAG);
    } else {
        nbt.addValue(ITEMS_TAG, itemsToNbt(items));
    }

    applyPairToNbt(nbt, fields[PAIRED_WITH_FIELD]);
    applyDyeIndexToNbt(nbt, dyeIndex);
    // A head's rotation is what the client draws a standing head turned by, in degrees.
    if (nbt.getString('id', '') === 'Skull' && typeof fields[SKULL_ROTATION_FIELD] === 'number') {
        nbt.addValue(SKULL_ROTATION_TAG, new Types.FloatVal(fields[SKULL_ROTATION_FIELD]));
    }

    const isPistonArm = nbt.getString('id', '') === 'PistonArm';
    const pistonFields = isPistonArm ? fields : { ...fields, ...(pistonArm === undefined ? {} : { pistonArm }) };
    if (isPistonArm) applyPistonArmToNbt(nbt, pistonArm);

    // A command block's state lives in its own tags, so it is not kept a second time as JSON.
    const isCommandBlock = nbt.getString('id', '') === COMMAND_BLOCK_ID;
    if (isCommandBlock) applyCommandBlockToNbt(nbt, fields[COMMAND_BLOCK_FIELD]);
    const { [COMMAND_BLOCK_FIELD]: _commandBlock, analogOutput: _analogOutput, ...withoutCommandBlock } = pistonFields;
    const afterCommandBlock = isCommandBlock ? withoutCommandBlock : pistonFields;

    // So does a sign's: its faces and its wax are Bedrock's own tags, which is what a client draws.
    const isSign = SIGN_IDS.has(nbt.getString('id', ''));
    if (isSign && afterCommandBlock[SIGN_FIELD] !== undefined) {
        const sign = signStateOf(afterCommandBlock);
        nbt.addValue('IsWaxed', new Types.ByteVal(sign.waxed ? 1 : 0));
        applySignFaceToNbt(nbt, 'FrontText', sign.front);
        applySignFaceToNbt(nbt, 'BackText', sign.back);
    }
    const { [SIGN_FIELD]: _sign, ...withoutSign } = afterCommandBlock;
    const afterSign = isSign ? withoutSign : afterCommandBlock;

    // And a crafter's slots that are off, as the short a Bedrock client reads.
    const isCrafter = nbt.getString('id', '') === CRAFTER_ID;
    if (isCrafter && afterSign[DISABLED_SLOTS_FIELD] !== undefined) {
        nbt.addValue(DISABLED_SLOTS_TAG, new Types.ShortVal(disabledSlotBits(disabledSlotsOf(afterSign))));
    }
    const { [DISABLED_SLOTS_FIELD]: _disabledSlots, ...withoutCrafter } = afterSign;
    const afterCrafter = isCrafter ? withoutCrafter : afterSign;

    // A shulker box's facing is the byte Bedrock draws the lid's direction from. A record without
    // one leaves the tag alone, as a bed's color does.
    const isShulkerBox = nbt.getString('id', '') === SHULKER_BOX_ID;
    const shulkerFacing = afterCrafter[SHULKER_FACING_FIELD];
    if (isShulkerBox && typeof shulkerFacing === 'number') {
        nbt.addValue(SHULKER_FACING_FIELD, new Types.ByteVal(shulkerFacing));
    }
    const { [SHULKER_FACING_FIELD]: _facing, ...withoutFacing } = afterCrafter;
    const recordFields = isShulkerBox ? withoutFacing : afterCrafter;

    const encoded = JSON.stringify(recordFields);
    if (encoded === undefined || encoded === '{}') {
        nbt.remove(CONTENT_DATA_TAG);
    } else {
        nbt.addValue(CONTENT_DATA_TAG, new Types.StringVal(encoded));
    }
};

/**
 * Writes a bed's or banner's color index back under Bedrock's own tag.
 *
 * A record without the field leaves the tag alone rather than removing it: the color is what
 * the client draws the block in, and a behavior that writes a record it built itself has no
 * reason to know the block has one.
 */
const applyDyeIndexToNbt = (nbt: NBTTagCompound, dyeIndex: unknown): void => {
    const native = DYE_INDEX_TAGS[nbt.getString('id', '')];
    if (native === undefined || typeof dyeIndex !== 'number') return;

    nbt.addValue(native.tag, native.width === 'byte' ? new Types.ByteVal(dyeIndex) : new Types.NumberVal(dyeIndex));
};

/** Writes the fields the Bedrock client reads from a static piston arm. */
const applyPistonArmToNbt = (nbt: NBTTagCompound, pistonArm: BlockEntityData['pistonArm']): void => {
    for (const tag of ['Progress', 'LastProgress', 'NewState', 'State', 'Sticky']) nbt.remove(tag);
    if (pistonArm === undefined) return;

    nbt.addValue('Progress', new Types.FloatVal(pistonArm.progress));
    nbt.addValue('LastProgress', new Types.FloatVal(pistonArm.lastProgress));
    nbt.addValue('NewState', new Types.ByteVal(pistonArm.newState));
    nbt.addValue('State', new Types.ByteVal(pistonArm.state));
    nbt.addValue('Sticky', new Types.ByteVal(pistonArm.sticky ? 1 : 0));
    nbt.addValue('isMovable', new Types.ByteVal(0));
};

/**
 * Writes a chest's pair under Bedrock's own tags beside the record's own field.
 *
 * The client decides whether to draw one screen of 54 slots from these, so a double chest that
 * only had `pairedWith` under {@link CONTENT_DATA_TAG} was 54 slots on the server and 27 on the
 * screen. `pairlead` goes on the half with the lower `x` and then `z`, which is the half the
 * server orders the slots from.
 */
const applyPairToNbt = (nbt: NBTTagCompound, paired: unknown): void => {
    const partner = positionOf(paired);
    if (partner === undefined) {
        nbt.remove(PAIR_X_TAG);
        nbt.remove(PAIR_Z_TAG);
        nbt.remove(PAIR_LEAD_TAG);
        return;
    }

    const [x, z] = [nbt.getNumber('x', 0), nbt.getNumber('z', 0)];
    const lead = x !== partner.x ? x < partner.x : z < partner.z;

    nbt.addValue(PAIR_X_TAG, new Types.NumberVal(partner.x));
    nbt.addValue(PAIR_Z_TAG, new Types.NumberVal(partner.z));
    nbt.addValue(PAIR_LEAD_TAG, new Types.ByteVal(lead ? 1 : 0));
};

/** A `{ x, y, z }` out of an open record field, or undefined when the field is not one. */
const positionOf = (value: unknown): { x: number; y: number; z: number } | undefined => {
    if (typeof value !== 'object' || value === null) return undefined;
    if (!('x' in value) || !('y' in value) || !('z' in value)) return undefined;

    const { x, y, z } = value;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return undefined;
    return { x, y, z };
};

/**
 * The `id` a new block entity is filed under.
 *
 * Vanilla's own spelling where Bedrock has one, from {@link bedrockBlockEntityIdOf}. It used to
 * be the block's name in Pascal case, checked against the types this server models, which is a
 * different question: a sign's id came out `jsprismarine:standing_sign`, because Bedrock calls
 * the type `Sign` and this server has no `StandingSign` class to recognize the guess. A client
 * ignores an id it does not know, so every sign ever placed was a compound the client dropped.
 *
 * A block Bedrock keeps no block entity on still gets a namespaced id. The compound round-trips
 * through {@link import('./GenericBlockEntity').GenericBlockEntity}, and a record this server
 * invented is better named after this server than after a vanilla type it is not.
 */
export const blockEntityIdFor = (blockIdentifier: string): string =>
    bedrockBlockEntityIdOf(blockIdentifier) ?? `jsprismarine:${blockIdentifier.replace(/^[^:]*:/, '')}`;

/**
 * The compound a position starts from: the one already there, or a new one for the block standing
 * there.
 */
export const blockEntityCompound = (
    existing: BlockEntity | null,
    at: ContentPosition,
    blockIdentifier: string
): NBTTagCompound => {
    if (existing !== null) return existing.toNBT();

    const nbt = new NBTTagCompound('');
    nbt.addValue('id', new Types.StringVal(blockEntityIdFor(blockIdentifier)));
    nbt.addValue('x', new Types.NumberVal(at.x));
    nbt.addValue('y', new Types.NumberVal(at.y));
    nbt.addValue('z', new Types.NumberVal(at.z));
    nbt.addValue('isMovable', new Types.ByteVal(1));

    return nbt;
};
