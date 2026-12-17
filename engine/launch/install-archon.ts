// Archon を入れる。使い方: bun <arsenal>/engine/launch/install-archon.ts（何をするかと、失敗の出し方は docs/specs/launch.md の「版の確認」）
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const exe = process.platform === "win32" ? ".exe" : ""; // Archon は Windows 向けを archon-windows-<CPU>.exe の名前で配る。Windows は、.exe が無いと実行できない。
// 版ごとに別の名前で置き、起動スクリプトは PATH を引かずに、自分の固定した版のここを動かす。会話に残った古い arsenal の写しと新しい写しが、互いの版を上書きしないため（方式設計書の「バージョンの固定」）。
export const archonPath = (tag: string) => join(homedir(), ".arsenal/bin", `archon-${tag}${exe}`);

if (import.meta.main) {
  const name = `archon-${process.platform.replace("win32", "windows")}-${process.arch}${exe}`;
  try {
    const [tag = "", , ...sums] = readFileSync(join(import.meta.dir, "../../ARCHON_VERSION"), "utf8").split("\n");
    const want = sums.find((line) => line.endsWith(`  ${name}`))?.split(" ")[0];
    if (!want) throw new Error(`ARCHON_VERSION has no SHA-256 for ${name}`);
    const res = await fetch(`https://github.com/coleam00/Archon/releases/download/${tag}/${name}`, { signal: AbortSignal.timeout(300_000) });
    if (!res.ok) throw new Error(`download of ${name} ${tag} failed: HTTP ${res.status}`);
    const body = await res.bytes();
    const got = new Bun.CryptoHasher("sha256").update(body).digest("hex");
    if (got !== want) throw new Error(`SHA-256 of ${name} is ${got}, but ARCHON_VERSION pins ${want}; nothing installed`);
    // 実行ごとに別の一時の名前で書いてから付け替える。途中で止まっても、同時に打っても、照合していない物を置かない。
    const archon = archonPath(tag);
    const tmp = join(archon, "..", `.archon.${process.pid}.tmp`);
    mkdirSync(join(archon, ".."), { recursive: true });
    writeFileSync(tmp, body, { mode: 0o755 });
    renameSync(tmp, archon);
    console.log(`installed archon ${tag} to ${archon}`);
  } catch (error) {
    console.error(`install-archon: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
