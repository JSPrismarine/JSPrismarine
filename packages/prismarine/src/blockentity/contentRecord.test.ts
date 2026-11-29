import BinaryStream from '@jsprismarine/binaryutils';
import { ByteOrder, NBTReader, NBTTagCompound, NBTWriter, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import { COMMAND_BLOCK_FIELD } from '@jsprismarine/block-behaviors/families/commandBlock';

import { BlockEntityRegistry } from './BlockEntityRegistry';
import {
    applyBlockEntityRecord,
    blockEntityCompound,
    blockEntityIdFor,
    blockEntityRecord,
    CONTENT_DATA_TAG,
    DYE_INDEX_FIELD
} from './contentRecord';

/** The disk codec the LevelDB provider uses for a chunk's block entities, both ways. */
const throughDisk = (nbt: NBTTagCompound): NBTTagCompound => {
    const stream = new BinaryStream();
    const writer = new NBTWriter(stream, ByteOrder.LITTLE_ENDIAN);
    writer.setUseVarint(false);
    writer.writeCompound(nbt);

    const reader = new NBTReader(new BinaryStream(stream.getBuffer()), ByteOrder.LITTLE_ENDIAN);
    reader.setUseVarint(false);
    return reader.parse();
};

describe('blockEntityIdFor', () => {
    it('names a type the way vanilla spells it', () => {
        expect(blockEntityIdFor('minecraft:chest')).toBe('Chest');
        expect(blockEntityIdFor('minecraft:mob_spawner')).toBe('MobSpawner');
        expect(blockEntityIdFor('minecraft:undyed_shulker_box')).toBe('ShulkerBox');
        expect(blockEntityIdFor('minecraft:chiseled_bookshelf')).toBe('ChiseledBookshelf');
    });

    it('names a type the server has no class for, which is most of them', () => {
        expect(BlockEntityRegistry.isModeled('Lectern')).toBe(false);
        expect(blockEntityIdFor('minecraft:lectern')).toBe('Lectern');
    });

    it('files every spelling of a sign under the one id vanilla uses', () => {
        // The bug this replaced: a sign came out `jsprismarine:standing_sign`, which the client
        // ignores, so no sign this server placed ever drew its text.
        expect(blockEntityIdFor('minecraft:standing_sign')).toBe('Sign');
        expect(blockEntityIdFor('minecraft:wall_sign')).toBe('Sign');
        expect(blockEntityIdFor('minecraft:spruce_standing_sign')).toBe('Sign');
        expect(blockEntityIdFor('minecraft:cherry_wall_sign')).toBe('Sign');
        expect(blockEntityIdFor('minecraft:warped_hanging_sign')).toBe('HangingSign');
    });

    it('files the other blocks Bedrock splits across one block entity type', () => {
        expect(blockEntityIdFor('minecraft:standing_banner')).toBe('Banner');
        expect(blockEntityIdFor('minecraft:wall_banner')).toBe('Banner');
        expect(blockEntityIdFor('minecraft:player_head')).toBe('Skull');
        expect(blockEntityIdFor('minecraft:wither_skeleton_skull')).toBe('Skull');
        expect(blockEntityIdFor('minecraft:lit_furnace')).toBe('Furnace');
        expect(blockEntityIdFor('minecraft:trapped_chest')).toBe('Chest');
        expect(blockEntityIdFor('minecraft:suspicious_gravel')).toBe('BrushableBlock');
        expect(blockEntityIdFor('minecraft:enchanting_table')).toBe('EnchantTable');
        expect(blockEntityIdFor('minecraft:sticky_piston_arm_collision')).toBe('PistonArm');
    });

    it('namespaces a block Bedrock keeps no block entity on', () => {
        expect(blockEntityIdFor('minecraft:stone')).toBe('jsprismarine:stone');
    });
});

describe('block entity records', () => {
    it("writes a head's rotation to Bedrock's Rotation tag, which turns the head the client draws", () => {
        const nbt = blockEntityCompound(null, { x: 1, y: 64, z: 1 }, 'minecraft:skeleton_skull');
        applyBlockEntityRecord(nbt, { rotation: 270 });

        expect(throughDisk(nbt).getFloat('Rotation', 0)).toBe(270);
    });

    it("keeps a command block's state under Bedrock's own tags, which the client's screen reads", () => {
        const state = {
            command: 'say hi',
            customName: 'Herald',
            lastOutput: 'hi',
            trackOutput: true,
            successCount: 2,
            auto: true,
            powered: false,
            conditionMet: true,
            tickDelay: 20,
            executeOnFirstTick: false
        };
        const nbt = blockEntityCompound(null, { x: 4, y: 64, z: 4 }, 'minecraft:repeating_command_block');
        applyBlockEntityRecord(nbt, { [COMMAND_BLOCK_FIELD]: state, analogOutput: 2 });

        const disk = throughDisk(nbt);
        const restored = blockEntityRecord(disk);

        expect(disk.getString('id', '')).toBe('CommandBlock');
        expect(disk.getString('Command', '')).toBe('say hi');
        expect(disk.getByte('auto', 0)).toBe(1);
        expect(disk.getNumber('TickDelay', 0)).toBe(20);
        // Not kept a second time as JSON.
        expect(disk.has(CONTENT_DATA_TAG)).toBe(false);
        expect(restored[COMMAND_BLOCK_FIELD]).toEqual(state);
        expect(restored.analogOutput).toBe(2);
    });

    it('keeps the dialect of a command a Java client set, and writes no tag for a Bedrock one', () => {
        const save = (dialect: 'java' | 'bedrock') => {
            const nbt = blockEntityCompound(null, { x: 4, y: 64, z: 4 }, 'minecraft:command_block');
            applyBlockEntityRecord(nbt, { [COMMAND_BLOCK_FIELD]: { command: 'say hi', dialect } });
            return throughDisk(nbt);
        };

        const java = save('java');
        expect(blockEntityRecord(java)[COMMAND_BLOCK_FIELD]).toMatchObject({ dialect: 'java' });

        const bedrock = save('bedrock');
        expect(bedrock.has('JSPrismarineCommandDialect')).toBe(false);
        expect(blockEntityRecord(bedrock)[COMMAND_BLOCK_FIELD]).not.toHaveProperty('dialect');
    });

    it('round-trips a container through the compound a chunk saves', () => {
        const nbt = blockEntityCompound(null, { x: 4, y: 64, z: 4 }, 'minecraft:chest');
        applyBlockEntityRecord(nbt, {
            capacity: 27,
            items: [{ identifier: 'minecraft:stick', count: 3 }, undefined, { identifier: 'minecraft:stone', count: 1 }]
        });

        const restored = blockEntityRecord(throughDisk(nbt));

        expect(restored.capacity).toBe(27);
        expect(restored.items).toEqual([
            { identifier: 'minecraft:stick', count: 3 },
            undefined,
            { identifier: 'minecraft:stone', count: 1 },
            ...new Array<undefined>(24).fill(undefined)
        ]);
    });

    it("keeps a stack's adventure lists, its keep-on-death and lock flags and its dynamic properties", () => {
        const stack = {
            identifier: 'minecraft:diamond_pickaxe',
            count: 1,
            canPlaceOn: ['minecraft:dirt'],
            canDestroy: ['minecraft:glass', 'minecraft:stone'],
            keepOnDeath: true,
            lockMode: 'inventory' as const,
            dynamicProperties: { '0a1b2c3d-0000-4000-8000-000000000001': { 'jsp:a': 7, 'jsp:b': 'text' } }
        };
        const nbt = blockEntityCompound(null, { x: 4, y: 64, z: 4 }, 'minecraft:chest');
        applyBlockEntityRecord(nbt, { capacity: 2, items: [stack, { ...stack, lockMode: 'slot' as const }] });

        const disk = throughDisk(nbt);
        const restored = blockEntityRecord(disk);

        expect(restored.items?.[0]).toEqual(stack);
        expect(restored.items?.[1]?.lockMode).toBe('slot');
        // Bedrock's own tags, so the game reads the same stack.
        const first = [...(disk.getList('Items', false) ?? [])][0];
        if (!(first instanceof NBTTagCompound)) throw new Error('the chest wrote no item compound');
        expect(first.getCompound('tag', false)?.getByte('minecraft:keep_on_death', 0)).toBe(1);
        expect(first.getCompound('tag', false)?.getByte('minecraft:item_lock', 0)).toBe(2);
        expect(first.getCompound('tag', false)?.getCompound('DynamicProperties', false)).not.toBeNull();
        expect(first.getList('CanDestroy', false)?.size).toBe(2);
    });

    it('keeps the fields Bedrock has no tag for', () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 0, z: 0 }, 'minecraft:chest');
        applyBlockEntityRecord(nbt, { capacity: 27, items: [], pairedWith: { x: 5, y: 64, z: 4 }, sealed: true });

        const restored = blockEntityRecord(throughDisk(nbt));

        expect(restored['pairedWith']).toEqual({ x: 5, y: 64, z: 4 });
        expect(restored.sealed).toBe(true);
    });

    it('writes a piston arm in Bedrock’s native actor fields and reads it back', () => {
        const nbt = blockEntityCompound(null, { x: 8, y: 64, z: 8 }, 'minecraft:piston');
        const pistonArm = {
            progress: 1,
            lastProgress: 1,
            newState: 2,
            state: 2,
            sticky: false
        };
        applyBlockEntityRecord(nbt, { pistonArm });

        const restoredNbt = throughDisk(nbt);
        expect(restoredNbt.getString('id', '')).toBe('PistonArm');
        expect(restoredNbt.children.get('Progress')).toBeInstanceOf(Types.FloatVal);
        expect(restoredNbt.children.get('LastProgress')).toBeInstanceOf(Types.FloatVal);
        expect(restoredNbt.children.get('NewState')).toBeInstanceOf(Types.ByteVal);
        expect(restoredNbt.children.get('State')).toBeInstanceOf(Types.ByteVal);
        expect(restoredNbt.children.get('Sticky')).toBeInstanceOf(Types.ByteVal);
        expect(restoredNbt.children.get('isMovable')).toBeInstanceOf(Types.ByteVal);
        expect(restoredNbt.getFloat('Progress', -1)).toBe(1);
        expect(restoredNbt.getFloat('LastProgress', -1)).toBe(1);
        expect(restoredNbt.getByte('NewState', -1)).toBe(2);
        expect(restoredNbt.getByte('State', -1)).toBe(2);
        expect(restoredNbt.getByte('Sticky', -1)).toBe(0);
        expect(restoredNbt.getByte('isMovable', -1)).toBe(0);
        expect(restoredNbt.has(CONTENT_DATA_TAG)).toBe(false);
        expect(blockEntityRecord(restoredNbt).pistonArm).toEqual(pistonArm);
    });

    it('reads the color a vanilla bed and banner keep in their own tags', () => {
        const bed = new NBTTagCompound('');
        bed.addValue('id', new Types.StringVal('Bed'));
        bed.addValue('color', new Types.ByteVal(11));
        const banner = new NBTTagCompound('');
        banner.addValue('id', new Types.StringVal('Banner'));
        banner.addValue('Base', new Types.NumberVal(4));

        expect(blockEntityRecord(throughDisk(bed))[DYE_INDEX_FIELD]).toBe(11);
        expect(blockEntityRecord(throughDisk(banner))[DYE_INDEX_FIELD]).toBe(4);
    });

    it('writes the color back under the native tag rather than the JSON one', () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 64, z: 0 }, 'minecraft:bed');
        applyBlockEntityRecord(nbt, { [DYE_INDEX_FIELD]: 11 });

        const restored = throughDisk(nbt);
        expect(restored.children.get('color')).toBeInstanceOf(Types.ByteVal);
        expect(restored.getByte('color', -1)).toBe(11);
        expect(restored.has(CONTENT_DATA_TAG)).toBe(false);
        expect(blockEntityRecord(restored)[DYE_INDEX_FIELD]).toBe(11);
    });

    it('keeps a bed its color when a record written without one replaces it', () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 64, z: 0 }, 'minecraft:bed');
        nbt.addValue('color', new Types.ByteVal(14));
        applyBlockEntityRecord(nbt, { sealed: true });

        expect(blockEntityRecord(throughDisk(nbt))[DYE_INDEX_FIELD]).toBe(14);
    });

    it('reads no color out of a compound that is neither a bed nor a banner', () => {
        const nbt = new NBTTagCompound('');
        nbt.addValue('id', new Types.StringVal('Chest'));
        nbt.addValue('color', new Types.ByteVal(3));

        expect(DYE_INDEX_FIELD in blockEntityRecord(nbt)).toBe(false);
    });

    it("writes a shulker box's facing under Bedrock's byte and reads it back through a save", () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 64, z: 0 }, 'minecraft:undyed_shulker_box');
        applyBlockEntityRecord(nbt, { capacity: 27, facing: 3 });

        const restored = throughDisk(nbt);
        expect(restored.children.get('facing')).toBeInstanceOf(Types.ByteVal);
        expect(restored.getByte('facing', -1)).toBe(3);
        expect(blockEntityRecord(restored)['facing']).toBe(3);
        // The byte is the only copy, not also JSON under the record's own tag.
        expect(restored.getString(CONTENT_DATA_TAG, '')).not.toContain('facing');
    });

    it("keeps a shulker box's facing when a record written without one replaces it", () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 64, z: 0 }, 'minecraft:undyed_shulker_box');
        nbt.addValue('facing', new Types.ByteVal(5));
        applyBlockEntityRecord(nbt, { capacity: 27 });

        expect(blockEntityRecord(throughDisk(nbt))['facing']).toBe(5);
    });

    it('reads no facing out of a compound that is not a shulker box', () => {
        const nbt = new NBTTagCompound('');
        nbt.addValue('id', new Types.StringVal('Chest'));
        nbt.addValue('facing', new Types.ByteVal(2));

        expect('facing' in blockEntityRecord(nbt)).toBe(false);
    });

    it('reads a container a vanilla world wrote, which lists only its filled slots', () => {
        const nbt = new NBTTagCompound('');
        nbt.addValue('id', new Types.StringVal('Chest'));

        const stack = new NBTTagCompound('');
        stack.addValue('Name', new Types.StringVal('minecraft:diamond'));
        stack.addValue('Count', new Types.ByteVal(64));
        stack.addValue('Slot', new Types.ByteVal(2));
        nbt.addValue('Items', new Set([stack]));

        const record = blockEntityRecord(nbt);

        expect(record.items).toEqual([undefined, undefined, { identifier: 'minecraft:diamond', count: 64 }]);
        expect(record.capacity).toBeUndefined();
    });

    it('leaves the tags it does not model where it found them', () => {
        const nbt = blockEntityCompound(null, { x: 1, y: 2, z: 3 }, 'minecraft:furnace');
        nbt.addValue('BurnTime', new Types.ShortVal(120));
        applyBlockEntityRecord(nbt, { capacity: 3, items: [] });

        // Through the class the registry picks for the id, which is what a chunk files.
        const filed = BlockEntityRegistry.fromNBT(throughDisk(nbt));

        expect(filed.getId()).toBe('Furnace');
        expect(filed.toNBT().getShort('BurnTime', 0)).toBe(120);
        expect(blockEntityRecord(filed.toNBT()).capacity).toBe(3);
    });

    it("writes a chest's pair under Bedrock's own tags, so the client draws one screen", () => {
        const nbt = blockEntityCompound(null, { x: 4, y: 64, z: 4 }, 'minecraft:chest');
        applyBlockEntityRecord(nbt, { capacity: 27, pairedWith: { x: 5, y: 64, z: 4 } });

        expect(nbt.getNumber('pairx', -1)).toBe(5);
        expect(nbt.getNumber('pairz', -1)).toBe(4);
        // The lower x leads, which is the half the server orders the 54 slots from.
        expect(nbt.getByte('pairlead', -1)).toBe(1);

        const partner = blockEntityCompound(null, { x: 5, y: 64, z: 4 }, 'minecraft:chest');
        applyBlockEntityRecord(partner, { capacity: 27, pairedWith: { x: 4, y: 64, z: 4 } });
        expect(partner.getByte('pairlead', -1)).toBe(0);
    });

    it('takes the pair back off those tags for a chest the game itself paired', () => {
        const nbt = new NBTTagCompound('');
        nbt.addValue('id', new Types.StringVal('Chest'));
        nbt.addValue('x', new Types.NumberVal(4));
        nbt.addValue('y', new Types.NumberVal(64));
        nbt.addValue('z', new Types.NumberVal(4));
        nbt.addValue('pairx', new Types.NumberVal(5));
        nbt.addValue('pairz', new Types.NumberVal(4));

        expect(blockEntityRecord(nbt)['pairedWith']).toEqual({ x: 5, y: 64, z: 4 });
    });

    it('takes the pair tags off again when the other half is gone', () => {
        const nbt = blockEntityCompound(null, { x: 4, y: 64, z: 4 }, 'minecraft:chest');
        applyBlockEntityRecord(nbt, { capacity: 27, pairedWith: { x: 5, y: 64, z: 4 } });
        applyBlockEntityRecord(nbt, { capacity: 27, pairedWith: undefined });

        expect(nbt.has('pairx')).toBe(false);
        expect(nbt.has('pairlead')).toBe(false);
        expect(blockEntityRecord(nbt)['pairedWith']).toBeUndefined();
    });

    it('drops the record tag when nothing is left to store in it', () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 0, z: 0 }, 'minecraft:chest');
        applyBlockEntityRecord(nbt, { capacity: 27 });
        expect(nbt.has(CONTENT_DATA_TAG)).toBe(true);

        applyBlockEntityRecord(nbt, {});
        expect(nbt.has(CONTENT_DATA_TAG)).toBe(false);
        expect(nbt.has('Items')).toBe(false);
    });
});

