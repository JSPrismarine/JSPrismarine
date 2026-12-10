import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { CompressionType } from './compression/Compression';
import { Database, MANIFEST_ROLL_BYTES } from './Database';
import { DatabaseLockedError } from '@jsprismarine/errors/leveldb';
import { WriteBatch } from './format/WriteBatch';
import { LOG_BLOCK_SIZE, readLogRecords } from './format/LogFormat';
import type { CorruptionReport } from './DatabaseOptions';
import { VersionSet } from './db/VersionSet';
import { AppendFile } from './db/Storage';
import { TableBuilder } from './format/TableBuilder';
import {
    ValueType,
    compareInternalKeys,
    encodeInternalKey,
    extractUserKey,
    findShortInternalSuccessor,
    findShortestInternalSeparator
} from './format/InternalKey';
import { tableFileName } from './util/FileNames';
import { FOOTER_LENGTH, decodeFooter } from './format/Footer';
import { BlockReader } from './format/BlockReader';
import { decompress } from './compression/Compression';
import type { FileMetaData } from './db/VersionEdit';

/**
 * Every test gets its own directory. Vitest runs files in parallel forks, and two databases in one
 * directory is precisely the thing `DirectoryLock` exists to prevent.
 */
const directories: string[] = [];

const scratch = (): string => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'jsp-leveldb-'));
    directories.push(directory);
    return directory;
};

afterEach(() => {
    while (directories.length > 0) fs.rmSync(directories.pop()!, { recursive: true, force: true });
});

const key = (text: string) => Buffer.from(text);
const chunkKeys = (count: number) =>
    Array.from({ length: count }, (_, i) => key(`chunk:${String(i).padStart(6, '0')}`));

/** Moves level 1 tables into level 2 to model a deeper run written by Bedrock. */
const moveLevelOneFilesToLevelTwo = (db: Database): void => {
    const versions = Reflect.get(db, 'versions');
    if (!(versions instanceof VersionSet)) throw new Error('Database version set is unavailable');

    const files = [...versions.files(1)];
    if (files.length === 0) throw new Error('Database has no level 1 files to move');

    versions.applyEdit({
        deletedFiles: files.map((file): [number, number] => [1, file.number]),
        newFiles: files.map((file): [number, typeof file] => [2, file])
    });

    const writeManifest = Reflect.get(db, 'writeManifest');
    if (typeof writeManifest !== 'function') throw new Error('Database manifest writer is unavailable');
    writeManifest.call(db);
};

const entriesOf = (entries: Iterable<[Buffer, Buffer]>): Array<[string, string]> =>
    [...entries]
        .map(([entryKey, value]): [string, string] => [entryKey.toString(), value.toString()])
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));

