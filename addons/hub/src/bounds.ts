/**
 * Keeping players inside a level's bounds: one who leaves them is back at the level's spawn at
 * once, restored as a respawn restores them, with no death and no death screen.
 */
import type { Player } from '@minecraft/server';
import { GameMode } from '@minecraft/server';

import type { Bounds } from './levels.ts';
import { isInside } from './levels.ts';

/** How often, in ticks, the hub looks where the players are. */
export const BOUNDS_TICKS = 2;

/** What the guard needs of the hub. */
export interface BoundsHost {
    /** Moves a player to the level's spawn. @returns Whether the move landed. */
    readonly toSpawn: (player: Player) => Promise<boolean>;
    /** Says once that the bounds cannot be kept, and why. */
    readonly report: (problem: string) => void;
}

/** Whether a player is outside some bounds. Another dimension of the level has none. */
const isOutside = (player: Player, bounds: Bounds): boolean =>
    player.dimension.id === bounds.dimension && !isInside(bounds, player.location);

/** Gives a player what a respawn gives: full bars, no fire and no effects. */
const restore = (player: Player): void => {
    player.extinguishFire(false);
    for (const { typeId } of player.getEffects()) player.removeEffect(typeId);
    player.getComponent('minecraft:health')?.resetToMaxValue();
    for (const id of ['minecraft:player.hunger', 'minecraft:player.saturation', 'minecraft:player.exhaustion'] as const)
        player.getComponent(id)?.resetToDefaultValue();
};

/** Sends the players of one level back when they leave its bounds. */
export class BoundsGuard {
    private readonly host: BoundsHost;
    /** The players on their way to the spawn, by entity id. */
    private readonly returning = new Set<string>();
    /** The bounds that leave out the spawn, which are not kept: they would send everyone back forever. */
    private broken: Bounds | undefined;

    public constructor(host: BoundsHost) {
        this.host = host;
    }

    /** Looks at every player once. Creative and spectator players may go anywhere, to build. */
    public check(players: readonly Player[], bounds: Bounds | undefined): void {
        if (bounds === undefined || bounds === this.broken) return;
        for (const player of players) {
            if (this.returning.has(player.id) || !isOutside(player, bounds)) continue;
            const mode = player.getGameMode();
            if (mode === GameMode.Creative || mode === GameMode.Spectator) continue;
            // A player who died out there already has a respawn coming.
            if ((player.getComponent('minecraft:health')?.currentValue ?? 0) <= 0) continue;
            this.returning.add(player.id);
            void this.bringBack(player, bounds).finally(() => this.returning.delete(player.id));
        }
    }

    private async bringBack(player: Player, bounds: Bounds): Promise<void> {
        const landed = await this.host.toSpawn(player);
        if (!landed || !player.isValid) return;
        restore(player);
        if (!isOutside(player, bounds)) return;
        this.broken = bounds;
        this.host.report("the level's `bounds` leave out its spawn, so nobody is kept inside them");
    }
}
