// Archon を入れる。使い方: bun <arsenal>/engine/launch/install-archon.ts（何をするかと、失敗の出し方は docs/specs/launch.md の「版の確認」）
// 入れる先（この写しの ARCHON_VERSION が固定した版の Archon の場所）と、その版も書き出す。起動スクリプトは、それを引いて動かす（訳は方式設計書の「バージョンの固定」）。
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const exe = process.platform === "win32" ? ".exe" : ""; // Archon は Windows 向けを archon-windows-<CPU>.exe の名前で配る。Windows は、.exe が無いと実行できない。
const [tag = "", , ...sums] = readFileSync(join(import.meta.dir, "../../ARCHON_VERSION"), "utf8").split("\n");
export const pinned = tag;
export const archon = join(homedir(), ".arsenal/bin", `archon-${tag}${exe}`);
const name = `archon-${process.platform.replace("win32", "windows")}-${process.arch}${exe}`;
const want = sums.find((line) => line.endsWith(`  ${name}`))?.split(" ")[0];
// この OS と CPU に入れられない訳。入れられるなら空。
export const unsupported = want ? "" : `ARCHON_VERSION has no SHA-256 for ${name} (it has: ${sums.flatMap((line) => line.split("  ")[1] ?? []).join(", ")})`;

if (import.meta.main) {
  const tmp = join(dirname(archon), `.archon.${process.pid}.tmp`); // 実行ごとに別の一時の名前で書いてから付け替える。途中で止まっても、同時に打っても、照合していない物を置かない。
  try {
    if (unsupported) throw new Error(unsupported);
    const res = await fetch(`https://github.com/coleam00/Archon/releases/download/${tag}/${name}`, { signal: AbortSignal.timeout(300_000) });
    if (!res.ok) throw new Error(`download of ${name} ${tag} failed: HTTP ${res.status}`);
    const body = await res.bytes();
    const got = new Bun.CryptoHasher("sha256").update(body).digest("hex");
    if (got !== want) throw new Error(`SHA-256 of ${name} is ${got}, but ARCHON_VERSION pins ${want}; nothing installed`);
    mkdirSync(dirname(archon), { recursive: true });
    writeFileSync(tmp, body, { mode: 0o755 });
    renameSync(tmp, archon);
    console.log(`installed archon ${tag} to ${archon}`);
  } catch (error) {
    rmSync(tmp, { force: true }); // 書いた後に付け替えられなかった一時のファイル（1 つの版で 100 MB を超える）を残さない
    console.error(`install-archon: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
