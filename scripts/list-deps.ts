// 対象のリポジトリの直の依存の名前と版を、追跡しているマニフェスト（package.json、pyproject.toml の [project] の dependencies、go.mod の require）から取る。対象のリポジトリの作業ツリーで動く。
// 依存は、外の検索に名前と版が出るので、世の中で公開された物だけを並べる: 版がローカル、VCS、workspace の形の物と、追跡しているマニフェスト自身の名前の物は外し、外した数を notes に書く。マニフェストが 1 つも無いときも、訳を notes に書く。
import { readFileSync } from "node:fs";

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
const go = (text: string): Dep[] =>
  [...text.matchAll(/^\s*(?:require\s+)?([a-z0-9.-]+\.[a-z]+\/\S+)\s+(v\S+)/gm)].map(([, name, version]) => ({ name: name as string, version: version as string, ecosystem: "go" }));
const read = (file: string, text: string): Dep[] => (file.endsWith("package.json") ? npm(text) : file.endsWith("pyproject.toml") ? python(text) : go(text));
const ownName = (file: string, text: string): string | undefined =>
  file.endsWith("package.json") ? JSON.parse(text).name : /^name\s*=\s*"([^"]+)"|^module\s+(\S+)/m.exec(text)?.find((m, i) => i > 0 && m);
process.chdir(Bun.spawnSync(["git", "rev-parse", "--show-toplevel"]).stdout.toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const tracked = Bun.spawnSync(["git", "ls-files", "--", "package.json", "*/package.json", "pyproject.toml", "*/pyproject.toml", "go.mod", "*/go.mod"]).stdout.toString().split("\n").filter(Boolean);
const texts = tracked.map((file) => [file, readFileSync(file, "utf8")] as const);
const all = texts.flatMap(([file, text]) => read(file, text));
const own = texts.map(([file, text]) => ownName(file, text));
const local = (dep: Dep) => own.includes(dep.name) || /^(file:|link:|workspace:|portal:|git|github:|https?:|\.|\/|~\/)|@\s*(file|git|https?)[:+]/.test(dep.version);
const deps = all.filter((dep, i) => all.findIndex((d) => d.name === dep.name) === i && !local(dep));
const hidden = all.filter(local).length;
const notes = [
  ...(tracked.length ? [] : ["No manifest (package.json, pyproject.toml, go.mod) is tracked, so no dependency is listed."]),
  ...(hidden ? [`${hidden} local, VCS or own dependencies are left out.`] : []),
];
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ deps, notes }));
