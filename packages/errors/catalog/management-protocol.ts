import { defineErrors } from './defineErrors';

/** The errors `@jsprismarine/management-protocol` throws. */
export const ManagementProtocolErrors = defineErrors('management-protocol', {
    /**
     * A management client called a method with parameters it does not take: one is missing, of the
     * wrong type, or names something the server cannot act on. The client gets JSON-RPC error
     * -32602 with this text as its data. Fix the request to match the method's parameters in
     * `rpc.discover`.
     */
    InvalidParams: { message: 'Invalid params for {method}: {reason}', base: TypeError },
    /**
     * The server refused an operation a management client asked for, such as installing an addon
     * that is already installed or deleting the entry level. The client gets JSON-RPC error -32000
     * with the reason as its data, which starts with the code of the error the server threw. Read
     * that error's entry in this reference for what to change.
     */
    MethodFailed: '{method} failed: {reason}',
    /**
     * `management-server-secret` is not 40 letters and digits. Management clients authenticate
     * with it, and Java Edition's server accepts no other form. Leave it empty to have the server
     * generate one, or set 40 characters from A-Z, a-z and 0-9.
     */
    SecretInvalid: 'Invalid management server secret, must be 40 alphanumeric characters; it is {length} long',
    /**
     * `management-server-tls-enabled` is on, but `management-server-tls-keystore` names no file
     * the server can read. Point it at a PKCS12 keystore, or turn TLS off for a management server
     * that only listens on localhost.
     */
    TlsKeystoreMissing: 'management-server-tls-enabled is on, but the keystore {path} cannot be read'
});
