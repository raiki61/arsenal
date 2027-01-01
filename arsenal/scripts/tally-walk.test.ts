import { expect, test } from "bun:test";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Cause } from "./split-causes";
import { tally } from "./tally-walk";

const cause = (id: string, kind: string, ...walks: string[]): Cause => ({
  id,
  kind,
  cause: id,
  marks: [{ id: `m-${id}`, path: "a.ts", line: 1, excerpt: "x", located: true, snags: walks.map((walk) => ({ walk, question: "decides", snag: "s" })), look: [] }],
  answers: [],
});
const causes = [cause("c1", "owns", "user", "caller"), cause("c2", "owns", "user"), cause("c3", "fails", "time"), cause("c4", "fails", "time"), cause("c5", "fails", "failure")];
const root = realpathSync(mkdtempSync(join(tmpdir(), "tally-walk-root-")));
writeFileSync(join(root, "a.ts"), "x\nsame\nonly\nsame\n");
const found = (id: string) => ({ cause: id, viewpoint: "V", path: "a.ts", excerpt: "x" });
const unit = (key: string, weight: string, ids: string[], restored: string[] = []) => ({ key, weight, findings: ids.map((id) => ({ lens: "owns", finding: found(id) })), restored });
const clean = { missing: [], repeated: [], unknown: [] };

test("まとまりを重い順に並べ、戻した原因を全文にし、原因の行き先を、シナリオと観点と種類ごとに数える", () => {
  const out = tally(
    { whole: "w", units: [unit("b", "could", ["c1"]), unit("a", "must", [], ["c3"])], questions: [], dropped: [{ finding: found("c2"), why: "w" }], misplaced: clean },
    { owns: { findings: [found("c1"), found("c2")], dropped: [] }, fails: { findings: [], dropped: ["c3", "c4"].map((id) => ({ cause: id, why: "w" })) }, promise: { findings: [] } },
    { causes, misplaced: clean },
    root,
  );
  expect(out.units.map(({ key, restored }) => [key, restored.map((c) => c.cause)])).toEqual([
    ["a", ["c3"]],
    ["b", []],
  ]);
  expect(out.record.map(({ id, end }) => [id, end])).toEqual([
    ["c1", "kept"],
    ["c2", "dropped-late"],
    ["c3", "kept"],
    ["c4", "dropped"],
    ["c5", "unanswered"],
  ]);
  expect(out.dropped_early).toEqual([{ id: "c4", kind: "fails", cause: "c4", why: "w" }]);
  expect(out.unanswered).toEqual([{ id: "c5", kind: "fails", cause: "c5" }]);
  expect(out.counts).toEqual({
    walks: { user: { kept: 1, "dropped-late": 1 }, caller: { kept: 1 }, time: { kept: 1, dropped: 1 }, failure: { unanswered: 1 } },
    viewpoints: { V: { kept: 1, "dropped-late": 1 } },
    kinds: { owns: { kept: 1, "dropped-late": 1 }, fails: { kept: 1, dropped: 1, unanswered: 1 } },
  });
});

test("まとまりと問いに、指摘とほかの場所と戻した原因の場所を、重なりを除いて並べ、行は写しから探し、決められなければ付けない", () => {
  const at = (path: string, excerpt: string, also: { path: string; line: number; excerpt: string }[] = []) => ({ lens: "owns", finding: { ...found("c1"), path, excerpt, also } });
  const findings = [
    at("./a.ts", "only", [
      { path: "a.ts", line: 9, excerpt: "same" },
      { path: "a.ts", line: 3, excerpt: "only" },
      { path: "a.ts", line: 7, excerpt: "none" },
      { path: "gone.ts", line: 5, excerpt: "x" },
    ]),
    at("a.ts", "same"),
  ];
  const out = tally(
    { whole: "w", units: [{ key: "a", weight: "must", findings, restored: ["c2"] }], questions: [{ findings: [at("a.ts", "only")] }], dropped: [], misplaced: clean },
    { owns: { findings: [] } },
    { causes, misplaced: clean },
    root,
  );
  const line = (n: number) => ({ path: "a.ts", start_line: n, end_line: n });
  expect(out.units[0]?.places).toEqual([line(3), { path: "a.ts" }, line(4), { path: "gone.ts" }, line(1)]);
  expect(out.questions[0]?.places).toEqual([line(3)]);
});

