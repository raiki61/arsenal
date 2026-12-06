// リポジトリの検査。定義は、下の rules の配列だけに書く。
// 例外は、検査そのものが調べられない場合の報告（調べる場所が git の管理下にない、ファイルを読めない）で、
// これは定義ではないので、末尾の check に直接書いてある。
// 使い方: bun lint/rules.ts（どこから実行しても、このリポジトリのルートを調べる）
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
// 複数の定義が、同じ事実を根拠にしている。
const spread =
  "旧ファクトリーは、Archon に依存する書き方が全体に広がり、Archon の変更に追従できなくなった。プロンプトでは、Archon の記法が 107 ファイル、895 か所にあり、記法の 1 つが廃止されたとき、数十ファイルが読み込めなくなった。";
const TS = /\.ts$/;
const SOURCE = /(?<!\.test)\.ts$/; // 行数は、テストを除いて数える
const CODE = /(?<!\.test)\.(ts|json)$/; // 禁止する語と行数の検査で使う。テストは、禁止する語を例として書くことがあるので除く
const CODE_WITH_TESTS = /\.(ts|json)$/; // 区画に置いてよい形の検査で使う。テストも置いてよい
const JSON_FILE = /\.json$/;
const NODE_OUTPUT = "\\$[A-Za-z_][A-Za-z0-9_-]*\\.output";
const MD = /\.md$/;

const content = (dir: string, allow: RegExp, what: string): Rule => ({
  id: "content-is-not-code",
  dir,
  allow,
  message: `${dir}/ に、${what} 以外のファイルがある。理由: 内容の区画には文書とデータだけを置き、コードを置かない。`,
  note: "直し方: コードは core/ に移す。Archon から呼ぶ薄いスクリプトなら .archon/ に置く。",
  fact: "旧ファクトリーは、プロンプトやスキーマと同じ場所に、コードを置いていた。",
  premise: `${dir}/ を ${what} 以外の形式で持つと決めたら見直す。`,
  added,
});
const code = (dir: string, allow: RegExp, what: string): Rule => ({
  id: "code-is-typescript",
  dir,
  allow,
  message: `${dir}/ に、${what} 以外のファイルがある。理由: コードの検査（行数、参照の向き）は、TypeScript だけを見る。ほかの言語で書くと、検査をすり抜ける。`,
  note: "直し方: コードは .ts で書く。",
  fact: "この検査を構文の道具で書いていたとき、道具が見ない書き方が、検査をすり抜けた（検査を入れた PR のレビューで見つかった）。",
  premise: "コードの検査を、ほかの言語にも広げたら外せる。",
  added,
});
const noHoles = (dir: string): Rule => ({
  id: "facet-no-holes",
  dir,
  files: MD,
  forbid: new RegExp(`\\{\\{|\\{%|\\$INPUTS|\\$ARGUMENTS|\\$ARTIFACTS_DIR|${NODE_OUTPUT}|@import|@include`),
  message:
    "プロンプトに入れる文（ファセット、実行環境の注意、レビュー観点）に、値を入れる記号か、ほかのファイルの取り込みがある。理由: 記号があると、ファイルを読んだだけでは AI に渡る文が分からず、人がレビューして直せない。",
  note: "直し方: 値は前のステップの出力として渡し、ここには固定の文だけを書く。",
  fact: spread,
  premise:
    "仮の見張りである。テンプレートの書き方を教える文（例の中の {{ や $INPUTS）も止めてしまう。Archon の変数のうち、$LOOP_PREV や $USER_MESSAGE などは止められない。組み立て処理に、記号を置き換える機能を作らず、「ファセットの本文が、変わらずにプロンプトに入る」をテストで確かめるようにしたら外す。",
  added,
});
// 仮の見張り。止めるのは、うっかり書いた参照だけである。
const isolation = "仮の見張りである。「ほかの区画を消した状態で、型検査とテストが通る」を CI で確かめるようにしたら外す。";

