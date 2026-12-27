import { describe, expect, it } from 'vitest';

import type { PlayerIdentity } from '../playerIdentity';
import { stub } from '../testing/stub.test.helper';
import type PlayerSession from './PlayerSession';
import { loginRefusalOf } from './playerAdmission';

const steve: PlayerIdentity = {
    name: 'Steve',
    xuid: '',
    uuid: '00000000-0000-0000-0000-000000000001',
    subject: { kind: 'java', uuid: '00000000-0000-0000-0000-000000000001' }
};

/** Steve's Xbox account, which a link makes play as {@link steve}. */
const steveOnXbox: PlayerIdentity = {
    name: 'SteveXbox',
    xuid: '2535400000000001',
    uuid: '00000000-0000-0000-0000-000000000002',
    subject: { kind: 'xbox', xuid: '2535400000000001' }
};

/** Steve's Xbox account as its link to his Java account resolves it. */
const linkedToSteve = (account: PlayerIdentity): PlayerIdentity =>
    account === steveOnXbox
        ? { ...account, name: steve.name, xuid: steve.xuid, subject: steve.subject, linkedFrom: account.subject }
        : account;

/** The lists and sessions of a server, with what each answers for an account, by its name. */
const login = ({
    banned = (_name?: string): string | boolean => false,
    allowed = (_name?: string): boolean => true,
    players = 0,
    ignoresLimit = (_name?: string): boolean => false,
    links = (account: PlayerIdentity) => account
} = {}) => {
    const claimed: string[] = [];
    const remembered: Pick<PlayerIdentity, 'name' | 'uuid' | 'subject'>[] = [];
    return {
        claimed,
        remembered,
        services: {
            sessions: {
                getSessions: () => Array.from({ length: players }, () => stub<PlayerSession>({})),
                reserveIdentity: () => {},
                holdsIdentity: () => true,
                claimIdentity: () => []
            },
            bans: {
                isBanned: ({ name }: { readonly name: string }) => banned(name),
                claimLegacy: async () => {
                    claimed.push('ban');
                    return false;
                }
            },
            allowList: {
                allows: ({ name }: { readonly name?: string }) => allowed(name),
                ignoresPlayerLimit: ({ name }: { readonly name?: string }) => ignoresLimit(name)
            },
            links: { resolve: links },
            permissions: {
                claimLegacy: () => {
                    claimed.push('operator');
                    return false;
                },
                isOp: () => false
            },
            users: {
                remember: ({ name, uuid, subject }: Pick<PlayerIdentity, 'name' | 'uuid' | 'subject'>) =>
                    void remembered.push({ name, uuid, subject })
            }
        }
    };
};

describe('loginRefusalOf', () => {
    it('lets in an account no list keeps out on a server with room, claiming its legacy entries', async () => {
        const { services, claimed } = login();

        expect(await loginRefusalOf(services, steve, 20)).toBeUndefined();
        expect(claimed).toEqual(['operator', 'ban']);
    });

    it('records an account in the user cache only once it is let in', async () => {
        const admitted = login();
        await loginRefusalOf(admitted.services, steve, 20);
        expect(admitted.remembered).toEqual([
            {
                name: 'Steve',
                uuid: '00000000-0000-0000-0000-000000000001',
                subject: { kind: 'java', uuid: '00000000-0000-0000-0000-000000000001' }
            }
        ]);

        for (const refused of [login({ banned: () => true }), login({ allowed: () => false }), login({ players: 1 })]) {
            await loginRefusalOf(refused.services, steve, 1);
            expect(refused.remembered).toEqual([]);
        }
    });

    it('refuses a banned account with the ban reason, or none', async () => {
        expect(await loginRefusalOf(login({ banned: () => 'griefing' }).services, steve, 20)).toEqual({
            kind: 'banned',
            reason: 'griefing'
        });
        expect(await loginRefusalOf(login({ banned: () => true }).services, steve, 20)).toEqual({
            kind: 'banned',
            reason: ''
        });
    });

    it('refuses an account the allow list leaves out', async () => {
        expect(await loginRefusalOf(login({ allowed: () => false }).services, steve, 20)).toEqual({
            kind: 'notInvited'
        });
    });

    it('refuses a login to a full server, unless the account ignores the limit', async () => {
        expect(await loginRefusalOf(login({ players: 2 }).services, steve, 2)).toEqual({ kind: 'full' });
        expect(
            await loginRefusalOf(login({ players: 2, ignoresLimit: () => true }).services, steve, 2)
        ).toBeUndefined();
    });

    it('refuses a linked account whose primary is banned, and a banned account whatever it is linked to', async () => {
        const primaryBanned = login({ banned: (name) => name === 'Steve' && 'griefing', links: linkedToSteve });
        expect(await loginRefusalOf(primaryBanned.services, steveOnXbox, 20)).toEqual({
            kind: 'banned',
            reason: 'griefing'
        });
        expect(primaryBanned.remembered).toEqual([]);

        const accountBanned = login({ banned: (name) => name === 'SteveXbox', links: linkedToSteve });
        expect(await loginRefusalOf(accountBanned.services, steveOnXbox, 20)).toEqual({ kind: 'banned', reason: '' });
    });

    it('lets in a linked account when the allow list names it or its primary', async () => {
        const primaryListed = login({ allowed: (name) => name === 'Steve', links: linkedToSteve });
        expect(await loginRefusalOf(primaryListed.services, steveOnXbox, 20)).toBeUndefined();

        const accountListed = login({ allowed: (name) => name === 'SteveXbox', links: linkedToSteve });
        expect(await loginRefusalOf(accountListed.services, steveOnXbox, 20)).toBeUndefined();

        const unlinked = login({ allowed: (name) => name === 'Steve' });
        expect(await loginRefusalOf(unlinked.services, steveOnXbox, 20)).toEqual({ kind: 'notInvited' });
    });

    it("lets a linked account into a full server when its primary's entry ignores the limit", async () => {
        const full = login({ players: 2, ignoresLimit: (name) => name === 'Steve', links: linkedToSteve });
        expect(await loginRefusalOf(full.services, steveOnXbox, 2)).toBeUndefined();
    });
});
