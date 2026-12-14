// 地図と差を 1 つの結果にまとめるスクリプト（join-result.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "./join-result";

const map = { field: "f", viewpoint: "system", made: "2026-12-14", grid: [{ row: "r1", name: "row", cells: {} }], items: [{ id: "a" }] };

test("地図と差の中身は写さず、パスと、分野・観点・日・grid と、差の種類ごとの数と、書かれていなかった前提を返す", () => {
  const out = join("/m.json", map, "/d.json", { path: "/d.json", unstated: [{ assumption: "a", why: "w" }], lacking: [1, 2], ours_only: [], placed: [1], invalid: [] });
  expect(out).toEqual({
    map: { path: "/m.json", field: "f", viewpoint: "system", made: "2026-12-14", grid: map.grid },
    diff: { path: "/d.json", unstated: [{ assumption: "a", why: "w" }], counts: { lacking: 2, ours_only: 0, placed: 1, invalid: 0 } },
  });
});

test("こちらの物が無いときは、差を空の物にする", () => {
  expect(join("/m.json", map, "", undefined).diff).toEqual({});
});
