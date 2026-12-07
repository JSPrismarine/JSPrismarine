import { bedrockCommandTable, registerVanillaCommands } from '@jsprismarine/commands';
import type { BedrockCommandOverload, FlattenedParameter } from '@jsprismarine/commands';
import { expect, it } from 'vitest';

import { measureScenarios, scenarioGroup } from './behaviorScenarios.ts';
import type { BehaviorScenario } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';

/**
 * Each overload Mojang's Bedrock command metadata publishes, against the overloads the server sends
 * a Bedrock client.
 *
 * Bedrock's tree is built from the metadata, so an overload the server sends is spelled as Mojang
 * spells it. An overload is left out when no hand-written executor runs it, and that is what each
 * row checks: the overload reaches the client, which means a Bedrock player can type it and it
 * runs. An overload whose optional tail no executor reads is sent without that tail, and its row
 * records how far it reaches. Only the commands the server registers are compared; a command it lacks altogether is
 * `commands.tree`'s concern.
 *
 * Row ids are `bedrock-overload:<command> <parameter>…`, each parameter written `<name:TYPE>`, or
 * `[name:TYPE]` when it is optional.
 */
interface OverloadSubject {
    readonly command: string;
    readonly overload: BedrockCommandOverload;
    readonly published: ReadonlySet<string>;
}

/** One parameter as both sides can spell it: its name, its type in upper case, and whether it is optional. */
interface Spelled {
    readonly name: string;
    readonly type: string;
    readonly optional: boolean;
}

const signature = (parameters: readonly Spelled[]): string =>
    parameters.map(({ name, type, optional }) => `${optional ? '[' : '<'}${name}:${type}`).join(' ');

/** The type a sent parameter carries, spelled as the metadata spells it: `TIMEMODEADD`, `INT`. */
const typeOf = ({ shape }: FlattenedParameter): string => {
    switch (shape.kind) {
        case 'basic':
            return shape.type;
        case 'enum':
        case 'softEnum':
        case 'chained':
            return shape.name.toUpperCase();
        case 'postfix':
            return `POSTFIX_${shape.postfix.toUpperCase()}`;
    }
};

const spelling = (subject: OverloadSubject): string =>
    [
        subject.command,
        ...subject.overload.parameters.map((parameter) =>
            parameter.optional ? `[${parameter.name}:${parameter.type}]` : `<${parameter.name}:${parameter.type}>`
        )
    ].join(' ');

describeFamily(FAMILIES.commandsTree, [REFERENCES.bedrockCommandMetadata], () => {
    const registry = registerVanillaCommands('bedrock');
    const registered = new Set(registry.getNames());
    const subjects: OverloadSubject[] = bedrockCommandTable.commands
        .filter((command) => registered.has(command.name))
        .flatMap((command) => {
            const published = registry.getPublishedOverloads(command.name);
            // `/execute` keeps its hand-written tree, which chains and forks, and is flattened
            // instead. Any other command that kept its tree, because none of its overloads bound,
            // sends none of them, and each is a row.
            if (published === undefined && command.name === 'execute') return [];
            const sent = new Set(
                (published ?? []).map((overload) =>
                    signature(overload.parameters.map((parameter) => ({ ...parameter, type: typeOf(parameter) })))
                )
            );
            return command.overloads.map((overload) => ({ command: command.name, overload, published: sent }));
        });

    const overloadSent: BehaviorScenario<OverloadSubject> = {
        name: 'bedrock-overload',
        java: "A Bedrock client is sent each of a command's overloads as Mojang's metadata spells them.",
        reference: 'packages/commands/src/tables/bedrockCommands.json; docs/plans/command-dialects.md',
        subjects: () => subjects,
        idOf: spelling,
        covers: () => undefined,
        run: (subject) => {
            const full = signature(subject.overload.parameters);
            if (subject.published.has(full)) return undefined;
            const sent = [...subject.published].find((prefix) => full.startsWith(`${prefix} `) || prefix === '');
            return sent === undefined
                ? 'No hand-written executor runs the overload, so a Bedrock client is not sent it.'
                : `No hand-written executor reads the overload past \`${sent || '(no parameters)'}\`, so a Bedrock client is sent only that much.`;
        },
        classify: () => ({
            kind: 'deferred',
            reason: 'The server has no host verb or hand-written form for the overload yet.',
            reference: 'issue #4072'
        })
    };

    it("sends each Bedrock overload of a registered command, or records that none of the server's executors runs it", () => {
        const rows = measureScenarios(FAMILIES.commandsTree, import.meta.filename, scenarioGroup([overloadSent]));
        expect(rows.length).toBe(subjects.length);
    });
});
