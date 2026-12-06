// 定義 1 件につき、違反する例を 1 つだけ確かめる。違反する例は lint/fixtures/ に置いてある。
import { expect, test } from "bun:test";
import { check, rules } from "./rules";

const errors = check(`${import.meta.dir}/fixtures`);

for (const rule of rules) {
  test(`${rule.id}: ${rule.dir}/ の違反する例で失敗する`, () => {
    expect(errors.filter((error) => error.startsWith(rule.dir) && error.includes(`error[${rule.id}]`))).not.toBeEmpty();
  });
}

// 引用符つきの "fresh" を誤って落としたことがあるので、通る例も 1 つ確かめる。
test("ai-node-needs-fresh: context に fresh を書いたステップは通る", () => {
  expect(errors.join("\n")).not.toContain("（ステップ ok）");
});
