/**
 * The cells the fluid rules read, straight out of a loaded world's section storages.
 *
 * A fluid tick asks some fifteen cells what they hold, and most fluids that tick stand in water
 * that already settled. Each answer depends on the block's state alone, so it is worked out once
 * per runtime id and looked up from then on.
 */
import { fluidCellOf, liquidStateOf } from '@jsprismarine/block-behaviors/rules/fluid';
import type { FluidCell, FluidCells, LiquidState } from '@jsprismarine/block-behaviors/rules/fluid';
import type { WorldActions } from '@jsprismarine/block-behaviors';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { liquidOf } from '../../world/physics/BlockRules';
import type { ServerContent } from '../ServerContent';
import type { LoadedSections, ServerWorldAdapter } from './adapter';
import { DEFAULT_FLUID_REPLACEMENT } from './fluidReplacement';
import type { FluidReplacement } from './fluidReplacement';

/**
 * What the fluid rules ask about each block state, by runtime id, for one content build and one
 * fluid replacement rule.
 *
 * Those two are all an answer depends on besides the state, so nothing here is dropped on a block
 * write. A runtime id is a hash of its block's name and states, so it never comes to mean another
 * block.
 */
class FluidStates {
    public readonly blocks = new Map<number, FluidCell>();
    private readonly liquids = new Map<number, LiquidState | undefined>();

    public constructor(
        public readonly content: ServerContent,
        public readonly replacement: FluidReplacement
    ) {}

    /** The fluid of a runtime id in the liquid layer, or undefined for a block that is no liquid. */
    public liquidOf(runtimeId: number): LiquidState | undefined {
        if (!this.liquids.has(runtimeId)) {
            const state = BlockRuntimeIds.getState(runtimeId);
            const isLiquid = state !== null && liquidOf(state.name) !== null;
            this.liquids.set(
                runtimeId,
                isLiquid ? liquidStateOf({ identifier: state.name, states: state.properties }) : undefined
            );
        }
        return this.liquids.get(runtimeId);
    }
}

/** One loaded world's cells. Each is read from its storage again, so a write shows at once. */
class LoadedFluidCells implements FluidCells {
    public constructor(
        private readonly sections: LoadedSections,
        private readonly states: FluidStates,
        private readonly actions: WorldActions
    ) {}

    public at(x: number, y: number, z: number): FluidCell | undefined {
        const storage = this.sections.loadedBlockStorageAt(x, y, z);
        if (storage === undefined) return undefined;
        const runtimeId = storage === null ? BlockRuntimeIds.getByName('minecraft:air') : storage.getRuntimeId(x, y, z);
        const known = this.states.blocks.get(runtimeId);
        if (known !== undefined) return known;

        // Described where it stands, because the host reads the shape of some blocks there.
        const block = this.actions.getBlock({ x, y, z });
        if (block === undefined) return undefined;
        const cell = fluidCellOf(this.actions, block);
        this.states.blocks.set(runtimeId, cell);
        return cell;
    }

    public liquidAt(x: number, y: number, z: number): LiquidState | undefined {
        // Few sections have a second layer, and a missing one reads as air.
        const storage = this.sections.loadedBlockStorageAt(x, y, z, 1);
        if (storage === undefined || storage === null) return undefined;
        return this.states.liquidOf(storage.getRuntimeId(x, y, z));
    }
}

/**
 * Builds `WorldActions.fluidCells` for one world.
 *
 * @param adapter - The world. One without {@link import('./adapter').ContentBlockAccess.sections}
 *   answers undefined, and the rules read it block by block.
 * @param content - The built content, read at call time: a reload hands out another.
 * @param actions - The world's own actions, which say what a block does to a fluid.
 */
export const fluidCellReader = (
    adapter: ServerWorldAdapter,
    content: () => ServerContent,
    actions: () => WorldActions
): (() => FluidCells | undefined) => {
    let states: FluidStates | undefined;
    return () => {
        const sections = adapter.blocks.sections?.();
        if (sections === undefined) return undefined;
        const built = content();
        const replacement = adapter.level.fluidReplacement?.() ?? DEFAULT_FLUID_REPLACEMENT;
        if (states?.content !== built || states.replacement !== replacement)
            states = new FluidStates(built, replacement);
        return new LoadedFluidCells(sections, states, actions());
    };
};
