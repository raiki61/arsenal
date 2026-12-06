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
// 検査の形は 4 つだけにする。足す前に、この 4 つで書けないかを調べる。
//   allow    そのディレクトリに置いてよいファイルの形を決め、それ以外を失敗させる
//   forbid   ファイルの全文に、その語が出たら失敗させる
//   maxLines 行数の上限（per: "dir" は合計、"file" は 1 本ごと）
//   across   ファイルをまたいで、解釈した後の構造を比べ、違反の場所を返す。ほかの 3 つは 1 ファイルずつ見るので、
//            2 つのファイルの食い違い（YAML とスキーマなど）を書けないため、足した。
//            使ってよいのは、ファイルをまたぐ比較だけである。1 ファイルで書ける検査は、ほかの 3 つで書く
// adapter: true の定義は、dir に加えて、実行ツールのアダプターのほかのディレクトリにも当てる。
// どのディレクトリがアダプターかは、archon-plugin.json（ワークフローのフォルダと手順書の置き場の正本）から求める（adapterDirs）。
// forbid が全文を見るのは、構文の種類（識別子、文字列、コメントなど）を並べて見る形だと、
// 並べ忘れた種類の書き方がすり抜けるためである。構文を見る道具を使っていたときに、実際に起きた。
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Meta = { id: string; message: string; note: string; fact: string; premise: string; added: string };
// 形は、1 つの定義に 1 つだけ書ける。2 つ書くと、片方が調べられないままになるので、型で止める。
// across は、git が管理するファイルの一覧と、ファイルを読む関数を受け取り、違反の場所を返す。読めないファイルは、read が報告して undefined を返す。
type Across = (files: string[], read: (file: string) => string | undefined) => string[];
type Shape =
  | { allow: RegExp; files?: never; forbid?: never; maxLines?: never; across?: never }
  | { files: RegExp; forbid: RegExp; allow?: never; maxLines?: never; across?: never }
  | { files: RegExp; maxLines: number; per: "dir" | "file"; allow?: never; forbid?: never; across?: never }
  | { across: Across; allow?: never; files?: never; forbid?: never; maxLines?: never };
export type Rule = Meta & { dir: string; adapter?: true } & Shape;

const added = "2026-12-06";
// 複数の定義が、同じ事実を根拠にしている。
const spread =
  "旧ファクトリーは、Archon に依存する書き方が全体に広がり、Archon の変更に追従できなくなった。プロンプトでは、Archon の記法が 107 ファイル、895 か所にあり、記法の 1 つが廃止されたとき、数十ファイルが読み込めなくなった。";
const SOURCE = /(?<!\.test)\.ts$/; // 行数は、テストを除いて数える
const JSON_FILE = /\.json$/;
const NODE_OUTPUT = "\\$[A-Za-z_][A-Za-z0-9_-]*\\.output";
const MD = /\.md$/;

