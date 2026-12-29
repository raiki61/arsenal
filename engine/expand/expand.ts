// 起動のときの展開。人が見る置き場（arsenal/）から、Archon が読める平らなパックを作る。置き場は写し、Archon に渡す設定は 2 つのファイルの字をつなげる。読むのは置き場と engine/assemble/、engine/launch/archon-config.yaml、書くのは展開先だけ。
// 対応、止める場合、展開先の名前、作り方と消し方の理由は、docs/specs/launch.md の「環境変数、向け直す場所、展開」が正本。
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";

const KEEP_MS = 24 * 60 * 60 * 1000; // 使われずにこの時間が過ぎた展開先を消す
type Entry = [path: string, body: Buffer];
const byPath = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : 1);
export const ARSENAL = "arsenal"; // 置き場の全部を入れる根のフォルダ。下の PLACE（ワークフロー、ステップ、部品の置き場のフォルダの名前。tests/ の下のフィクスチャのフォルダも同じ名前）は、どれもこの中。検査、ひな形、流れの図、入口のスキルもここから引く。
// 展開先の部品のフォルダも、同じ名前にする。展開先で単独で動く組み立てのコード（engine/assemble/）だけは、その名前を字で持つ。
export const PLACE = { workflow: "weapons", step: "components", material: "prompts" } as const;
// 部品の 1 段目のフォルダ（置き場）。この並びが正本である（日本語の呼び方は用語集の部品、置き場ごとの決まりは方式設計書の「置き場と依存の向き」）。
export const KINDS = ["core", "adapters", "flows"] as const;
export const NAME = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.yaml$/; // パックの入口の名前の決まり（英小文字、数字、ハイフン）。ひな形（engine/scaffold/）も使う

// エディターや OS が作るファイル（. で始まる名前、~ で終わる名前）は、拾わない。
const ignored = (file: string) => file.split("/").some((part) => part.startsWith(".") || part.endsWith("~"));
const walk = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).map((file) => file.replaceAll(sep, "/")); // 区切りは、OS によらず / にそろえる（Windows では \ で返る）
const files = (dir: string): string[] => (existsSync(dir) ? walk(dir).filter((file) => !ignored(file) && statSync(join(dir, file)).isFile()) : []);

export const SCRIPTS = ".shared/scripts"; // 展開先で、script: の名前のコードが置かれる所（Archon の文書の guides/script-nodes.md）
// 道具 look（arsenal/scripts/look.ts）を起動する MCP の設定。ステップの mcp: は、この名前で書く。
// Archon は、相対パスを対象のリポジトリの中でしか探さないので、写すときに、展開先の絶対パスに替える（Archon の文書 guides/mcp-servers.md の「Optional Servers」）。Archon が、パックの中の設定を相対パスで読むようになったら、替えなくてよい。
export const LOOK = ".config/look.json";
export const STEP = "step-"; // ステップの名前の頭に要る字。ひな形（engine/scaffold/）も使う
// ステップの名前の頭（prefix）を求めるのは、ファイル名、name:、include:、展開先を 1 つの名前にするため。
const yamls = (repo: string, dir: string, prefix = "") =>
  files(join(repo, dir)).map((file): [name: string, body: Buffer] => {
    const name = file.match(NAME)?.[1];
    if (!name?.startsWith(prefix)) throw new Error(`${ARSENAL}/${dir}/${file} is not ${prefix}<name>.yaml (lowercase letters, digits, hyphens)`);
    return [name, readFileSync(join(repo, dir, file))];
  });

const yamlIn = (dir: string) => `${dir}/${dir}.yaml`;

const fixtures = (repo: string, owners: Record<string, string[]>): Entry[] =>
  files(join(repo, "tests")).map((file) => {
    const [kind = "", name = "", ...rest] = file.split("/");
    if (rest.length === 0 || !owners[kind]?.includes(name))
      throw new Error(`${ARSENAL}/tests/${file} is not under ${ARSENAL}/tests/${PLACE.workflow}/<name>/ or ${ARSENAL}/tests/${PLACE.step}/${STEP}<name>/ of an existing workflow or step`);
    return [`${name}/fixtures/${rest.join("/")}`, readFileSync(join(repo, "tests", file))];
  });

