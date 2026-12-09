import type PurchaseReceiptPacket from '@jsprismarine/protocol/bedrock/packet/PurchaseReceiptPacket';
import type { SessionContext } from '../../../player/context/HandlerContext';
import type { ConnectionLaneHandler } from '../../../player/context/SessionHandler';
import { PrismarineNetworkErrors } from '@jsprismarine/errors/prismarine/network';

/**
 * The receipts a client sends for the store offers it owns.
 *
 * The count is recorded at debug level and the receipts are dropped, as Bedrock Dedicated
 * Server drops them: it sends nothing in answer and keeps the player connected. Verifying a
 * receipt needs a call to Mojang's marketplace, which only partnered servers can make.
 * @bdsSee purchase-receipts
 */
export default class PurchaseReceiptHandler implements ConnectionLaneHandler<PurchaseReceiptPacket> {
    public static PacketName = 'PurchaseReceiptPacket';
    public readonly phases = ['play'] as const;
    public readonly lane = 'connection';

    /** Logs how many receipts arrived. */
    public handle(packet: PurchaseReceiptPacket, { session, log }: SessionContext): void {
        const data = packet.getPacketData();
        if (data === null) throw new PrismarineNetworkErrors.PurchaseReceiptNotDecoded();

        log.debug(
            `${session.identity.name} sent ${data.purchaseReceipts.length} purchase receipts, which the server does not verify`
        );
    }
}
