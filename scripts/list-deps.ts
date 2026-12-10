// 対象のリポジトリの直の依存の名前と版を、追跡しているマニフェスト（package.json、pyproject.toml の [project] の dependencies、go.mod の require）から取り、
// 変更が触ったコードのファイル（INPUTS_DIFF の差分のファイルの diff --git の行）が読み込んでいる物に印を付ける。対象のリポジトリの作業ツリーで動く。
// 依存は、世の中の解き方を探すときの、最初に見る相手である。どの依存がこの種類の問題に関わるかは、AI が選ぶ。マニフェストが 1 つも無ければ、空の一覧と、訳を notes に返す。
import { readFileSync } from "node:fs";
import { literal } from "./names";

type Dep = { name: string; version: string; ecosystem: string };
const diff = readFileSync(process.env.INPUTS_DIFF || fail("INPUTS_DIFF is not set."), "utf8");
function fail(why: string): never {
  throw new Error(`list-deps: ${why}`);
}
process.chdir(Bun.spawnSync(["git", "rev-parse", "--show-toplevel"]).stdout.toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const tracked = Bun.spawnSync(["git", "ls-files", "--", "package.json", "*/package.json", "pyproject.toml", "*/pyproject.toml", "go.mod", "*/go.mod"]).stdout.toString().split("\n").filter(Boolean);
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
const go = (text: string): Dep[] =>
  [...text.matchAll(/^\s*(?:require\s+)?([a-z0-9.-]+\.[a-z]+\/\S+)\s+(v\S+)/gm)].map(([, name, version]) => ({ name: name as string, version: version as string, ecosystem: "go" }));
const read = (file: string): Dep[] => {
  const text = readFileSync(file, "utf8");
  return file.endsWith("package.json") ? npm(text) : file.endsWith("pyproject.toml") ? python(text) : go(text);
};
const all = tracked.flatMap(read);
const deps = all.filter((dep, i) => all.findIndex((d) => d.name === dep.name) === i);
const touched = [...diff.matchAll(/^diff --git a\/(\S+) b\//gm)].map(([, file]) => file as string).filter((file) => /\.(py|[cm]?[jt]sx?|go)$/.test(file));
const code = touched.map((file) => (Bun.file(file).size > 0 ? readFileSync(file, "utf8") : "")).join("\n");
const imported = (dep: Dep) => {
  const e = literal(dep.ecosystem === "pypi" ? dep.name.replace(/-/g, "_") : dep.name);
  return new RegExp(dep.ecosystem === "pypi" ? `^\\s*(from|import)\\s+${e}\\b` : `["']${e}(/[^"']*)?["']`, "m").test(code);
};
const notes = tracked.length === 0 ? ["No manifest (package.json, pyproject.toml, go.mod) is tracked, so no dependency is listed."] : [];
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ deps: deps.map((dep) => ({ ...dep, imported_by_touched: imported(dep) })), notes }));
