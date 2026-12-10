import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import { ClientCameraAimAssistAction } from '@jsprismarine/protocol/bedrock/packet/ClientCameraAimAssistPacket';
import type ClientCameraAimAssistPacket from '@jsprismarine/protocol/bedrock/packet/ClientCameraAimAssistPacket';
import type { SessionContext } from '../../../player/context/HandlerContext';
import type { ConnectionLaneHandler } from '../../../player/context/SessionHandler';
import { reportAimAssist } from '../aimAssist';

/**
 * Applies the client's report of whether its camera allows aim assist.
 *
 * The report's `Allow aim assist` flag decides whether `/aimassist set` reaches the player from
 * then on. A report with the `CLEAR` action is answered with the player's aim assist settings when
 * the client allows aim assist and the player has some, and with a clear otherwise. A report with
 * the other action is not answered. The camera preset the report names changes neither.
 * @bdsSee aim-assist
 */
export default class ClientCameraAimAssistHandler implements ConnectionLaneHandler<ClientCameraAimAssistPacket> {
    public static PacketName = 'ClientCameraAimAssistPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'connection';

    /** Records the flag and sends the answer a `CLEAR` report gets. */
    public handle(packet: ClientCameraAimAssistPacket, { session }: SessionContext): void {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.ClientCameraAimAssistNotDecoded();

        const answer = reportAimAssist(session, {
            clear: data.action === ClientCameraAimAssistAction.CLEAR,
            allowed: data.allowAimAssist
        });
        if (answer !== undefined) session.released(session.send(answer));
    }
}
