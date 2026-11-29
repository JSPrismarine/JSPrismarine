import { NativeLibraryError } from '@jsprismarine/errors/native-library';
import { defineErrors } from './defineErrors';

/** The errors `@jsprismarine/native-network` throws. */
export const NativeNetworkErrors = defineErrors('native-network', {
    /**
     * The native library could not share the UDP port with RakNet. The error number is the
     * library's.
     */
    RaknetRingsNotAttached: "Attaching RakNet's IPv{family} rings failed (error {result})",
    /** A WebRTC call in the native library failed. The error number is libdatachannel's. */
    LibdatachannelCallFailed: '{what} failed (libdatachannel error {result})',
    /**
     * The operating system refused to load the native networking library, usually because it was
     * built for another platform or misses a system library. The message ends with the loader's
     * reason.
     */
    LibraryDoesNotLoad: {
        message: 'The native networking library at {path} does not load on {platform}-{arch}: {value}',
        base: NativeLibraryError
    },
    /**
     * The native library was built for a different version of this package. Reinstall the package
     * so the two match, or rebuild the library.
     */
    LibraryInterfaceMismatch: {
        message: 'The native networking library at {path} speaks interface {version}; this package needs {abiVersion}',
        base: NativeLibraryError
    },
    /** The native library could not start its event queue. The number is its error code. */
    EventQueueNotOpened: {
        message: 'The native networking library could not open its event queue ({opened})',
        base: NativeLibraryError
    },
    /**
     * The native library could not bind the UDP port it shares between RakNet and NetherNet,
     * usually because another process holds the port.
     */
    SharedUdpPortNotBound: 'UDP port {port} cannot be bound for RakNet and NetherNet together (error {handle})',
    /**
     * The native library's AES-CFB8 cipher, which encrypts a Java Edition connection, refused a
     * key or a call. The number is the library's error code. A key that is not sixteen bytes, or
     * a cipher used after it was closed, is a bug in the caller.
     */
    Cfb8Failed: 'The native CFB8 cipher could not {what} (error {result})',
    /** The native library reported an error on a peer connection. The message is the library's own. */
    PeerConnectionFailed: '{message}'
});
