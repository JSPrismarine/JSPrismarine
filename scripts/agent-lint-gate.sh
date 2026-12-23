#!/bin/sh
# Starts the agent lint gate (agent-lint-gate.mts) only for a hook event it can act on.
#
# The PreToolUse hook fires on every shell command an agent runs, and starting Node for each one
# costs most of a second on a loaded machine. The gate only acts on a command that runs
# `git commit` or a generator the Regenerate workflow owns (`regeneratedBy` in
# regenerate-plan.mts), so a PreToolUse event whose payload names neither ends here. Cursor's
# matching events are `preToolUse` and `beforeShellExecution`. A Cursor shell hook that allows
# the command still has to print `{"permission":"allow"}`, because an empty reply blocks the
# command. Every other event, such as Stop, goes to the gate unchanged.
# Cursor Cloud Agent hooks can start with a PATH that misses `/usr/local/bin`,
# where this repository's environment install puts Node and pnpm.
PATH="/usr/local/bin:/usr/local/cargo/bin:${PATH}"
export PATH

input=$(cat)
case $input in
*'"PreToolUse"'* | *'"preToolUse"'* | *'"beforeShellExecution"'*)
    case $input in
    *commit* | *docs:facts* | *facts-cli* | *--update*) ;;
    *)
        case $input in
        *'"preToolUse"'* | *'"beforeShellExecution"'*)
            printf '%s\n' '{"permission":"allow"}'
            ;;
        esac
        exit 0
        ;;
    esac
    ;;
esac
node_bin=$(command -v node || true)
if [ -z "$node_bin" ] && [ -x /usr/local/bin/node ]; then
    node_bin=/usr/local/bin/node
fi
printf '%s' "$input" | exec "$node_bin" "$(dirname "$0")/agent-lint-gate.mts"
