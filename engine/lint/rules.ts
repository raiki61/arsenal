// リポジトリの検査。定義は、下の rules の配列だけに書く。
// 例外は、検査そのものが調べられない場合の報告（調べる場所が git の管理下にない、ファイルを読めない）で、
// これは定義ではないので、末尾の check に直接書いてある。
// 使い方: bun engine/lint/rules.ts（どこから実行しても、このリポジトリのルートを調べる）
//
// 定義に書くこと（理由は docs/rules.md の「検査の書き方」）
//   message  何に違反したかと、理由（1 行）
//   note     直し方（1 行）
//   fact     根拠にした事実。実際に何が起きたか（docs/rules.md の 1.1）
//   premise  前提。何が起きたら、この検査を外せるか
//   added    入れた日
//
// 検査の形は 3 つだけにする。足す前に、この 3 つで書けないかを調べる。
//   allow    そのディレクトリに置いてよいファイルの形を決め、それ以外を失敗させる
//   forbid   ファイルの全文に、その語が出たら失敗させる
//   maxLines 行数の上限（per: "dir" は合計、"file" は 1 本ごと）
// forbid が全文を見るのは、構文の種類（識別子、文字列、コメントなど）を並べて見る形だと、
// 並べ忘れた種類の書き方がすり抜けるためである。構文を見る道具を使っていたときに、実際に起きた。
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Meta = { id: string; message: string; note: string; fact: string; premise: string; added: string };
// 形は、1 つの定義に 1 つだけ書ける。2 つ書くと、片方が調べられないままになるので、型で止める。
type Shape =
  | { allow: RegExp; files?: never; forbid?: never; maxLines?: never }
  | { files: RegExp; forbid: RegExp; allow?: never; maxLines?: never }
  | { files: RegExp; maxLines: number; per: "dir" | "file"; allow?: never; forbid?: never };
export type Rule = Meta & { dir: string } & Shape;

const added = "2026-12-06";
const addedForLayout = "2026-12-08"; // 置き場を分けたとき（issue #23）
// 複数の定義が、同じ事実と直し方を使う。
const grew = "arsenal の前の設計で、部品を並べるだけの組み立てが、値の仕分け、確かめ、字数の上限を持って 137 行に育った（issue #23）。";
const notSplit = "ファイルを分けても、合計で数える。行を詰めて通さない。";
const SOURCE = /(?<!\.test)\.ts$/; // 行数は、テストを除いて数える

const configDir = (dir: string): Rule => ({
  id: "config-dir-not-set",
  dir,
  files: /./,
  forbid: /CLAUDE_CONFIG_DIR/,
  message:
    "ワークフロー、ステップ、そこから呼ぶスクリプトに、Claude Code の設定フォルダの指定（CLAUDE_CONFIG_DIR）がある。理由: 設定フォルダは呼び出し元が決める。arsenal の中で替えると、呼び出し元のログインが AI のステップから見えなくなる。",
  note: "直し方: この記述を消す。設定フォルダは呼び出し元が決め、arsenal の中では替えない（docs/specs/launch.md の 3 章）。",
  fact: "起動スクリプトが設定フォルダを専用の場所に向け直していたときは、呼び出し元のログインが使えず、認証を渡す仕組みを arsenal が持つことになった（docs/design.md の「全体構成」の、分ける理由）。",
  premise: "Claude Code が、設定とログインを別の場所に持つようになったら見直す。",
  added,
});

