/**
 * Whether a player is in combat, as Java's `CombatTracker` decides it for the narrator and the
 * death screen: a blow a living entity is answerable for starts combat, and combat ends 300 ticks
 * after the last blow, or 100 after a blow that started none, or when the player dies.
 * @javaSource CombatTracker.recordDamage
 * @javaSource CombatTracker.recheckStatus
 * @javaSource CombatTracker.getCombatDuration
 */
import type { ShownCombat } from './presenter/SessionPresenter';

/** How long after its last blow combat lasts, in ticks. */
const COMBAT_TICKS = 300;

/** How long after its last blow a run of blows that started no combat is remembered, in ticks. */
const DAMAGE_TICKS = 100;

/** One player's combat, by the server's tick. */
export class CombatTracker {
    private takingDamage = false;
    private inCombat = false;
    private lastDamageTime = 0;
    private combatStartTime = 0;
    private combatEndTime = 0;

    /**
     * Records a blow, which starts combat when a living entity is answerable for it.
     * @param tick - The server tick.
     * @param byLiving - Whether a living entity is answerable for the blow.
     * @param alive - Whether the player is alive.
     * @returns The changes the player's client is told, in order: an end the wait brought, then an entry.
     */
    public recordDamage(tick: number, byLiving: boolean, alive: boolean): ShownCombat[] {
        const changes = this.recheckStatus(tick, alive);
        this.lastDamageTime = tick;
        this.takingDamage = true;
        if (!this.inCombat && alive && byLiving) {
            this.inCombat = true;
            this.combatStartTime = tick;
            this.combatEndTime = tick;
            changes.push({ kind: 'enter' });
        }
        return changes;
    }

    /**
     * Ends combat, or forgets the blows, once long enough has passed since the last one or the
     * player died.
     * @param tick - The server tick.
     * @param alive - Whether the player is alive.
     * @returns The end of combat, when it ended.
     */
    public recheckStatus(tick: number, alive: boolean): ShownCombat[] {
        const reset = this.inCombat ? COMBAT_TICKS : DAMAGE_TICKS;
        if (!this.takingDamage || (alive && tick - this.lastDamageTime <= reset)) return [];
        const wasInCombat = this.inCombat;
        this.takingDamage = false;
        this.inCombat = false;
        this.combatEndTime = tick;
        return wasInCombat ? [{ kind: 'end', durationTicks: this.combatEndTime - this.combatStartTime }] : [];
    }
}
