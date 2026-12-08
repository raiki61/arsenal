// Archon を、ARCHON_VERSION に固定した版で ~/.local/bin/archon に入れる。使い方: bun <arsenal>/engine/launch/install-archon.ts
// 自分の OS と CPU の成果物を取得し、ARCHON_VERSION の SHA-256 と照合してから置く。合わなければ置かずに止まる（docs/design.md の 1.2）。
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

const fail = (detail: string): never => {
  console.error(`install-archon: ${detail}`);
  process.exit(1);
};
const [tag, , ...sums] = readFileSync(join(import.meta.dir, "../../ARCHON_VERSION"), "utf8").split("\n");
const name = `archon-${process.platform}-${process.arch}`;
const want = sums.find((line) => line.endsWith(`  ${name}`))?.split(" ")[0] ?? fail(`ARCHON_VERSION has no SHA-256 for ${name}`);
const res = await fetch(`https://github.com/coleam00/Archon/releases/download/${tag}/${name}`).catch((error) => fail(`download of ${name} ${tag} failed: ${error}`));
if (!res.ok) fail(`download of ${name} ${tag} failed: HTTP ${res.status}`);
const body = new Uint8Array(await res.arrayBuffer());
const got = new Bun.CryptoHasher("sha256").update(body).digest("hex");
if (got !== want) fail(`SHA-256 of ${name} is ${got}, but ARCHON_VERSION pins ${want}; nothing installed`);
// 一時の名前で書いてから付け替える。途中で止まっても、壊れた archon を残さない。
const dir = join(homedir(), ".local/bin");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, ".archon.tmp"), body, { mode: 0o755 });
renameSync(join(dir, ".archon.tmp"), join(dir, "archon"));
console.log(`installed archon ${tag} to ${join(dir, "archon")}`);
if (!process.env.PATH?.split(delimiter).includes(dir)) console.log(`add ${dir} to PATH`);
