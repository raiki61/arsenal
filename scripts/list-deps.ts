// 対象のリポジトリの直の依存の名前と版を、追跡しているマニフェスト（package.json、pyproject.toml の [project] の dependencies、go.mod の require）から取り、
// 変更が触ったコードのファイル（INPUTS_DIFF の差分のファイルの diff --git の行）が読み込んでいる物に印を付ける。対象のリポジトリの作業ツリーで動く。
// 依存は、外の検索に名前と版が出るので、世の中で公開された物だけを並べる: 版がローカル、VCS、workspace の形の物と、追跡しているマニフェスト自身の名前の物は外し、外した数を notes に書く。マニフェストが 1 つも無いときも、訳を notes に書く。
import { readFileSync } from "node:fs";
import { type Dep, read } from "./manifests";
import { literal } from "./names";

const diff = readFileSync(process.env.INPUTS_DIFF || fail("INPUTS_DIFF is not set."), "utf8");
function fail(why: string): never {
  throw new Error(`list-deps: ${why}`);
}
process.chdir(Bun.spawnSync(["git", "rev-parse", "--show-toplevel"]).stdout.toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const tracked = Bun.spawnSync(["git", "ls-files", "--", "package.json", "*/package.json", "pyproject.toml", "*/pyproject.toml", "go.mod", "*/go.mod"]).stdout.toString().split("\n").filter(Boolean);
const all = tracked.flatMap(read);
const ownName = (file: string, text: string): string | undefined =>
  file.endsWith("package.json")
    ? JSON.parse(text).name
    : text
        .match(/^name\s*=\s*"([^"]+)"|^module\s+(\S+)/m)
        ?.slice(1)
        .find(Boolean);
const own = tracked.map((file) => ownName(file, readFileSync(file, "utf8")));
const local = (dep: Dep) => own.includes(dep.name) || /^(file:|link:|workspace:|portal:|git|github:|https?:|\.|\/|~\/)|@\s*(file|git|https?)[:+]/.test(dep.version);
const deps = all.filter((dep, i) => all.findIndex((d) => d.name === dep.name) === i && !local(dep));
const touched = [...diff.matchAll(/^diff --git a\/(\S+) b\//gm)].map(([, file]) => file as string).filter((file) => /\.(py|[cm]?[jt]sx?|go)$/.test(file));
const code = touched.map((file) => (Bun.file(file).size > 0 ? readFileSync(file, "utf8") : "")).join("\n");
const imported = (dep: Dep) => {
  const e = literal(dep.ecosystem === "pypi" ? dep.name.replace(/-/g, "_") : dep.name);
  return new RegExp(dep.ecosystem === "pypi" ? `^\\s*(from|import)\\s+${e}\\b` : `["']${e}(/[^"']*)?["']`, "m").test(code);
};
const hidden = all.filter(local).length;
const notes = [
  ...(tracked.length ? [] : ["No manifest (package.json, pyproject.toml, go.mod) is tracked, so no dependency is listed."]),
  ...(hidden ? [`${hidden} local, VCS or own dependencies are left out.`] : []),
];
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ deps: deps.map((dep) => ({ ...dep, imported_by_touched: imported(dep) })), notes }));
