// walk-review の結果を、ReviewBench の採点が受け取る形（docs/JUDGING_INPUT.md）に直して標準出力に書く。
// 使い方: レビューさせた写しの根で、bun walk-review-to-findings.ts <PR の情報の JSON> <workflow result --json の出力>
// 1 つの伝える事か問いを、出どころの指摘が在るファイルごとに 1 件にする。採点は同じファイルの指摘どうししか照合しない。
import { existsSync, readFileSync } from "node:fs";

type Finding = { path: string; excerpt?: string };
type Told = { findings: { finding: Finding }[] };
type Value = { units: (Told & { message: string })[]; questions: (Told & { question: string; reason: string })[] };

const [prFile = "", resultFile = ""] = process.argv.slice(2);
const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const { repo, pr_number, base, head } = json(prFile);
const run = json(resultFile) as { status: string; result: { value: Value } };
if (run.status !== "completed") throw new Error(`walk-review-to-findings: the run is ${run.status}, not completed.`);
const { units, questions } = run.result.value;

// 指摘は行の番号を持たないので、抜き書きの行を探す。抜き書きが無い指摘（足りない物）と、変更で消えた行は、1 行目にする。行は採点の AI が読む手がかりで、照合の条件ではない。
function lineOf(path: string, excerpt = ""): number {
  if (excerpt === "" || !existsSync(path)) return 1;
  const lines = readFileSync(path, "utf8").split("\n");
  return Math.max(1, lines.findIndex((line) => line.trim() === excerpt.trim()) + 1);
}
const perFile = (message: string, { findings }: Told) =>
  [...Map.groupBy(findings, ({ finding }) => finding.path)].map(([file, group]) => {
    const line = lineOf(file, group.find(({ finding }) => finding.excerpt)?.finding.excerpt);
    return { producer: "walk-review", file, start_line: line, end_line: line, message };
  });
const findings = [...units.flatMap((unit) => perFile(unit.message, unit)), ...questions.flatMap((question) => perFile(`${question.question}\n${question.reason}`, question))];
console.log(JSON.stringify({ pr: { repo, pr_number, base, head }, agent: "walk-review", findings }, null, 2));
