// 関数の中に立って見えた物（INPUTS_STOOD。JSON の文字列）を、印に替える。
import { INSIDE, type Mark, type Unlooked } from "./merge-marks";
import { writeRunFile, writeRunReadable } from "./run-file";

type Sight = Pick<Mark, "line" | "excerpt"> & Required<Pick<Mark, "seen">> & { what: string; reason: string };
export type Stood = { status: "done" | "not-applicable"; reason: string; stood: { path: string; line: number; job: string; sees: Sight[] }[]; not_stood: string[] };
export function markStood({ status, reason, stood }: Stood): { marks: Mark[]; not_walked: Unlooked[] } {
  const marks = stood.flatMap(({ path, job, sees }) =>
    sees.filter(({ seen }) => seen.why !== "needed").map(({ line, excerpt, what, seen, reason }) => ({ path, line, excerpt, question: "visible", snag: `${what} ${reason}`, look: [], seen, job })),
  );
  const why = status === "not-applicable" ? reason : "It stood in no function, so nothing visible was questioned.";
  return { marks, not_walked: stood.length === 0 ? [{ walk: INSIDE, why }] : [] };
}

if (import.meta.main) {
  const text = process.env.INPUTS_STOOD;
  if (!text) throw new Error("mark-stood: INPUTS_STOOD is not set.");
  const stood: Stood = JSON.parse(text);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ inside_path: writeRunFile("mark-stood", "inside.json", markStood(stood)), stood_path: writeRunReadable("mark-stood", "stood.json", stood) }));
}