test("無い原因の番号は、失敗させずに、misplaced に入れて返す", () => {
  const out = tally({ whole: "w", units: [unit("a", "must", [], ["c9"])], questions: [], dropped: [], misplaced: clean }, { owns: { findings: [found("c8")] } }, { causes, misplaced: clean }, root);
  expect(out.misplaced.causes).toEqual(["c8", "c9"]);
  expect(out.units[0]?.restored).toEqual([]);
});

test("印が無く、物ごとの答えだけから出た原因は、シナリオの表に answers-only で数える", () => {
  const told = { id: "a1", thing: "t", path: "a.ts", line: 1, cause: "c", decides: "d", gone: "g", change: "h" };
  const out = tally(
    { whole: "w", units: [unit("a", "must", ["c1"])], questions: [], dropped: [], misplaced: clean },
    { owns: { findings: [found("c1")] } },
    { causes: [{ ...cause("c1", "owns"), marks: [], answers: [told] }], misplaced: clean },
    root,
  );
  expect(out.counts.walks).toEqual({ "answers-only": { kept: 1 } });
});

test("人への問いに入った指摘の原因も、残った物に数える", () => {
  const out = tally(
    { whole: "w", units: [], questions: [{ findings: [{ lens: "owns", finding: found("c1") }] }], dropped: [], misplaced: clean },
    { owns: { findings: [found("c1")] } },
    { causes: causes.slice(0, 1), misplaced: clean },
    root,
  );
  expect(out.record.map(({ end }) => end)).toEqual(["kept"]);
});

test("まとめる段が置き忘れた指摘の原因を、外した物と分けて数える", () => {
  const out = tally({ whole: "w", units: [], questions: [], dropped: [], misplaced: clean }, { owns: { findings: [found("c1")] } }, { causes: causes.slice(0, 1), misplaced: clean }, root);
  expect(out.record.map(({ end }) => end)).toEqual(["unplaced"]);
});

test("深く問う段が何を見たかを、指摘を除いて返す", () => {
  const looked = { status: "cut-short", reason: "c5 was not checked", scope: "s" };
  const out = tally({ whole: "w", units: [], questions: [], dropped: [], misplaced: clean }, { fails: { ...looked, findings: [], dropped: [] } }, { causes, misplaced: clean }, root);
  expect(out.probes).toEqual({ fails: looked });
});

test("印が在るのに原因が 1 つも無ければ、全体の文の頭で、誰も確かめていないと言う", () => {
  const out = tally({ whole: "w", units: [], questions: [], dropped: [], misplaced: clean }, {}, { causes: [], misplaced: { ...clean, missing: [{}, {}] } }, root);
  expect(out.whole).toStartWith("The walks left 2 marks");
});

test("指摘の全文が環境変数 1 つの上限（検証 36）を超えても、落ちずに全文を返す", () => {
  const dir = mkdtempSync(join(tmpdir(), "tally-walk-"));
  const file = (name: string, value: unknown) => {
    writeFileSync(join(dir, name), JSON.stringify(value));
    return join(dir, name);
  };
  const problem = "x".repeat(200_000);
  const run = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-walk.ts")], {
    env: {
      ...process.env,
      ARTIFACTS_DIR: dir,
      INPUTS_JUDGED: JSON.stringify({ whole: "w", units: [{ key: "a", weight: "must", findings: [{ lens: "owns", index: 0 }], restored: [] }], questions: [], dropped: [] }),
      INPUTS_LENSES: file("lenses.json", { prune: { findings: [] }, owns: { findings: [{ ...found("c1"), problem }], dropped: [] } }),
      INPUTS_CAUSES: file("causes.json", { causes: causes.slice(0, 1), misplaced: clean }),
      INPUTS_UNWALKED: file("unwalked.json", []),
      INPUTS_STOOD: file("stood.json", { status: "done", reason: "", stood: [], not_stood: ["a.ts:1 f"] }),
      INPUTS_NOT_WALKED: "[]",
    },
  });
  expect(run.stderr.toString()).toBe("");
  const out = JSON.parse(run.stdout.toString());
  expect(out.units[0].findings[0].finding.problem).toBe(problem);
  expect(out.not_stood).toEqual(["a.ts:1 f"]);
});
