/**
 * The management secret: what a client proves it may manage the server with.
 *
 * Java Edition accepts exactly 40 letters and digits and generates one when the setting is empty.
 * The same rule here means a secret copied from a vanilla server works unchanged.
 */
import { randomInt, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** How long a secret is. */
export const SECRET_LENGTH = 40;

/** Whether a value can be a management secret: 40 characters from A-Z, a-z and 0-9. */
export const isValidSecret = (value: string): boolean => /^[A-Za-z0-9]{40}$/.test(value);

/** A new secret, from a cryptographic random source. */
export const generateSecret = (): string =>
    Array.from({ length: SECRET_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

/**
 * Whether what a client sent is the secret, compared in time that does not depend on where the two
 * first differ.
 */
export const secretMatches = (secret: string, offered: string): boolean => {
    const expected = Buffer.from(secret, 'utf8');
    const given = Buffer.from(offered, 'utf8');
    return expected.length === given.length && timingSafeEqual(expected, given);
};
