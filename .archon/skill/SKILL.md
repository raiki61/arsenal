---

name: arsenal
description: Run an arsenal weapon (a named workflow, such as review-change) on the repository you are working in, and read its result as JSON. Use when the user asks to run an arsenal weapon, for example "review this change with arsenal".
---

# Run an arsenal weapon

`<arsenal>` below is `${CLAUDE_SKILL_DIR}/../..`, the arsenal checkout this skill lives in. Run every command from the repository the weapon should work on.

1. Check the tools. Run `bun --version`. If it fails, tell the user that arsenal needs bun (<https://bun.sh/>) and stop. Do not install it. The next command checks Archon itself.
2. Pick the weapon. The weapons are the workflows under `<arsenal>/.archon/workflows/arsenal/`. Read what one does with `bun <arsenal>/launch/arsenal.ts workflow list <name> --full --cwd <arsenal>`.
3. Start it: `bun <arsenal>/launch/arsenal.ts workflow run <name> --detach --json`. Keep `runId`. If `ok` is false, show `error` to the user and stop.
   - By default, the weapon runs in a new worktree cut from the base branch. Add `--from <branch>` to start from a branch; uncommitted changes are not in it.
   - Add `--no-worktree` to run on the working tree as it is, uncommitted changes included. Do not edit files until the run ends.
4. Wait: `bun <arsenal>/launch/arsenal.ts workflow wait <runId> --json`. It returns when the run ends or asks a question. For a question, read it with `bun <arsenal>/launch/arsenal.ts workflow attention --json`, show the options and the recommendation to the user, and answer with `bun <arsenal>/launch/arsenal.ts workflow respond <runId> <option-id> "<comment>"` only after the user decides. Then wait again.
5. Read the result: `bun <arsenal>/launch/arsenal.ts workflow result <runId> --project-of <runId> --json`. Judge it by `status` and `outcome`, not by the exit code. `result.value` is what the weapon returned.
6. A worktree run can leave its worktree and branch behind (the output names the path). Tell the user; removing them is their call.

A weapon never pushes, opens a pull request, or posts a comment. Whether to publish its result is the user's decision.
