import { packetIds as packetIds2225 } from './v2225';

/**
 * The wire facts of protocol 2259 (Minecraft 1.26.70), as a delta over protocol 2225.
 *
 * Read off Mojang's bedrock-protocol-docs v1.26.70 `metadata.zip`
 * (`MinecraftPacketIds.json`, sha256 ac0d80c26a5f610381503c50de500deb66ff00b8135b1c4ddf006d58883a6321)
 * and checked against gophertunnel's `packet/id.go` at its 1.26.70 commit. 2259 removes the two
 * volume-entity packets and adds seven, renumbering nothing. See
 * docs/research/protocol-2259-delta.md for the full delta and its sources.
 */

/** The protocol version, as `RequestNetworkSettings` carries it. */
export const protocolVersion = 2259;

/** The Minecraft versions that speak protocol 2259, in ascending order. */
export const minecraftVersions: readonly string[] = ['1.26.70'];

/**
 * The packets 1.26.70 added, keyed by the names their classes export from the packet barrel.
 * The codec uses these names to pair each new id with its Protocol packet implementation.
 */
export const addedPacketIds = {
    ChatPacket: 0x169,
    ServerboundRequestOnlineMusicPlaybackPacket: 0x16a,
    ClientboundOnlineMusicPlaybackResponsePacket: 0x16b,
    PlayerToggleArmorVisibilityRequestPacket: 0x16c,
    ClientboundMusicPlaybackFailurePacket: 0x16d,
    VirtualContainerOpenPacket: 0x16e,
    VirtualContainerClosePacket: 0x16f
} as const;

/** The packets 1.26.70 removed. Their ids, 0xa6 and 0xa7, are unassigned at 2259. */
export const removedPacketNames = ['AddVolumeEntityPacket', 'RemoveVolumeEntityPacket'] as const;

const removed: ReadonlySet<string> = new Set(removedPacketNames);

/** Packet class name to wire id at protocol 2259: 2225's table less the removed packets, plus the added ones. */
export const packetIds: Readonly<Record<string, number>> = {
    ...Object.fromEntries(Object.entries(packetIds2225).filter(([name]) => !removed.has(name))),
    ...addedPacketIds
};
