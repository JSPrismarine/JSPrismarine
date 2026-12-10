import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { findJdkHome } from '../../../bedrock-data/utils/java/jdk.ts';
import { readJarVersion, resolveJavaRelease } from '../../../bedrock-data/utils/java/release.ts';

/**
 * Compiles and runs each vector dumper in {@link DUMPERS} against a pinned Java Edition server jar,
 * then writes its files to `vectors/<release>/`. This is a capture-time task, run on a Java version bump rather
 * than on every build; the committed vectors are what the test suite reads.
 *
 * Run `pnpm --filter @jsprismarine/bedrock-data run fetch:sources` first. The jar and everything
 * unpacked from it are untrusted data and stay under the cache directory; the only things run
 * against them are `javac` and the dumper, both with an explicit classpath.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, '../..');
const repoRoot = path.resolve(packageRoot, '../..');

// `--java <release>` picks a pinned Java Edition release, `javaServer.defaultVersion` when absent.
const javaVersion = (await resolveJavaRelease(process.argv)).version;

const cacheDir = path.join(repoRoot, 'node_modules/.cache/jsprismarine/java', javaVersion);
const serverJar = path.join(cacheDir, 'extracted/META-INF/versions', javaVersion, `server-${javaVersion}.jar`);
const librariesDir = path.join(cacheDir, 'libraries');
const bundlerJar = path.join(cacheDir, 'server.jar');

for (const required of [bundlerJar, serverJar, librariesDir]) {
    if (!fs.existsSync(required)) {
        throw new Error(
            `${required} is missing. Run \`pnpm --filter @jsprismarine/bedrock-data run dump:java --java ${javaVersion}\` first; ` +
                'it downloads, verifies and unpacks the pinned server jar.'
        );
    }
}

// The dumper compiles against the server classes, so it needs the JDK the jar declares it was built for.
const { java_version: requiredJdkMajor } = await readJarVersion(bundlerJar);
const jdkHome = findJdkHome({ minimumMajor: requiredJdkMajor, binaries: ['java', 'javac'] });
const classpath = [serverJar, path.join(librariesDir, '*')].join(path.delimiter);
const classesDir = path.join(cacheDir, 'worldgen-vector-classes');
const outputDir = path.join(cacheDir, 'worldgen-vector-out');

/**
 * Each dumper: its Java class, beside this script, whether it takes the server jar before the
 * output directory, whether its output is reparsed before Prettier formats it, and the vectors
 * files it writes there. `WorldgenCompat.java` holds the calls
 * whose shape differs between releases and compiles with them.
 */
const DUMPERS = [
    {
        name: 'terrain',
        className: 'DumpWorldgenVectors',
        takesJar: false,
        reparse: true,
        files: ['random.json', 'noise.json', 'density.json', 'spawn.json', 'chunk.json', 'density-volume.json']
    },
    {
        name: 'surface',
        className: 'DumpSurfaceVectors',
        takesJar: true,
        files: ['surface-registries.json', 'surface-columns.json', 'biome-points.json', 'surface-carver.json']
    },
    { name: 'climate ties', className: 'DumpClimateTies', takesJar: false, files: ['climate-ties.json'] },
    { name: 'carver biomes', className: 'DumpCarverBiomes', takesJar: false, files: ['carver-biomes.json'] },
    { name: 'blending', className: 'DumpBlendingVectors', takesJar: false, files: ['blending.json'] }
];

// `--only <name>` runs one dumper, such as `--only surface`, and leaves the other vectors as they are.
const onlyAt = process.argv.indexOf('--only');
const only = onlyAt === -1 ? undefined : process.argv[onlyAt + 1];
if (only !== undefined && !DUMPERS.some(({ name }) => name === only)) {
    throw new Error(`--only ${only} names no dumper; the dumpers are ${DUMPERS.map(({ name }) => name).join(', ')}`);
}

console.log('Compiling the vector dumpers...');
fs.rmSync(classesDir, { recursive: true, force: true });
execFileSync(
    path.join(jdkHome, 'bin/javac'),
    [
        '-nowarn',
        '-cp',
        classpath,
        '-d',
        classesDir,
        path.join(here, 'WorldgenCompat.java'),
        ...DUMPERS.map(({ className }) => path.join(here, `${className}.java`))
    ],
    { stdio: 'inherit' }
);

const vectorsDir = path.join(packageRoot, 'vectors', javaVersion);
fs.mkdirSync(vectorsDir, { recursive: true });
fs.mkdirSync(outputDir, { recursive: true });
const written = [];
for (const { name, className, takesJar, reparse = false, files } of DUMPERS) {
    if (only !== undefined && name !== only) continue;
    console.log(`Running the ${name} dumper...`);
    // Mojang's logger writes a `logs/` directory into the working directory, so the dumper runs
    // inside the cache rather than in the repository root.
    execFileSync(
        path.join(jdkHome, 'bin/java'),
        ['-cp', [classesDir, classpath].join(path.delimiter), className, ...(takesJar ? [serverJar] : []), outputDir],
        { cwd: cacheDir, stdio: 'inherit' }
    );
    for (const file of files) {
        const output = fs.readFileSync(path.join(outputDir, file), 'utf8');
        const target = path.join(vectorsDir, file);
        // One field per line, as Prettier keeps an object it finds expanded. The terrain vectors
        // print each number as JavaScript reads it. The others keep a decimal as the dumper wrote
        // it, such as a float's `2.0`, which `JSON.stringify` would print as `2`, and print one
        // Java wrote with an exponent, such as `3.0E-4`, as JavaScript does, `0.0003`, as the
        // committed files always have.
        const parsed = reparse
            ? JSON.parse(output)
            : JSON.parse(output, (_key, value, context) =>
                  typeof value === 'number' && !/[eE]/.test(context.source) ? JSON.rawJSON(context.source) : value
              );
        fs.writeFileSync(target, `${JSON.stringify(parsed, null, 4)}\n`);
        written.push(target);
        console.log(`Wrote ${path.relative(packageRoot, target)}`);
    }
}

// The vectors are checked in, so they have to pass `prettier --check` like everything else.
execFileSync(path.join(repoRoot, 'node_modules/.bin/prettier'), ['--write', '--log-level', 'warn', ...written], {
    stdio: 'inherit'
});
