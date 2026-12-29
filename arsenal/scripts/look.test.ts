import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NOTHING, VERSION } from "./look";

let root: string;
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "look-")));
  mkdirSync(join(root, "repo/..data"), { recursive: true });
  mkdirSync(join(root, ".arsenal/bin"), { recursive: true });
  writeFileSync(join(root, `.arsenal/bin/ast-grep-${VERSION}${process.platform === "win32" ? ".exe" : ""}`), "");
  writeFileSync(join(root, "repo/a.ts"), "export const a = 1;\n");
  writeFileSync(join(root, "secret.ts"), "export const s = 1;\n");
});
afterEach(() => rmSync(root, { recursive: true }));

// 動かない物を先に置くのは、ネットに取りに行かせないため。
const ask = (...calls: object[]) => {
  const input = calls.map((call, i) => JSON.stringify({ jsonrpc: "2.0", id: i + 1, ...call })).join("\n");
  const run = Bun.spawnSync([process.execPath, join(import.meta.dir, "look.ts")], {
    cwd: join(root, "repo"),
    env: { PATH: process.env.PATH ?? "", HOME: root, USERPROFILE: root },
    stdin: Buffer.from(`${input}\n`),
  });
  return run.stdout
    .toString()
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
};
const call = (path: string) => ({ method: "tools/call", params: { name: "look", arguments: { path, what: "exports" } } });

test("道具の本体が動かなくても、起動して道具を名乗り、ファイルを読めと答える", () => {
  const [hello, tools, answer] = ask({ method: "initialize", params: { protocolVersion: "2025-06-18" } }, { method: "tools/list" }, call("a.ts"));
  expect(hello.result.protocolVersion).toBe("2025-06-18");
  expect(tools.result.tools.map(({ name }: { name: string }) => name)).toEqual(["look"]);
  expect(answer.result.content[0].text).toStartWith(NOTHING);
});

test("リポジトリの外と、無い場所を指されたら、断る", () => {
  const [outside, none, dots] = ask(call("../secret.ts"), call("b.ts"), call("..data"));
  expect(outside.result.content[0].text).toBe("outside the repository: ../secret.ts");
  expect(none.result.content[0].text).toBe("no such path: b.ts");
  expect(dots.result.content[0].text).toStartWith(NOTHING); // .. で始まる名前は、外ではない
});
