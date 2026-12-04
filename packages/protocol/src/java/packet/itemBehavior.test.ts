import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it } from 'vitest';

import type { WireType } from '../../wire/fieldTypes';
import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '../versions/javaReleases';
import type { JavaProtocol } from '../versions/javaRelease';
import { withJavaRelease } from '../versions/javaTables';
import type { JavaConsumable, JavaEquippable } from './itemBehavior';
import { consumable, equippable } from './itemBehavior';

const PREVIEW = JAVA_PREVIEW_RELEASE ?? NEWEST_JAVA_RELEASE;

/** Writes a value as a release, then reads it back as the same release. */
const roundTrip = <T>(release: JavaProtocol, type: WireType<T>, value: T): { bytes: Buffer; read: T } =>
    withJavaRelease(release, () => {
        const stream = new BinaryStream();
        type.write(stream, value);
        const bytes = stream.getBuffer();
        return { bytes, read: type.read(new BinaryStream(bytes)) };
    });

const EATEN: JavaConsumable = { seconds: 1.5, animation: 'eat', particles: true, effects: [] };
const WORN: JavaEquippable = {
    slot: 'head',
    dispensable: true,
    swappable: true,
    damageOnHurt: true,
    equipOnInteract: false,
    canBeSheared: false
};

describe.skipIf(PREVIEW === NEWEST_JAVA_RELEASE)('item sounds 26.4 made optional', () => {
    it("leave a consumable's sound out from 26.4 on, and write 26.3's default before", () => {
        expect(roundTrip(PREVIEW, consumable, EATEN).read).toEqual(EATEN);
        expect(roundTrip(NEWEST_JAVA_RELEASE, consumable, EATEN).read).toEqual({
            ...EATEN,
            sound: { id: 'minecraft:entity.generic.eat' }
        });
        // 26.4's presence flag costs a byte over 26.3's holder alone.
        const eatenWithSound = { ...EATEN, sound: { id: 'minecraft:entity.generic.drink' } };
        expect(roundTrip(PREVIEW, consumable, eatenWithSound).read).toEqual(eatenWithSound);
        expect(roundTrip(PREVIEW, consumable, eatenWithSound).bytes.byteLength).toBe(
            roundTrip(NEWEST_JAVA_RELEASE, consumable, eatenWithSound).bytes.byteLength + 1
        );
    });

    it("leave an equippable's sounds out from 26.4 on, and write 26.3's defaults before", () => {
        expect(roundTrip(PREVIEW, equippable, WORN).read).toEqual(WORN);
        expect(roundTrip(NEWEST_JAVA_RELEASE, equippable, WORN).read).toEqual({
            ...WORN,
            equipSound: { id: 'minecraft:item.armor.equip_generic' },
            shearingSound: { id: 'minecraft:item.shears.snip' }
        });
    });
});