const content = (dir: string, allow: RegExp, what: string): Rule => ({
  id: "content-is-not-code",
  dir,
  allow,
  message: `${dir}/ に、${what} 以外のファイルがある。理由: 内容の区画には文書とデータだけを置き、コードを置かない。`,
  note: "直し方: コードは core/ に移す。Archon から呼ぶ薄いスクリプトなら .shared/scripts/ に置く。",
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

// archon-plugin.json の読み方。ワークフローのフォルダ（entrypoints）と手順書の置き場（skill）の正本である。
type Plugin = { entrypoints?: Record<string, string>; skill?: { path?: string } };
const plugin = (files: string[], read: (file: string) => string | undefined): Plugin =>
  files.includes("archon-plugin.json") ? ((parseJson(read("archon-plugin.json")) as Plugin | undefined) ?? {}) : {};
// 実行ツールのアダプターのディレクトリ。.archon と .shared は Archon が名前を決めた場所で、ほかは archon-plugin.json が宣言する。
const adapterDirs = (files: string[], read: (file: string) => string | undefined): string[] => {
  const declared = plugin(files, read);
  const paths = [...Object.values(declared.entrypoints ?? {}), declared.skill?.path ?? ""];
  return [...new Set([".archon", ".shared", ...paths.map((path) => path.split("/")[0] ?? "").filter(Boolean)])];
};
const parseJson = (text: string | undefined): unknown => (text === undefined ? undefined : JSON.parse(text));
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
// スキーマのどこかの properties のキーを、入れ子まで集める。
const fieldNames = (schema: unknown): string[] =>
  Array.isArray(schema)
    ? schema.flatMap(fieldNames)
    : isObject(schema)
      ? Object.entries(schema).flatMap(([key, value]) => [...(key === "properties" && isObject(value) ? Object.keys(value) : []), ...fieldNames(value)])
      : [];
const schemaOf = (id: string) => `schemas/${id}.output.schema.json`;

// ワークフローの YAML の output_format と、schemas/ のスキーマ（正本）を、解釈した後の構造で比べる（docs/specs/prompt-assembly.md の 8 章）。
const formatsMatch: Across = (files, read) => {
  const where: string[] = [];
  for (const yaml of Object.values(plugin(files, read).entrypoints ?? {})) {
    const text = read(yaml);
    if (text === undefined) continue;
    const nodes = (Bun.YAML.parse(text) as { nodes?: { id: string; output_format?: unknown }[] }).nodes ?? [];
    for (const node of nodes) {
      const schema = files.includes(schemaOf(node.id)) ? parseJson(read(schemaOf(node.id))) : undefined;
      const isAiStep = files.includes(`steps/${node.id}.json`);
      if ((schema !== undefined || isAiStep) && !Bun.deepEquals(node.output_format, schema)) where.push(`${yaml}（${node.id}）`);
    }
  }
  return where;
};

// 出力契約のファセットの「- `名前`:」の行に書いたフィールド名が、そのステップのスキーマにあるかを確かめる。
// 拾うのは、この書き方の行だけにする。本文の中で触れた名前まで拾うと、例や説明の語で誤って失敗するため。
const CONTRACT_FIELD = /^- `([^`]+)`:/;
const contractsMatch: Across = (files, read) => {
  const where: string[] = [];
  for (const file of files.filter((name) => /^steps\/[^/]+\.json$/.test(name))) {
    const step = parseJson(read(file));
    if (!isObject(step) || typeof step.output_contract !== "string") continue;
    const contract = `facets/output-contracts/${step.output_contract}.md`;
    const text = files.includes(contract) ? read(contract) : undefined;
    if (text === undefined) continue;
    const schema = schemaOf(file.slice("steps/".length, -".json".length));
    const names = files.includes(schema) ? fieldNames(parseJson(read(schema))) : [];
    text.split("\n").forEach((line, index) => {
      const name = line.match(CONTRACT_FIELD)?.[1];
      if (name !== undefined && !names.includes(name)) where.push(`${contract}:${index + 1}`);
    });
  }
  return where;
};

// 部品（出力契約を除く）の中の `…` の語が、値の名前（ステップ定義の inputs と、schemas/ のどれかのプロパティ名）かを確かめる。
// 拾うのは `…` で囲んだ語だけで、「.」と「[]」で区切った各部を比べる（`change.diff_path` など）。地の文の語は拾わない。
const PARTS = /^(facets\/(personas|knowledge|policies|instructions)\/|criteria\/|runtime-notes\/).*\.md$/;
const partsNameNoInput: Across = (files, read) => {
  const names = new Set([
    ...files.filter((file) => /^schemas\/[^/]+\.json$/.test(file)).flatMap((file) => fieldNames(parseJson(read(file)))),
    ...files
      .filter((file) => /^steps\/[^/]+\.json$/.test(file))
      .flatMap((file) => {
        const step = parseJson(read(file));
        return isObject(step) && Array.isArray(step.inputs) ? step.inputs.filter((name): name is string => typeof name === "string") : [];
      }),
  ]);
  const where: string[] = [];
  for (const file of files.filter((name) => PARTS.test(name))) {
    (read(file) ?? "").split("\n").forEach((line, index) => {
      const spans = [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? "");
      if (spans.some((span) => span.split(/[.[\]]/).some((part) => names.has(part)))) where.push(`${file}:${index + 1}`);
    });
  }
  return where;
};

export const rules: Rule[] = [
  content("facets", MD, "Markdown"),
  content("runtime-notes", MD, "Markdown"),
  content("criteria", MD, "Markdown"),
  content("schemas", JSON_FILE, "JSON"),
  content("steps", JSON_FILE, "JSON"),
  code("core", /(\.(ts|json)|\/bun\.lock)$/, "TypeScript、JSON、bun.lock"), // 置いてよい形には、テストも含める。bun.lock は、core を独立したパッケージにするため
  code("launch", /\.(ts|json|ya?ml)$/, "TypeScript、JSON、YAML"), // YAML は、Archon に渡す設定（config/archon-config.yaml）
  { ...code(".shared", /\.(ts|json|ya?ml|md)$/, "TypeScript、JSON、YAML、Markdown"), adapter: true }, // YAML はワークフローの定義、Markdown は入口の手順書
  {
    id: "config-dir-not-set",
    dir: ".shared",
    adapter: true,
    files: /./,
    forbid: /CLAUDE_CONFIG_DIR/,
    message:
      "実行ツールのアダプターに、Claude Code の設定フォルダの指定（CLAUDE_CONFIG_DIR）がある。理由: 設定フォルダは呼び出し元が決める。arsenal の中で替えると、呼び出し元のログインが AI のステップから見えなくなる。",
    note: "直し方: この記述を消す。設定フォルダは呼び出し元が決め、arsenal の中では替えない（docs/specs/launch.md の 3 章）。",
    fact: "起動スクリプトが設定フォルダを専用の場所に向け直していたときは、呼び出し元のログインが使えず、認証を渡す仕組みを arsenal が持つことになった（docs/design.md の「全体構成」の、分ける理由）。",
    premise: "Claude Code が、設定とログインを別の場所に持つようになったら見直す。",
    added,
  },
  noHoles("facets"),
  noHoles("runtime-notes"),
  noHoles("criteria"),
  {
    id: "output-format-matches-schema",
    dir: "schemas",
    across: formatsMatch,
    message:
      "ワークフローの YAML の output_format が、schemas/<ノード id>.output.schema.json と一致しない（AI のステップなら、スキーマが無い）。理由: 同じ形を 2 か所に書くので、片方だけを直すと、Archon が確かめる形と、arsenal が正本とする形が食い違う。",
    note: "直し方: schemas/ のスキーマを正本として、YAML の output_format を同じ内容に直す。AI のステップには、スキーマのファイルを置く（docs/specs/prompt-assembly.md の 8 章）。",
    fact: "旧ファクトリーは、ステップの出力の形を、YAML とプロンプトとコードに別々に書き、片方だけが直されて食い違った。この仕様の 8 章は、同じ形を YAML とスキーマの 2 か所に書く作りにした。",
    premise: "Archon が、output_format にスキーマのファイルを指定できるようになったら外せる。",
    added,
  },
  {
    id: "contract-fields-in-schema",
    dir: "facets/output-contracts",
    across: contractsMatch,
    message:
      "出力契約のファセットの「- `名前`:」の行に書いたフィールド名が、そのステップのスキーマ（schemas/<ステップ名>.output.schema.json）に無い。理由: AI が、スキーマに無い名前で答えようとする。",
    note: "直し方: スキーマを正本として、フィールド名を合わせる。フィールドの説明は「- `名前`: 説明」の行で書く。",
    fact: "前の試作（PR #14）は、指摘のフィールド名を、プロンプトと output_format の 2 か所に手で書いた。名前を diff から diff_path に替えるときも、2 か所を手で直した。",
    premise: "出力契約の文を、スキーマから機械で作るようにしたら外せる。",
    added,
  },
  {
    id: "parts-name-no-input",
    dir: "facets",
    across: partsNameNoInput,
    message:
      "部品（ペルソナ、ナレッジ、ポリシー、インストラクション、レビュー観点、実行環境の注意）に、値の名前（ステップ定義の inputs か、schemas/ のプロパティ名）が `…` で書いてある。理由: 部品が入力の名前と形を知ると、その名前で値を渡すステップでしか使えなくなる（docs/specs/prompt-assembly.md の 3.1）。",
    note: "直し方: 入力に当たる言い方（「入力」の節にある物、名前が _path で終わる値はファイル）に書き直す。値の意味は、値を作るステップがスキーマの description とファイルの側に持たせる。出力のフィールド名は、出力契約の部品に書く。",
    fact: "1 本目のワークフローの手順の部品が、入力の名前とフィールド名（change、change.diff_path、change.base、change.fork）と、入力の出どころ（基準のブランチ、git）で書かれ、差分を change という名前で渡すステップでしか使えなかった（PR #20 のレビューで、持ち主が指摘した）。",
    premise: "部品を、特定のステップだけで使う物と決めたら外す。地の文で名前に触れる書き方は止められない。",
    added: "2026-12-07",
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
    dir: ".shared",
    adapter: true,
    files: SOURCE,
    maxLines: 40,
    per: "file",
    message:
      "実行ツールのアダプターの中のスクリプトが、1 本で 40 行を超えた。理由: 実行ツールのアダプターのスクリプトは、Archon から届いた値をコアに渡すだけの薄いものに保つ。ここに処理があると、Archon の版を上げるたびに壊れる。",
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
  let adapters: string[] = [];
  try {
    adapters = adapterDirs(files, read);
  } catch (error) {
    errors.add(unchecked("archon-plugin.json", `解釈できない（${error instanceof Error ? error.message : String(error)}）`, "JSON の書式を直す。"));
  }
  // adapter: true の定義は、アダプターのディレクトリごとに 1 件ずつ当てる。
  const expanded = rules.flatMap((rule) => (rule.adapter ? [...new Set([rule.dir, ...adapters])].map((dir) => ({ ...rule, dir })) : [rule]));
  for (const rule of expanded) {
    const report = (where: string) => errors.add(`${where}: error[${rule.id}]: ${rule.message}\n = ${rule.note}`);
    const all = files.filter((file) => file.startsWith(`${rule.dir}/`));
    if (rule.across !== undefined) {
      try {
        for (const where of rule.across(files, read)) report(where);
      } catch (error) {
        errors.add(unchecked(rule.dir, `比べるファイルを解釈できない（${error instanceof Error ? error.message : String(error)}）`, "YAML か JSON の書式を直す。"));
      }
      continue;
    }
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
