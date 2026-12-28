// テストごとの点検の答え（INPUTS_ANSWERS。JSON の字）を、点検を頼んだテスト（INPUTS_TESTS のパスのファイル）と点検しなかった物（INPUTS_LEFT のパスのファイル）に当て、全件に 1 回ずつ答えが付いたかを確かめて、印ごとに分けて返す。
// 返す物: 点検した数 checked、点検しなかった数 not_checked、残す以外の印 flagged、残す以外の印だが証拠の欠けた物 unproven（欠けた物が problem）、残す物 kept、点検しなかった物と訳 left、頼んでいない番号 unknown。
// 証拠の欠けた印を、残すに直さずに分けて返すのは、AI の答えの欠けを、コードで吸わないため。
// 代わりのテストが、それ自体も消す印なら、証拠に数えない。両方を消すと、どちらも捕まえていた間違いを見逃すため。
// 照合が言うのは、写した行が在ることだけで、代わりのテストが本当にその間違いを捕まえるかは確かめない。
import { realpathSync } from "node:fs";
import { type Checked, check } from "./check-places";
import type { Left, Test } from "./pick-tests";
import { readRunFile } from "./run-file";
import { repoRoot } from "./tree-hash";

type Place = { file: string; quote: string; how: string };
export type Answer = {
  id: string;
  catches: string;
  lowest_layer: string;
  current_layer: string;
  mark: "keep" | "shrink" | "remove" | "move" | "rewrite";
  reason: string;
  substitutes: Place[];
  missed: string;
  read: Record<"subject" | "callers" | "neighbours" | "origin", string>;
  break_at: Place;
};
function fail(why: string): never {
  throw new Error(`tally-tests: ${why}`);
}
export function tally(answers: Answer[], tests: Test[], before: Left[], root: string) {
  const locate = (places: Place[]) => (check([{ places }], root, "")[0]?.places ?? []).map(({ by_change: _, ...place }) => place as Omit<Checked, "by_change"> & Place);
  const of = (id: string) => answers.filter((answer) => answer.id === id);
  const answered = tests.flatMap((test) => {
    const [answer, ...more] = of(test.id);
    return answer && more.length === 0 ? [{ ...test, ...answer, substitutes: locate(answer.substitutes), break_at: locate([answer.break_at])[0] }] : [];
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
  const unanswered = tests
    .filter((test) => of(test.id).length !== 1)
    .map(({ id, path, name, line }) => ({ path, name, line, why: of(id).length === 0 ? "no answer came back" : `answered ${of(id).length} times` }));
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