export const rules: Rule[] = [
  {
    id: "content-is-not-code",
    dir: "facets",
    allow: /\.md$/,
    message: "facets/ に、Markdown 以外のファイルがある。理由: facets/ には AI に渡す文だけを置き、コードを置かない。",
    note: "直し方: コードは engine/ に置く。",
    fact: "旧ファクトリーは、プロンプトやスキーマと同じ場所に、コードを置いていた。",
    premise: "facets/ を Markdown 以外の形式で持つと決めたら見直す。",
    added,
  },
  {
    id: "code-is-typescript",
    dir: "engine",
    allow: /\.(ts|json)$|^engine\/launch\/archon-config\.yaml$/, // YAML は、Archon に渡す設定の 1 本だけ
    message:
      "engine/ に、TypeScript、JSON 以外のファイル（Archon に渡す設定の YAML を除く）がある。理由: コードの検査（行数、外部のパッケージの読み込み）は、TypeScript だけを見る。ほかの言語で書くと、検査をすり抜ける。",
    note: "直し方: コードは .ts で書く。",
    fact: "この検査を構文の道具で書いていたとき、道具が見ない書き方が、検査をすり抜けた（検査を入れた PR のレビューで見つかった）。",
    premise: "コードの検査を、ほかの言語にも広げたら外せる。",
    added,
  },
  configDir("workflows"),
  configDir("steps"),
  configDir("engine/scripts"),
  {
    id: "scripts-no-packages",
    dir: "engine/scripts",
    files: SOURCE,
    forbid: /(?:\bfrom|\bimport|\brequire)\s*\(?\s*["'`](?!node:|archon:|\.\/(?!\.\.))/,
    message: "engine/scripts/ が、外部のパッケージを読み込んでいる。理由: 展開先にも、Archon が写すコピーにも node_modules は無く、対象のリポジトリによって実行時に失敗する。",
    note: "直し方: 標準の機能（node: で始まる物）と、engine/scripts/ の中のファイルだけで書く。Archon が渡す archon:script は使ってよい（Archon の文書の guides/script-nodes.md）。",
    fact: "外部のパッケージが解決できるかは、bun の自動の導入と、作業の対象のリポジトリの側の bun の設定に左右され、対象によって失敗した（docs/trials.md の検証 11）。",
    premise: "Archon が、パックの依存のパッケージを入れるようになったら外せる。",
    added: addedForLayout,
  },
  {
    id: "launch-stays-small",
    dir: "engine/launch",
    files: SOURCE,
    maxLines: 100,
    per: "dir",
    message: "engine/launch/ のコードの合計が 100 行を超えた。理由: 起動スクリプトは、環境を整えて Archon に渡すだけの部品に保つ。",
    note: `直し方: 足した処理を、Archon の設定でできないかを先に調べる。${notSplit}`,
    fact: "旧ファクトリーは、起動の処理でホームディレクトリまで向け直し、鍵の保管場所の探索や git の設定の扱いなど、周辺の処理が増えた。",
    premise: "起動スクリプトをやめたら外せる。",
    added,
  },
  {
    id: "expand-stays-small",
    dir: "engine/expand",
    files: SOURCE,
    maxLines: 100,
    per: "dir",
    message: "engine/expand/ のコードの合計が 100 行を超えた。理由: 展開は、置き場から Archon の読める形へ写すだけの処理に保つ。育つと、中身の書き換えや条件による出し分けが入り込む。",
    note: `直し方: 足した処理を、置き場の決まりか Archon の機能に移せないかを先に調べる。${notSplit}`,
    fact: `旧ファクトリーは、もっともらしい理由でオプションと構造を 1 つずつ足し続け、減らす力が働かなかった。${grew}`,
    premise: "Archon が、ワークフロー、ステップ、部品を分けた置き場を、そのまま読めるようになったら外せる（Archon の issue #7302）。",
    added: addedForLayout,
  },
  {
    id: "scripts-stay-thin",
    dir: "engine/scripts",
    files: SOURCE,
    maxLines: 40,
    per: "file",
    message:
      "engine/scripts/ の中のスクリプトが、1 本で 40 行を超えた。理由: ステップから呼ぶスクリプトは、部品を並べる、合否を判定するなど、1 つの役目だけに保つ。AI への文の組み立てに判断や整形が入ると、プロンプトを読んでも AI に渡る物が分からなくなる。",
    note: "直し方: AI への文に関わる判断は、部品（facets/）か Archon の機能に移す。役目が 2 つあるなら、スクリプトを分ける。",
    fact: grew,
    premise: "ステップから呼ぶスクリプトが要らなくなったら外せる。",
    added: addedForLayout,
  },
];

const countLines = (text: string) => (text === "" ? 0 : text.replace(/\n$/, "").split("\n").length);

// 調べるのは、git が管理するファイルだけである。管理に入れていないファイルまで拾うと、
// OS やエディターが作るファイル（.DS_Store、.swp など）で、手元だけ失敗する。新しいファイルは、git add してから調べる。
// 失敗したときは、git のエラーの文を返す。
function tracked(root: string): { files: string[] } | { error: string } {
  const git = Bun.spawnSync(["git", "-C", root, "ls-files", "-z"]);
  if (git.exitCode !== 0) return { error: git.stderr.toString().trim() };
  // 手元で消して、git にまだ伝えていないファイルは、一覧に残るので除く。切れたリンクは残す（読めないファイルとして報告する）。
  const onDisk = (file: string) => {
    try {
      return lstatSync(join(root, file), { throwIfNoEntry: false }) !== undefined;
    } catch {
      return false; // 途中のディレクトリが、ファイルに置き換わっている
    }
  };
  // マージの衝突の間は、同じファイルが複数回返るので、重複を除く。
  return { files: [...new Set(git.stdout.toString().split("\0").filter(Boolean))].filter(onDisk) };
}

// root は、git のリポジトリのルートを渡す。途中のディレクトリを渡すと、パスが定義の dir と合わず、何も調べない。
export function check(root: string): string[] {
  const unchecked = (where: string, what: string, note: string) => `${where}: error[cannot-check]: ${what}。理由: 調べないまま通すと、違反を見逃す。\n = 直し方: ${note}`;
  const listed = tracked(root);
  if ("error" in listed) return [unchecked(root, `git で、ファイルの一覧を取れない（${listed.error}）`, "git のエラーの文に従って直す。")];
  const { files } = listed;
  const errors = new Set<string>();
  // 読めないファイル（切れたリンク、ディレクトリへのリンク）は、例外で止めずに報告する。
  const read = (file: string): string | undefined => {
    try {
      return readFileSync(join(root, file), "utf8");
    } catch {
      errors.add(unchecked(file, "ファイルを読めない", "切れたリンクや、ディレクトリへのリンクを置かない。"));
    }
  };
  for (const rule of rules) {
    const report = (where: string) => errors.add(`${where}: error[${rule.id}]: ${rule.message}\n = ${rule.note}`);
    const all = files.filter((file) => file.startsWith(`${rule.dir}/`));
    if (rule.allow !== undefined) {
      for (const file of all) if (!rule.allow.test(file)) report(file);
      continue;
    }
    const texts = all
      .filter((file) => rule.files.test(file))
      .flatMap((file) => {
        const text = read(file);
        return text === undefined ? [] : [{ file, text }];
      });
    if (rule.forbid !== undefined) {
      for (const { file, text } of texts) {
        const at = text.search(rule.forbid);
        if (at >= 0) report(`${file}:${text.slice(0, at).split("\n").length}`);
      }
    } else {
      const sizes = texts.map(({ file, text }) => ({ where: file, lines: countLines(text) }));
      const targets = rule.per === "file" ? sizes : [{ where: rule.dir, lines: sizes.reduce((sum, size) => sum + size.lines, 0) }];
      for (const { where, lines } of targets) if (lines > rule.maxLines) report(`${where}（${lines} 行）`);
    }
  }
  return [...errors];
}

if (import.meta.main) {
  const errors = check(join(import.meta.dir, "../.."));
  for (const error of errors) console.error(error);
  process.exit(errors.length > 0 ? 1 : 0);
}
