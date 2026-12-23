import { describe, expect, it } from 'vitest';

import { unboundedEnv } from './check-workflow-env.mts';

describe('unboundedEnv', () => {
    it('finds a whole context and a file list in a step env', () => {
        const workflow = {
            jobs: {
                done: {
                    steps: [
                        { env: { NEEDS: `\${{ toJSON(needs) }}` } },
                        { env: { FILES: `\${{ needs.plan.outputs.unit_files }}`, SHARD: `\${{ matrix.shard }}` } }
                    ]
                }
            }
        };
        expect(unboundedEnv(workflow)).toEqual([
            { at: 'jobs.done.steps.0.env.NEEDS', value: `\${{ toJSON(needs) }}` },
            { at: 'jobs.done.steps.1.env.FILES', value: `\${{ needs.plan.outputs.unit_files }}` }
        ]);
    });

    it('allows bounded values, and the same values outside env', () => {
        const workflow = {
            env: { RESULT: `\${{ needs.plan.result }}`, PLAN: `\${{ toJSON(needs.plan.outputs.unit) }}` },
            jobs: { done: { steps: [{ run: `echo \${{ toJSON(needs) }}` }] } }
        };
        expect(unboundedEnv(workflow)).toEqual([]);
    });
});
