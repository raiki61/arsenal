---

name: arsenal
description: Run an arsenal workflow (a named unit of work, such as review-change) on the repository you are working in, and read its result as JSON. Use when the user asks to run an arsenal workflow, for example "review this change with arsenal".
---

# Run an arsenal workflow

`<arsenal>` below is the arsenal checkout this skill lives in. Find it first by running `realpath "${CLAUDE_SKILL_DIR}/../.."`, and use the path it prints. Do not shorten `${CLAUDE_SKILL_DIR}/../..` by hand: the skill folder is usually a symbolic link, and only the shell resolves `..` through it. Run every command from the repository the workflow should work on. Do not write anything into that repository to make arsenal run.

1. Check the tools. Run `bun --version`. If it fails, tell the user that arsenal needs bun (<https://bun.sh/>) and stop. Do not install it. The next command checks Archon itself.
2. Pick the workflow. The workflows are the `entrypoints` in `<arsenal>/archon-plugin.json`. Each workflow's YAML file starts with a `description` of what it does.
3. Start it: `bun <arsenal>/launch/arsenal.ts workflow run <name> --detach --json`. Keep `runId`. If `ok` is false, show `error` to the user and stop.
   - Archon prints a warning that the `assemble-review` script reads `ARCHON_CLI_COMMAND`, "which is not provided by its bindings". It is expected; ignore it.
   - By default, the workflow runs in a new worktree cut from the base branch. Add `--from <branch>` to start from a branch; uncommitted changes are not in it. For `review-change`, the default worktree has no change to review and the run fails, so pass `--from <branch>` or `--no-worktree`.
   - Add `--no-worktree` to run on the working tree as it is, uncommitted changes included. Do not edit files until the run ends.
4. Wait: `bun <arsenal>/launch/arsenal.ts workflow wait <runId> --json`. It returns when the run ends or asks a question. For a question, read it with `bun <arsenal>/launch/arsenal.ts workflow attention --json`, show the options and the recommendation to the user, and answer with `bun <arsenal>/launch/arsenal.ts workflow respond <runId> <option-id> "<comment>"` only after the user decides. Then wait again.
5. Read the result: `bun <arsenal>/launch/arsenal.ts workflow result <runId> --project-of <runId> --json`. Judge it by `status` and `outcome`, not by the exit code. `result.value` is what the workflow returned; for `review-change`, it is `{ "findings": [...] }`.
6. A worktree run can leave its worktree and branch behind (the output names the path). Tell the user; removing them is their call.

A workflow never pushes, opens a pull request, or posts a comment. Whether to publish its result is the user's decision.
