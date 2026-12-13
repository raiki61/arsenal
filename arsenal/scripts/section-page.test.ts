// 断面を 1 枚の HTML にするスクリプト（section-page.ts）のテスト。地図の字が、ページの札を閉じてスクリプトにならないことを確かめる。
import { expect, test } from "bun:test";
import { page } from "./section-page";

test("地図の字に札を閉じる字があっても、ページの中の JSON の札は閉じず、地図は字のまま読み戻せる", () => {
  const map = { field: "</script><script>alert(1)</script>", items: [] };
  const html = page(map);
  expect(html).not.toContain("</script><script>alert(1)");
  const data = /<script type="application\/json" id="map">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
  expect(JSON.parse(data)).toEqual(map);
});