// パスの順に並べるのは、ハッシュを、読んだ順によらず同じにするため。
function layout(repo: string, place = join(repo, ARSENAL)): Entry[] {
  const workflows = yamls(place, PLACE.workflow).sort(byPath); // 入口の並びを、読んだ順によらず同じにする
  if (workflows.length === 0) throw new Error(`${ARSENAL}/${PLACE.workflow}/ has no <name>.yaml`);
  const steps = yamls(place, PLACE.step, STEP);
  const copy = (from: string, to: string) => files(join(repo, from)).map((file): Entry => [`${to}/${file}`, readFileSync(join(repo, from, file))]);
  const entrypoints = Object.fromEntries(workflows.map(([name]) => [name, yamlIn(name)]));
  const manifest = { schemaVersion: 1, kind: "workflow-pack", name: "arsenal", description: "arsenal workflows", entrypoints };
  const all: Entry[] = [
    ...workflows.map(([name, body]): Entry => [yamlIn(name), body]),
    ...steps.map(([name, body]): Entry => [yamlIn(name), body]),
    ...fixtures(place, { [PLACE.workflow]: workflows.map(([name]) => name), [PLACE.step]: steps.map(([name]) => name) }),
    ...copy(`${ARSENAL}/${PLACE.material}`, PLACE.material),
    ...copy("engine/assemble", SCRIPTS),
    ...copy(`${ARSENAL}/scripts`, SCRIPTS),
    ["archon-plugin.json", Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)],
    [".config/run-config.yaml", Buffer.from([`${ARSENAL}/aliases.yaml`, "engine/launch/archon-config.yaml"].map((file) => readFileSync(join(repo, file), "utf8")).join("\n"))],
  ];
  all.sort(byPath);
  const twice = all.find(([path], i) => i > 0 && all[i - 1]?.[0] === path);
  if (twice !== undefined) throw new Error(`two files expand to ${twice[0]}`);
  return all;
}

// parent は、展開先を並べる親フォルダ。
export function expand(repo: string, parent: string): string {
  const tree = layout(repo);
  const hash = createHash("sha256");
  for (const [path, body] of [...tree, ["", readFileSync(import.meta.path)] as Entry]) hash.update(`${path}\0${body.length}\0`).update(body);
  const name = hash.digest("hex").slice(0, 16);
  const target = join(parent, name);
  const aside = (kind: string) => join(parent, `.${kind}-${randomBytes(8).toString("hex")}`);
  const gone = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";
  const now = new Date();
  try {
    utimesSync(target, now, now); // 使った時刻を残す
  } catch (error) {
    if (!gone(error)) throw error;
  }
  // 時刻を残した後に在るかを見る。別の起動が、残す前の時刻を見て消していたら、作り直す。
  if (!existsSync(target)) {
    const tmp = aside("tmp");
    const server = { look: { command: "bun", args: [join(target, SCRIPTS, "look.ts")] } };
    const placed = tree.map(([path, body]): Entry => [path, path.startsWith(STEP) ? Buffer.from(body.toString().replaceAll(`path: ${LOOK}`, `path: ${JSON.stringify(join(target, LOOK))}`)) : body]);
    try {
      for (const [path, body] of [...placed, [LOOK, Buffer.from(JSON.stringify(server))] as Entry]) {
        mkdirSync(dirname(join(tmp, path)), { recursive: true });
        writeFileSync(join(tmp, path), body);
      }
      renameSync(tmp, target);
    } catch (error) {
      if (!existsSync(target)) throw error; // 同じ中身を、別の起動が先に作り終えていたら、そちらを使う
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  const removeStale = (entry: string) => {
    const stat = statSync(join(parent, entry), { throwIfNoEntry: false }); // 別の起動が、同時に消していることがある
    if (entry === name || stat === undefined || now.getTime() - stat.mtimeMs <= KEEP_MS) return;
    try {
      const trash = aside("del");
      renameSync(join(parent, entry), trash);
      rmSync(trash, { recursive: true, force: true });
    } catch (error) {
      if (!gone(error)) console.error(`expand: cannot remove ${join(parent, entry)}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  for (const entry of readdirSync(parent)) removeStale(entry);
  return target;
}
