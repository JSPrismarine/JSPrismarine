/**
 * The handshake phase's one packet, which a client sends first on every connection.
 *
 * Its id is the same in every release, and so is its layout but for a length bound, so a server
 * reads it before it knows which release the client speaks.
 */
import { versioned } from '../../wire/define';
import { SINCE_26_4, UNTIL_26_4 } from '../wire/javaGates';
import { javaString, unsignedShort, varInt } from '../wire/javaTypes';
import { defineJavaPacket } from './JavaPacket';

/** What a client wants after the handshake: the next phase. */
export enum ClientIntent {
    /** A server list ping. */
    Status = 1,
    /** A join. */
    Login = 2,
    /** A join that another server sent the client to. */
    Transfer = 3
}

/**
 * `Intention` (serverbound): the client's protocol, the address it dialed and what it wants. 26.4
 * lets the address be 1024 characters rather than 255; the server reads a handshake before it
 * knows the client's release, so it reads every address with the newest release's bound.
 * @javaSource ClientIntentionPacket.STREAM_CODEC
 */
export const Intention = defineJavaPacket('Intention', 'handshake/serverbound/intention', {
    protocolVersion: varInt,
    serverAddress: versioned([UNTIL_26_4, javaString(255)], [SINCE_26_4, javaString(1024)]),
    serverPort: unsignedShort,
    intent: varInt
});
