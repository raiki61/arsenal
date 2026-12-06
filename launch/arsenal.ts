import { readFileSync } from "node:fs";
import { join } from "node:path";
import { claudeEnv, syncSettings } from "./claude";
import { fail } from "./fail";

const repo = join(import.meta.dir, "..");
const env = claudeEnv();

// 版を確かめてから、専用フォルダに書く。版が違うときは、何も変えずに止める。
const pinned = readFileSync(join(repo, "ARCHON_VERSION"), "utf8").split("\n")[0];
let installed: string | undefined;
try {
  installed = Bun.spawnSync(["archon", "--version"], { env })
    .stdout.toString()
    .match(/^Archon CLI (v\S+)/m)?.[1];
} catch (error) {
  fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but archon cannot run: ${error instanceof Error ? error.message : String(error)}`);
}
if (installed !== pinned) fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but the installed archon is ${installed ?? "unknown"}`);
syncSettings(repo);

// 呼び出し元の引数の後ろ（`--` があれば、その前）に足す。Archon は、重なったオプションの後ろの値を使い、`--` の後ろはオプションとして読まない。
const args = process.argv.slice(2);
if (args[0] === "workflow" && args[1] === "run") {
  const end = args.indexOf("--");
  args.splice(end < 0 ? args.length : end, 0, "--workflow-source", repo, "--config", join(repo, "launch/archon-config.yaml"));
}
const child = Bun.spawn(["archon", ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
