// マニフェスト 1 つ（package.json、pyproject.toml の [project] の dependencies、go.mod の require）から、直の依存の名前と版を読む関数。Archon が script: で呼ぶ物ではない（共有の関数）。
import { readFileSync } from "node:fs";

export type Dep = { name: string; version: string; ecosystem: string };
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
export const read = (file: string): Dep[] => {
  const text = readFileSync(file, "utf8");
  return file.endsWith("package.json") ? npm(text) : file.endsWith("pyproject.toml") ? python(text) : go(text);
};
