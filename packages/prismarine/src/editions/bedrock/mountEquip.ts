/**
 * A mount's equipment slots as the client's mount screen reads them.
 *
 * `UpdateEquipPacket` opens the screen and carries one network NBT compound: a `slots` list with a
 * compound per slot of the mount's `minecraft:equippable`, each naming the items the slot takes
 * (`acceptedItems`), the item the client draws in it while it is empty (`item`) and the slot's
 * place on the screen (`slotNumber`). Every item is written as a `Name` with an `Aux` of 32767,
 * which matches any data value.
 * @bdsSee ride-horse
 */
import BinaryStream from '@jsprismarine/binaryutils';
import { ByteOrder, NBTTagCompound, NBTWriter, Types } from '@jsprismarine/nbt';
import { namespaced } from '@jsprismarine/predicates';

import type { EquippableSlot } from '../../entity/data/equippable';

/** The `Aux` an equip slot's items carry, which matches an item of any data value. */
const ANY_AUX = 32767;

/** One item as a slot compound names it, under `name`. */
const itemNbt = (name: string, item: string): NBTTagCompound => {
    const compound = new NBTTagCompound(name);
    compound.addValue('Aux', new Types.ShortVal(ANY_AUX));
    compound.addValue('Name', new Types.StringVal(namespaced(item)));
    return compound;
};

/** One equippable slot as the compound the `slots` list holds. */
const slotNbt = (slot: EquippableSlot): NBTTagCompound => {
    const compound = new NBTTagCompound('');
    compound.addValue(
        'acceptedItems',
        new Set(
            slot.acceptedItems.map((accepted) => {
                const entry = new NBTTagCompound('');
                entry.addChild(itemNbt('slotItem', accepted));
                return entry;
            })
        )
    );
    if (slot.item !== undefined) compound.addChild(itemNbt('item', slot.item));
    compound.addValue('slotNumber', new Types.NumberVal(slot.slot));
    return compound;
};

/**
 * The compound `UpdateEquipPacket` carries, as network NBT bytes.
 *
 * @param slots - The mount's equippable slots, in the order its `minecraft:equippable` lists them.
 */
export const mountEquipPayload = (slots: readonly EquippableSlot[]): Buffer => {
    const root = new NBTTagCompound('');
    root.addValue('slots', new Set(slots.map(slotNbt)));
    const stream = new BinaryStream();
    const writer = new NBTWriter(stream, ByteOrder.LITTLE_ENDIAN);
    writer.setUseVarint(true);
    writer.writeCompound(root);
    return stream.getBuffer();
};
