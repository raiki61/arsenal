// 起動のときの展開。人が見る置き場（workflows/、steps/、facets/、tests/、engine/scripts/）から、Archon が読める平らなパックを作る。
// 中身は変えず、写すだけである。対応と、展開先の名前、消す時期の理由は、docs/specs/launch.md の 3 章が正本。
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const KEEP_MS = 24 * 60 * 60 * 1000; // 使われずにこの時間が過ぎた展開先を消す
type Entry = [path: string, body: Buffer];
const NAME = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.yaml$/; // パックの入口の名前の決まり（英小文字、数字、ハイフン）

// 置き場のフォルダが無ければ、readdirSync が止める（空のパックを黙って作らないため）。無くてよいのは tests/ だけである。
const files = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => statSync(join(dir, file)).isFile());

// workflows/ と steps/ には、<名前>.yaml だけを 1 段で置く。それ以外を黙って写さずに済ませないよう、止める。
const yamls = (repo: string, dir: string): [string, Buffer][] =>
  files(join(repo, dir)).map((file) => {
    const name = file.match(NAME)?.[1];
    if (name === undefined) throw new Error(`${dir}/${file} is not <name>.yaml (lowercase letters, digits, hyphens)`);
    return [name, readFileSync(join(repo, dir, file))];
  });

// 答えの例（workflow test の fixtures）。tests/workflows/<名前>/ と tests/steps/<名前>/ の下を、そのワークフローかステップの fixtures/ へ写す。
// それ以外の場所のファイルは、止める。
const fixtures = (repo: string, owners: Record<string, string[]>): Entry[] =>
  (existsSync(join(repo, "tests")) ? files(join(repo, "tests")) : []).map((file) => {
    const [kind = "", name = "", ...rest] = file.split("/");
    if (rest.length === 0 || !owners[kind]?.includes(name)) throw new Error(`tests/${file} is not under tests/workflows/<name>/ or tests/steps/<name>/ of an existing workflow or step`);
    return [`${kind === "steps" ? "step-" : ""}${name}/fixtures/${rest.join("/")}`, readFileSync(join(repo, "tests", file))];
  });

// 展開した物の、パックの根からのパスと、中身。パスの順に並べる（ハッシュを、読んだ順によらず同じにするため）。
function layout(repo: string): Entry[] {
  const workflows = yamls(repo, "workflows");
  const steps = yamls(repo, "steps");
  const copy = (from: string, to: string) => files(join(repo, from)).map((file): Entry => [`${to}/${file}`, readFileSync(join(repo, from, file))]);
  const entrypoints = Object.fromEntries(workflows.map(([name]) => [name, `${name}/${name}.yaml`]));
  const manifest = { schemaVersion: 1, kind: "workflow-pack", name: "arsenal", description: "arsenal workflows", entrypoints };
  const all: Entry[] = [
    ...workflows.map(([name, body]): Entry => [`${name}/${name}.yaml`, body]),
    // ステップのファイル名にも step- を付ける。ワークフローと同じ名前だと、Archon が、ファイル名の重なりで読み込みを止める。
    ...steps.map(([name, body]): Entry => [`step-${name}/step-${name}.yaml`, body]),
    ...fixtures(repo, { workflows: workflows.map(([name]) => name), steps: steps.map(([name]) => name) }),
    ...copy("facets", "facets"),
    ...copy("engine/scripts", ".shared/scripts"),
    ["archon-plugin.json", Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)],
  ];
  all.sort(([a], [b]) => (a < b ? -1 : 1));
  // 2 つの置き場が同じパスに写ると、片方が黙って消える（例: workflows/step-a.yaml と steps/a.yaml）。
  const twice = all.find(([path], i) => i > 0 && all[i - 1]?.[0] === path);
  if (twice !== undefined) throw new Error(`two files expand to ${twice[0]}`);
  return all;
}

// 展開して、展開先のパスを返す。parent は、展開先を並べる親フォルダ（起動スクリプトは ~/.arsenal/packs を渡す）。
export function expand(repo: string, parent: string): string {
  const tree = layout(repo);
  const hash = createHash("sha256");
  // 展開のコード自身も入れる。入れないと、展開の仕方を変えても、古い展開先が使われる。
  for (const [path, body] of [...tree, ["", readFileSync(import.meta.path)] as Entry]) hash.update(`${path}\0${body.length}\0`).update(body);
  const name = hash.digest("hex").slice(0, 16);
  const target = join(parent, name);
  const aside = (kind: string) => join(parent, `.${kind}-${randomBytes(8).toString("hex")}`);
  const gone = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";
  const now = new Date();
  try {
    utimesSync(target, now, now); // 使った時刻を残す。古い展開先は、この時刻で判定する
  } catch (error) {
    if (!gone(error)) throw error;
  }
  // 時刻を残した後に在るかを見る。別の起動が、残す前の古い時刻を見て消していたら、作り直す。
  if (!existsSync(target)) {
    // 別の場所に作ってから、名前を付け替える。途中で止まっても、ハッシュの名前の展開先は、出来上がった物だけになる。
    const tmp = aside("tmp");
    try {
      for (const [path, body] of tree) {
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
  // 古い展開先は、別の名前へ付け替えてから消す（消す途中で止まっても、欠けた物がハッシュの名前で残らない）。
  // 消せなくても、今回の展開先は出来ているので止めず、標準エラーに出す。
  for (const entry of readdirSync(parent)) {
    const stat = statSync(join(parent, entry), { throwIfNoEntry: false }); // 別の起動が、同時に消していることがある
    if (entry === name || stat === undefined || now.getTime() - stat.mtimeMs <= KEEP_MS) continue;
    try {
      const trash = aside("del");
      renameSync(join(parent, entry), trash);
      rmSync(trash, { recursive: true, force: true });
    } catch (error) {
      if (!gone(error)) console.error(`expand: cannot remove ${join(parent, entry)}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return target;
}
