/**
 * How often a session is updated, in milliseconds. RakNet's own `Startup` contract
 * documents this argument as a millisecond sleep and recommends 10.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L360
 */
export const RAKNET_TICK_INTERVAL_MS = 10;

export const MAX_CHANNELS = 32;

/**
 * Upper bound on the sent-datagram history kept per session for ACK/NACK resolution.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakNetDefines.h#L105
 */
export const MAX_DATAGRAM_HISTORY = 512;

/** Sequence numbers, reliable indices and ordering indices are 24 bit on the wire. */
export const MAX_TRIAD_VALUE = 0xffffff;

/** One past the largest triad, i.e. the modulus every 24 bit counter wraps at. */
export const TRIAD_RANGE = MAX_TRIAD_VALUE + 1;

/**
 * How far back we chase holes in the incoming datagram sequence. A peer can name an
 * arbitrarily distant sequence number, and the gap between it and the last one we saw
 * must never be walked one by one without a bound.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/CCRakNetSlidingWindow.cpp#L146
 */
export const MAX_NACK_WINDOW = 512;

/**
 * A gap larger than this in the incoming datagram sequence is not loss, it is garbage.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/CCRakNetSlidingWindow.cpp#L149
 */
export const MAX_SKIPPED_DATAGRAMS = 50_000;

/**
 * How many reliable messages may be outstanding ahead of the oldest one we are still
 * waiting for. Bounds the memory the duplicate-detection window can be made to hold.
 * RakNet gives up past 1,000,000; we are far stricter because we keep the window in a Set.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/ReliabilityLayer.cpp#L1003
 */
export const MAX_RECEIVE_WINDOW = 4096;

/** How many frames may sit buffered per ordering channel waiting for a hole to be filled. */
export const MAX_ORDERING_QUEUE_SIZE = 2048;

/** How many split messages a peer may have in flight before we stop accepting new ones. */
export const MAX_CONCURRENT_SPLITS = 64;

/** Upper bound on the fragment count a single split message may declare. */
export const MAX_SPLIT_PACKET_COUNT = 2048;

/** An incomplete reassembly older than this is abandoned. */
export const SPLIT_PACKET_TIMEOUT_MS = 10_000;

/**
 * The most bytes a session holds for the peer while they wait to be delivered: frames buffered
 * behind an ordering hole and the fragments of split messages under reassembly, together. A
 * peer that makes the session hold more is disconnected. Buffered bytes are copies, so the
 * budget is the memory spent and not a view into a larger datagram.
 */
export const MAX_INBOUND_BUFFER_BYTES = 8 * 1024 * 1024;

/**
 * The largest message a peer may send as one split message. A peer whose split message grows
 * past this is disconnected. Prismarine's largest message, a resource pack chunk, is 256 KiB.
 */
export const MAX_SPLIT_MESSAGE_BYTES = 2 * 1024 * 1024;

/**
 * The default for the most bytes of datagrams a session queues while its congestion window
 * is closed. A peer that falls this far behind is not reading, and the session is dropped.
 * A join's chunks are a few megabytes; NetherNet's send backlog has the same default.
 */
export const DEFAULT_MAX_SEND_BACKLOG_BYTES = 64 * 1024 * 1024;

/**
 * How long a server session may stay in the connected handshake, counted from the
 * `OpenConnectionRequest2` that created it. The same as {@link CONNECTION_ATTEMPT_TIMEOUT_MS},
 * the whole budget a client gives a connection attempt, so a handshake that outlasts it has
 * no client waiting on it.
 */
export const HANDSHAKE_TIMEOUT_MS = 10_000;

/**
 * The default for how many sessions may be in the connected handshake at once. These count
 * apart from the connection limit, so peers that open handshakes and never finish them cannot
 * fill the server's player slots. A request over the cap gets no reply, and the client's
 * retransmission of it is admitted once a handshake finishes.
 */
export const DEFAULT_MAX_PENDING_CONNECTIONS = 64;

/**
 * The default for how many of the pending handshakes one IP address may hold. Half the
 * overall default, so one address cannot take every slot, and room for the players of one
 * NAT or a bot fleet on one host joining at once.
 */
export const DEFAULT_MAX_PENDING_CONNECTIONS_PER_ADDRESS = 32;

