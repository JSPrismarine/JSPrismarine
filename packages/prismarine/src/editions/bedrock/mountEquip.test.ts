import { describe, expect, it } from 'vitest';

import { mountEquipPayload } from './mountEquip';

describe('mountEquipPayload', () => {
    it("writes a horse's saddle and armor slots byte for byte as the pinned servers send them", () => {
        // The `Data` of the `UpdateEquip` each pinned server sent when the ride-horse exchange
        // opened a tamed horse's screen.
        const sent = Buffer.from(
            '0a000905736c6f74730a04090d61636365707465644974656d730a020a08736c6f744974656d0203417578ff7f08044e616d65' +
                '106d696e6563726166743a736164646c6500000a046974656d0203417578ff7f08044e616d65106d696e6563726166743a7361' +
                '64646c6500030a736c6f744e756d6265720000090d61636365707465644974656d730a0c0a08736c6f744974656d0203417578' +
                'ff7f08044e616d651b6d696e6563726166743a686f72736561726d6f726c65617468657200000a08736c6f744974656d020341' +
                '7578ff7f08044e616d65186d696e6563726166743a686f72736561726d6f7269726f6e00000a08736c6f744974656d02034175' +
                '78ff7f08044e616d65186d696e6563726166743a686f72736561726d6f72676f6c6400000a08736c6f744974656d0203417578' +
                'ff7f08044e616d651b6d696e6563726166743a686f72736561726d6f726469616d6f6e6400000a08736c6f744974656d020341' +
                '7578ff7f08044e616d651c6d696e6563726166743a636f707065725f686f7273655f61726d6f7200000a08736c6f744974656d' +
                '0203417578ff7f08044e616d651f6d696e6563726166743a6e65746865726974655f686f7273655f61726d6f7200000a046974' +
                '656d0203417578ff7f08044e616d65186d696e6563726166743a686f72736561726d6f7269726f6e00030a736c6f744e756d62' +
                '6572020000',
            'hex'
        );

        // The horse's `minecraft:equippable`, as the vanilla behavior pack writes it.
        const payload = mountEquipPayload([
            { slot: 0, item: 'saddle', acceptedItems: ['saddle'] },
            {
                slot: 1,
                item: 'horsearmoriron',
                acceptedItems: [
                    'horsearmorleather',
                    'horsearmoriron',
                    'horsearmorgold',
                    'horsearmordiamond',
                    'minecraft:copper_horse_armor',
                    'minecraft:netherite_horse_armor'
                ]
            }
        ]);

        expect(payload.toString('hex')).toBe(sent.toString('hex'));
    });
});
