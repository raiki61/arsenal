// ast-grep では表せない 2 種類の検査（置いてよいファイルの種類、行数の上限）を行う。
// 定義は下の 3 つの配列だけに書く。項目の意味は lint/rules/core.yml の冒頭と同じ。
// 使い方: bun lint/files.ts [調べるルートディレクトリ]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

type Base = { id: string; message: string; note: string; premise: string; added: string };
type Kind = Base & { dir: string; allow: RegExp };
type Budget = Base & { dir: string; maxLines: number };
type FileBudget = Base & { dir: string; match: RegExp; maxLines: number };

export const kinds: Kind[] = [
  {
    id: "content-is-not-code",
    dir: "facets",
    allow: /\.md$/,
    message: "facets/ に、Markdown 以外のファイルがある。理由: 内容の区画には文書とデータだけを置き、コードを置かない。",
    note: "直し方: コードは core/ か .archon/ に移す。",
    premise: "ファセットを Markdown 以外の形式で持つと決めたら見直す。",
    added: "2026-12-06",
  },
  {
    id: "content-is-not-code",
    dir: "checks",
    allow: /\.md$/,
    message: "checks/ に、Markdown 以外のファイルがある。理由: 内容の区画には文書とデータだけを置き、コードを置かない。",
    note: "直し方: コードは core/ か .archon/ に移す。",
    premise: "チェック観点を Markdown 以外の形式で持つと決めたら見直す。",
    added: "2026-12-06",
  },
  {
    id: "content-is-not-code",
    dir: "contracts",
    allow: /\.json$/,
    message: "contracts/ に、JSON 以外のファイルがある。理由: 内容の区画には文書とデータだけを置き、コードを置かない。",
    note: "直し方: スキーマは JSON Schema のファイルにする。検証のコードは core/ に移す。",
    premise: "スキーマを JSON 以外の形式で持つと決めたら見直す。",
    added: "2026-12-06",
  },
  {
    id: "content-is-not-code",
    dir: "steps",
    allow: /\.json$/,
    message: "steps/ に、JSON 以外のファイルがある。理由: ステップ定義はデータで書き、ステップごとの処理をコードにしない。",
    note: "直し方: ステップ定義は JSON にする。処理が要るなら core/ に 1 つだけ書く。",
    premise: "ステップ定義を JSON 以外の形式で持つと決めたら見直す。",
    added: "2026-12-06",
  },
];

export const budgets: Budget[] = [
  {
    id: "assemble-stays-small",
    dir: "core/assemble",
    maxLines: 200,
    message: "core/assemble/ の合計が 200 行を超えた。理由: 組み立て処理は、並べることだけを行う。育つと、条件による出し分けや固定の文が入り込む。",
    note: "直し方: 足した処理を、ポリシーのファセットか Archon の機能に移せないかを先に調べる。ファイルを分けても、合計で数える。",
    premise: "組み立て処理をやめるか、別のリポジトリに切り出したら外せる。",
    added: "2026-12-06",
  },
  {
    id: "launch-stays-small",
    dir: "launch",
    maxLines: 100,
    message: "launch/ のコードの合計が 100 行を超えた。理由: 起動スクリプトは、環境を整えて Archon に渡すだけの部品に保つ。",
    note: "直し方: 足した処理を、Archon の設定でできないかを先に調べる。ファイルを分けても、合計で数える。",
    premise: "起動スクリプトをやめたら外せる。",
    added: "2026-12-06",
  },
];

export const fileBudgets: FileBudget[] = [
  {
    id: "wrapper-stays-thin",
    dir: ".archon",
    match: /\.(ts|js|py|sh)$/,
    maxLines: 40,
    message: ".archon/ の中のスクリプトが、1 本で 40 行を超えた。理由: アダプターのスクリプトは、Archon から届いた値をコアに渡すだけの薄いものに保つ。ここに処理があると、Archon の版を上げるたびに壊れる。",
    note: "直し方: 計算、判断、整形の処理を core/ に移し、ここからは呼ぶだけにする。",
    premise: "実行ツールを Archon に固定し、アダプターとコアを分けないと決めたら外せる。",
    added: "2026-12-06",
  },
];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

export function check(root: string): string[] {
  const errors: string[] = [];
  const report = (where: string, rule: Base) =>
    errors.push(`${where}: error[${rule.id}]: ${rule.message}\n = ${rule.note}`);

  for (const rule of kinds) {
    for (const file of walk(join(root, rule.dir))) {
      if (!rule.allow.test(file)) report(relative(root, file), rule);
    }
  }
  for (const rule of budgets) {
    const code = walk(join(root, rule.dir)).filter((file) => !/\.(json|md)$/.test(file));
    const lines = code.reduce((sum, file) => sum + readFileSync(file, "utf8").split("\n").length, 0);
    if (lines > rule.maxLines) report(`${rule.dir}（${lines} 行）`, rule);
  }
  for (const rule of fileBudgets) {
    for (const file of walk(join(root, rule.dir)).filter((path) => rule.match.test(path))) {
      const lines = readFileSync(file, "utf8").split("\n").length;
      if (lines > rule.maxLines) report(`${relative(root, file)}（${lines} 行）`, rule);
    }
  }
  return errors;
}

if (import.meta.main) {
  const errors = check(process.argv[2] ?? ".");
  for (const error of errors) console.error(error);
  process.exit(errors.length > 0 ? 1 : 0);
}
