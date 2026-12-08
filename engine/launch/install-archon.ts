// Archon を入れる。使い方: bun <arsenal>/engine/launch/install-archon.ts（何をするかと、失敗の出し方は docs/specs/launch.md の 6 章）
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const exe = process.platform === "win32" ? ".exe" : ""; // Archon は Windows 向けを archon-windows-<CPU>.exe の名前で配る。Windows は、.exe が無いと実行できない。
const name = `archon-${process.platform === "win32" ? "windows" : process.platform}-${process.arch}${exe}`;
try {
  const [tag, , ...sums] = readFileSync(join(import.meta.dir, "../../ARCHON_VERSION"), "utf8").split("\n");
  const want = sums.find((line) => line.endsWith(`  ${name}`))?.split(" ")[0];
  if (!want) throw new Error(`ARCHON_VERSION has no SHA-256 for ${name}`);
  const res = await fetch(`https://github.com/coleam00/Archon/releases/download/${tag}/${name}`, { signal: AbortSignal.timeout(300_000) });
  if (!res.ok) throw new Error(`download of ${name} ${tag} failed: HTTP ${res.status}`);
  const body = await res.bytes();
  const got = new Bun.CryptoHasher("sha256").update(body).digest("hex");
  if (got !== want) throw new Error(`SHA-256 of ${name} is ${got}, but ARCHON_VERSION pins ${want}; nothing installed`);
  // 実行ごとに別の一時の名前で書いてから付け替える。途中で止まっても、同時に打っても、照合していない物を archon にしない。
  const [dir, tmp] = [join(homedir(), ".local/bin"), join(homedir(), `.local/bin/.archon.${process.pid}.tmp`)];
  mkdirSync(dir, { recursive: true });
  writeFileSync(tmp, body, { mode: 0o755 });
  renameSync(tmp, join(dir, `archon${exe}`));
  console.log(`installed archon ${tag} to ${join(dir, `archon${exe}`)}`);
  if (Bun.which("archon") !== join(dir, `archon${exe}`)) console.log(`archon on PATH is ${Bun.which("archon") ?? "missing"}; put ${dir} first in PATH`);
} catch (error) {
  console.error(`install-archon: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
