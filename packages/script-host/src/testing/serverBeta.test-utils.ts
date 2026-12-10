import { SCRIPT_MODULE_HISTORIES } from '../generated/scriptModules';
import { currentBeta } from '../shape/resolve';

const history = SCRIPT_MODULE_HISTORIES['@minecraft/server'];
const beta = history === undefined ? undefined : currentBeta(history);
if (beta === undefined) throw new Error('the generated @minecraft/server history has no beta version');

/**
 * The `@minecraft/server` beta the pinned BDS ships, such as `2.13.0-beta`, which a test pack
 * declares to reach the beta members. It moves with the generated shape, so a recapture of a newer
 * `bedrock-samples` needs no edit to the tests.
 */
export const SERVER_BETA: string = beta;
