// 伝える文のまとまり（INPUTS_ATTACHED。JSON の字。指摘は全文に戻してある）を重い順に並べ、戻した原因を全文にし、歩いた結果を最後まで追った記録を付けて返す。
// 受け取るファイルのパス: 種類ごとの指摘（INPUTS_LENSES）、原因（INPUTS_CAUSES。印が 0 件で束ねる段が動かなければ空）、どの道も立ち止まらなかった行（INPUTS_UNWALKED）。
// 記録（record_path のファイル。原因 1 つに 1 行）は、後から実行をまたいで、どの道とどの観点の指摘が残ったかを数えるための物である。数だけの表は counts で返す。使った量は、Archon が段ごとに記録するので、ここには写さない。
// 答えの無い原因を unanswered に入れて返すのは、深く問う段が落とした原因を、問題の無い原因と読ませないため。
import { readRunFile, writeRunText } from "./run-file";
import { type Cause, walksOf } from "./split-causes";

type Found = { cause: string; viewpoint: string };
type Probe = { findings: Found[]; dropped?: { cause: string; why: string }[] };
type Attached = { units: { key: string; weight: string; findings: { lens: string; finding: Found }[]; restored: string[] }[]; dropped: { finding: Found; why: string }[]; misplaced: unknown };
type Causes = { causes: Cause[]; misplaced: unknown };
const WEIGHTS = ["must", "should", "could"];
function fail(why: string): never {
  throw new Error(`tally-walk: ${why}`);
}
export function tally(attached: Attached, probes: Record<string, Probe>, { causes, misplaced }: Causes) {
  const byId = new Map(causes.map((cause) => [cause.id, cause]));
  const found = Object.values(probes).flatMap((probe) => probe.findings);
  const dropped = Object.values(probes).flatMap((probe) => probe.dropped ?? []);
  const kept = new Set(attached.units.flatMap((unit) => [...unit.findings.map(({ finding }) => finding.cause), ...unit.restored]));
  const named = [...found, ...dropped].map(({ cause }) => cause).concat(attached.units.flatMap((unit) => unit.restored));
  const record = causes.map(({ id, kind, cause, marks }) => {
    const mine = found.filter((finding) => finding.cause === id);
    const out = dropped.find((drop) => drop.cause === id);
    const end = kept.has(id) ? "kept" : mine.length > 0 ? "dropped-late" : out ? "dropped" : "unanswered";
    return { id, kind, cause, marks: marks.map((mark) => mark.id), walks: walksOf(marks), viewpoints: [...new Set(mine.map(({ viewpoint }) => viewpoint))], end, why: out?.why ?? "" };
  });
  // 1 つの原因に、いくつもの道と観点が当たるので、表の数を足しても、原因の数にはならない。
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
  return {
    ...attached,
    units: attached.units.map((unit) => ({ ...unit, restored: unit.restored.flatMap((id) => byId.get(id) ?? []) })).sort((a, b) => WEIGHTS.indexOf(a.weight) - WEIGHTS.indexOf(b.weight)),
    dropped_early: record.filter(({ end }) => end === "dropped").map(({ id, kind, cause, why }) => ({ id, kind, cause, why })),
    unanswered: record.filter(({ end }) => end === "unanswered").map(({ id, kind, cause }) => ({ id, kind, cause })),
    misplaced: { findings: attached.misplaced, marks: misplaced, causes: named.filter((id) => !byId.has(id)) },
    counts: { walks: count(({ walks }) => walks), viewpoints: count(({ viewpoints }) => viewpoints), kinds: count(({ kind }) => [kind]) },
    record,
  };
}

if (import.meta.main) {
  const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
  const causesPath = process.env.INPUTS_CAUSES ?? "";
  const causes = causesPath === "" ? { causes: [], misplaced: { missing: [], repeated: [], unknown: [] } } : readRunFile<Causes>(causesPath);
  const { record, ...result } = tally(JSON.parse(env("INPUTS_ATTACHED")), readRunFile<Record<string, Probe>>(env("INPUTS_LENSES")), causes);
  const record_path = writeRunText("tally-walk", "record.json", JSON.stringify(record, null, 2));
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ ...result, unwalked: readRunFile(env("INPUTS_UNWALKED")), record_path }));
}
