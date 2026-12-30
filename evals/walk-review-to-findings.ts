// walk-review の結果を、ReviewBench の採点が受け取る形（docs/JUDGING_INPUT.md）に直して標準出力に書く。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Spot } from "../arsenal/scripts/check-places";

type Value = {
  units: { message: string; places: Spot[] }[];
  questions: { question: string; reason: string; places: Spot[] }[];
  unanswered: unknown[];
  misplaced: { findings: { missing: unknown[] } };
};

const [folder] = process.argv.slice(2);
if (folder === undefined) throw new Error("walk-review-to-findings: pass the folder that holds pr.json and result.json.");
const json = (file: string) => JSON.parse(readFileSync(join(folder, file), "utf8"));
const { repo, pr_number, base, head } = json("pr.json");
const run = json("result.json") as { status: string; result: { value: Value } };
if (run.status !== "completed") throw new Error(`walk-review-to-findings: the run is ${run.status}, not completed.`);
const { units, questions, unanswered, misplaced } = run.result.value;

// 採点は、同じファイルの指摘どうししか照合しない。
function perFile(message: string, places: Spot[]) {
  if (places.length === 0) console.error(`not passed on, because it names no file: ${message}`);
  return [...Map.groupBy(places, ({ path }) => path)].map(([file, group]) => {
    const { start_line = 1, end_line = 1 } = group.find((place) => place.start_line !== undefined) ?? {};
    // 採点の形には行が要る。行は採点の AI が読む手がかりで、照合の条件ではないので、無い所は 1 にする。
    if (group.every((place) => place.start_line === undefined)) console.error(`line 1 is used for ${file}: the review found no line for it`);
    return { producer: "walk-review", file, start_line, end_line, message };
  });
}
const findings = [...units.flatMap((unit) => perFile(unit.message, unit.places)), ...questions.flatMap((question) => perFile(`${question.question}\n${question.reason}`, question.places))];
console.error(`the review left ${unanswered.length} causes unanswered and lost ${misplaced.findings.missing.length} findings`);
console.log(JSON.stringify({ pr: { repo, pr_number, base, head }, agent: "walk-review", findings }, null, 2));
