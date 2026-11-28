/**
 * The advancements a player's client is shown, and the tab its screen is on, as vanilla's
 * `PlayerAdvancements` keeps them per player: which advancements the client has, so each update
 * carries only what was added, taken away or progressed since the last one.
 *
 * The first flush of a join sends every advancement the player may see with its progress, and
 * replaces whatever the client had. Each later flush sends the trees of the advancements whose
 * progress changed since, once per tick at most. The state lives from the join to the leave,
 * keyed as the progress is, and is never saved.
 */
import { advancementPositions } from '@jsprismarine/advancements/layout';
import type { AdvancementPosition } from '@jsprismarine/advancements/layout';
import type { AdvancementNode, AdvancementTree } from '@jsprismarine/advancements/tree';
import { evaluateVisibility } from '@jsprismarine/advancements/visibility';
import type { AdvancementDisplay, ParsedAdvancement, PlayerAdvancements } from '@jsprismarine/advancements';

import type { KeyedPlayer, PlayerKeySource } from '../keyedPlayer';
import { playerKeyFrom } from '../keyedPlayer';
import { advancementsOf } from './progress';

/** An advancement as a client is shown it, placed in its tab when it has a display. */
export interface ShownAdvancement {
    readonly id: string;
    readonly parent: string | undefined;
    readonly display: (AdvancementDisplay & AdvancementPosition) | undefined;
    readonly requirements: readonly (readonly string[])[];
    readonly sendsTelemetryEvent: boolean;
}

/** A player's progress on one advancement: every criterion, with when it was met or null. */
export interface ShownAdvancementProgress {
    readonly id: string;
    readonly criteria: readonly { readonly name: string; readonly obtained: number | null }[];
}

/** What changed of the advancements a client is shown. */
export interface ShownAdvancements {
    /** Whether this replaces what the client had, as the first update of a join does. */
    readonly reset: boolean;
    readonly added: readonly ShownAdvancement[];
    readonly removed: readonly string[];
    readonly progress: readonly ShownAdvancementProgress[];
}

/** What a client was last shown. */
interface ShownState {
    first: boolean;
    readonly visible: Set<string>;
    tab: string | null;
}

const states = new Map<string, ShownState>();

/** Each tree's positions, worked out once per loaded set. */
const placed = new WeakMap<AdvancementTree, ReadonlyMap<string, AdvancementPosition>>();

const positionsOf = (tree: AdvancementTree): ReadonlyMap<string, AdvancementPosition> => {
    const held = placed.get(tree);
    if (held !== undefined) return held;
    const positions = advancementPositions(tree);
    placed.set(tree, positions);
    return positions;
};

const stateOf = (player: PlayerKeySource): ShownState => {
    const key = playerKeyFrom(player);
    const held = states.get(key);
    if (held !== undefined) return held;
    const created: ShownState = { first: true, visible: new Set(), tab: null };
    states.set(key, created);
    return created;
};

/** The root of the tree a node is in. */
const rootOf = (node: AdvancementNode): AdvancementNode => {
    let root = node;
    while (root.parent !== undefined) root = root.parent;
    return root;
};

/** An advancement as it is shown, placed where its tab draws it. */
const shownOf = (
    advancement: ParsedAdvancement,
    positions: ReadonlyMap<string, AdvancementPosition>
): ShownAdvancement => {
    const { display } = advancement;
    const position = positions.get(advancement.id) ?? { x: 0, y: 0 };
    return {
        id: advancement.id,
        parent: advancement.parent,
        display: display === undefined ? undefined : { ...display, ...position },
        requirements: advancement.requirements,
        sendsTelemetryEvent: advancement.sendsTelemetryEvent
    };
};

/** A player's progress on an advancement, every criterion its requirements name. */
const progressOf = (advancement: ParsedAdvancement, progress: PlayerAdvancements): ShownAdvancementProgress => {
    const { criteria } = progress.progressOf(advancement);
    const names = [...new Set(advancement.requirements.flat())];
    return {
        id: advancement.id,
        criteria: names.map((name) => {
            const at = criteria.get(name);
            const obtained = at === undefined ? Number.NaN : Date.parse(at);
            return { name, obtained: Number.isNaN(obtained) ? null : obtained };
        })
    };
};

/**
 * What changed of the advancements a player is shown since the last flush, or undefined for
 * nothing. The first flush of a join shows every tree.
 * @param keyed - The player.
 * @returns The change, which the caller shows the client.
 * @javaSource PlayerAdvancements.flushDirty
 */
export const advancementChanges = (keyed: KeyedPlayer): ShownAdvancements | undefined => {
    const state = stateOf(keyed);
    const engine = keyed.server.getContent().advancements;
    const progress = advancementsOf(keyed);
    const changed = progress.takeChanged();
    const reset = state.first;
    state.first = false;
    if (!reset && changed.length === 0) return undefined;

    const { tree } = engine;
    const roots = reset
        ? tree.roots
        : [
              ...new Set(
                  changed.flatMap((id) => {
                      const node = tree.nodes.get(id);
                      return node === undefined ? [] : [rootOf(node)];
                  })
              )
          ];
    const added: ParsedAdvancement[] = [];
    const removed: string[] = [];
    // @javaSee PlayerAdvancements.updateTreeVisibility
    for (const root of roots) {
        evaluateVisibility(
            root,
            (node) => progress.isDone(node.advancement),
            (node, visible) => {
                if (visible) {
                    if (!state.visible.has(node.id)) {
                        state.visible.add(node.id);
                        added.push(node.advancement);
                    }
                } else if (state.visible.delete(node.id)) removed.push(node.id);
            }
        );
    }

    const progressed = new Set([...added.map(({ id }) => id), ...changed.filter((id) => state.visible.has(id))]);
    const shownProgress = [...progressed].flatMap((id) => {
        const advancement = engine.get(id);
        return advancement === undefined ? [] : [progressOf(advancement, progress)];
    });
    if (added.length === 0 && removed.length === 0 && shownProgress.length === 0) return undefined;
    const positions = positionsOf(tree);
    return {
        reset,
        added: added.map((advancement) => shownOf(advancement, positions)),
        removed,
        progress: shownProgress
    };
};

/**
 * Selects the tab a player's advancements screen is on: a root that has a display, or none.
 * @param keyed - The player.
 * @param tab - The root's id, or null.
 * @returns The tab now selected, or undefined when it is the one already selected.
 * @javaSource PlayerAdvancements.setSelectedTab
 */
export const selectAdvancementsTab = (keyed: KeyedPlayer, tab: string | null): { tab: string | null } | undefined => {
    const state = stateOf(keyed);
    const advancement = tab === null ? undefined : keyed.server.getContent().advancements.get(tab);
    const selected = advancement?.parent === undefined && advancement?.display !== undefined ? advancement.id : null;
    if (selected === state.tab) return undefined;
    state.tab = selected;
    return { tab: selected };
};

/** Lets go of what a leaving player's client was shown. */
export const forgetShownAdvancements = (player: PlayerKeySource): void => {
    states.delete(playerKeyFrom(player));
};