/**
 * Retransmission timeout bounds, in milliseconds.
 * `RTO = 2 * estimatedRTT + 4 * deviationRTT + variance`, capped at the maximum, and equal
 * to the maximum until the first RTT sample lands.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/CCRakNetSlidingWindow.cpp#L288
 */
export const RTO_MAX_MS = 2000;
export const RTO_ADDITIONAL_VARIANCE_MS = 30;

/** How long a session may go without any incoming traffic before it is dropped. */
export const SESSION_TIMEOUT_MS = 10_000;

/**
 * How long a session hangs on after saying goodbye, waiting for the peer to acknowledge it.
 *
 * Only a backstop: the ordinary case ends one round trip after the notification goes out,
 * and the peer's own goodbye ends on the next tick. This bounds the case where the peer has
 * already stopped listening, and is comfortably under {@link SESSION_TIMEOUT_MS} so a
 * session on its way out can never outlive a live one.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L5875
 */
export const DISCONNECT_LINGER_TIMEOUT_MS = 3_000;

/**
 * How often an outgoing connection repeats an offline request that went unanswered, and
 * how long it keeps trying before giving up. Both halves of the offline exchange are
 * unreliable by construction - there is no session yet to retransmit them.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L488 (timeBetweenSendConnectionAttemptsMS)
 */
export const CONNECTION_ATTEMPT_INTERVAL_MS = 500;
export const CONNECTION_ATTEMPT_TIMEOUT_MS = 10_000;

/**
 * How often a connected client pings.
 *
 * Comfortably under half {@link SESSION_TIMEOUT_MS}, so a couple of lost pings still leave
 * the peer something to see before it times us out. A Minecraft session is rarely idle in
 * both directions, but a client that is merely standing still is - and it is exactly the
 * bot harness, which stands still by the hundred, that would find out.
 */
export const CONNECTED_PING_INTERVAL_MS = 2_500;

/**
 * The largest datagram that cannot possibly mean anything, and so is dropped unread.
 *
 * The shortest acknowledgment is seven bytes (id, record count, flag, triad) and the
 * shortest data datagram eight, so two bytes is comfortably below anything legitimate.
 * RakNet draws the line in the same place, before its reliability layer rather than inside
 * the decoder.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakPeer.cpp#L4582
 */
export const MIN_DATAGRAM_BYTE_LENGTH = 2;

/**
 * The RakNet protocol version Bedrock speaks, carried in `OpenConnectionRequest1` and
 * answered with `IncompatibleProtocolVersion` when it differs. This is RakNet's own
 * version byte (Mojang's fork is at 11; the public archive is at 6), not Minecraft's
 * network protocol, which the game layer negotiates after the connection is up. It is a
 * property of the client build, so there is no setter: a server speaking any other value
 * could talk to no Bedrock client.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakNetVersion.h
 */
export const RAKNET_PROTOCOL_VERSION = 11;
/** @deprecated Use {@link RAKNET_PROTOCOL_VERSION}; this is the RakNet version, not Minecraft's. */
export const MINECRAFT_PROTOCOL_VERSION = RAKNET_PROTOCOL_VERSION;
/** The IPv4 and UDP headers a datagram pays for on the wire, which the MTU includes. */
export const UDP_HEADER_SIZE = 28;
/**
 * How many internal addresses follow the peer's own in `ConnectionRequestAccepted` and
 * `NewIncomingConnection`. RakNet fixes it at compile time and both ends must agree on it:
 * the public archive builds with 10, Mojang's fork with 20.
 * @see https://github.com/facebookarchive/RakNet/blob/master/Source/RakNetDefines.h#L76 (MAXIMUM_NUMBER_OF_INTERNAL_IDS)
 */
export const MAXIMUM_NUMBER_OF_INTERNAL_IDS = 20;
/** RakNet's OFFLINE_MESSAGE_DATA_ID, the 16 byte magic every offline packet carries. */
export const OFFLINE_MESSAGE_DATA_ID: Buffer = Buffer.from([
    0x00, 0xff, 0xff, 0x00, 0xfe, 0xfe, 0xfe, 0xfe, 0xfd, 0xfd, 0xfd, 0xfd, 0x12, 0x34, 0x56, 0x78
]);

// https://github.com/facebookarchive/RakNet/blob/1a169895a900c9fc4841c556e16514182b75faf8/Source/MTUSize.h
export const MAX_MTU_SIZE = 1492;
export const MIN_MTU_SIZE = 400;
