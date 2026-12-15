// Archon を入れる。使い方: bun <arsenal>/engine/launch/install-archon.ts（何をするかと、失敗の出し方は docs/specs/launch.md の「版の確認」）
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const exe = process.platform === "win32" ? ".exe" : ""; // Archon は Windows 向けを archon-windows-<CPU>.exe の名前で配る。Windows は、.exe が無いと実行できない。
const name = `archon-${process.platform.replace("win32", "windows")}-${process.arch}${exe}`;
try {
  const [tag, , ...sums] = readFileSync(join(import.meta.dir, "../../ARCHON_VERSION"), "utf8").split("\n");
  const [dir, tmp, archon] = [join(homedir(), ".local/bin"), join(homedir(), `.local/bin/.archon.${process.pid}.tmp`), join(homedir(), `.local/bin/archon${exe}`)];
  // 置く先に、この版より新しい Archon があれば、置き換えない（訳は docs/specs/launch.md の「版の確認」）。動かない物は、置き換えずに止まる。
  const said = existsSync(archon) ? Bun.spawnSync([archon, "--version"], { stdout: "pipe" }).stdout.toString() : "";
  const installed = said.match(/^Archon CLI v(\S+)/m)?.[1];
  if (installed && Bun.semver.order(installed, tag.slice(1)) > 0)
    throw new Error(`${archon} is v${installed}, newer than ${tag}; nothing installed. Use the newer arsenal (reload plugins), or remove ${archon} first`);
  const want = sums.find((line) => line.endsWith(`  ${name}`))?.split(" ")[0];
  if (!want) throw new Error(`ARCHON_VERSION has no SHA-256 for ${name}`);
  const res = await fetch(`https://github.com/coleam00/Archon/releases/download/${tag}/${name}`, { signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new Error(`download of ${name} ${tag} failed: HTTP ${res.status}`);
  const body = await res.bytes();
  const got = new Bun.CryptoHasher("sha256").update(body).digest("hex");
  if (got !== want) throw new Error(`SHA-256 of ${name} is ${got}, but ARCHON_VERSION pins ${want}; nothing installed`);
  // 実行ごとに別の一時の名前で書いてから付け替える。途中で止まっても、同時に打っても、照合していない物を archon にしない。
  mkdirSync(dir, { recursive: true });
  writeFileSync(tmp, body, { mode: 0o755 });
  renameSync(tmp, archon);
  console.log(`installed archon ${tag} to ${archon}`);
  if (Bun.which("archon") !== archon) console.log(`archon on PATH is ${Bun.which("archon") ?? "missing"}; put ${dir} first in PATH`);
} catch (error) {
  console.error(`install-archon: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
