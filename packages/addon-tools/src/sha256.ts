import { createHash } from 'node:crypto';

/** The SHA-256 of some bytes, as lowercase hex: the hash the addon index records for each file. */
export const sha256Of = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
