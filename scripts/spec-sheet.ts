// 画面の見た目と動きの仕様を、1 枚の Markdown に書く。受け取るのは、決まりの一覧（INPUTS_RULES。{rules:[{where,rule,why}]}）、
// 最後の講評の判定（INPUTS_VERDICT。pick-fixes の出力）、最後の画像（INPUTS_IMAGES。shoot の出力）、写しの HTML のパス（INPUTS_PROTOTYPE）と ARTIFACTS_DIR。
// 渡す相手（コードを直す側）への断りは、ここに 1 か所だけ持つ。スキルと README は、写さずにここを指す。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Rule = { where: string; rule: string; why: string };
type Group = { key: string; severity: string; problem: string };
const env = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`spec-sheet: ${name} is not set.`);
  return v;
};
const { rules }: { rules: Rule[] } = JSON.parse(env("INPUTS_RULES"));
const verdict: { done: boolean; fix: Group[] } = JSON.parse(env("INPUTS_VERDICT"));
const { images }: { images: { scene: string; path: string; error?: string }[] } = JSON.parse(env("INPUTS_IMAGES"));
const prototype = env("INPUTS_PROTOTYPE");
const NOTE = [
  "これは、画面の見た目と動きの仕様である。コードの直し方ではない。",
  `試作の HTML（${prototype}）は、決まりを確かめるために直しを積み重ねた物で、土台にしない。本番のコードは、下の決まりを要件として組み直す。`,
  "決まりを満たしたかは、組み直した画面を、同じ場面で講評し直して確かめる（この一覧を制約の文書として渡せる）。",
];
const lines = ["# 画面の見た目と動きの仕様", "", ...NOTE.map((l) => `> ${l}`), "", "## 決まり", ""];
for (const r of rules) lines.push(`- ${r.where}: ${r.rule}（訳: ${r.why}）`);
lines.push("", `## まだ残る重い問題（${verdict.done ? "無し" : `${verdict.fix.length} 件`}）`, "");
for (const g of verdict.fix) lines.push(`- [${g.severity}] ${g.key}: ${g.problem}`);
lines.push("", "## 最後の画", "");
for (const i of images) lines.push(`- ${i.scene}: ${i.path}${i.error ? `（場面の操作が失敗した: ${i.error}）` : ""}`);
const dir = join(env("ARTIFACTS_DIR"), "spec");
mkdirSync(dir, { recursive: true });
const path = join(dir, "spec.md");
writeFileSync(path, `${lines.join("\n")}\n`);
process.stdout.write(JSON.stringify({ spec: path, done: verdict.done, prototype }));
