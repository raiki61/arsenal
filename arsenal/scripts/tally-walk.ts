// 一歩引く段の答え（INPUTS_JUDGED。JSON の文字列）の番号を全文の指摘に戻し、伝える文のまとまりを重い順に並べ、戻した原因を全文にし、たどった結果を最後まで追った記録を付けて返す。
// まとまりと問いには、出てくる場所の全部を、重なりを除いて places に並べる。行は、写した 1 行を作業ツリーから探して付け、見つからないか、どの行か決められない場所には付けない。AI の書いた行番号で埋めると、確かめた行と見分けられないため。
// 記録（record_path のファイル。原因 1 つに 1 件）は、後から実行をまたいで、どのシナリオとどの観点の指摘が残ったかを数えるための物である。
// 目的から見た結果（prune）は、原因を持たないので、記録に数えない。
// 全文に戻すのを別の段にしないのは、戻した全部を渡すと、環境変数 1 つの上限（検証 36）を超えるため。
// 答えの無い原因を unanswered に入れて返すのは、問題の無い原因と読ませないため。
import { realpathSync } from "node:fs";
import { attach, type Judged, type Placed } from "./attach-findings";
import { locator, nearest } from "./check-places";
import type { Stood } from "./mark-stood";
import { readRunFile, withoutDotSlash, writeRunReadable } from "./run-file";
import { type Cause, walksOf } from "./split-causes";
import { repoRoot } from "./tree-hash";

type Cited = { path: string; line?: number; excerpt?: string };
type Found = Cited & { cause: string; viewpoint: string; also?: Cited[] };
type Raised = Cited & Partial<Found>;
export type Spot = { path: string; start_line?: number; end_line?: number };
type Probe = { status?: string; reason?: string; scope?: string; findings: Found[]; dropped?: { cause: string; why: string }[] };
type StepBack = Judged & { whole: string; units: { weight: string; restored: string[] }[] };
type Attached = {
  whole: string;
  units: { key: string; weight: string; findings: Placed<Raised>[]; restored: string[] }[];
  questions: { findings: Placed<Raised>[] }[];
  dropped: { finding: Raised; why: string }[];
  misplaced: unknown;
};
type Causes = { causes: Cause[]; misplaced: { missing: unknown[] } };
const WEIGHTS = ["must", "should", "could"];
function fail(why: string): never {
  throw new Error(`tally-walk: ${why}`);
}
function placer(root: string) {
  const locate = locator(root, "");
  return (findings: Placed<Raised>[], restored: Cause[]): Spot[] => {
    const raised = findings.map(({ finding }) => finding);
    const cited: Cited[] = [...raised, ...raised.flatMap(({ also = [] }) => also), ...restored.flatMap(({ marks, answers }) => [...marks, ...answers])];
    const spots = cited.map(({ path, line, excerpt = "" }): Spot => {
      const file = withoutDotSlash(path);
      const { lines } = locate({ file, quote: excerpt });
      const at = line === undefined && lines.length > 1 ? undefined : nearest(lines, line ?? 0);
      return at === undefined ? { path: file } : { path: file, start_line: at, end_line: at };
    });
    return [...new Map(spots.map((spot) => [`${spot.path}:${spot.start_line}`, spot])).values()];
  };
}
export function tally(attached: Attached, probes: Record<string, Probe>, { causes, misplaced }: Causes, root: string) {
  const placesOf = placer(root);
  const byId = new Map(causes.map((cause) => [cause.id, cause]));
  const found = Object.values(probes).flatMap((probe) => probe.findings);
  const dropped = Object.values(probes).flatMap((probe) => probe.dropped ?? []);
  const placed = [...attached.units, ...attached.questions].flatMap(({ findings }) => findings.map(({ finding }) => finding.cause));
  const late = new Set(attached.dropped.map(({ finding }) => finding.cause));
  const restored = attached.units.flatMap((unit) => unit.restored);
  const kept = new Set([...placed, ...restored]);
  const named = [...found, ...dropped].map(({ cause }) => cause).concat(restored);
  const record = causes.map(({ id, kind, cause, marks, answers }) => {
    const mine = found.filter((finding) => finding.cause === id);
    const out = dropped.find((drop) => drop.cause === id);
    const end = kept.has(id) ? "kept" : late.has(id) ? "dropped-late" : mine.length > 0 ? "unplaced" : out ? "dropped" : "unanswered";
    return {
      id,
      kind,
      cause,
      marks: marks.map((mark) => mark.id),
      answers: answers.map((answer) => answer.id),
      walks: walksOf(marks),
      viewpoints: [...new Set(mine.map(({ viewpoint }) => viewpoint))],
      end,
      why: out?.why ?? "",
    };
  });
  const count = (names: (row: (typeof record)[number]) => string[]) => {
    const table: Record<string, Record<string, number>> = {};
    for (const row of record) {
      for (const name of names(row)) {
        table[name] ??= {};
        const cell = table[name];
        cell[row.end] = (cell[row.end] ?? 0) + 1;
      }
    }
    return table;
  };
  const lost = causes.length === 0 ? misplaced.missing.length : 0;
  return {
    ...attached,
    whole: lost > 0 ? `The walks left ${lost} marks, but none was put in a cause, so nobody questioned them; they are in misplaced.marks.missing. ${attached.whole}` : attached.whole,
    probes: Object.fromEntries(Object.entries(probes).map(([kind, { findings: _, dropped: __, ...looked }]) => [kind, looked])),
    units: attached.units
      .map((unit) => {
        const restored = unit.restored.flatMap((id) => byId.get(id) ?? []);
        return { ...unit, places: placesOf(unit.findings, restored), restored };
      })
      .sort((a, b) => WEIGHTS.indexOf(a.weight) - WEIGHTS.indexOf(b.weight)),
    questions: attached.questions.map((question) => ({ ...question, places: placesOf(question.findings, []) })),
    dropped_early: record.filter(({ end }) => end === "dropped").map(({ id, kind, cause, why }) => ({ id, kind, cause, why })),
    unanswered: record.filter(({ end }) => end === "unanswered").map(({ id, kind, cause }) => ({ id, kind, cause })),
    misplaced: { findings: attached.misplaced, marks: misplaced, causes: named.filter((id) => !byId.has(id)) },
    counts: {
      walks: count(({ walks, marks, answers }) => (marks.length === 0 && answers.length > 0 ? ["answers-only"] : walks)),
      viewpoints: count(({ viewpoints }) => viewpoints),
      kinds: count(({ kind }) => [kind]),
    },
    record,
  };
}

if (import.meta.main) {
  const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
  const lenses = readRunFile<Record<string, Probe>>(env("INPUTS_LENSES"));
  const { prune, ...probes } = lenses;
  const { findings: _, ...looked } = prune ?? fail("the lens outputs have no prune.");
  const { record, ...result } = tally(attach(JSON.parse(env("INPUTS_JUDGED")) as StepBack, lenses), probes, readRunFile<Causes>(env("INPUTS_CAUSES")), realpathSync(repoRoot()));
  const record_path = writeRunReadable("tally-walk", "record.json", record);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(
    JSON.stringify({
      ...result,
      prune: looked,
      not_walked: JSON.parse(env("INPUTS_NOT_WALKED")),
      unwalked: readRunFile(env("INPUTS_UNWALKED")),
      not_stood: readRunFile<Stood>(env("INPUTS_STOOD")).not_stood,
      stood_path: env("INPUTS_STOOD"),
      record_path,
    }),
  );
}
