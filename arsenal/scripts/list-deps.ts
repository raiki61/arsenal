// 対象のリポジトリの直の依存の名前と版を、変えたファイルに近い、追跡しているマニフェスト（package.json、pyproject.toml の [project] の dependencies、go.mod の require）から取る。対象のリポジトリの作業ツリーで動く。
// 受け取るのは、変更の差分のファイルのパス（INPUTS_DIFF_PATH。前置きが a/ と b/ の、git の unified diff）。
// 変えたファイルから根まで上のフォルダへ辿り、その道にあるマニフェスト（近いマニフェスト）だけを読む。モノレポで、変更と関わらない横のパッケージの依存を混ぜないためである。パスを辿るだけなので、言語によらない。
//   いちばん近い 1 つで止めずに根まで読むのは、ワークスペースの根に置いた依存（下のパッケージのコードも読み込む）を落とさないためである。
//   差分から変えたパスを 1 つも読めなければ、失敗させる（読み違いを、近いマニフェストが無いのと混ぜないため）。
//   近いマニフェストに挙げる依存が 1 つも無ければ（無いか、空か、外す物だけ）、追跡している全部のマニフェストから取る。どちらから取ったかを notes に書く。
// 版は、マニフェストに書かれた字のままで、ロックファイルは読まない（読み方が言語とロックファイルの形ごとに違い、範囲の版のせいで違う文書を引いた事実は無い。開発ルールの「実際に困った事実があるときだけ足す」）。
// 依存は、外の検索に名前と版が出るので、次の物を外し、外した数を notes に書く: 版がローカル、VCS、workspace、別名（npm:）の形の物、追跡しているマニフェスト自身の名前の物、go.mod で置き換えた（replace）物。
// go.mod の間接の（// indirect）物は、読まない（数えない）。
// 私的な登録所から入れた依存は、版が普通の形なので見分けられず、外さない。マニフェストが 1 つも無いときと、pyproject.toml から 1 つも読めないときも、訳を notes に書く。
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { changedPaths } from "./change-diff";
import { git, repoRoot } from "./tree-hash";

type Dep = { name: string; version: string; ecosystem: string };
const KEYS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
const npm = (text: string): Dep[] => {
  const json = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
  return KEYS.flatMap((key) => Object.entries(json[key] ?? {})).map(([name, version]) => ({ name, version, ecosystem: "npm" }));
};
const python = (text: string): Dep[] => {
  const project = text.split(/^\[/m).find((part) => part.startsWith("project]")) ?? "";
  const list = project.match(/^dependencies\s*=\s*\[([\s\S]*?)\]\s*$/m)?.[1] ?? "";
  return [...list.matchAll(/["']([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*([^"']*)["']/g)].map(([, name, spec]) => ({ name: name as string, version: (spec ?? "").trim(), ecosystem: "pypi" }));
};
const replaced = (text: string) => [...text.matchAll(/^\s*(?:replace\s+)?(\S+)(?:\s+v\S+)?\s+=>/gm)].map(([, name]) => name as string);
const go = (text: string): Dep[] =>
  [...text.matchAll(/^\s*(?:require\s+)?([a-z0-9.-]+\.[a-z]+\/\S+)\s+(v\S+)[ \t]*$/gm)].map(([, name, version]) => ({ name: name as string, version: version as string, ecosystem: "go" }));
const read = (file: string, text: string): Dep[] => (file.endsWith("package.json") ? npm(text) : file.endsWith("pyproject.toml") ? python(text) : go(text));
const ownName = (file: string, text: string): string | undefined =>
  file.endsWith("package.json") ? JSON.parse(text).name : /^name\s*=\s*"([^"]+)"|^module\s+(\S+)/m.exec(text)?.find((m, i) => i > 0 && m);
const diffPath = process.env.INPUTS_DIFF_PATH ?? "";
process.chdir(repoRoot()); // ls-files は今いるフォルダの下しか見ないので、根に移る
if (diffPath === "") throw new Error("list-deps: INPUTS_DIFF_PATH is not set. Pass the path of the diff file.");
const MANIFESTS = ["package.json", "pyproject.toml", "go.mod"];
const tracked = git(["ls-files", "--", ...MANIFESTS.flatMap((file) => [file, `*/${file}`])])
  .toString()
  .split("\n")
  .filter(Boolean);
const texts = new Map(tracked.map((file) => [file, readFileSync(file, "utf8")] as const));
const own = [...texts].flatMap(([file, text]) => [ownName(file, text), ...(file.endsWith("go.mod") ? replaced(text) : [])]);
const local = (dep: Dep) => own.includes(dep.name) || /^(file:|link:|workspace:|portal:|npm:|git|github:|https?:|\.|\/|~\/)|@\s*(file|git|https?)[:+]/.test(dep.version);
// start のフォルダから根まで上へ辿り、追跡しているマニフェストのパスを並べる。
const above = (start: string): string[] => {
  const found: string[] = [];
  for (let dir = start; ; dir = dirname(dir)) {
    found.push(...MANIFESTS.map((file) => (dir === "." ? file : `${dir}/${file}`)).filter((path) => texts.has(path)));
    if (dir === ".") return found;
  }
};
const touched = [...changedPaths(readFileSync(diffPath, "utf8"))];
if (touched.length === 0) throw new Error("list-deps: no changed path could be read from the diff file, so the manifests near the change cannot be chosen.");
// 深い（変えたファイルに近い）物を先に並べる。同じ名前の依存が 2 つのマニフェストにあれば、近いほうの版を残す。
const depth = (path: string) => path.split("/").length;
const near = [...new Set(touched.flatMap((path) => above(dirname(path))))].sort((a, b) => depth(b) - depth(a) || a.localeCompare(b));
const fallback = !near.some((file) => read(file, texts.get(file) as string).some((dep) => !local(dep)));
const chosen = fallback ? tracked : near;
const all = chosen.flatMap((file) => read(file, texts.get(file) as string));
const deps = all.filter((dep, i) => all.findIndex((d) => d.name === dep.name) === i && !local(dep));
const hidden = all.filter(local).length;
const notes = [
  ...(tracked.length ? [] : ["No manifest (package.json, pyproject.toml, go.mod) is tracked, so no dependency is listed."]),
  ...(tracked.length && !fallback ? [`Dependencies come from the manifests on the way from the changed files up to the root: ${near.join(", ")}.`] : []),
  ...(tracked.length && fallback
    ? [`The manifests on the way from the changed files up to the root (${near.join(", ") || "none"}) list no dependency, so these are the dependencies of every tracked manifest (${tracked.length}).`]
    : []),
  ...(hidden ? [`${hidden} local, VCS, aliased, replaced or own dependencies are left out.`] : []),
  ...chosen.filter((file) => file.endsWith("pyproject.toml") && read(file, texts.get(file) as string).length === 0).map((file) => `${file}: no dependency could be read from [project] dependencies.`),
];
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ deps, notes }));