describe('a sign record', () => {
    it("writes a dyed, glowing, waxed face into Bedrock's own tags and reads it back", () => {
        const nbt = blockEntityCompound(null, { x: 1, y: 2, z: 3 }, 'minecraft:standing_sign');
        const sign = {
            waxed: true,
            front: { text: 'hello', color: 'red', glowing: true },
            back: { text: '', color: 'black', glowing: false }
        };

        applyBlockEntityRecord(nbt, { sign });
        const front = nbt.getCompound('FrontText', false);

        expect(nbt.getByte('IsWaxed', 0)).toBe(1);
        expect(front?.getString('Text', '')).toBe('hello');
        expect(front?.getNumber('SignTextColor', 0)).toBe(0xffb02e26 | 0);
        expect(front?.getByte('IgnoreLighting', 0)).toBe(1);
        expect(nbt.getString(CONTENT_DATA_TAG, '')).not.toContain('"sign"');
        expect(blockEntityRecord(throughDisk(nbt))['sign']).toEqual(sign);
    });

    it("reads a Bedrock client's sign, whose white is Bedrock's own and whose untouched face is black", () => {
        const nbt = blockEntityCompound(null, { x: 0, y: 0, z: 0 }, 'minecraft:oak_hanging_sign');
        const front = new NBTTagCompound('FrontText');
        front.addValue('Text', new Types.StringVal('hi'));
        front.addValue('SignTextColor', new Types.NumberVal(0xfff0f0f0 | 0));
        nbt.addValue('FrontText', front);

        expect(blockEntityRecord(nbt)['sign']).toEqual({
            waxed: false,
            front: { text: 'hi', color: 'white', glowing: false },
            back: { text: '', color: 'black', glowing: false }
        });
    });
});
