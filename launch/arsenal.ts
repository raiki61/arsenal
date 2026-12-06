import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const repo = join(import.meta.dir, "..");
// 環境変数は、呼び出し元の値をそのまま渡す。認証と Claude Code の設定フォルダは、呼び出し元が決めた物だからである（docs/specs/launch.md の 3 章）。
// 替えるのは、Archon の実行状態の置き場だけ。呼び出し元の Archon の設定と定義を、weapon に混ぜないためである。
const env = { ...process.env, ARCHON_HOME: join(homedir(), ".arsenal/archon-home") };

function fail(detail: string): never {
  console.error(`launch: version-mismatch: ${detail}`);
  process.exit(1);
}

const pinned = readFileSync(join(repo, "ARCHON_VERSION"), "utf8").split("\n")[0];
let installed: string | undefined;
try {
  installed = Bun.spawnSync(["archon", "--version"], { env })
    .stdout.toString()
    .match(/^Archon CLI (v\S+)/m)?.[1];
} catch (error) {
  fail(`ARCHON_VERSION pins ${pinned}, but archon cannot run: ${error instanceof Error ? error.message : String(error)}`);
}
if (installed !== pinned) fail(`ARCHON_VERSION pins ${pinned}, but the installed archon is ${installed ?? "unknown"}`);

// 呼び出し元の引数の後ろ（`--` があれば、その前）に足す。Archon は、重なったオプションの後ろの値を使い、`--` の後ろはオプションとして読まない。
const args = process.argv.slice(2);
if (args[0] === "workflow" && args[1] === "run") {
  const end = args.indexOf("--");
  args.splice(end < 0 ? args.length : end, 0, "--workflow-source", repo, "--config", join(repo, "launch/archon-config.yaml"));
}
const child = Bun.spawn(["archon", ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
