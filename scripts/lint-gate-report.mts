/**
 * Picks out of a gate run's output what the agent has to read: which checks failed, and the end
 * of each one's own output.
 *
 * The gate runs its checks side by side through `concurrently --prefix {name}`, which starts every
 * line with the script's name and ends each script with `<name> pnpm run <name> exited with code
 * <n>`. The plain end of that output belongs to whichever check finished last, often a passing one
 * that prints a lot, so an agent reading it fixes the wrong thing.
 */

/** Matches the line `concurrently` ends a script with, capturing its name and exit code. */
const EXIT_LINE = /^(\S+) pnpm run \S+ exited with code (\d+)$/;

/** The checks a gate run's output says failed, in the order they ended. */
export const failedChecks = (output: string): string[] => {
    const failed: string[] = [];
    for (const line of output.split('\n')) {
        const match = EXIT_LINE.exec(line);
        const [, name, code] = match ?? [];
        if (name !== undefined && code !== '0' && !failed.includes(name)) failed.push(name);
    }
    return failed;
};

/**
 * The report a failing gate run hands back: the failed checks by name, then the end of each one's
 * output, sharing `tailLines` between them. Output that names no failed check, such as a crash
 * before any check ran, is cut to its last `tailLines` lines as it is.
 *
 * @param output - Everything the run wrote.
 * @param tailLines - The most output lines the report carries.
 */
export const failureReport = (output: string, tailLines: number): string => {
    const lines = output.split('\n');
    const failed = failedChecks(output);
    if (failed.length === 0) return lines.slice(-tailLines).join('\n').trim();

    const each = Math.max(1, Math.floor(tailLines / failed.length));
    const sections = failed.map((name) => {
        const own = lines.filter((line) => line.startsWith(`${name} `) && !EXIT_LINE.test(line));
        return [`--- ${name} (run it alone with \`JSP_LINT_BASE=HEAD pnpm run ${name}\`)`, ...own.slice(-each)].join(
            '\n'
        );
    });
    return [`Failed checks: ${failed.join(', ')}. Every other check passed.`, ...sections].join('\n').trim();
};
