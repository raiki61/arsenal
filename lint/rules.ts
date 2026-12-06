// リポジトリの検査。定義は、下の rules の配列だけに書く。
// 例外は、検査そのものが調べられない場合の報告（調べる場所が git の管理下にない、ファイルや YAML を読めない）で、
// これは定義ではないので、末尾の check に直接書いてある。
// 使い方: bun lint/rules.ts [調べるルートディレクトリ]
//
// 定義に書くこと（理由は docs/rules.md の「検査の書き方」）
//   message  何に違反したかと、理由（1 行）
//   note     直し方（1 行）
//   fact     根拠にした事実。実際に何が起きたか（docs/rules.md の 1.1）
//   premise  前提。何が起きたら、この検査を外せるか
//   added    入れた日
//
// 検査の形は 4 つだけにする。足す前に、この 4 つで書けないかを調べる。
//   allow    そのディレクトリに置いてよいファイルの形を決め、それ以外を失敗させる
//   forbid   ファイルの全文に、その語が出たら失敗させる
//   maxLines 行数の上限（per: "dir" は合計、"file" は 1 本ごと）
//   node     YAML を解釈した後の、ワークフローのステップ 1 つずつを確かめる
// forbid が全文を見るのは、構文の種類（識別子、文字列、コメントなど）を並べて見る形だと、
// 並べ忘れた種類の書き方がすり抜けるためである。構文を見る道具を使っていたときに、実際に起きた。
// node が YAML を解釈するのは、書き方（1 行の形、引用符、取り込み）の違いを、解釈に任せるためである。
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Meta = { id: string; message: string; note: string; fact: string; premise: string; added: string };
type Step = Record<string, unknown>;
type Shape = { allow: RegExp } | { files: RegExp; forbid: RegExp } | { files: RegExp; maxLines: number; per: "dir" | "file" } | { files: RegExp; node: (step: Step) => boolean };
export type Rule = Meta & { dir: string } & Shape;

const added = "2026-12-06";
// 根拠にした事実のうち、複数の定義が、同じ事実を根拠にしているもの。
const spread =
  "旧ファクトリーは、Archon に依存する書き方が全体に広がり、Archon の変更に追従できなくなった。プロンプトでは、Archon の記法が 107 ファイル、895 か所にあり、記法の 1 つが廃止されたとき、数十ファイルが読み込めなくなった。";
