import { readFileSync } from "node:fs";
import { join } from "node:path";
import { claudeEnv, fail } from "./claude";

const repo = join(import.meta.dir, "..");
const env = claudeEnv(repo);

const pinned = readFileSync(join(repo, "ARCHON_VERSION"), "utf8").split("\n")[0];
const output = Bun.spawnSync(["archon", "--version"], { env }).stdout.toString();
const installed = output.match(/^Archon CLI (v\S+)/m)?.[1];
if (installed !== pinned) fail("version-mismatch", `ARCHON_VERSION は ${pinned}、インストール済みは ${installed ?? "不明"}`);

const args = process.argv.slice(2);
if (args[0] === "workflow" && args[1] === "run") {
  args.push("--workflow-source", repo, "--config", join(repo, "launch/archon-config.yaml"));
}
const child = Bun.spawn(["archon", ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
