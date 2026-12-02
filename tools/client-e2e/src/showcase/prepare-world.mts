/**
 * Generates the showcase's world without changing it: finds the village and visits every spot a
 * clip plays at, so their terrain is generated and saved. The clips then build their fixtures on
 * a copy, and a rerun from the saved world builds on the same untouched ground.
 */
import type { Scenario } from '../scenario.mts';
import { findVillage, SPOTS, standOnGround } from './world.mts';

export const prepareWorld: Scenario = {
    name: 'showcase-prepare-world',
    description: 'generates the terrain every showcase clip plays on',
    serverOptions: { worldgenSpawn: true },
    run: async (context) => {
        const village = await findVillage(context.server);
        for (const [name, spot] of Object.entries(SPOTS)) {
            await standOnGround(context, village.x + spot.dx, village.z + spot.dz, { settle: false });
            context.log(`generated the terrain at ${name}`);
        }
    }
};
