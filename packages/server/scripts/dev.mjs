/**
 * Runs the dev server and the watch build side by side, and ends with the server's own exit.
 *
 * Both children share this process's terminal group, so a Ctrl-C reaches each of them once.
 * `concurrently` also forwarded it, which was a second interrupt to the server: it printed
 * "interrupt again to exit immediately", skipped saving the world and ended non-zero, and pnpm
 * reported the stop as a failed command. Here a signal is left to the group, and a signal
 * that arrives some other way (`kill`) is passed on once.
 *
 * Each package's Vite config lists its entry files when the watch build starts, so a source file
 * added later, such as one a `git pull` brings, is never built, and the server crashes on the
 * import of its missing output. The script watches every package's `src` and restarts the watch
 * build when the set of entry files changes.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readdirSync, watch, writeSync } from 'node:fs';
import path from 'node:path';

const buildLog = path.resolve('../../node_modules/.cache/jsprismarine-dev-build.log');
mkdirSync(path.dirname(buildLog), { recursive: true });
const log = openSync(buildLog, 'w');

let stopping = false;
let restarting = false;

const startBuild = () => {
    const child = spawn(
        'turbo',
        ['run', 'build:watch', '--filter=@jsprismarine/server...', '--concurrency', '64', '--ui', 'stream'],
        { stdio: ['ignore', log, log] }
    );
    child.on('exit', (code, signal) => {
        // A restart's own stop is not a failure.
        if (stopping || restarting) return;
        // The watch build ending by itself leaves a server nobody rebuilds; end it with the failure.
        stopping = true;
        server.kill('SIGTERM');
        process.exitCode = codeOf(code, signal) || 1;
    });
    return child;
};

let build = startBuild();
const server = spawn(
    process.execPath,
    [
        '--conditions=jsprismarine:dist',
        '--unhandled-rejections=strict',
        './dist/Server.js',
        '--watch',
        // `pnpm run dev -- --devtools` reaches this script as `-- --devtools`.
        ...process.argv.slice(2).filter((argument) => argument !== '--')
    ],
    { stdio: 'inherit', env: { ...process.env, NODE_ENV: 'development' } }
);

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
        // The terminal already sent a Ctrl-C to both children; a second one would be the
        // server's "exit immediately".
        if (signal !== 'SIGINT' && !stopping) server.kill(signal);
        stopping = true;
    });
}

/** What a stopped child counts as: a signal that ended it is a stop, not a failure. */
const codeOf = (code, signal) => code ?? (signal === null ? 1 : 0);

server.on('exit', (code, signal) => {
    stopping = true;
    build.kill('SIGTERM');
    process.exit(codeOf(code, signal));
});

/** The `src` directory of each package. */
const sourceRoots = readdirSync(path.resolve('..'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.resolve('..', entry.name, 'src'))
    .filter((root) => existsSync(root));

/** Whether a source file is one the packages' Vite configs take as an entry. */
const isEntry = (file) => /\.(tsx?|json)$/.test(file) && !/\.d\.ts$|\.test\.|\.test-utils\./.test(file);

/** Every entry file under the packages' `src` directories, as one sorted string to compare. */
const entries = () =>
    sourceRoots
        .flatMap((root) =>
            readdirSync(root, { recursive: true })
                .filter(isEntry)
                .map((file) => path.join(root, file))
        )
        .sort()
        .join('\n');

let known = entries();
let pending;

/** Stops the watch build and starts a new one, which lists the entry files again. */
const restartBuild = () => {
    if (restarting || stopping) return;
    restarting = true;
    writeSync(log, '\n-- A source file was added or removed; restarting the watch build. --\n');
    build.once('exit', () => {
        restarting = false;
        if (stopping) return;
        build = startBuild();
        // A file added while the old build stopped still needs the new one to see it.
        check();
    });
    build.kill('SIGTERM');
};

const check = () => {
    // The restart checks again once the new build starts.
    if (restarting) return;
    const now = entries();
    if (now === known) return;
    known = now;
    restartBuild();
};

// Only a `rename` adds or removes a file; an editor's atomic save is one too, but leaves the list as it was.
for (const root of sourceRoots) {
    watch(root, { recursive: true }, (event, file) => {
        if (event !== 'rename' || file === null || !isEntry(file)) return;
        clearTimeout(pending);
        pending = setTimeout(check, 500);
    }).unref();
}
