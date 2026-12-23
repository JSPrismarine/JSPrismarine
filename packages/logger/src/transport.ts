import fs from 'node:fs';
import path from 'node:path';
import type { LogLevel } from './levels';
import { isAtLeastLevel } from './levels';

/** The part of a console the transport needs: a sink for one formatted line. */
export type ConsoleLike = {
    write: (input: string) => void;
};

/**
 * One log record as handed to transports: the raw parts plus the line the
 * logger already formatted for terminal output.
 */
export interface LogRecord {
    level: LogLevel;
    message: string;
    namespace: string;
    /** Wall-clock time as HH:mm:ss. */
    timestamp: string;
    /** The colorized console line. */
    formatted: string;
    /**
     * A Java text component the terminal UI can click. Other transports ignore it and print
     * {@link LogRecord.message}.
     */
    component?: unknown;
}

/** A destination for log records. */
export interface LogTransport {
    log(record: LogRecord): void;
    close?(): void;
}

/** Options for {@link PrismarineTransport}. */
export interface PrismarineTransportOptions {
    /**
     * Most records kept for replay while no console is attached; defaults to
     * 1000. When the buffer is full, the oldest record is dropped first.
     */
    capacity?: number;
}

/**
 * Transport for the interactive JSPrismarine console. Records are buffered
 * until a console attaches, then replayed in order, so lines logged during
 * boot still reach the console. The buffer holds at most `capacity` records;
 * once a console attaches, a dropped backlog is announced with one plain line
 * before the retained records are replayed.
 */
export class PrismarineTransport implements LogTransport {
    public console: ConsoleLike | undefined;
    private readonly capacity: number;
    private buffer: LogRecord[] = [];
    private droppedCount = 0;

    /**
     * @param options.capacity - Most records kept for replay; defaults to 1000.
     */
    public constructor(options: PrismarineTransportOptions = {}) {
        this.capacity = options.capacity ?? 1000;
    }

    /**
     * Records dropped from the replay buffer since the last replay. Resets to
     * zero once the retained records are written to the console.
     */
    public get dropped(): number {
        return this.droppedCount;
    }

    /**
     * Writes the record to the console, replaying any buffered records first.
     * Without a console the record is buffered, dropping the oldest when the
     * buffer is full.
     */
    public log(record: LogRecord): void {
        if (!this.console) {
            if (this.buffer.length >= this.capacity) {
                this.buffer.shift();
                this.droppedCount++;
            }
            this.buffer.push(record);
            return;
        }

        try {
            if (this.droppedCount > 0) {
                this.console.write(`... ${this.droppedCount} earlier log lines were not retained`);
                this.droppedCount = 0;
            }
            if (this.buffer.length > 0) {
                for (const buffered of this.buffer) {
                    this.console.write(buffered.formatted);
                }
                this.buffer = [];
            }

            this.console.write(record.formatted);
        } catch {}
    }
}

/** A record a {@link RecentLogTransport} kept, with when it was logged. */
export interface RecentLogRecord {
    readonly level: LogLevel;
    readonly message: string;
    readonly namespace: string;
    /** When it was logged, as an ISO 8601 date and time. */
    readonly time: string;
}

/** Options for {@link RecentLogTransport}. */
export interface RecentLogTransportOptions {
    /** The most records it keeps; the oldest goes first when a new one would pass it. */
    readonly capacity: number;
    /** The clock a record's time comes from; the system clock when absent. */
    readonly now?: () => Date;
}

/**
 * Keeps the newest records in a ring of fixed size, for a reader that asks what was logged
 * lately, such as the management protocol's `jsprismarine:logs`. It keeps the plain message, not
 * the console line, and costs nothing to read while nobody asks.
 */
export class RecentLogTransport implements LogTransport {
    /** The most records it keeps. */
    public readonly capacity: number;
    private readonly now: () => Date;
    private readonly ring: RecentLogRecord[] = [];
    /** Where the oldest record is, once the ring is full. */
    private start = 0;

    public constructor(options: RecentLogTransportOptions) {
        this.capacity = options.capacity;
        this.now = options.now ?? (() => new Date());
    }

    /** Keeps the record, in place of the oldest once the ring is full. */
    public log({ level, message, namespace }: LogRecord): void {
        const kept: RecentLogRecord = { level, message, namespace, time: this.now().toISOString() };
        if (this.ring.length < this.capacity) {
            this.ring.push(kept);
            return;
        }
        this.ring[this.start] = kept;
        this.start = (this.start + 1) % this.capacity;
    }

    /**
     * The newest records.
     * @param count - How many to give at most.
     * @returns Up to `count` records, the oldest first.
     */
    public recent(count: number): readonly RecentLogRecord[] {
        const ordered = [...this.ring.slice(this.start), ...this.ring.slice(0, this.start)];
        return count <= 0 ? [] : ordered.slice(-count);
    }
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: the escapes are what gets stripped
const ANSI_PATTERN = /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;

/** What a continuation line of a multi-line record starts with in a log file. */
const CONTINUATION_INDENT = '    ';

/**
 * Transport that appends plain-text lines to a log file. Colors are stripped,
 * and the containing directory is created when missing.
 *
 * Every record starts at the beginning of a line with its timestamp, and every
 * further line of the same record - a stack trace, or a line break inside text
 * a client sent - is indented by `CONTINUATION_INDENT`. A player could
 * otherwise put a line break and a fake `[12:00:00] [INFO]` header into a book
 * title or a name and have it read as a record the server wrote. A lone carriage
 * return counts as a line break, so it cannot hide text in front of it either.
 *
 * A file that cannot be opened or written, such as one on a full disk, is reported once on
 * stderr, and the transport writes nothing after that.
 */
export class FileTransport implements LogTransport {
    private stream: fs.WriteStream;
    private readonly level: LogLevel;
    /** Whether the stream failed, after which nothing more is written. */
    private failed = false;

    /**
     * @param options - Where to write and how verbose to be.
     * @param options.filename - Path of the log file to append to.
     * @param options.level - Most verbose level written to the file; defaults to `debug`.
     */
    public constructor(options: { filename: string; level?: LogLevel }) {
        this.level = options.level ?? 'debug';
        fs.mkdirSync(path.dirname(options.filename), { recursive: true });
        this.stream = fs.createWriteStream(options.filename, { flags: 'a' });
        // A full disk or an unwritable path would otherwise be an uncaught exception that stops
        // the server. The log file is not worth that: the console still shows every record.
        this.stream.on('error', (error) => {
            if (this.failed) return;
            this.failed = true;
            process.stderr.write(`JSPrismarine stopped writing ${options.filename}: ${error.message}\n`);
        });
    }

    public log(record: LogRecord): void {
        if (this.failed || !isAtLeastLevel(record.level, this.level)) return;

        const namespace = record.namespace ? ` [${record.namespace}]` : '';
        const line = `[${record.timestamp}] [${record.level.toUpperCase()}]${namespace}: ${record.message}`;
        const plain = line.replaceAll(ANSI_PATTERN, '').replaceAll(/§[\da-fk-or]/g, '');
        this.stream.write(`${plain.replaceAll(/\r\n|\r|\n/g, `\n${CONTINUATION_INDENT}`)}\n`);
    }

    public close(): void {
        this.stream.end();
    }
}
