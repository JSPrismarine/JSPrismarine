/**
 * The scenarios that run a storm's lightning, Java's `ServerLevel.tickThunder`, against the
 * server's own storm.
 */
import type { ContentPosition } from '@jsprismarine/prismarine/content/world/adapter';
import { LIGHTNING_ROD_REACH, THUNDER_ODDS, tickThunder } from '@jsprismarine/prismarine/world/thunder';
import type { ThunderWorld } from '@jsprismarine/prismarine/world/thunder';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { javaOperations, pinnedJavaClass } from './javaClassFile.ts';
import { gameplayId } from './javaGameplay.ts';

interface LightningSubject {
    readonly id: string;
}

const MECHANIC: LightningSubject = { id: gameplayId('mechanic', 'lightning') };

/** The numbers a `ServerLevel` method pushes, read from the pinned jar. */
const serverLevelNumbers = (name: string): readonly number[] => {
    const method = pinnedJavaClass('net/minecraft/server/level/ServerLevel').find(
        (candidate) => candidate.name === name
    );
    if (method === undefined) throw new Error(`the pinned ServerLevel declares no ${name}`);
    return javaOperations(method).flatMap((operation) => (operation.kind === 'number' ? [operation.value] : []));
};

/** A storm over flat ground at y 64, with scripted draws, and what it struck. */
const storm = (draws: readonly number[], overrides: Partial<ThunderWorld> = {}) => {
    const struck: { at: ContentPosition; visualOnly: boolean }[] = [];
    const traps: ContentPosition[] = [];
    const queue = [...draws];
    const world: ThunderWorld = {
        random: {
            nextInt: (bound) => Math.min(bound - 1, Math.floor((queue.shift() ?? 0.5) * bound)),
            nextFloat: () => queue.shift() ?? 0.5
        },
        thundering: () => true,
        minY: () => -64,
        maxY: () => 320,
        motionBlockingY: () => 64,
        lightningRodNear: () => undefined,
        livingUnderSky: () => [],
        isRainingAt: () => true,
        regionalDifficulty: () => 2,
        spawnsMobs: () => true,
        isLightningRod: () => false,
        spawnSkeletonTrap: (at) => traps.push(at),
        spawnLightning: (at, visualOnly) => struck.push({ at, visualOnly }),
        ...overrides
    };
    return { world, struck, traps };
};

/** The scenarios a storm's lightning runs. */
export const thunderScenarios: readonly BehaviorScenario<LightningSubject>[] = [
    {
        name: 'thunder-strikes',
        java: 'While it rains and thunders, each ticked chunk strikes one tick in 100000 where the rain falls, on the motion-blocking top of a random column or a living entity under the sky within three blocks of it, and makes the strike a skeleton horse trap one roll in a hundred per point of regional difficulty unless it hits a lightning rod.',
        reference: 'Java ServerLevel.tickThunder and findLightningTargetAround, read from the pinned jar',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const thunder = serverLevelNumbers('tickThunder');
            if (!thunder.includes(THUNDER_ODDS)) return `Java's tickThunder no longer rolls ${THUNDER_ODDS}`;
            if (!thunder.includes(0.01)) return "Java's tickThunder no longer weighs the trap by 0.01 a point";
            if (!serverLevelNumbers('findLightningTargetAround').includes(3))
                return "Java's findLightningTargetAround no longer looks 3 blocks round the column";

            const strike = storm([0, 0, 0, 0.99]);
            if (!tickThunder(strike.world, 0, 0)) return 'a winning roll struck nothing';
            if (strike.struck[0]?.at.y !== 64) return 'the bolt missed the top of the column';
            const miss = storm([1 / THUNDER_ODDS]);
            if (tickThunder(miss.world, 0, 0)) return 'a losing roll struck';
            const dry = storm([0, 0, 0], { isRainingAt: () => false });
            if (tickThunder(dry.world, 0, 0)) return 'it struck where the rain does not fall';

            if (!serverLevelNumbers('findLightningRod').includes(LIGHTNING_ROD_REACH))
                return `Java's findLightningRod no longer reaches ${LIGHTNING_ROD_REACH} blocks`;
            const nearRod = { x: 30, y: 70, z: 30 };
            const drawnToRod = storm([0, 0, 0, 0.99], {
                lightningRodNear: () => nearRod,
                livingUnderSky: () => [{ x: 0, y: 64, z: 0 }]
            });
            tickThunder(drawnToRod.world, 0, 0);
            if (drawnToRod.struck[0]?.at.y !== nearRod.y + 1) return 'a lightning rod in reach did not draw the bolt';

            const cow = { x: 3, y: 90, z: -3 };
            const drawn = storm([0, 0, 0, 0, 0.99], { livingUnderSky: () => [cow] });
            tickThunder(drawn.world, 0, 0);
            if (drawn.struck[0]?.at !== cow) return 'a living entity under the sky did not draw the bolt';

            // Under the two points of difficulty's 2 in a hundred, and over them.
            const trap = storm([0, 0, 0, 0.019]);
            tickThunder(trap.world, 0, 0);
            if (trap.traps.length !== 1 || trap.struck[0]?.visualOnly !== true) return 'a trap roll made no trap';
            const plain = storm([0, 0, 0, 0.021]);
            tickThunder(plain.world, 0, 0);
            if (plain.traps.length !== 0) return 'a missed trap roll made a trap';
            const rod = storm([0, 0, 0, 0.001], { isLightningRod: () => true });
            tickThunder(rod.world, 0, 0);
            return rod.traps.length === 0 ? undefined : 'it set a trap over a lightning rod';
        }
    }
];
