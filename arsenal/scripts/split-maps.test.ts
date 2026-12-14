// 地図のできた分野と、できなかった分野に分けるスクリプト（split-maps.ts）のテスト。
import { expect, test } from "bun:test";
import { split } from "./split-maps";

const failed = (error: string) => ({ archon_failed: true as const, error, status: "failed" as const });

test("地図のできなかった分野を、訳と一緒に外し、ほかの分野で続ける", () => {
  const out = split(["a", "b", "c"], ["a", "b"], [failed("search timed out"), { field: "b", path: "/b.json" }]);
  expect(out).toEqual({ fields: ["b", "c"], built: [{ field: "b", path: "/b.json" }], unmapped: [{ field: "a", why: "failed: search timed out" }] });
});

test("渡された地図の分野だけが残れば、作った地図が全部失敗しても続ける", () => {
  expect(split(["a", "b"], ["a"], [failed("x")]).fields).toEqual(["b"]);
});

test("作った分野が扱う分野の頭でなくても、作った分野の位置で失敗を当てる", () => {
  expect(split(["a", "b", "c"], ["b", "c"], [{ field: "b", path: "/b.json" }, failed("y")])).toEqual({
    fields: ["a", "b"],
    built: [{ field: "b", path: "/b.json" }],
    unmapped: [{ field: "c", why: "failed: y" }],
  });
});

test("できた地図の分野が同じ位置の分野と違えば、失敗する", () => {
  expect(() => split(["a", "b"], ["a", "b"], [{ field: "b", path: "/b.json" }, failed("y")])).toThrow(/position 0 is \{"field":"b","path":"\/b.json"\}, not the map for "a"/);
});

test("結果が地図の形でなければ（文字列で集まった子の結果など）、失敗する", () => {
  expect(() => split(["a"], ["a"], ['{"field":"a","path":"/a.json"}' as never])).toThrow(/position 0 is .*not the map for "a"/);
});

test("全部の分野の地図が無ければ、訳を付けて失敗する", () => {
  expect(() => split(["a", "b"], ["a", "b"], [failed("x"), failed("y")])).toThrow(/no field has a map: "a": failed: x \/ "b": failed: y/);
});

test("結果の数が作った分野の数と合わなければ、失敗する", () => {
  expect(() => split(["a", "b"], ["a", "b"], [{ field: "a", path: "/a.json" }])).toThrow(/1 results came back for 2 fields/);
});

test("失敗の無いときは、全部の分野をそのまま返す", () => {
  const built = [{ field: "a", path: "/a.json" }];
  expect(split(["a"], ["a"], built)).toEqual({ fields: ["a"], built, unmapped: [] });
});