describe('leveldb', () => {
    describe('Database', () => {
        describe('basics', () => {
            it('stores and reads back a value', async () => {
                const db = await Database.open(scratch());
                db.put(key('~local_player'), key('payload'));

                expect(db.get(key('~local_player'))).toEqual(key('payload'));
                await db.close();
            });

            it('reports nothing for a key it never saw', async () => {
                const db = await Database.open(scratch());

                expect(db.get(key('absent'))).toBeNull();
                expect(db.has(key('absent'))).toBe(false);
                await db.close();
            });

            it('overwrites a key rather than keeping both', async () => {
                const db = await Database.open(scratch());
                db.put(key('k'), key('first'));
                db.put(key('k'), key('second'));

                expect(db.get(key('k'))).toEqual(key('second'));
                expect([...db.entries()]).toHaveLength(1);
                await db.close();
            });

            it('deletes a key', async () => {
                const db = await Database.open(scratch());
                db.put(key('k'), key('v'));
                db.del(key('k'));

                expect(db.get(key('k'))).toBeNull();
                expect([...db.keys()]).toHaveLength(0);
                await db.close();
            });

            it('applies a batch as one unit', async () => {
                const db = await Database.open(scratch());
                db.put(key('stale'), key('old'));
                db.write(new WriteBatch().put(key('a'), key('1')).put(key('b'), key('2')).del(key('stale')));

                expect(db.get(key('a'))).toEqual(key('1'));
                expect(db.get(key('b'))).toEqual(key('2'));
                expect(db.get(key('stale'))).toBeNull();
                await db.close();
            });

            it('stores binary keys and values, which is what chunk records are', async () => {
                const db = await Database.open(scratch());
                const binaryKey = Buffer.from([0xf6, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x00, 0x2f, 0xfc]);
                const value = Buffer.from([0x09, 0x01, 0x00, 0xff, 0x80]);
                db.put(binaryKey, value);

                expect(db.get(binaryKey)).toEqual(value);
                await db.close();
            });

            it('stores an empty value', async () => {
                const db = await Database.open(scratch());
                db.put(key('empty'), Buffer.alloc(0));

                // Distinct from absent: a zero-length value is what several chunk records hold.
                expect(db.get(key('empty'))).toEqual(Buffer.alloc(0));
                expect(db.has(key('empty'))).toBe(true);
                await db.close();
            });
        });

        describe('iteration', () => {
            it('walks keys in order', async () => {
                const db = await Database.open(scratch());
                for (const k of [key('c'), key('a'), key('b')]) db.put(k, key('v'));

                expect([...db.keys()].map(String)).toEqual(['a', 'b', 'c']);
                await db.close();
            });

            it('skips deleted keys', async () => {
                const db = await Database.open(scratch());
                for (const k of [key('a'), key('b'), key('c')]) db.put(k, key('v'));
                db.del(key('b'));

                expect([...db.keys()].map(String)).toEqual(['a', 'c']);
                await db.close();
            });

            it('honors a range', async () => {
                const db = await Database.open(scratch());
                for (const k of chunkKeys(100)) db.put(k, key('v'));

                const range = [...db.keys({ gte: key('chunk:000030'), lt: key('chunk:000040') })];
                expect(range).toHaveLength(10);
                expect(range[0]).toEqual(key('chunk:000030'));
                expect(range.at(-1)).toEqual(key('chunk:000039'));
                await db.close();
            });

            it('merges the memtable over the tables', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('a'), key('from table'));
                db.put(key('b'), key('from table'));
                await db.flush();

                db.put(key('a'), key('from memory'));
                db.del(key('b'));
                db.put(key('c'), key('from memory'));

                expect([...db.entries()].map(([k, v]) => `${k}=${v}`)).toEqual(['a=from memory', 'c=from memory']);
                await db.close();
            });
            it('reads the database as it was when the scan started', async () => {
                const db = await Database.open(scratch());
                db.put(key('a'), key('1'));
                db.put(key('c'), key('1'));
                db.put(key('e'), key('1'));

                const scan = db.keys();
                const seen = [scan.next().value];
                db.put(key('b'), key('2'));
                db.put(key('d'), key('2'));
                db.del(key('e'));
                for (const k of { [Symbol.iterator]: () => scan }) seen.push(k);

                expect(seen.map(String)).toEqual(['a', 'c', 'e']);
                await db.close();
            });

            it('opens one table per sorted level at a time', async () => {
                const db = await Database.open(scratch(), { l0CompactionTrigger: 1, maxFileSize: 4 * 1024 });
                const keys = chunkKeys(400);
                for (const [i, k] of keys.entries()) {
                    db.put(k, Buffer.alloc(256, i));
                    if (i % 100 === 99) await db.flush();
                }
                await db.close();

                const reopened = await Database.open(Reflect.get(db, 'directory'));
                const levels = reopened.levelSizes;
                expect(levels.slice(1).reduce((total, files) => total + files, 0)).toBeGreaterThan(5);

                const scan = reopened.keys();
                scan.next();
                const tables = Reflect.get(reopened, 'tables');
                if (!(tables instanceof Map)) throw new Error('Database table map is unavailable');
                expect(tables.size).toBe(levels[0]! + levels.slice(1).filter((files) => files > 0).length);
                scan.return?.(undefined);

                expect([...reopened.keys({ gte: keys[390], lt: keys[395] })].map(String)).toEqual(
                    keys.slice(390, 395).map(String)
                );
                await reopened.close();
            });

            it('finishes a scan that a compaction overtook', async () => {
                const db = await Database.open(scratch(), { l0CompactionTrigger: 2 });
                const keys = chunkKeys(300);
                for (const [i, k] of keys.entries()) {
                    db.put(k, Buffer.alloc(256, i));
                    if (i % 100 === 99) await db.flush();
                }

                // The scan has opened every table by its first entry, then a compaction replaces them.
                const scan = db.keys();
                const seen = [scan.next().value];
                db.put(key('zzz'), key('v'));
                await db.flush();
                expect(db.stats.level0Files).toBe(0);

                for (const k of { [Symbol.iterator]: () => scan }) seen.push(k);
                expect(seen.map(String)).toEqual(keys.map(String));
                await db.close();
            });
        });

        describe('persistence', () => {
            it('survives a clean close and reopen', async () => {
                const directory = scratch();
                const first = await Database.open(directory);
                for (const k of chunkKeys(200)) first.put(k, Buffer.concat([key('value for '), k]));
                await first.close();

                const second = await Database.open(directory);
                expect([...second.keys()]).toHaveLength(200);
                expect(second.get(key('chunk:000100'))).toEqual(key('value for chunk:000100'));
                await second.close();
            });

            it('replays the log when the database was never closed', async () => {
                // What a crash looks like: the data reached the write-ahead log but was never
                // turned into a table. Recovery has to find it there.
                const directory = scratch();
                const crashed = await Database.open(directory);
                crashed.put(key('written'), key('before the crash'));
                crashed.del(key('written'));
                crashed.put(key('written'), key('and again'));

                const reopened = await Database.open(directory, { readOnly: true });
                expect(reopened.get(key('written'))).toEqual(key('and again'));
                await reopened.close();
                await crashed.close();
            });

            it('drops a batch whose log record lost its tail, and keeps the batch before it', async () => {
                // A crash in the middle of appending one large batch. The record spans several
                // 32 KiB log blocks, and the copy keeps only its first part. Recovery must apply
                // none of it, which is what makes one batch an atomic commit.
                const directory = scratch();
                const crashed = await Database.open(directory);
                crashed.put(key('before'), key('kept'));
                const batch = new WriteBatch();
                const keys = chunkKeys(8);
                for (const k of keys) batch.put(k, Buffer.alloc(16 * 1024, 7));
                crashed.write(batch);

                const copy = scratch();
                for (const name of fs.readdirSync(directory)) {
                    if (name !== 'LOCK') fs.copyFileSync(path.join(directory, name), path.join(copy, name));
                }
                const log = fs.readdirSync(copy).find((name) => name.endsWith('.log'))!;
                const bytes = fs.readFileSync(path.join(copy, log));
                fs.writeFileSync(path.join(copy, log), bytes.subarray(0, bytes.byteLength - 40 * 1024));

                const reopened = await Database.open(copy, { readOnly: true });
                expect(reopened.get(key('before'))).toEqual(key('kept'));
                for (const k of keys) expect(reopened.get(k)).toBeNull();
                await reopened.close();
                await crashed.close();
            });

            it('opens a world whose log is damaged, keeps what lies outside the damage, and reports it', async () => {
                // Bedrock opens such a world and loses only the damaged block's writes, so this
                // must open it too rather than refuse.
                const directory = scratch();
                const crashed = await Database.open(directory);
                crashed.put(key('damaged'), key('lost'));
                crashed.put(key('filler'), Buffer.alloc(40 * 1024, 1));
                crashed.put(key('after'), key('kept'));

                const copy = scratch();
                for (const name of fs.readdirSync(directory)) {
                    if (name !== 'LOCK') fs.copyFileSync(path.join(directory, name), path.join(copy, name));
                }
                await crashed.close();
                const log = fs.readdirSync(copy).find((name) => name.endsWith('.log'))!;
                const bytes = fs.readFileSync(path.join(copy, log));
                // A byte of the first record's payload, so its checksum no longer matches.
                bytes.writeUInt8(bytes.readUInt8(20) ^ 0xff, 20);
                fs.writeFileSync(path.join(copy, log), bytes);

                const reports: CorruptionReport[] = [];
                const reopened = await Database.open(copy, { onCorruption: (report) => reports.push(report) });

                expect(reopened.get(key('damaged'))).toBeNull();
                expect(reopened.get(key('after'))).toEqual(key('kept'));
                expect(reports).toContainEqual({ file: log, bytes: LOG_BLOCK_SIZE, reason: 'checksum mismatch' });
                await reopened.close();
            });

            it('warns on the console about damage it skipped when no reporter is given', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('damaged'), key('lost'));
                const copy = scratch();
                for (const name of fs.readdirSync(directory)) {
                    if (name !== 'LOCK') fs.copyFileSync(path.join(directory, name), path.join(copy, name));
                }
                await db.close();
                const log = fs.readdirSync(copy).find((name) => name.endsWith('.log'))!;
                const bytes = fs.readFileSync(path.join(copy, log));
                bytes.writeUInt8(bytes.readUInt8(20) ^ 0xff, 20);
                fs.writeFileSync(path.join(copy, log), bytes);

                const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
                try {
                    const reopened = await Database.open(copy);
                    await reopened.close();
                    expect(warn).toHaveBeenCalledWith(
                        expect.stringContaining(`damaged bytes of ${log} (checksum mismatch)`)
                    );
                } finally {
                    warn.mockRestore();
                }
            });

            it('syncs one write when asked, and none by default', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const log = Reflect.get(db, 'log');
                let syncs = 0;
                const sync = log.sync.bind(log);
                log.sync = () => {
                    syncs++;
                    sync();
                };

                db.write(new WriteBatch().put(key('a'), key('1')));
                db.write(new WriteBatch().put(key('b'), key('2')), { sync: true });
                db.write(new WriteBatch().put(key('c'), key('3')));
                expect(syncs).toBe(1);
                await db.close();
            });

            it('commits a batch as one log record, readable before it lands', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const before = db.stats.bytesWritten;
                const batch = new WriteBatch();
                for (const k of chunkKeys(64)) batch.put(k, Buffer.alloc(4096, 3));

                const committed = db.commit(batch, { sync: true });
                // Applied at once: a read made while the append runs sees the batch.
                expect(db.get(chunkKeys(64)[63]!)).toEqual(Buffer.alloc(4096, 3));
                await committed;

                const log = fs.readdirSync(directory).find((name) => name.endsWith('.log'))!;
                const records = [...readLogRecords(fs.readFileSync(path.join(directory, log)))];
                expect(records).toHaveLength(1);
                // The log grew by the encoded batch and its framing: 9 fragment headers over 8 blocks.
                const encoded = batch.encode(1n).byteLength;
                const fragments = Math.ceil(encoded / (32768 - 7));
                expect(db.stats.bytesWritten - before).toBe(encoded + fragments * 7);
                await db.close();
            });

            it('appends commits in the order they were made, and refuses a write that would overtake one', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const first = db.commit(new WriteBatch().put(key('k'), key('first')));
                const second = db.commit(new WriteBatch().put(key('k'), key('second')));
                expect(db.appending).toBe(true);
                expect(() => db.put(key('other'), key('v'))).toThrow(/commit is still appending/);
                await Promise.all([first, second]);
                expect(db.appending).toBe(false);
                db.put(key('other'), key('v'));
                await db.close();

                const reopened = await Database.open(directory, { readOnly: true });
                expect(reopened.get(key('k'))).toEqual(key('second'));
                expect(reopened.get(key('other'))).toEqual(key('v'));
                await reopened.close();
            });

            it('waits for a commit before it closes', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                void db.commit(new WriteBatch().put(key('k'), Buffer.alloc(64 * 1024, 9)));
                await db.close();

                const reopened = await Database.open(directory, { readOnly: true });
                expect(reopened.get(key('k'))).toEqual(Buffer.alloc(64 * 1024, 9));
                await reopened.close();
            });

            it('lands a commit made while the memtable flushes before the log rotates', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { writeBufferSize: 1024 });
                const keys = chunkKeys(32);
                const commits = keys.map((k) => db.commit(new WriteBatch().put(k, Buffer.alloc(512, 1))));
                await Promise.all(commits);
                await db.flush();
                await db.close();

                const reopened = await Database.open(directory, { readOnly: true });
                for (const k of keys) expect(reopened.get(k)).toEqual(Buffer.alloc(512, 1));
                await reopened.close();
            });

            it('refuses every write after a commit failed to reach the log', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const log = Reflect.get(db, 'log');
                log.appendLater = () => Promise.reject(new Error('disk gone'));

                await expect(db.commit(new WriteBatch().put(key('k'), key('v')))).rejects.toThrow('disk gone');
                expect(() => db.put(key('later'), key('v'))).toThrow(/refuses further writes/);
                await expect(db.commit(new WriteBatch().put(key('later'), key('v')))).rejects.toThrow(
                    /refuses further writes/
                );
                await db.close();
            });

            it('refuses every write after a write to the log failed', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('before'), key('kept'));
                // A write that fails may leave part of its record in the log, so any record after
                // it would be framed at the wrong offset.
                const log = Reflect.get(db, 'log');
                const descriptor: unknown = Reflect.get(log, 'descriptor');
                Reflect.set(log, 'descriptor', -1);
                try {
                    expect(() => db.put(key('torn'), key('v'))).toThrow();
                } finally {
                    Reflect.set(log, 'descriptor', descriptor);
                }

                expect(() => db.put(key('later'), key('v'))).toThrow(/refuses further writes/);
                await expect(db.commit(new WriteBatch().put(key('later'), key('v')))).rejects.toThrow(
                    /refuses further writes/
                );
                await db.close();
                const reopened = await Database.open(directory, { readOnly: true });
                expect(reopened.get(key('before'))).toEqual(key('kept'));
                await reopened.close();
            });

            it('fails a commit queued behind one whose append failed, and its sync with it', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const log = Reflect.get(db, 'log');
                const descriptor: unknown = Reflect.get(log, 'descriptor');
                // Both appended before either lands, so the second is framed for the first's end.
                Reflect.set(log, 'descriptor', -1);
                const first = db.commit(new WriteBatch().put(key('first'), key('v')), { sync: true });
                const second = db.commit(new WriteBatch().put(key('second'), key('v')), { sync: true });

                await expect(first).rejects.toThrow();
                await expect(second).rejects.toThrow('An earlier append to this log failed');
                expect(() => db.put(key('later'), key('v'))).toThrow(/refuses further writes/);

                Reflect.set(log, 'descriptor', descriptor);
                await db.close();
            });

            it('applies none of a torn commit after a reopen, and keeps the commit before it', async () => {
                // A crash in the middle of a save pass's commit. The record spans many 32 KiB
                // blocks, and the copy keeps only its first part.
                const directory = scratch();
                const crashed = await Database.open(directory);
                await crashed.commit(new WriteBatch().put(key('before'), key('kept')));
                const batch = new WriteBatch();
                const keys = chunkKeys(128);
                for (const k of keys) batch.put(k, Buffer.alloc(8 * 1024, 7));
                await crashed.commit(batch);

                const copy = scratch();
                for (const name of fs.readdirSync(directory)) {
                    if (name !== 'LOCK') fs.copyFileSync(path.join(directory, name), path.join(copy, name));
                }
                const log = fs.readdirSync(copy).find((name) => name.endsWith('.log'))!;
                const bytes = fs.readFileSync(path.join(copy, log));
                fs.writeFileSync(path.join(copy, log), bytes.subarray(0, Math.floor(bytes.byteLength / 2)));

                const reopened = await Database.open(copy, { readOnly: true });
                expect(reopened.get(key('before'))).toEqual(key('kept'));
                expect(keys.filter((k) => reopened.get(k) !== null)).toEqual([]);
                await reopened.close();
                await crashed.close();
            });

            it('reads and compacts tables saved under the legacy .sst name', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('kept'), key('v'));
                await db.close();

                for (const name of fs.readdirSync(directory).filter((name) => name.endsWith('.ldb'))) {
                    fs.renameSync(path.join(directory, name), path.join(directory, name.replace('.ldb', '.sst')));
                }

                const reopened = await Database.open(directory, { l0CompactionTrigger: 1 });
                expect(reopened.get(key('kept'))?.toString()).toBe('v');
                reopened.put(key('more'), key('v'));
                await reopened.flush();

                expect(fs.readdirSync(directory).filter((name) => name.endsWith('.sst'))).toEqual([]);
                expect([...reopened.keys()].map(String)).toEqual(['kept', 'more']);
                await reopened.close();
            });

            it('deletes on open a table the manifest does not name, and keeps the ones it does', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('kept'), key('v'));
                await db.close();

                // What a crash between writing a table and naming it in the manifest leaves.
                fs.writeFileSync(path.join(directory, '009999.ldb'), Buffer.alloc(64));
                fs.writeFileSync(path.join(directory, '009998.sst'), Buffer.alloc(64));

                const reopened = await Database.open(directory);
                expect(fs.readdirSync(directory).filter((name) => name.startsWith('00999'))).toEqual([]);
                expect(reopened.get(key('kept'))?.toString()).toBe('v');
                await reopened.close();
            });

            it('leaves stray tables alone when opened read-only', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('kept'), key('v'));
                await db.close();
                fs.writeFileSync(path.join(directory, '009999.ldb'), Buffer.alloc(64));

                const reader = await Database.open(directory, { readOnly: true });
                await reader.close();

                expect(fs.existsSync(path.join(directory, '009999.ldb'))).toBe(true);
            });

            it('reads tables written at another block size, and rewrites them at its own', async () => {
                const directory = scratch();
                const keys = chunkKeys(200);
                const small = await Database.open(directory, { blockSize: 512 });
                for (const [i, k] of keys.entries()) small.put(k, Buffer.alloc(64, i));
                await small.close();

                const dataBlocks = (): number[] =>
                    fs
                        .readdirSync(directory)
                        .filter((name) => name.endsWith('.ldb'))
                        .map((name) => {
                            const table = fs.readFileSync(path.join(directory, name));
                            const { indexHandle } = decodeFooter(table.subarray(table.byteLength - FOOTER_LENGTH));
                            const type = table.readUInt8(indexHandle.offset + indexHandle.size);
                            const index = decompress(
                                type === CompressionType.ZlibRaw ? CompressionType.ZlibRaw : CompressionType.None,
                                table.subarray(indexHandle.offset, indexHandle.offset + indexHandle.size)
                            );
                            return [...new BlockReader(index, compareInternalKeys).entries()].length;
                        });
                expect(dataBlocks()).toEqual([expect.any(Number)]);
                expect(dataBlocks()[0]).toBeGreaterThan(10);

                const reopened = await Database.open(directory, { l0CompactionTrigger: 1 });
                for (const [i, k] of keys.entries()) expect(reopened.get(k)).toEqual(Buffer.alloc(64, i));
                reopened.put(key('zzz'), key('v'));
                await reopened.flush();

                // Every table a compaction wrote holds its few KiB in one block of the default size.
                expect(dataBlocks().every((blocks) => blocks === 1)).toBe(true);
                expect([...reopened.keys()]).toHaveLength(201);
                await reopened.close();
            });

            it('keeps deletions across a reopen', async () => {
                const directory = scratch();
                const first = await Database.open(directory);
                first.put(key('gone'), key('v'));
                await first.flush();
                first.del(key('gone'));
                await first.close();

                const second = await Database.open(directory);
                expect(second.get(key('gone'))).toBeNull();
                await second.close();
            });

            it('never reuses a sequence number or a file number across reopens', async () => {
                // Understating either would let a later writer - the game included - reuse them
                // and silently shadow what we wrote.
                const directory = scratch();
                let previousSequence = -1n;
                const everSeen = new Set<string>();
                const retired = new Set<string>();

                const tables = (): Set<string> =>
                    new Set(fs.readdirSync(directory).filter((name) => name.endsWith('.ldb')));

                for (let round = 0; round < 5; round++) {
                    const db = await Database.open(directory);
                    expect(db.stats.lastSequence).toBeGreaterThanOrEqual(previousSequence);

                    db.put(key(`round:${round}`), key('v'));
                    await db.flush();
                    previousSequence = db.stats.lastSequence;
                    await db.close();

                    const present = tables();

                    // A file number handed out again after its file was deleted would let a later
                    // writer - the game included - shadow live data with a stale name.
                    for (const name of present) expect(retired.has(name)).toBe(false);
                    for (const name of everSeen) if (!present.has(name)) retired.add(name);
                    for (const name of present) everSeen.add(name);
                }

                const db = await Database.open(directory);
                expect([...db.keys()]).toHaveLength(5);
                await db.close();
            });

            it('appends each flush to the open manifest and syncs it once', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { l0CompactionTrigger: 2 });
                const manifest = Reflect.get(db, 'manifest');
                if (!(manifest instanceof AppendFile)) throw new Error('Database manifest is unavailable');
                let syncs = 0;
                const sync = manifest.sync.bind(manifest);
                manifest.sync = () => {
                    syncs++;
                    sync();
                };
                const current = fs.readFileSync(path.join(directory, 'CURRENT'), 'utf8');
                const recordsBefore = [...readLogRecords(fs.readFileSync(path.join(directory, current.trim())))].length;

                // Three flushes, and a compaction once two tables sit in level 0.
                for (const round of [0, 1, 2]) {
                    for (const k of chunkKeys(20)) db.put(k, key(`round ${round}`));
                    await db.flush();
                }

                expect(fs.readFileSync(path.join(directory, 'CURRENT'), 'utf8')).toBe(current);
                const records = [...readLogRecords(fs.readFileSync(path.join(directory, current.trim())))].length;
                expect(records - recordsBefore).toBe(syncs);
                expect(syncs).toBeGreaterThanOrEqual(4);
                await db.close();

                const reopened = await Database.open(directory);
                for (const k of chunkKeys(20)) expect(reopened.get(k)).toEqual(key('round 2'));
                await reopened.close();
            });

            it('syncs the directory before an appended edit names a new table', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const manifest = Reflect.get(db, 'manifest');
                if (!(manifest instanceof AppendFile)) throw new Error('Database manifest is unavailable');
                const events: string[] = [];
                const append = manifest.append.bind(manifest);
                manifest.append = (parts) => {
                    events.push('append');
                    append(parts);
                };
                const openSync = fs.openSync;
                const opened = vi.spyOn(fs, 'openSync').mockImplementation((file, ...rest) => {
                    if (file === directory) events.push('directory');
                    return openSync(file, ...rest);
                });

                try {
                    db.put(key('k'), key('v'));
                    await db.flush();
                } finally {
                    opened.mockRestore();
                }

                expect(events).toEqual(['directory', 'append']);
                await db.close();
            });

            it('keeps a committed compaction when closing a replaced table fails', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { l0CompactionTrigger: 2 });
                db.put(key('a'), key('1'));
                await db.flush();
                expect(db.get(key('a'))).toEqual(key('1'));
                const tables = Reflect.get(db, 'tables');
                if (!(tables instanceof Map)) throw new Error('Database table map is unavailable');
                for (const { file } of tables.values()) {
                    file.close = () => {
                        throw new Error('close failed');
                    };
                }

                db.put(key('b'), key('2'));
                await db.flush();

                expect(db.levelSizes[0]).toBe(0);
                expect([...db.entries()].map(([k, v]) => `${k}=${v}`)).toEqual(['a=1', 'b=2']);
                await db.close();
                const reopened = await Database.open(directory);
                expect([...reopened.entries()].map(([k, v]) => `${k}=${v}`)).toEqual(['a=1', 'b=2']);
                await reopened.close();
            });

            it('starts a fresh manifest once the open one passes its size limit', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                const manifest = Reflect.get(db, 'manifest');
                if (!(manifest instanceof AppendFile)) throw new Error('Database manifest is unavailable');
                const before = fs.readFileSync(path.join(directory, 'CURRENT'), 'utf8').trim();
                Reflect.set(manifest, 'written', MANIFEST_ROLL_BYTES);

                db.put(key('k'), key('v'));
                await db.flush();

                const after = fs.readFileSync(path.join(directory, 'CURRENT'), 'utf8').trim();
                expect(after).not.toBe(before);
                expect(fs.readdirSync(directory).filter((name) => name.startsWith('MANIFEST-'))).toEqual([after]);
                await db.close();

                const reopened = await Database.open(directory);
                expect(reopened.get(key('k'))).toEqual(key('v'));
                await reopened.close();
            });

            it('leaves exactly one manifest and one CURRENT pointing at it', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                for (const k of chunkKeys(50)) db.put(k, key('v'));
                await db.flush();
                await db.close();

                const manifests = fs.readdirSync(directory).filter((name) => name.startsWith('MANIFEST-'));
                expect(manifests).toHaveLength(1);
                expect(fs.readFileSync(path.join(directory, 'CURRENT'), 'utf8').trim()).toBe(manifests[0]);
            });
        });

        describe('flushing and compaction', () => {
            it('turns the memtable into a table on flush', async () => {
                const db = await Database.open(scratch());
                for (const k of chunkKeys(100)) db.put(k, key('v'));
                expect(db.stats.totalFiles).toBe(0);

                await db.flush();

                expect(db.stats.totalFiles).toBeGreaterThan(0);
                expect(db.stats.memtableBytes).toBe(0);
                await db.close();
            });

            it('flushes on its own once the write buffer fills', async () => {
                const db = await Database.open(scratch(), { writeBufferSize: 8 * 1024 });
                for (const k of chunkKeys(500)) db.put(k, Buffer.alloc(256, 0x41));

                // A full write buffer queues a worker task; wait for that durable boundary before
                // asserting the table exists.
                await db.flush();
                expect(db.stats.totalFiles).toBeGreaterThan(0);
                expect([...db.keys()]).toHaveLength(500);
                await db.close();
            }, 15_000);

            it('keeps immutable entries readable while writes continue into a second memtable', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { writeBufferSize: 1 });
                let releaseWorker = () => {};
                const workerGate = new Promise<void>((resolve) => {
                    releaseWorker = resolve;
                });
                let signalWorkerStarted = () => {};
                const workerStarted = new Promise<void>((resolve) => {
                    signalWorkerStarted = resolve;
                });
                const originalWorker = Reflect.get(db, 'runTableWorker');
                if (typeof originalWorker !== 'function') throw new Error('Database table worker is unavailable');
                Reflect.set(db, 'runTableWorker', async (...args: unknown[]) => {
                    signalWorkerStarted();
                    await workerGate;
                    return Reflect.apply(originalWorker, db, args);
                });

                db.put(key('first'), key('written before worker'));
                await workerStarted;
                db.put(key('second'), key('written during worker'));

                expect(db.get(key('first'))).toEqual(key('written before worker'));
                expect(db.get(key('second'))).toEqual(key('written during worker'));
                expect(entriesOf(db.entries())).toEqual(
                    entriesOf([
                        [key('first'), key('written before worker')],
                        [key('second'), key('written during worker')]
                    ])
                );

                releaseWorker();
                await db.flush();
                expect(entriesOf(db.entries())).toEqual(
                    entriesOf([
                        [key('first'), key('written before worker')],
                        [key('second'), key('written during worker')]
                    ])
                );
                await db.close();
            });

            it('keeps a failed edit and refuses writes when the manifest cannot be rolled back', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { writeBufferSize: 1024 * 1024 });
                const manifest = Reflect.get(db, 'manifest');
                if (!(manifest instanceof AppendFile)) throw new Error('Database manifest is unavailable');
                manifest.sync = () => {
                    throw new Error('manifest write failed');
                };
                // Replacing CURRENT fails too: its temporary name is taken by a directory.
                fs.mkdirSync(path.join(directory, 'CURRENT.dbtmp'));
                fs.writeFileSync(path.join(directory, 'CURRENT.dbtmp', 'blocker'), '');

                db.put(key('first'), key('v'));
                await expect(db.flush()).rejects.toThrow('manifest write failed');

                // The appended edit landed and names this table, so it has to stay.
                expect(fs.readdirSync(directory).filter((name) => name.endsWith('.ldb'))).toHaveLength(1);
                expect(() => db.put(key('second'), key('v'))).toThrow(/refuses further writes/);
                await expect(db.flush()).rejects.toThrow(/refuses to flush/);
                await db.close();

                fs.rmSync(path.join(directory, 'CURRENT.dbtmp'), { recursive: true });
                const reopened = await Database.open(directory);
                expect(reopened.get(key('first'))).toEqual(key('v'));
                await reopened.close();
            });

            it('restores the open log when installing a flushed table fails', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { writeBufferSize: 1024 * 1024 });
                const manifest = Reflect.get(db, 'manifest');
                if (!(manifest instanceof AppendFile)) throw new Error('Database manifest is unavailable');
                manifest.sync = () => {
                    throw new Error('manifest write failed');
                };
                // Closing the failed manifest fails as well, which must not skip the rollback.
                const close = manifest.close.bind(manifest);
                manifest.close = () => {
                    close();
                    throw new Error('close failed');
                };
                const current = () => fs.readFileSync(path.join(directory, 'CURRENT'), 'utf8');
                const before = current();

                db.put(key('first'), key('before failed flush'));
                await expect(db.flush()).rejects.toThrow('manifest write failed');

                // The appended edit may have landed, so a fresh manifest of the version before it
                // replaces the manifest it went to.
                expect(current()).not.toBe(before);
                expect(fs.existsSync(path.join(directory, before.trim()))).toBe(false);

                expect(db.get(key('first'))).toEqual(key('before failed flush'));
                expect(db.stats.totalFiles).toBe(0);
                // The next edit starts a fresh manifest rather than appending after a failed one.
                db.put(key('second'), key('after failed flush'));
                await db.flush();

                expect(db.get(key('first'))).toEqual(key('before failed flush'));
                expect(db.get(key('second'))).toEqual(key('after failed flush'));
                await db.close();

                const reopened = await Database.open(directory);
                expect(reopened.get(key('first'))).toEqual(key('before failed flush'));
                expect(reopened.get(key('second'))).toEqual(key('after failed flush'));
                await reopened.close();
            });

            it('merges level 0 into level 1 without losing a key', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { l0CompactionTrigger: 2, maxFileSize: 16 * 1024 });

                const expected = new Map<string, string>();
                for (let round = 0; round < 6; round++) {
                    for (let i = 0; i < 200; i++) {
                        const k = `key:${String((round * 97 + i * 13) % 1000).padStart(4, '0')}`;
                        expected.set(k, `round ${round}`);
                        db.put(key(k), key(`round ${round}`));
                    }

                    await db.flush();
                }

                expect(db.levelSizes[1]).toBeGreaterThan(0);
                expect([...db.entries()].map(([k, v]) => `${k}=${v}`).sort()).toEqual(
                    [...expected].map(([k, v]) => `${k}=${v}`).sort()
                );

                await db.close();

                const reopened = await Database.open(directory);
                expect([...reopened.keys()]).toHaveLength(expected.size);
                await reopened.close();
            });

            it('keeps level 1 a sorted run with no overlaps', async () => {
                // The invariant every reader depends on, the game's included: a lookup binary
                // searches one file per level below zero, which only works if they do not overlap.
                const db = await Database.open(scratch(), { l0CompactionTrigger: 2, maxFileSize: 8 * 1024 });

                for (let round = 0; round < 5; round++) {
                    for (let i = 0; i < 300; i++)
                        db.put(key(`k:${String((i * 7 + round) % 2000).padStart(5, '0')}`), Buffer.alloc(64, round));
                    await db.flush();
                }

                // `flush` runs assertSortedRuns after every compaction; getting here is the check.
                expect(db.levelSizes[1]).toBeGreaterThan(1);
                await db.close();
            });

            it('splits compaction outputs at the file cap and compacts oversized levels', async () => {
                const maximumFileBytes = 16 * 1024;
                const db = await Database.open(scratch(), {
                    writeBufferSize: 1024 * 1024,
                    maxFileSize: maximumFileBytes,
                    l0CompactionTrigger: 2
                });
                let state = 0x1234abcd;

                for (let round = 0; round < 2; round++) {
                    for (let index = 0; index < 200; index++) {
                        const value = Buffer.alloc(512);
                        for (let byte = 0; byte < value.byteLength; byte++) {
                            state ^= state << 13;
                            state ^= state >>> 17;
                            state ^= state << 5;
                            value[byte] = state >>> 24;
                        }
                        db.put(key(`round:${round}:key:${String(index).padStart(4, '0')}`), value);
                    }
                    await db.flush();
                }

                const versions = Reflect.get(db, 'versions');
                if (!(versions instanceof VersionSet)) throw new Error('Database version set is unavailable');
                const liveFiles = versions.allFiles();
                expect(liveFiles.some(({ level }) => level > 1)).toBe(true);
                expect(liveFiles.every(({ level, file }) => level === 0 || file.size <= maximumFileBytes)).toBe(true);
                for (let level = 1; level < 6; level++) {
                    expect(versions.files(level).reduce((total, file) => total + file.size, 0)).toBeLessThanOrEqual(
                        maximumFileBytes * 10 ** level
                    );
                }
                expect([...db.keys()]).toHaveLength(400);
                await db.close();
            });

            it('compacts both halves of a user key that a game-written level split across two files', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { maxFileSize: 64 });
                const versions = Reflect.get(db, 'versions');
                if (!(versions instanceof VersionSet)) throw new Error('Database version set is unavailable');

                // Level 1 as upstream LevelDB before 1.23 could leave it: `split`'s newest version
                // ends the first file and an older one starts the second.
                const writeTable = (entries: Array<[string, number, string]>, valueSize: number): FileMetaData => {
                    const builder = new TableBuilder({
                        compression: CompressionType.None,
                        shortestSeparator: findShortestInternalSeparator,
                        shortSuccessor: findShortInternalSuccessor,
                        filterKey: extractUserKey
                    });
                    const keys = entries.map(([name, sequence]) =>
                        encodeInternalKey(key(name), BigInt(sequence), ValueType.Value)
                    );
                    entries.forEach(([, , value], i) => builder.add(keys[i]!, Buffer.alloc(valueSize, value)));
                    const number = versions.allocateFileNumber();
                    fs.writeFileSync(path.join(directory, tableFileName(number)), builder.finish());
                    const size = fs.statSync(path.join(directory, tableFileName(number))).size;
                    return { number, size, smallest: keys[0]!, largest: keys.at(-1)! };
                };
                // Only the first file is over level 1's budget, so it alone would be pushed down.
                const first = writeTable(
                    [
                        ['a', 1, 'a'],
                        ['split', 20, 'new']
                    ],
                    400
                );
                const second = writeTable(
                    [
                        ['split', 10, 'old'],
                        ['z', 2, 'z']
                    ],
                    3
                );
                versions.lastSequence = 20n;
                const applyAndPersist = Reflect.get(db, 'applyAndPersist');
                if (typeof applyAndPersist !== 'function') throw new Error('Database edit writer is unavailable');
                applyAndPersist.call(db, {
                    newFiles: [
                        [1, first],
                        [1, second]
                    ]
                });

                await db.flush();

                expect(db.get(key('split'))?.toString()).toBe('new'.repeat(134).slice(0, 400));
                expect(db.get(key('z'))?.toString()).toBe('zzz');
                expect(db.levelSizes[1]).toBe(0);
                await db.close();
            });

            it('drops a deleted key entirely once it reaches level 1', async () => {
                const db = await Database.open(scratch(), { l0CompactionTrigger: 2 });
                db.put(key('doomed'), key('v'));
                await db.flush();
                db.del(key('doomed'));
                await db.flush();
                db.put(key('other'), key('v'));
                await db.flush();

                expect(db.get(key('doomed'))).toBeNull();
                expect([...db.keys()].map(String)).toEqual(['other']);
                await db.close();
            });

            it('keeps a tombstone when an older value remains in a deeper level', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { l0CompactionTrigger: 1 });
                db.put(key('actor'), key('old actor'));
                await db.flush();
                moveLevelOneFilesToLevelTwo(db);

                db.del(key('actor'));
                await db.flush();

                expect(db.get(key('actor'))).toBeNull();
                await db.close();

                const reopened = await Database.open(directory);
                expect(reopened.get(key('actor'))).toBeNull();
                await reopened.close();
            });

            it('matches random put and delete operations with a map across compactions and reopen', async () => {
                const directory = scratch();
                const db = await Database.open(directory, { l0CompactionTrigger: 2, maxFileSize: 512 });
                const expected = new Map<string, string>();
                let state = 0x7f4a7c15;

                for (let operation = 0; operation < 240; operation++) {
                    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
                    const entryKey = `key:${String(state % 37).padStart(2, '0')}`;
                    if ((state & 3) === 0) {
                        db.del(key(entryKey));
                        expected.delete(entryKey);
                    } else {
                        const value = `value:${operation}`;
                        db.put(key(entryKey), key(value));
                        expected.set(entryKey, value);
                    }

                    if (operation % 12 === 0) {
                        await db.flush();
                        expect(entriesOf(db.entries())).toEqual(
                            entriesOf([...expected].map(([k, v]) => [key(k), key(v)]))
                        );
                    }
                }

                await db.close();
                const reopened = await Database.open(directory);
                expect(entriesOf(reopened.entries())).toEqual(
                    entriesOf([...expected].map(([k, v]) => [key(k), key(v)]))
                );
                await reopened.close();
            });

            it('bounds block memory and keeps cache evictions transparent across compaction and reopen', async () => {
                const directory = scratch();
                const database = await Database.open(directory, {
                    writeBufferSize: 1024 * 1024,
                    maxFileSize: 8 * 1024,
                    l0CompactionTrigger: 2,
                    blockCacheSize: 1024
                });
                const expected = new Map<string, Buffer>();

                for (let index = 0; index < 80; index++) {
                    const entryKey = `first:${String(index).padStart(3, '0')}`;
                    const value = Buffer.alloc(128, index);
                    expected.set(entryKey, value);
                    database.put(key(entryKey), value);
                }
                await database.flush();

                const fileToRead = [...database.keys()][0];
                if (fileToRead === undefined) throw new Error('Expected stored keys');
                database.get(fileToRead);
                database.get(fileToRead);

                const beforeCompaction = database.stats.blockCache;
                expect(beforeCompaction.dataBytes).toBeLessThanOrEqual(1024);
                expect(beforeCompaction.hits).toBeGreaterThan(0);

                for (let index = 0; index < 80; index++) {
                    const entryKey = `second:${String(index).padStart(3, '0')}`;
                    const value = Buffer.alloc(128, index);
                    expected.set(entryKey, value);
                    database.put(key(entryKey), value);
                }

                // Sequential compaction scans must not fill the point-read cache.
                await database.flush();
                expect(database.stats.blockCache.hits).toBe(beforeCompaction.hits);
                expect(database.stats.blockCache.misses).toBe(beforeCompaction.misses);

                for (const [entryKey, value] of expected) {
                    expect(database.get(key(entryKey))).toEqual(value);
                }
                expect(database.stats.blockCache.dataBytes).toBeLessThanOrEqual(1024);
                await database.close();

                const reopened = await Database.open(directory, { readOnly: true, blockCacheSize: 1024 });
                for (const [entryKey, value] of expected) {
                    expect(reopened.get(key(entryKey))).toEqual(value);
                }
                expect(reopened.stats.blockCache.dataBytes).toBeLessThanOrEqual(1024);
                await reopened.close();
            });
        });

        describe('locking', () => {
            it('refuses a second writer on the same directory', async () => {
                const directory = scratch();
                const first = await Database.open(directory);

                await expect(Database.open(directory)).rejects.toThrow(DatabaseLockedError);
                await first.close();
            });

            it('lets a writer back in once the first one closed', async () => {
                const directory = scratch();
                await (await Database.open(directory)).close();

                const second = await Database.open(directory);
                expect(second.stats.totalFiles).toBe(0);
                await second.close();
            });

            it('releases the lock when an open fails, so the repaired store opens', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('k'), key('v'));
                await db.close();
                const current = path.join(directory, 'CURRENT');
                const name = fs.readFileSync(current);
                fs.writeFileSync(current, '');

                await expect(Database.open(directory)).rejects.toThrow(/CURRENT/);
                fs.writeFileSync(current, name);

                const repaired = await Database.open(directory);
                expect(repaired.get(key('k'))).toEqual(key('v'));
                await repaired.close();
            });

            it('releases the lock when the flush on close fails', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('k'), key('v'));
                db.flush = () => Promise.reject(new Error('flush failed'));

                await expect(db.close()).rejects.toThrow('flush failed');
                expect(() => db.get(key('k'))).toThrow();

                const reopened = await Database.open(directory);
                expect(reopened.get(key('k'))).toEqual(key('v'));
                await reopened.close();
            });

            it('lets a commit still appending land when the flush on close fails', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.flush = () => Promise.reject(new Error('flush failed'));

                const committing = db.commit(new WriteBatch().put(key('k'), key('v')));
                await expect(db.close()).rejects.toThrow('flush failed');
                await committing;

                const reopened = await Database.open(directory);
                expect(reopened.get(key('k'))).toEqual(key('v'));
                await reopened.close();
            });

            it('closes every file and releases the lock when closing the log throws', async () => {
                const directory = scratch();
                const db = await Database.open(directory);
                db.put(key('k'), key('v'));
                // Flushed now, so the close writes no table of its own.
                await db.flush();
                // A descriptor the log does not own makes its sync on close throw, and then its close.
                const log = Reflect.get(db, 'log');
                const descriptor = Reflect.get(log, 'descriptor');
                if (typeof descriptor !== 'number') throw new Error('Database log descriptor is unavailable');
                Reflect.set(log, 'descriptor', -1);
                const closeSync = vi.spyOn(fs, 'closeSync');
                try {
                    await expect(db.close()).rejects.toThrow();
                    // The log that threw, then the manifest and the lock after it.
                    expect(closeSync).toHaveBeenCalledTimes(3);
                } finally {
                    closeSync.mockRestore();
                    fs.closeSync(descriptor);
                }

                const reopened = await Database.open(directory);
                expect(reopened.get(key('k'))).toEqual(key('v'));
                await reopened.close();
            });

            it('reopens after a hard kill, and still has what reached the log', async () => {
                // A server killed with no chance to close leaves its LOCK behind. Refusing to start
                // until someone deletes it by hand is not a thing a server may do.
                //
                // Killed for real, in a child process: simulating it from here would only exercise
                // the same-process guard, which is a different mechanism.
                const directory = scratch();
                const source = path.resolve(import.meta.dirname, 'index.ts');
                // Node strips the source's types; the repository's resolver adds its extensionless imports.
                const resolver = pathToFileURL(
                    path.resolve(import.meta.dirname, '../../../scripts/native-typescript-loader.mjs')
                ).href;
                const packageRoot = path.resolve(import.meta.dirname, '..');

                const child = spawn(
                    process.execPath,
                    [
                        '--import',
                        resolver,
                        '--input-type=module',
                        '-e',
                        `import { Database } from ${JSON.stringify(pathToFileURL(source).href)};
                         const db = await Database.open(${JSON.stringify(directory)}, { writeBufferSize: 1 });
                         db.put(Buffer.from('written'), Buffer.alloc(4 * 1024 * 1024, 0x5a));
                         console.log('ready');
                         setInterval(() => {}, 1000);`
                    ],
                    { cwd: packageRoot, stdio: ['ignore', 'pipe', 'inherit'] }
                );

                await new Promise<void>((resolve, reject) => {
                    child.stdout.on('data', (chunk: Buffer) => {
                        if (chunk.toString().includes('ready')) resolve();
                    });
                    child.on('error', reject);
                    child.on('exit', (code) => reject(new Error(`child exited early with ${code}`)));
                });

                child.kill('SIGKILL');
                await new Promise((resolve) => child.on('exit', resolve));

                // The lock is still there, naming a process that no longer exists.
                expect(fs.existsSync(path.join(directory, 'LOCK'))).toBe(true);

                const restarted = await Database.open(directory);
                expect(restarted.get(key('written'))).toEqual(Buffer.alloc(4 * 1024 * 1024, 0x5a));
                await restarted.close();
            });

            it('opens a world whose LOCK the game left behind', async () => {
                // Minecraft locks the file with fcntl and never writes to it, so every world it
                // has opened carries a zero byte LOCK. Reading it as "in use" would mean refusing
                // every world made in the game.
                const directory = scratch();
                await (await Database.open(directory)).close();
                fs.writeFileSync(path.join(directory, 'LOCK'), '');

                const opened = await Database.open(directory);
                expect(opened.stats.totalFiles).toBe(0);
                await opened.close();
            });

            it('lets a read-only reader in alongside a writer', async () => {
                const directory = scratch();
                const writer = await Database.open(directory);
                writer.put(key('k'), key('v'));
                await writer.flush();

                const reader = await Database.open(directory, { readOnly: true });
                expect(reader.get(key('k'))).toEqual(key('v'));
                expect(() => reader.put(key('x'), key('y'))).toThrow(/read-only/);
                await reader.close();
                await writer.close();
            });

            it('leaves no lock file behind after a close', async () => {
                const directory = scratch();
                await (await Database.open(directory)).close();

                expect(fs.existsSync(path.join(directory, 'LOCK'))).toBe(false);
            });

            it('keeps one log file however many times it is opened', async () => {
                const directory = scratch();

                for (let open = 0; open < 6; open++) {
                    const database = await Database.open(directory);
                    database.put(Buffer.from(`key:${open}`), Buffer.from(`value:${open}`));
                    await database.close();
                }

                const logs = fs.readdirSync(directory).filter((name) => name.endsWith('.log'));
                expect(logs).toHaveLength(1);

                // And nothing written along the way was lost to the cleanup.
                const reopened = await Database.open(directory);
                for (let open = 0; open < 6; open++) {
                    expect(reopened.get(Buffer.from(`key:${open}`))).toEqual(Buffer.from(`value:${open}`));
                }
                await reopened.close();
            });
        });

        describe('options', () => {
            it('refuses to create a database when told not to', async () => {
                await expect(
                    Database.open(path.join(scratch(), 'missing'), { createIfMissing: false })
                ).rejects.toThrow(/No database/);
            });

            it('refuses to reopen a database when told it must not exist', async () => {
                const directory = scratch();
                await (await Database.open(directory)).close();

                await expect(Database.open(directory, { errorIfExists: true })).rejects.toThrow(/already exists/);
            });

            it('round-trips under every compression type it can write', async () => {
                for (const compression of [CompressionType.None, CompressionType.Zlib, CompressionType.ZlibRaw]) {
                    const directory = scratch();
                    const db = await Database.open(directory, { compression });
                    for (const k of chunkKeys(300)) db.put(k, Buffer.alloc(128, 0x5a));
                    await db.close();

                    const reopened = await Database.open(directory);
                    expect([...reopened.keys()]).toHaveLength(300);
                    await reopened.close();
                }
            });

            it('refuses to be used after close', async () => {
                const db = await Database.open(scratch());
                await db.close();

                expect(() => db.get(key('k'))).toThrow(/closed/);
            });
        });

        describe('scale', () => {
            it('handles a world-sized key set through a close and reopen', async () => {
                const directory = scratch();
                const db = await Database.open(directory, {
                    writeBufferSize: 64 * 1024,
                    maxFileSize: 128 * 1024,
                    l0CompactionTrigger: 3
                });

                // Roughly what a few hundred chunks of sub-chunk records look like.
                const count = 5000;
                for (let i = 0; i < count; i++) {
                    const chunkKey = Buffer.alloc(10);
                    chunkKey.writeInt32LE(i % 64, 0);
                    chunkKey.writeInt32LE(Math.floor(i / 64), 4);
                    chunkKey.writeUInt8(0x2f, 8);
                    chunkKey.writeInt8((i % 24) - 4, 9);
                    db.put(chunkKey, Buffer.alloc(512, i & 0xff));
                }

                await db.close();

                const reopened = await Database.open(directory);
                expect([...reopened.keys()]).toHaveLength(count);

                const probe = Buffer.alloc(10);
                probe.writeInt32LE(7, 0);
                probe.writeInt32LE(0, 4);
                probe.writeUInt8(0x2f, 8);
                probe.writeInt8(3, 9);
                expect(reopened.get(probe)).toEqual(Buffer.alloc(512, 7));
                await reopened.close();
            });
        });
    });
});
