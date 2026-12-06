// 定義 1 件につき、違反する例を 1 つだけ確かめる。違反する例は lint/fixtures/ に置いてある。
import { expect, test } from "bun:test";
import { budgets, check, fileBudgets, kinds } from "./files";

const errors = check(`${import.meta.dir}/fixtures`).join("\n");

for (const rule of kinds) {
  test(`${rule.id}: ${rule.dir}/ の違反する例で失敗する`, () => {
    expect(errors).toContain(`${rule.dir}/bad.sh: error[${rule.id}]`);
  });
}
for (const rule of budgets) {
  test(`${rule.id}: ${rule.dir}/ の違反する例で失敗する`, () => {
    expect(errors).toContain(`${rule.dir}（`);
  });
}
for (const rule of fileBudgets) {
  test(`${rule.id}: ${rule.dir}/ の違反する例で失敗する`, () => {
    expect(errors).toContain(`big.ts（42 行）: error[${rule.id}]`);
  });
}
