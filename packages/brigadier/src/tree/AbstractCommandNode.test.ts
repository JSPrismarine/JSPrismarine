import { BrigadierErrors } from '@jsprismarine/errors/brigadier';
import { assert, describe, expect, it } from 'vitest';
import type Command from '../Command';
import { literal } from '../builder/LiteralArgumentBuilder';
import type CommandNode from './CommandNode';
import RootCommandNode from './RootCommandNode';

describe('AbstractCommandNodeTest', () => {
    const command: Command<Object> = () => 0;

    function getCommandNode(): CommandNode<Object> {
        return new RootCommandNode();
    }

    it('testAddChild', () => {
        const node = getCommandNode();

        node.addChild(literal<Object>('child1').build());
        node.addChild(literal<Object>('child2').build());
        node.addChild(literal<Object>('child1').build());

        assert.equal(node.getChildrenCount(), 2);
    });

    it('testAddChildMergesGrandchildren', () => {
        const node = getCommandNode();

        node.addChild(literal<Object>('child').then(literal<Object>('grandchild1')).build());
        node.addChild(literal<Object>('child').then(literal<Object>('grandchild2')).build());

        assert.equal(node.getChildrenCount(), 1);
        assert.equal(node.getChildren().next().value?.getChildrenCount(), 2);
    });

    it('testAddChildPreservesCommand', () => {
        const node = getCommandNode();

        node.addChild(literal<Object>('child').executes(command).build());
        node.addChild(literal<Object>('child').build());

        expect(node.getChildren().next().value?.getCommand()).to.deep.equal(command);
    });

    it('testAddChildOverwritesCommand', () => {
        const node = getCommandNode();

        node.addChild(literal<Object>('child').build());
        node.addChild(literal<Object>('child').executes(command).build());

        expect(node.getChildren().next().value?.getCommand()).to.deep.equal(command);
    });

    it('rejects a merge when the incoming command has a different permission requirement', () => {
        const root = new RootCommandNode<boolean>();
        const original = () => 0;
        const existing = literal<boolean>('child').executes(original).build();
        root.addChild(existing);

        const incoming = literal<boolean>('child')
            .requires((allowed) => allowed)
            .executes(() => 1)
            .then(literal<boolean>('newBranch'))
            .build();

        expect(() => root.addChild(incoming)).toThrow(BrigadierErrors.ConflictingCommandRequirements);
        expect(existing.getCommand()).toBe(original);
        expect(existing.getChildrenCount()).toBe(0);
    });

    it('rejects conflicting requirements at a nested merge', () => {
        const root = new RootCommandNode<boolean>();
        const original = () => 0;
        const existing = literal<boolean>('branch').executes(original).build();
        root.addChild(literal<boolean>('child').then(existing).build());

        const incoming = literal<boolean>('child')
            .then(
                literal<boolean>('branch')
                    .requires((allowed) => allowed)
                    .executes(() => 1)
            )
            .build();

        expect(() => root.addChild(incoming)).toThrow(BrigadierErrors.ConflictingCommandRequirements);
        expect(existing.getCommand()).toBe(original);
    });

    it('keeps the existing requirement for extensions with the same or default requirement', () => {
        const root = new RootCommandNode<boolean>();
        const requirement = (allowed: boolean) => allowed;
        const existing = literal<boolean>('child').requires(requirement).build();
        root.addChild(existing);

        root.addChild(literal<boolean>('child').requires(requirement).then(literal<boolean>('shared')).build());
        root.addChild(literal<boolean>('child').then(literal<boolean>('default')).build());

        expect([...existing.getChildren()].map((child) => child.getName())).toEqual(['default', 'shared']);
        expect(existing.canUse(false)).toBe(false);
        expect(existing.canUse(true)).toBe(true);
    });
});
