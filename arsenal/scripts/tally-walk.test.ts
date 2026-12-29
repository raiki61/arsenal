import { expect, test } from "bun:test";
import type { Cause } from "./split-causes";
import { tally } from "./tally-walk";

const cause = (id: string, kind: string, ...walks: string[]): Cause => ({
  id,
  kind,
  cause: id,
  marks: [{ id: `m-${id}`, path: "a.ts", line: 1, excerpt: "x", located: true, snags: walks.map((walk) => ({ walk, question: "knows", snag: "s" })), look: [] }],
});
const causes = [cause("c1", "owns", "user", "value"), cause("c2", "owns", "user"), cause("c3", "fails", "time"), cause("c4", "fails", "time"), cause("c5", "fails", "next")];
const found = (id: string) => ({ cause: id, viewpoint: "V" });
const unit = (key: string, weight: string, ids: string[], restored: string[] = []) => ({ key, weight, findings: ids.map((id) => ({ lens: "owns", finding: found(id) })), restored });
const clean = { missing: [], repeated: [], unknown: [] };

test("まとまりを重い順に並べ、戻した原因を全文にし、原因の行き先を、道と観点と種類ごとに数える", () => {
  const out = tally(
    { units: [unit("b", "could", ["c1"]), unit("a", "must", [], ["c3"])], dropped: [], misplaced: clean },
    { owns: { findings: [found("c1"), found("c2")], dropped: [] }, fails: { findings: [], dropped: ["c3", "c4"].map((id) => ({ cause: id, why: "w" })) }, promise: { findings: [] } },
    { causes, misplaced: clean },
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
    walks: { user: { kept: 1, "dropped-late": 1 }, value: { kept: 1 }, time: { kept: 1, dropped: 1 }, next: { unanswered: 1 } },
    viewpoints: { V: { kept: 1, "dropped-late": 1 } },
    kinds: { owns: { kept: 1, "dropped-late": 1 }, fails: { kept: 1, dropped: 1, unanswered: 1 } },
  });
});

test("無い原因の番号は、失敗させずに、misplaced に入れて返す", () => {
  const out = tally({ units: [unit("a", "must", [], ["c9"])], dropped: [], misplaced: clean }, { owns: { findings: [found("c8")] } }, { causes, misplaced: clean });
  expect(out.misplaced.causes).toEqual(["c8", "c9"]);
  expect(out.units[0]?.restored).toEqual([]);
});
