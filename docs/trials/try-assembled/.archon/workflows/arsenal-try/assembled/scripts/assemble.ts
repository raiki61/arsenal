// 部品を決まった順につなぎ、最後に「入力」の節として値を置く。部品の中には値を入れない。
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.cwd();
const step = JSON.parse(readFileSync(join(root, "steps", `${process.env.INPUTS_STEP}.json`), "utf8"));
const facet = (kind: string, name: string) => readFileSync(join(root, "facets", kind, `${name}.md`), "utf8").trim();
const parts = [
  "# 役\n" + facet("personas", step.persona),
  "# 知識\n" + step.knowledge.map((n: string) => facet("knowledge", n)).join("\n\n"),
  "# 方針\n" + step.policies.map((n: string) => facet("policies", n)).join("\n\n"),
  "# 手順\n" + facet("instructions", step.instruction),
  "# 出力の形\n" + facet("output-contracts", step.output_contract),
  "# 入力\n```json\n" + JSON.stringify(JSON.parse(process.env.INPUTS_PAYLOAD ?? "null"), null, 2) + "\n```",
];
console.log(JSON.stringify({ prompt: parts.join("\n\n") }));
