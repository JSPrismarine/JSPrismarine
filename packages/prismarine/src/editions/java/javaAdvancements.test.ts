import { JAVA_PREVIEW_RELEASE, NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { describe, expect, it } from 'vitest';

import type { ShownAdvancement } from '../../advancement/shown';
import { javaAdvancementsOf } from './javaAdvancements';

/** An advancement whose icon is the given item. */
const withIcon = (icon: string): ShownAdvancement => ({
    id: 'minecraft:story/mine_stone',
    parent: undefined,
    display: {
        icon: { id: icon, count: 1 },
        title: 'Stone Age',
        description: 'Mine Stone with your new Pickaxe',
        frame: 'task',
        showToast: true,
        announceToChat: true,
        hidden: false,
        x: 1,
        y: 0
    },
    requirements: [['get_stone']],
    sendsTelemetryEvent: false
});

const iconOf = (icon: string, items = NEWEST_JAVA_RELEASE.tables.ITEMS): number | undefined =>
    javaAdvancementsOf({ reset: false, added: [withIcon(icon)], removed: [], progress: [] }, items).added[0]?.display
        ?.icon.item;

describe('javaAdvancementsOf', () => {
    it("draws an icon the release lacks as a barrier, in the release's ids", () => {
        expect(iconOf('minecraft:no_such_item')).toBe(NEWEST_JAVA_RELEASE.tables.ITEMS.idOf('minecraft:barrier'));
    });

    it.runIf(JAVA_PREVIEW_RELEASE !== undefined && JAVA_PREVIEW_RELEASE !== NEWEST_JAVA_RELEASE)(
        'names an icon by the item id of the release it is shown in',
        () => {
            const previewItems = JAVA_PREVIEW_RELEASE!.tables.ITEMS;

            expect(iconOf('minecraft:stone_pickaxe', previewItems)).toBe(previewItems.idOf('minecraft:stone_pickaxe'));
            expect(iconOf('minecraft:no_such_item', previewItems)).toBe(previewItems.idOf('minecraft:barrier'));
        }
    );
});
