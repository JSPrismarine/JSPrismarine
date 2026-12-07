import type BinaryStream from '@jsprismarine/binaryutils';
import type NetworkBinaryStream from './NetworkBinaryStream';

/** Any class whose instances are a `T`. */
export interface Constructor<T> {
    new (...args: any[]): T;
}

/**
 * Base class for protocol structures that read and write their fields on a stream.
 *
 * `S` is the stream the structure needs. Most use `NetworkBinaryStream`'s varint and string
 * methods; a structure that only uses the fixed-width readers and writers declares
 * `NetworkStructure<BinaryStream>`, so the wire codecs can hand it a layout's plain stream and its
 * overrides match the base signature exactly.
 */
export default abstract class NetworkStructure<S extends BinaryStream = NetworkBinaryStream> {
    /**
     * Serializes the network structure to a binary stream.
     * @param stream - The binary stream to serialize to.
     */
    public abstract serialize(stream: S): void;

    /**
     * Deserializes the network structure from a binary stream.
     * @param stream - The binary stream to deserialize from.
     */
    public abstract deserialize(stream: S): void;

    /**
     * Deserializes the network structure from a binary stream.
     * The constructor runs with no arguments before the stream is read, so
     * the class must tolerate that.
     * @param stream - The binary stream to deserialize from, of the type the class's own
     * `deserialize` reads.
     * @returns An instance of the class T.
     */
    public static deserialize<T extends NetworkStructure<BinaryStream>>(
        this: Constructor<T>,
        stream: Parameters<T['deserialize']>[0]
    ): T {
        const instance = new this();
        instance.deserialize(stream);
        return instance;
    }
}