const launcher = "旧ファクトリーは、起動の処理でホームディレクトリまで向け直し、鍵の保管場所の探索や git の設定の扱いなど、周辺の処理が増えた。";
const TS = /\.ts$/;
const SOURCE = /(?<!\.test)\.ts$/; // 行数は、テストを除いて数える
const CODE = /\.(ts|json)$/;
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
  code("core", CODE, "TypeScript と JSON"),
  code("launch", CODE, "TypeScript と JSON"),
  code(".archon", /\.(ts|json|ya?ml|md)$/, "TypeScript、JSON、YAML、Markdown"),
  {
    id: "core-no-runtime-names",
    dir: "core",
    files: CODE,
    forbid: /INPUTS|ARTIFACTS_DIR|ARCHON_|CLAUDE_CONFIG_DIR|CLAUDE_CODE_/,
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
    forbid: /["'`/](\.archon|launch|lint)[/"'`]/,
    message: "core/ が、ほかの区画（.archon/、launch/、lint/）のパスを参照している。理由: 参照の向きは .archon → core の 1 方向で、逆向きを許すと core を切り出せなくなる。",
    note: "直し方: .archon/ の側から core を呼ぶ形にする。共通で要る処理は core に置く。",
    fact: spread,
    premise: isolation,
    added,
  },
  {
    id: "launch-stands-alone",
    dir: "launch",
    files: TS,
    forbid: /["'`/](core|\.archon|lint|facets|runtime-notes|criteria|schemas|steps)[/"'`]/,
    message: "launch/ が、ほかの区画（core/、.archon/、lint/、内容の区画）のパスを参照している。理由: 起動スクリプトは、ほかの区画を参照せず、要らなくなれば消すだけで済む作りにする。",
    note: "直し方: 必要な処理は launch/ の中に書く。ワークフローに関わる処理なら、launch/ ではなく .archon/ か core/ に置く。",
    fact: "困った事実はまだ無い。起動スクリプトを、要らなくなれば消すだけで済む部品に保つ設計を、最初から守るために置いた。",
    premise: isolation,
    added,
  },
  {
    id: "config-dir-only-in-launch",
    dir: ".archon",
    files: /./,
    forbid: /CLAUDE_CONFIG_DIR/,
    message: ".archon/ に、Claude Code の設定フォルダの指定（CLAUDE_CONFIG_DIR）がある。理由: 設定フォルダを決める場所が 2 つあると、起動のしかたで AI のステップの設定が変わる。",
    note: "直し方: この記述を消す。設定フォルダは launch/ の起動スクリプトだけが決める。",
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
    id: "ai-node-needs-fresh",
    dir: ".archon",
    files: /\.ya?ml$/,
    node: (step) => (isAi(step) && step.context !== "fresh") || (isMap(step.loop) && isAi(step.loop) && step.loop.fresh_context !== true),
    message:
      "prompt: か command: を持つステップに context: fresh がないか、繰り返し（loop:）に fresh_context: true がない。理由: Archon は、書かないと前のステップや前の回の会話を引き継ぐ。arsenal は、ステップ間を値と文書ファイルだけで渡す。",
    note: "直し方: そのステップに context: fresh を足す。繰り返しなら、loop: の中に fresh_context: true を足す。",
    fact: "Archon は、書かないと前のステップの会話を引き継ぐ（docs/trials.md の検証 3）。困った事実はまだ無い。受け渡しを値と文書ファイルだけにする設計を、最初から守るために置いた。",
    premise: "Archon の既定が「新しい会話で始める」に変わったら外せる。見るのは nodes の直下のステップと loop: だけで、まとめて繰り返すノード（loop_group:）の中は見ない。",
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
    fact: launcher,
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
      ".archon/ の中のスクリプトが、1 本で 40 行を超えた。理由: アダプターのスクリプトは、Archon から届いた値をコアに渡すだけの薄いものに保つ。ここに処理があると、Archon の版を上げるたびに壊れる。",
    note: "直し方: 計算、判断、整形の処理を core/ に移し、ここからは呼ぶだけにする。",
    fact: spread,
    premise: "実行ツールを Archon に固定し、アダプターとコアを分けないと決めたら外せる。",
    added,
  },
];

const isMap = (value: unknown): value is Step => typeof value === "object" && value !== null && !Array.isArray(value);
const isAi = (step: Step) => "prompt" in step || "command" in step;
const countLines = (text: string) => text.replace(/\n$/, "").split("\n").length;

// 調べるのは、git が管理するファイルと、これから管理に入るファイルである（.gitignore に書いたものは除く）。
// ディスク上のファイルをすべて拾うと、OS が作るファイル（.DS_Store など）で、手元だけ失敗する。
function tracked(root: string): string[] | undefined {
  const git = Bun.spawnSync(["git", "-C", root, "ls-files", "-co", "--exclude-standard", "-z"]);
  if (git.exitCode !== 0) return undefined;
  // 手元で消して、git にまだ伝えていないファイルは、一覧に残るので除く。切れたリンクは残す（読めないファイルとして報告する）。
  const onDisk = (file: string) => lstatSync(join(root, file), { throwIfNoEntry: false }) !== undefined;
  return git.stdout.toString().split("\0").filter(Boolean).filter(onDisk);
}

export function check(root: string): string[] {
  const unchecked = (where: string, what: string, note: string) => `${where}: error[cannot-check]: ${what}。理由: 調べないまま通すと、違反を見逃す。\n = 直し方: ${note}`;
  const files = tracked(root);
  if (files === undefined) return [unchecked(root, "調べる場所が、git のリポジトリの中にない", "引数のパスを確かめる。")];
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
    if ("allow" in rule) {
      for (const file of all) if (!rule.allow.test(file)) report(file);
      continue;
    }
    const texts = all
      .filter((file) => rule.files.test(file))
      .flatMap((file) => {
        const text = read(file);
        return text === undefined ? [] : [{ file, text }];
      });
    if ("forbid" in rule) {
      for (const { file, text } of texts) {
        const at = text.search(rule.forbid);
        if (at >= 0) report(`${file}:${text.slice(0, at).split("\n").length}`);
      }
    } else if ("node" in rule) {
      for (const { file, text } of texts) {
        // 読めない YAML は、この検査の理由と直し方では直せないので、別の文で報告する。
        const unreadable = (why: string) => errors.add(unchecked(file, `ワークフローの YAML を読めない（${why}）`, "YAML の構文を直し、nodes を、ステップ（マップ）の配列として書く。"));
        let docs: unknown[];
        try {
          docs = [Bun.YAML.parse(text)].flat(); // 文書が複数なら配列で返るので、そろえる
        } catch (error) {
          unreadable((error as Error).message);
          continue;
        }
        for (const doc of docs) {
          // nodes を持たない YAML（Archon の設定など）は、ワークフローではないので見ない。
          const nodes = isMap(doc) ? doc.nodes : undefined;
          if (nodes === undefined) continue;
          // nodes があるのに読めない形は、調べずに通さず、失敗させる。
          if (!Array.isArray(nodes) || !nodes.every(isMap)) unreadable("nodes が、ステップの配列ではない");
          else for (const step of nodes) if (rule.node(step)) report(`${file}（ステップ ${String(step.id)}）`);
        }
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
  const errors = check(process.argv[2] ?? ".");
  for (const error of errors) console.error(error);
  process.exit(errors.length > 0 ? 1 : 0);
}
