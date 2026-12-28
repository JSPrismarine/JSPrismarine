import type EditorNetworkPacket from '@jsprismarine/protocol/bedrock/packet/EditorNetworkPacket';

import type { InputContext } from '../../../player/context/HandlerContext';
import type { InputLaneHandler } from '../../../player/context/SessionHandler';

/**
 * Bedrock Editor network payloads (opaque named variant).
 * Decodes to the editorNetwork intent so logic stays protocol-agnostic.
 */
export default class EditorNetworkHandler implements InputLaneHandler<EditorNetworkPacket> {
    public static PacketName = 'EditorNetworkPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'input';

    /**
     * Handles one decoded `EditorNetworkPacket` intent.
     *
     * Decodes the opaque editor payload into an `editorNetwork` intent and hands it to the input
     * step's intent handlers. Logic stays protocol-agnostic in {@link EditorNetworkIntentHandler}.
     */
    public handle(packet: EditorNetworkPacket, context: InputContext): undefined {
        const data = packet.getPacketData();
        const result = context.services.intents.handle(
            {
                kind: 'editorNetwork',
                routeToManager: !!data?.routeToManager,
                variant: String(data?.rawVariantName ?? ''),
                data: String(data?.rawVariantData ?? '')
            },
            context
        );
        if (result instanceof Promise) context.step.output(result);
        return undefined;
    }
}
