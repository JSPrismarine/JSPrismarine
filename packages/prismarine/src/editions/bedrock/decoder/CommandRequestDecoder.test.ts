import { CommandRequestPacket } from '@jsprismarine/protocol';
import CommandOriginData from '@jsprismarine/protocol/bedrock/wire/structures/CommandOriginData';
import CommandOriginType from '@jsprismarine/protocol/bedrock/wire/structures/CommandOriginType';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import CommandRequestDecoder from './CommandRequestDecoder';

const request = (commandName: string, type: CommandOriginType): CommandRequestPacket =>
    new CommandRequestPacket({
        commandName,
        commandOriginData: new CommandOriginData(
            type,
            UUID.fromString('00112233-4455-6677-8899-aabbccddeeff'),
            'request-7',
            42n
        ),
        internal: false,
        version: 'Latest'
    });

describe('CommandRequestDecoder', () => {
    it('decodes the command line with the request the answer names', () => {
        const { view } = decodeView();

        expect(new CommandRequestDecoder().decode(request('/say hi', CommandOriginType.Player), view)).toStrictEqual([
            {
                kind: 'runCommand',
                command: '/say hi',
                request: { uuid: '00112233-4455-6677-8899-aabbccddeeff', requestId: 'request-7', playerEntityId: 42n }
            }
        ]);
    });

    it('drops a request whose origin is not the player', () => {
        const { view, logged } = decodeView({ name: 'Steve' });

        expect(new CommandRequestDecoder().decode(request('/op Steve', CommandOriginType.DevConsole), view)).toEqual(
            []
        );
        expect(logged).toEqual([
            'Dropped a command request from Steve with origin DevConsole; a client may only send the Player origin'
        ]);
    });
});
