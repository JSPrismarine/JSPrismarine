/**
 * `player-store/`: the player store's entries, one file per pack, named by its header UUID.
 *
 * ```json
 * { "pack": "My Pack", "players": { "2535428842768200": { "coins": 12 } } }
 * ```
 *
 * `pack` is the header name at the last write, for a person reading the folder. The server owns
 * the files and rewrites each whole.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseConfigDocument } from '../config/ConfigDocument';
import { readJsonFile, writeJsonFile } from '../config/JsonFile';
import { isRecord } from '../utils/isRecord';
import type { PlayerStoreFiles, StoredPack } from './PlayerStore';

/** The folder's name in the server's directory. */
export const PLAYER_STORE_DIRECTORY = 'player-store';

const EXTENSION = '.json';

/**
 * The file a pack's entries go in. The UUID comes from a manifest anybody can write, so it is
 * encoded: no separator or `..` it holds can name a file outside the folder.
 */
const fileOf = (directory: string, uuid: string): string =>
    path.join(directory, `${encodeURIComponent(uuid).replaceAll('.', '%2E')}${EXTENSION}`);

/** One player's entries as JSON text, leaving out what a hand edit made that is not an object. */
const entriesOf = (value: unknown): Record<string, string> | undefined =>
    isRecord(value)
        ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, JSON.stringify(entry)]))
        : undefined;

/**
 * The entries kept in a folder.
 * @param directory - The folder, which the first save creates.
 * @returns The files.
 */
export const playerStoreFiles = (directory: string): PlayerStoreFiles => ({
    load: async () => {
        if (!fs.existsSync(directory)) return [];
        const packs: StoredPack[] = [];
        for (const file of (await fs.promises.readdir(directory)).sort()) {
            if (!file.endsWith(EXTENSION)) continue;
            // Throws for a file that does not parse, which stops the server rather than dropping a pack's data.
            const document = await readJsonFile(path.join(directory, file), '{}');
            const name = document.get(['pack']);
            const players = document.get(['players']);
            packs.push({
                uuid: decodeURIComponent(file.slice(0, -EXTENSION.length)),
                name: typeof name === 'string' ? name : '',
                players: isRecord(players)
                    ? Object.fromEntries(
                          Object.entries(players).flatMap(([player, entries]) => {
                              const kept = entriesOf(entries);
                              return kept === undefined ? [] : [[player, kept]];
                          })
                      )
                    : {}
            });
        }
        return packs;
    },
    save: async ({ uuid, name, players }) => {
        await fs.promises.mkdir(directory, { recursive: true });
        // Each value is JSON text the store already checked, so it parses.
        const values = Object.fromEntries(
            Object.entries(players).map(([player, entries]) => [
                player,
                Object.fromEntries(Object.entries(entries).map(([key, json]) => [key, JSON.parse(json) as unknown]))
            ])
        );
        await writeJsonFile(
            fileOf(directory, uuid),
            parseConfigDocument(JSON.stringify({ pack: name, players: values }))
        );
    }
});
