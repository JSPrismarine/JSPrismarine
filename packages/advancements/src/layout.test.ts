import { describe, expect, it } from 'vitest';

import { advancementPositions } from './layout';
import { parseAdvancement } from './model';
import type { ParsedAdvancement } from './model';
import { buildAdvancementTree } from './tree';

/** An advancement with a display, or none when `shown` is false. */
const advancement = (id: string, parent?: string, shown = true): ParsedAdvancement => {
    const { value } = parseAdvancement(id, {
        parent,
        ...(shown ? { display: { icon: { id: 'minecraft:stone' }, title: id, description: id } } : {}),
        criteria: { t: { trigger: 'minecraft:tick' } }
    });
    if (!value) throw new Error(`the fixture ${id} did not parse`);
    return value;
};

const positionsOf = (...advancements: ParsedAdvancement[]) =>
    Object.fromEntries(advancementPositions(buildAdvancementTree(advancements).tree));

describe('advancementPositions', () => {
    it('puts each child a column right of its parent, and the parent between its children', () => {
        expect(positionsOf(advancement('a:root'), advancement('a:x', 'a:root'), advancement('a:y', 'a:root'))).toEqual({
            'a:root': { x: 0, y: 0.5 },
            'a:x': { x: 1, y: 0 },
            'a:y': { x: 1, y: 1 }
        });
    });

    it('moves a subtree down until it clears the one above it', () => {
        expect(
            positionsOf(
                advancement('a:root'),
                advancement('a:a', 'a:root'),
                advancement('a:a1', 'a:a'),
                advancement('a:a2', 'a:a'),
                advancement('a:b', 'a:root'),
                advancement('a:b1', 'a:b')
            )
        ).toEqual({
            'a:root': { x: 0, y: 1.25 },
            'a:a': { x: 1, y: 0.5 },
            'a:a1': { x: 2, y: 0 },
            'a:a2': { x: 2, y: 1 },
            'a:b': { x: 1, y: 2 },
            'a:b1': { x: 2, y: 2 }
        });
    });

    it('places no advancement without a display, and lays its children out as its parent’s', () => {
        expect(
            positionsOf(
                advancement('a:root'),
                advancement('a:quiet', 'a:root', false),
                advancement('a:child', 'a:quiet')
            )
        ).toEqual({ 'a:root': { x: 0, y: 0 }, 'a:child': { x: 1, y: 0 } });
        expect(positionsOf(advancement('recipes:root', undefined, false))).toEqual({});
    });
});
