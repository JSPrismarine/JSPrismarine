import { NativeNetwork, openLibrary } from './NativeNetwork';
import type { NativeSymbols } from './ffi';
import { locateLibrary } from './library';
import { NativeNetworkErrors } from '@jsprismarine/errors/native-network';

/** AES-128 takes a sixteen-byte key, and CFB8's register is one sixteen-byte block. */
const KEY_BYTES = 16;

/** The cipher's three calls, which a library built before them lacks. */
type Cfb8Symbols = Required<Pick<NativeSymbols, 'jsp_cfb8_create' | 'jsp_cfb8_update' | 'jsp_cfb8_delete'>>;

/** The library's cipher calls once looked up: bound, or null when there is no library that has them. */
let bound: Cfb8Symbols | null | undefined;

/**
 * The cipher calls of the library this thread already loaded, else of the installed build,
 * bound once without opening an event queue, since a cipher needs none.
 * @returns The calls, or undefined when no library loads or the one that does predates them.
 */
const cfb8Symbols = (): Cfb8Symbols | undefined => {
    if (bound === undefined) {
        let symbols: NativeSymbols | undefined = NativeNetwork.loaded()?.symbols;
        if (symbols === undefined) {
            try {
                symbols = openLibrary(locateLibrary()).symbols;
            } catch {
                // No build for this machine, or one that does not load: the caller falls back.
            }
        }
        const { jsp_cfb8_create: create, jsp_cfb8_update: update, jsp_cfb8_delete: remove } = symbols ?? {};
        bound =
            create !== undefined && update !== undefined && remove !== undefined
                ? { jsp_cfb8_create: create, jsp_cfb8_update: update, jsp_cfb8_delete: remove }
                : null;
    }
    return bound ?? undefined;
};

/**
 * One direction of an AES-128-CFB8 stream, Java Edition's connection cipher, run in the native
 * library's TLS library. It exists for Bun, whose `node:crypto` has no `aes-128-cfb8`; Node.js
 * has its own.
 *
 * The native cipher holds its key and register until {@link Cfb8.close}, so the owner closes it
 * when the connection ends.
 */
export class Cfb8 {
    private handle: number;

    private constructor(
        private readonly symbols: Cfb8Symbols,
        handle: number
    ) {
        this.handle = handle;
    }

    /**
     * Whether the native cipher is available: a build of the library for this machine loads and
     * has it.
     * @returns True when {@link Cfb8.create} returns a cipher.
     */
    public static available(): boolean {
        return cfb8Symbols() !== undefined;
    }

    /**
     * Starts one direction of a stream.
     * @param direction - Which way the stream goes.
     * @param key - The sixteen-byte AES-128 key.
     * @param iv - The sixteen-byte initial register.
     * @returns The cipher, or undefined when the library is missing or predates the cipher.
     * @throws {NativeNetworkError} When the library refuses the key or the register.
     */
    public static create(direction: 'encrypt' | 'decrypt', key: Uint8Array, iv: Uint8Array): Cfb8 | undefined {
        const symbols = cfb8Symbols();
        if (symbols === undefined) return undefined;
        // The library reads sixteen bytes from each and cannot see a shorter buffer's end.
        if (key.byteLength !== KEY_BYTES || iv.byteLength !== KEY_BYTES)
            throw new NativeNetworkErrors.Cfb8Failed({ what: 'take a key that is not sixteen bytes', result: -1 });
        const handle = symbols.jsp_cfb8_create(key, iv, direction === 'encrypt' ? 1 : 0);
        if (handle < 0) throw new NativeNetworkErrors.Cfb8Failed({ what: 'start', result: handle });
        return new Cfb8(symbols, handle);
    }

    /**
     * Runs the next bytes of the stream through the cipher.
     * @param data - The bytes, which are left as they are.
     * @returns The same number of bytes, encrypted or decrypted.
     * @throws {NativeNetworkError} When the cipher was closed or the library fails.
     */
    public update(data: Uint8Array): Buffer {
        // A copy, which the library rewrites in place, so the caller's bytes stay theirs.
        const out = Buffer.from(data);
        // An FFI may pass an empty buffer as a null pointer, which the library refuses.
        if (out.byteLength === 0) return out;
        const result = this.symbols.jsp_cfb8_update(this.handle, out, out.byteLength);
        if (result < 0) throw new NativeNetworkErrors.Cfb8Failed({ what: 'update', result });
        return out;
    }

    /** Frees the native cipher. Closing it again does nothing. */
    public close(): void {
        if (this.handle < 0) return;
        this.symbols.jsp_cfb8_delete(this.handle);
        this.handle = -1;
    }
}
