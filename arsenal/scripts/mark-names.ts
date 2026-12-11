// 変更が作る仕組みの一覧（INPUTS_OUTLINE。仕組み、目的、手段）から、番号を付けた依頼の行と、対象の名前と、手段の語を返す。対象のリポジトリの作業ツリーで動く。
// 対象の名前は、作業ツリーのフォルダの名と origin の持ち主と名前（形によらず全部）と、行と目的の文の中の識別子のうち対象が定めた物: 追跡しているか新しいファイルのパス（とその後ろの部分と各段の名）、
//   文書を除くファイルのコメントでない行の定義の形（def、class、const など、行の頭のキーか代入、SQL の CREATE）。行に書かれた世の中の製品や標準の名前を数えないため（移す元で、データベースの名前が数えられ、言い直しが 3 回差し戻されて落ちた）。
// 仕組みが 1 つも無ければ、比べる物が無いので、AI の書いた訳を添えて失敗させる。git が失敗したら、名前が無いと読まずに失敗させる（どちらも方式設計書の「設計の考え方」の 3。失敗に数えないのは、grep の 1「当たり無し」と remote get-url の 2「origin が無い」だけ）。
import { basename } from "node:path";
import { identifiers, literal, meansWords } from "./names";
import { repoRoot } from "./tree-hash";

type Outline = { purpose: string; means: string[]; mechanisms: { mechanism: string; premise: string }[]; none_reason: string };
const outline: Outline = JSON.parse(process.env.INPUTS_OUTLINE || "null") ?? fail("INPUTS_OUTLINE is not set.");
function fail(why: string): never {
  throw new Error(`mark-names: ${why}`);
}
if (outline.mechanisms.length === 0) fail(`the change has no mechanism to compare (${outline.none_reason || "no reason given"}).`);
const git = (args: string[], ok = [0]) => {
  const run = Bun.spawnSync(["git", ...args]);
  return ok.includes(run.exitCode) ? run.stdout.toString() : fail(`git ${args[0]} failed: ${run.stderr.toString().trim()}`);
};
const root = repoRoot();
process.chdir(root); // ls-files と grep は今いるフォルダの下しか見ないので、根に移る
const lines = outline.mechanisms.map((m, i) => ({ n: i + 1, where: `mechanism ${i + 1}`, text: `${m.mechanism} Premise: ${m.premise}` }));
const files = git(["ls-files", "--cached", "--others", "--exclude-standard"]).split("\n").filter(Boolean);
const paths = new Set(files.flatMap((f) => f.split("/").flatMap((_, i, parts) => [parts.slice(i).join("/"), parts[i] as string])));
const url = git(["remote", "get-url", "origin"], [0, 2])
  .trim()
  .replace(/\.git$/, "");
const repo = [basename(root), ...url.split(/[/:]/).slice(-2)].filter(Boolean);
const DOCS = ["md", "mdx", "markdown", "adoc", "rst", "txt"].map((ext) => `:(exclude)*.${ext}`);
const defined = (name: string) => {
  const e = literal(name);
  const forms = [
    new RegExp(`\\b(def|class|function|func|fn|const|let|var|type|interface|enum|struct)\\s+${e}(?![\\w$])`),
    new RegExp(`^\\s*(export\\s+)?["']?${e}["']?\\s*(:|=(?!=))`),
    new RegExp(`\\bcreate\\s+(or\\s+replace\\s+)?(table|view|function|index|type|schema)\\s+(if\\s+not\\s+exists\\s+)?${e}(?![\\w$])`, "i"),
  ];
  const found = git(["grep", "--untracked", "-I", "-h", "-F", "-w", "-e", name, "--", ".", ...DOCS], [0, 1]).split("\n");
  return found.some((line) => !/^\s*(#|\/\/|\/\*|\*|--|<!--)/.test(line) && forms.some((form) => form.test(line)));
};
const own_names = [...new Set([...repo, ...[...identifiers([...lines.map((l) => l.text), outline.purpose].join("\n"))].filter((name) => paths.has(name) || defined(name))])].sort();
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ lines, purpose: outline.purpose, means: outline.means, own_names, means_words: meansWords(outline.means) }));
