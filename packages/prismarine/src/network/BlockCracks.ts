/**
 * The cracks on the blocks of one world, as a client that is told a stage rather than a rate sees
 * them. Bedrock starts a block's cracks with the progress one tick is worth and animates them
 * itself; a Java client is sent each tenth as it is reached, so the server counts the ticks.
 */
import type { ShownBlockCracks } from '../player/presenter/SessionPresenter';

/** The progress a full break takes, in the units a Bedrock start of cracks counts in. */
const FULL_BREAK = 65_535;

/** The last stage a client draws; the block breaks on the tick after. */
const LAST_STAGE = 9;

/** One block's cracks. */
interface Crack {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly progressPerTick: number;
    /** The ticks counted since the cracks started. */
    ticks: number;
    /** The stage clients were last shown, or undefined before the first. */
    shown: number | undefined;
}

/** A block's key. */
const keyOf = (x: number, y: number, z: number): string => `${x},${y},${z}`;

/**
 * The stage a block's cracks reach after some ticks, as a Java server counts it: the share of the
 * break the ticks mined make, the tick under way included, in tenths. The break time is the one
 * the rate was worked out from, since the rate, a whole number, falls a little short of it.
 * @javaSource ServerPlayerGameMode.incrementDestroyProgress
 * @param progressPerTick - The progress one tick is worth, out of 65535.
 * @param ticks - The ticks mined before this one.
 * @returns The stage, 0 to 9.
 */
export const crackStageOf = (progressPerTick: number, ticks: number): number => {
    if (progressPerTick <= 0) return 0;
    const breakTicks = Math.round(FULL_BREAK / progressPerTick);
    return Math.min(LAST_STAGE, Math.floor(((ticks + 1) * 10) / breakTicks));
};

/** Every block with cracks in one world, and the stages its clients were shown. */
export class BlockCracks {
    private readonly cracks = new Map<string, Crack>();
    /** The cracks that ended since the last {@link tick}, which clients are told to clear. */
    private readonly cleared = new Map<string, ShownBlockCracks>();

    /**
     * Cracks begin on a block, or begin again: a player started mining it.
     * @param at - The block.
     * @param progressPerTick - The progress one tick is worth, out of 65535.
     */
    public started(
        { x, y, z }: { readonly x: number; readonly y: number; readonly z: number },
        progressPerTick: number
    ): void {
        const key = keyOf(x, y, z);
        this.cleared.delete(key);
        this.cracks.set(key, { x, y, z, progressPerTick, ticks: 0, shown: undefined });
    }

    /**
     * A block's cracks end: its miner stopped, or the block changed.
     * @param at - The block.
     */
    public stopped({ x, y, z }: { readonly x: number; readonly y: number; readonly z: number }): void {
        const key = keyOf(x, y, z);
        const crack = this.cracks.get(key);
        if (crack === undefined) return;
        this.cracks.delete(key);
        if (crack.shown !== undefined) this.cleared.set(key, { x, y, z, stage: null });
    }

    /**
     * One tick: each block's stage, for the blocks whose stage changed or whose cracks ended since
     * the last tick.
     * @returns What clients are shown, cleared cracks first.
     */
    public tick(): ShownBlockCracks[] {
        const shown = [...this.cleared.values()];
        this.cleared.clear();
        for (const crack of this.cracks.values()) {
            const stage = crackStageOf(crack.progressPerTick, crack.ticks);
            crack.ticks++;
            if (stage === crack.shown) continue;
            crack.shown = stage;
            shown.push({ x: crack.x, y: crack.y, z: crack.z, stage });
        }
        return shown;
    }
}
