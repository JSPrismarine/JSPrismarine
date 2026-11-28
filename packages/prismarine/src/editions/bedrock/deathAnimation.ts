import ActorEventPacket, { ActorEvent } from '@jsprismarine/protocol/bedrock/packet/ActorEventPacket';

/**
 * `ActorEvent(DEATH_ANIMATION)` for one entity, which a Bedrock client plays its death animation
 * from.
 * @param runtimeId - The entity that died.
 * @returns The packet, the same for every viewer.
 */
export const deathAnimationPacket = (runtimeId: bigint): ActorEventPacket => {
    const packet = new ActorEventPacket();
    packet.runtimeEntityId = runtimeId;
    packet.event = ActorEvent.DEATH_ANIMATION;
    packet.data = 0;
    return packet;
};
