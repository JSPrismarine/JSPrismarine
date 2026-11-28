import { describe, expect, it } from 'vitest';

import { parseAdvancement } from './model';
import type { ParsedAdvancement } from './model';
import { buildAdvancementTree } from './tree';
import { evaluateVisibility } from './visibility';

const advancement = (id: string, parent?: string, hidden = false): ParsedAdvancement => {
    const { value } = parseAdvancement(id, {
        parent,
        display: { icon: { id: 'minecraft:stone' }, title: id, description: id, hidden },
        criteria: { t: { trigger: 'minecraft:tick' } }
    });
    if (!value) throw new Error(`the fixture ${id} did not parse`);
    return value;
};

/** A chain root → a → b → c → d, with `hidden` on the ones named. */
const chain = (...hidden: string[]) =>
    buildAdvancementTree(
        ['root', 'a', 'b', 'c', 'd'].map((id, index, ids) =>
            advancement(`x:${id}`, index === 0 ? undefined : `x:${ids[index - 1]}`, hidden.includes(id))
        )
    ).tree;

const visibleWith = (tree: ReturnType<typeof chain>, ...done: string[]): string[] => {
    const visible: string[] = [];
    evaluateVisibility(
        tree.roots[0]!,
        (node) => done.includes(node.id),
        (node, shown) => {
            if (shown) visible.push(node.id);
        }
    );
    return visible.sort();
};

describe('evaluateVisibility', () => {
    it('shows nothing of a tab nobody has started', () => {
        expect(visibleWith(chain())).toEqual([]);
    });

    it('shows what is done and the two steps past it', () => {
        expect(visibleWith(chain(), 'x:root', 'x:a')).toEqual(['x:a', 'x:b', 'x:c', 'x:root']);
    });

    it('keeps a hidden advancement secret until it is done, and what is past it', () => {
        expect(visibleWith(chain('b'), 'x:root')).toEqual(['x:a', 'x:root']);
        expect(visibleWith(chain('b'), 'x:root', 'x:b')).toEqual(['x:a', 'x:b', 'x:c', 'x:d', 'x:root']);
    });
});
