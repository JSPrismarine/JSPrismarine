import { spawn } from 'node:child_process';

import { ConsoleErrors } from '@jsprismarine/errors/console';

const opener = (platform: NodeJS.Platform): { command: string; args: (url: string) => string[] } => {
    if (platform === 'darwin') return { command: 'open', args: (url) => [url] };
    if (platform === 'win32') return { command: 'explorer', args: (url) => [url] };
    return { command: 'xdg-open', args: (url) => [url] };
};

/**
 * Opens an `http` or `https` URL in the desktop browser. Other schemes are refused, matching the
 * text parser.
 */
export async function openUrl(url: string, platform: NodeJS.Platform = process.platform): Promise<void> {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        throw new ConsoleErrors.UrlOpenFailed({ url });
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new ConsoleErrors.UrlOpenFailed({ url });
    }

    const { command, args } = opener(platform);
    await new Promise<void>((resolve, reject) => {
        const child = spawn(command, args(url), { stdio: 'ignore', detached: true });
        child.once('error', () => reject(new ConsoleErrors.UrlOpenFailed({ url })));
        child.once('spawn', () => {
            child.unref();
            resolve();
        });
    });
}
