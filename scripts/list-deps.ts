// 対象のリポジトリの直の依存の名前と版を、追跡しているマニフェスト（package.json、pyproject.toml の [project] の dependencies、go.mod の require）から取る。対象のリポジトリの作業ツリーで動く。
// 依存は、外の検索に名前と版が出るので、次の物を外し、外した数を notes に書く: 版がローカル、VCS、workspace、別名（npm:）の形の物、追跡しているマニフェスト自身の名前の物、go.mod で置き換えた（replace）物と、間接の（// indirect）物。
// 私的な登録所から入れた依存は、版が普通の形なので見分けられず、外さない。マニフェストが 1 つも無いときと、pyproject.toml から 1 つも読めないときも、訳を notes に書く。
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
const replaced = (text: string) => [...text.matchAll(/^\s*(?:replace\s+)?(\S+)(?:\s+v\S+)?\s+=>/gm)].map(([, name]) => name as string);
const go = (text: string): Dep[] =>
  [...text.matchAll(/^\s*(?:require\s+)?([a-z0-9.-]+\.[a-z]+\/\S+)\s+(v\S+)[ \t]*$/gm)].map(([, name, version]) => ({ name: name as string, version: version as string, ecosystem: "go" }));
const read = (file: string, text: string): Dep[] => (file.endsWith("package.json") ? npm(text) : file.endsWith("pyproject.toml") ? python(text) : go(text));
const ownName = (file: string, text: string): string | undefined =>
  file.endsWith("package.json") ? JSON.parse(text).name : /^name\s*=\s*"([^"]+)"|^module\s+(\S+)/m.exec(text)?.find((m, i) => i > 0 && m);
process.chdir(Bun.spawnSync(["git", "rev-parse", "--show-toplevel"]).stdout.toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const tracked = Bun.spawnSync(["git", "ls-files", "--", "package.json", "*/package.json", "pyproject.toml", "*/pyproject.toml", "go.mod", "*/go.mod"]).stdout.toString().split("\n").filter(Boolean);
const texts = tracked.map((file) => [file, readFileSync(file, "utf8")] as const);
const all = texts.flatMap(([file, text]) => read(file, text));
const own = texts.flatMap(([file, text]) => [ownName(file, text), ...(file.endsWith("go.mod") ? replaced(text) : [])]);
const local = (dep: Dep) => own.includes(dep.name) || /^(file:|link:|workspace:|portal:|npm:|git|github:|https?:|\.|\/|~\/)|@\s*(file|git|https?)[:+]/.test(dep.version);
const deps = all.filter((dep, i) => all.findIndex((d) => d.name === dep.name) === i && !local(dep));
const hidden = all.filter(local).length;
const notes = [
  ...(tracked.length ? [] : ["No manifest (package.json, pyproject.toml, go.mod) is tracked, so no dependency is listed."]),
  ...(hidden ? [`${hidden} local, VCS, aliased, replaced or own dependencies are left out.`] : []),
  ...texts.filter(([file, text]) => file.endsWith("pyproject.toml") && read(file, text).length === 0).map(([file]) => `${file}: no dependency could be read from [project] dependencies.`),
];
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ deps, notes }));
