import { getGametypeId } from '@jsprismarine/minecraft';
import type { NetherNetStatus } from '@jsprismarine/nethernet';

import { stripServerListCodes } from '../../utils/minecraftFormatting';
import type { ServerStatusSnapshot } from '../ServerStatus';

/**
 * NetherNet's status, from the status every transport advertises. The `level` field carries the
 * status's second name, which RakNet's pong carries in the same position. Both lose
 * their formatting codes, which a Bedrock client's server list shows as text; see
 * {@link stripServerListCodes}.
 * @param status - What a server list shows now: MOTD, names, version and player counts.
 */
export const netherNetStatusOf = (status: ServerStatusSnapshot): NetherNetStatus => ({
    motd: stripServerListCodes(status.motd),
    levelName: stripServerListCodes(status.levelName),
    protocol: status.protocol,
    version: status.version,
    playerCount: status.onlinePlayers,
    maxPlayers: status.maxPlayers,
    gameType: getGametypeId(status.gamemode)
});