export const rules: Rule[] = [
  content("facets", MD, "Markdown"),
  content("runtime-notes", MD, "Markdown"),
  content("criteria", MD, "Markdown"),
  content("schemas", JSON_FILE, "JSON"),
  content("steps", JSON_FILE, "JSON"),
  code("core", CODE_WITH_TESTS, "TypeScript と JSON"),
  code("launch", /\.(ts|json|ya?ml)$/, "TypeScript、JSON、YAML"), // YAML は、Archon に渡す設定（archon-config.yaml）
  code(".archon", /\.(ts|json|ya?ml|md)$/, "TypeScript、JSON、YAML、Markdown"),
  {
    id: "core-no-runtime-names",
    dir: "core",
    files: CODE,
    forbid: /\bINPUTS_|\$INPUTS|ARTIFACTS_DIR|\bARCHON_|CLAUDE_CONFIG_DIR|CLAUDE_CODE_/,
    message: "core/ に、Archon か Claude Code に固有の名前がある。理由: core は Archon も Claude Code も知らないコードで、Archon なしでテストできる状態を保つ。",
    note: "直し方: その値は .archon/ のスクリプトか launch/ で読み、引数として core に渡す。",
    fact: spread,
    premise: isolation,
    added,
  },
  {
    id: "core-no-upward-import",
    dir: "core",
    files: TS,
    forbid: /["'`](\.{1,2}\/)+(\.archon|launch|lint)[/"'`]/, // 相対パスでの参照だけを見る。語そのもの（"lint" など）は止めない
    message: "core/ が、ほかの区画（.archon/、launch/、lint/）のパスを参照している。理由: 参照の向きは .archon → core の 1 方向で、逆向きを許すと core を切り出せなくなる。",
    note: "直し方: .archon/ の側から core を呼ぶ形にする。共通で要る処理は core に置く。",
    fact: spread,
    premise: isolation,
    added,
  },
  {
    id: "config-dir-not-set",
    dir: ".archon",
    files: /./,
    forbid: /CLAUDE_CONFIG_DIR/,
    message:
      ".archon/ に、Claude Code の設定フォルダの指定（CLAUDE_CONFIG_DIR）がある。理由: 設定フォルダは呼び出し元が決める。arsenal の中で替えると、呼び出し元のログインが AI のステップから見えなくなる。",
    note: "直し方: この記述を消す。設定フォルダは呼び出し元が決め、arsenal の中では替えない（docs/specs/launch.md の 3 章）。",
    fact: "呼び出し元の個人の指示ファイルが、AI のステップに読み込まれていた（docs/trials.md の検証 1）。",
    premise: "呼び出し元の設定が AI のステップに混ざらないことを、Archon が自分で保証するようになったら外せる。",
    added,
  },
  noHoles("facets"),
  noHoles("runtime-notes"),
  noHoles("criteria"),
  {
    id: "prompt-no-node-names",
    dir: ".archon",
    files: MD,
    forbid: new RegExp(NODE_OUTPUT),
    message: "プロンプトの本文に、前のステップの名前を使った変数（$名前.output）がある。理由: ステップの名前を本文に書くと、そのプロンプトは、その名前のステップを持つワークフローでしか使えなくなる。",
    note: "直し方: 値は YAML の with: で渡し、本文では $INPUTS でまとめて受け取る。長い内容は、ファイルに書いてパスを渡す。",
    fact: spread,
    premise: "プロンプトをすべて内容の区画（facets/）に移し、.archon/ にプロンプトを置かなくなったら外せる。",
    added,
  },
  {
    id: "assemble-stays-small",
    dir: "core/assemble",
    files: SOURCE,
    maxLines: 200,
    per: "dir",
    message: "core/assemble/ の合計が 200 行を超えた。理由: 組み立て処理は、並べることだけを行う。育つと、条件による出し分けや固定の文が入り込む。",
    note: "直し方: 足した処理を、ポリシーのファセットか Archon の機能に移せないかを先に調べる。ファイルを分けても、合計で数える。行を詰めて通さない。",
    fact: "旧ファクトリーは、もっともらしい理由でオプションと構造を 1 つずつ足し続け、減らす力が働かなかった。",
    premise: "組み立て処理をやめるか、別のリポジトリに切り出したら外せる。",
    added,
  },
  {
    id: "launch-stays-small",
    dir: "launch",
    files: SOURCE,
    maxLines: 100,
    per: "dir",
    message: "launch/ のコードの合計が 100 行を超えた。理由: 起動スクリプトは、環境を整えて Archon に渡すだけの部品に保つ。",
    note: "直し方: 足した処理を、Archon の設定でできないかを先に調べる。ファイルを分けても、合計で数える。行を詰めて通さない。",
    fact: "旧ファクトリーは、起動の処理でホームディレクトリまで向け直し、鍵の保管場所の探索や git の設定の扱いなど、周辺の処理が増えた。",
    premise: "起動スクリプトをやめたら外せる。",
    added,
  },
  {
    id: "wrapper-stays-thin",
    dir: ".archon",
    files: SOURCE,
    maxLines: 40,
    per: "file",
    message:
      ".archon/ の中のスクリプトが、1 本で 40 行を超えた。理由: 実行ツールのアダプターのスクリプトは、Archon から届いた値をコアに渡すだけの薄いものに保つ。ここに処理があると、Archon の版を上げるたびに壊れる。",
    note: "直し方: 計算、判断、整形の処理を core/ に移し、ここからは呼ぶだけにする。",
    fact: spread,
    premise: "実行ツールを Archon に固定し、実行ツールのアダプターとコアを分けないと決めたら外せる。ワークフローの YAML の中に直接書いた処理は、数えない。",
    added,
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
  const errors = check(join(import.meta.dir, ".."));
  for (const error of errors) console.error(error);
  process.exit(errors.length > 0 ? 1 : 0);
}
