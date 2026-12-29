// テストごとの点検の答え（INPUTS_ANSWERS。JSON の字）を、点検を頼んだテスト（INPUTS_TESTS のパスのファイル）と点検しなかった物（INPUTS_LEFT のパスのファイル）に当て、全件に 1 回ずつ答えが付いたかを確かめて、印ごとに分けて返す。
// 証拠の欠けた印を、残すに直さずに、欠けた物（problem）を付けて unproven に分けるのは、AI の答えの欠けを、コードで吸わないため。
// 代わりのテストが 1 つでも消す印なら、その印を unproven にする。両方を消すと、どちらも捕まえていた間違いを見逃すため。
import { realpathSync } from "node:fs";
import { locator, type Place } from "./check-places";
import type { Left, Test } from "./pick-tests";
import { readRunFile } from "./run-file";
import { repoRoot } from "./tree-hash";

type Cited = Place & { how: string };
export type Answer = {
  id: string;
  catches: string;
  lowest_layer: string;
  current_layer: string;
  mark: "keep" | "shrink" | "remove" | "move" | "rewrite";
  reason: string;
  substitutes: Cited[];
  missed: string;
  read: Record<"subject" | "callers" | "neighbours" | "origin", string>;
  break_at: Cited;
};
function fail(why: string): never {
  throw new Error(`tally-tests: ${why}`);
}
export function tally(answers: Answer[], tests: Test[], before: Left[], root: string) {
  const find = locator(root, "");
  const locate = (place: Cited) => {
    const { by_change: _, ...found } = find(place); // 差分を渡していないので、いつも空である
    return found;
  };
  const asked = tests.map((test) => ({ test, got: answers.filter((answer) => answer.id === test.id) }));
  const answered = asked.flatMap(({ test, got: [answer, ...more] }) => {
    return answer && more.length === 0 ? [{ ...test, ...answer, substitutes: answer.substitutes.map(locate), break_at: locate(answer.break_at) }] : [];
  });
  const removed = answered.filter((t) => t.mark === "remove");
  const problemOf = ({ mark, read, missed, substitutes }: (typeof answered)[number]) => {
    if (mark === "keep" || mark === "rewrite") return "";
    const unread = Object.entries(read).flatMap(([what, where]) => (where.trim() === "" ? [what] : []));
    const matched = substitutes.filter((s) => s.state === "matched");
    const gone = matched.some((s) => removed.some((t) => t.path === s.file && t.lines.some((n) => s.lines.includes(n))));
    return [
      unread.length > 0 ? `not read: ${unread.join(", ")}` : "",
      missed.trim() === "" ? "does not say what would be missed" : "",
      mark === "remove" && matched.length === 0 ? "no substitute found in the repository" : "",
      mark === "remove" && gone ? "a substitute is itself marked remove" : "",
    ]
      .filter(Boolean)
      .join("; ");
  };
  const judged = answered.map((t) => ({ ...t, problem: problemOf(t) }));
  const pass = judged.filter((t) => t.problem === "").map(({ problem: _, ...t }) => t);
  const unanswered = asked
    .filter(({ got }) => got.length !== 1)
    .map(({ test: { path, name, line }, got }) => ({ path, name, line, why: got.length === 0 ? "no answer came back" : `answered ${got.length} times` }));
  const left = [...before, ...unanswered];
  return {
    checked: answered.length,
    not_checked: left.length,
    flagged: pass.filter((t) => t.mark !== "keep"),
    unproven: judged.filter((t) => t.problem !== ""),
    kept: pass.filter((t) => t.mark === "keep"),
    left,
    unknown: answers.map((answer) => answer.id).filter((id) => !tests.some((test) => test.id === id)),
  };
}

if (import.meta.main) {
  const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
  const { answers }: { answers: Answer[] } = JSON.parse(env("INPUTS_ANSWERS"));
  const result = tally(answers, readRunFile<Test[]>(env("INPUTS_TESTS")), readRunFile<Left[]>(env("INPUTS_LEFT")), realpathSync(repoRoot()));
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify(result));
}
