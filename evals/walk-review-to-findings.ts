// walk-review の結果を、ReviewBench の採点が受け取る形（docs/JUDGING_INPUT.md）に直して標準出力に書く。渡せない物と、場所の見つからない物は、標準エラーに書く。
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { withoutDotSlash } from "../arsenal/scripts/run-file";
import type { Cause } from "../arsenal/scripts/split-causes";

type Place = { path: string; excerpt?: string; line?: number };
type Told = { findings: { finding: Place }[]; restored?: Cause[] };
type Value = { units: (Told & { message: string })[]; questions: (Told & { question: string; reason: string })[]; unanswered: unknown[]; misplaced: { findings: { missing: unknown[] } } };

const [folder] = process.argv.slice(2);
if (folder === undefined) throw new Error("walk-review-to-findings: pass the folder that holds pr.json, result.json and repo (the reviewed copy).");
const json = (file: string) => JSON.parse(readFileSync(join(folder, file), "utf8"));
const { repo, pr_number, base, head } = json("pr.json");
const run = json("result.json") as { status: string; result: { value: Value } };
if (run.status !== "completed") throw new Error(`walk-review-to-findings: the run is ${run.status}, not completed.`);
const { units, questions, unanswered, misplaced } = run.result.value;
const copy = join(folder, "repo");
if (!existsSync(copy)) throw new Error(`walk-review-to-findings: no reviewed copy at ${copy}.`);

// 戻した原因の場所は、番号を持つので、それを使う。番号も抜き書きも無い指摘（足りない物）と、変更で消えた行は、1 行目にする。行は採点の AI が読む手がかりで、照合の条件ではない。
// 抜き書きは行をまるごと写した物なので、行の全体で比べる。一部で比べると、前にある似た行に当たる。
function lineOf(file: string, excerpt = ""): number {
  let line = 0;
  try {
    const lines = readFileSync(join(copy, file), "utf8").split("\n");
    line = excerpt === "" ? 0 : lines.findIndex((text) => text.trim() === excerpt.trim()) + 1;
  } catch {}
  if (line === 0) console.error(`line 1 is used for ${file}: no line found for the excerpt "${excerpt}"`);
  return line || 1;
}
// 採点は、同じファイルの指摘どうししか照合しない。
function perFile(message: string, { findings, restored = [] }: Told) {
  const places: Place[] = [...findings.map(({ finding }) => finding), ...restored.flatMap(({ marks, answers }) => [...marks, ...answers])];
  if (places.length === 0) console.error(`not passed on, because it names no file: ${message}`);
  return [...Map.groupBy(places, ({ path }) => withoutDotSlash(path))].map(([file, group]) => {
    const line = group.find(({ line }) => line)?.line ?? lineOf(file, group.find(({ excerpt }) => excerpt)?.excerpt);
    return { producer: "walk-review", file, start_line: line, end_line: line, message };
  });
}
const findings = [...units.flatMap((unit) => perFile(unit.message, unit)), ...questions.flatMap((question) => perFile(`${question.question}\n${question.reason}`, question))];
console.error(`the review left ${unanswered.length} causes unanswered and lost ${misplaced.findings.missing.length} findings`);
console.log(JSON.stringify({ pr: { repo, pr_number, base, head }, agent: "walk-review", findings }, null, 2));
