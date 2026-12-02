import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import { applyBlockEntityRecord, blockEntityRecord, CONTENT_DATA_TAG } from '../blockentity/contentRecord';
import {
    crafterScreenData,
    DISABLED_SLOTS_FIELD,
    disabledSlotBits,
    disabledSlotsOf,
    slotsOfDisabledBits,
    withSlotState
} from './crafterSlots';

/** A crafter's compound as the pinned servers save one, with the slots `bits` names off. */
const crafter = (bits?: number): NBTTagCompound => {
    const nbt = new NBTTagCompound('');
    nbt.addValue('id', new Types.StringVal('Crafter'));
    if (bits !== undefined) nbt.addValue('disabled_slots', new Types.ShortVal(bits));
    return nbt;
};

describe('crafter slots', () => {
    it('turns a slot off and on again, keeping the rest of the record', () => {
        const off = withSlotState({ capacity: 9 }, 4, true);
        expect(off).toEqual({ capacity: 9, [DISABLED_SLOTS_FIELD]: [4] });
        expect(withSlotState(withSlotState(off, 1, true), 4, false)).toEqual({
            capacity: 9,
            [DISABLED_SLOTS_FIELD]: [1]
        });
    });

    it('reads nothing that names no slot', () => {
        expect([...disabledSlotsOf({ [DISABLED_SLOTS_FIELD]: [2, 9, -1, 'x'] })]).toEqual([2]);
        expect(disabledSlotsOf(undefined).size).toBe(0);
    });

    it("numbers Bedrock's short one bit a slot, as the pinned servers send slot 4 as 16", () => {
        expect(disabledSlotBits(new Set([4]))).toBe(16);
        expect(slotsOfDisabledBits(16 | 1 | 256)).toEqual([0, 4, 8]);
    });

    it("shows each slot's state as the screen's property of that slot", () => {
        expect([...crafterScreenData(new Set([3]))]).toEqual([
            [0, 0],
            [1, 0],
            [2, 0],
            [3, 1],
            [4, 0],
            [5, 0],
            [6, 0],
            [7, 0],
            [8, 0]
        ]);
    });

    it("keeps the slots under a crafter's own short tag, not the record's JSON", () => {
        const nbt = crafter(0);

        applyBlockEntityRecord(nbt, { [DISABLED_SLOTS_FIELD]: [0, 4] });

        const tag = nbt.children.get('disabled_slots');
        expect(tag).toBeInstanceOf(Types.ShortVal);
        expect(nbt.getShort('disabled_slots', -1)).toBe(17);
        expect(nbt.has(CONTENT_DATA_TAG)).toBe(false);
        expect(blockEntityRecord(nbt)[DISABLED_SLOTS_FIELD]).toEqual([0, 4]);
    });

    it('reads a crafter the game saved, and leaves a crafter without the tag alone', () => {
        expect(blockEntityRecord(crafter(2))[DISABLED_SLOTS_FIELD]).toEqual([1]);
        const bare = crafter();
        applyBlockEntityRecord(bare, {});
        expect(bare.has('disabled_slots')).toBe(false);
    });
});
