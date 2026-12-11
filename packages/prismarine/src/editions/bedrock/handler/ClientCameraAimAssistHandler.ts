import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';
import { ClientCameraAimAssistAction } from '@jsprismarine/protocol/bedrock/packet/ClientCameraAimAssistPacket';
import type ClientCameraAimAssistPacket from '@jsprismarine/protocol/bedrock/packet/ClientCameraAimAssistPacket';
import type { InputContext } from '../../../player/context/HandlerContext';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';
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
export default class ClientCameraAimAssistHandler implements InputLaneHandler<ClientCameraAimAssistPacket> {
    public static PacketName = 'ClientCameraAimAssistPacket';
    public readonly phases = ['play'] as const;
    // Writes whether the player's camera allows aim assist, which `/aimassist` reads in the tick.
    public readonly lane = 'input';

    /** Records the flag and sends the answer a `CLEAR` report gets. */
    public handle(packet: ClientCameraAimAssistPacket, { session, step }: InputContext): undefined {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.ClientCameraAimAssistNotDecoded();

        const answer = reportAimAssist(session, {
            clear: data.action === ClientCameraAimAssistAction.CLEAR,
            allowed: data.allowAimAssist
        });
        if (answer !== undefined) step.output(session.send(answer));
    }
}
