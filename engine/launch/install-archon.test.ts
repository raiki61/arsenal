import { afterEach, beforeEach, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ネットには出ない。取得（fetch）を、決まったバイト列を返す偽物に替えてから、入れるスクリプトを動かす。
const BODY = "fake archon";
const SHA = new Bun.CryptoHasher("sha256").update(BODY).digest("hex");
const EXE = process.platform === "win32" ? ".exe" : "";
const NAME = `archon-${process.platform.replace("win32", "windows")}-${process.arch}${EXE}`;

let tmp: string;
let repo: string;
let home: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "install-archon-"));
  repo = join(tmp, "repo");
  home = join(tmp, "home");
  mkdirSync(home);
  cpSync(join(import.meta.dir, "install-archon.ts"), join(repo, "engine/launch/install-archon.ts"));
  writeFileSync(join(tmp, "fake-fetch.ts"), `globalThis.fetch = (async () => new Response(${JSON.stringify(BODY)})) as unknown as typeof fetch;\n`);
});
afterEach(() => rmSync(tmp, { recursive: true }));

async function install(sha: string) {
  writeFileSync(join(repo, "ARCHON_VERSION"), `v0.0.1\n0000\n${sha}  ${NAME}\n`);
  const child = Bun.spawn([process.execPath, "--preload", join(tmp, "fake-fetch.ts"), join(repo, "engine/launch/install-archon.ts")], {
    env: { PATH: process.env.PATH ?? "", HOME: home, USERPROFILE: home }, // Windows は、ホームを USERPROFILE から取る
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
  return { stderr, code };
}

test("SHA-256 が合えば、~/.local/bin/archon に、実行できる形で置く", async () => {
  const r = await install(SHA);
  expect(r.code).toBe(0);
  const archon = join(home, `.local/bin/archon${EXE}`);
  expect(readFileSync(archon, "utf8")).toBe(BODY);
  if (process.platform !== "win32") expect(statSync(archon).mode & 0o111).not.toBe(0); // Windows には実行の権限が無く、.exe の名前で実行できる
});

test("SHA-256 が合わなければ、何も置かずに、終了コード 1 で止まる", async () => {
  const r = await install("0".repeat(64));
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith(`install-archon: SHA-256 of ${NAME} is ${SHA}`);
  expect(existsSync(join(home, ".local/bin"))).toBe(false);
});

// 置く先に、版を答える偽の archon を置く。Windows は .exe の名前でしか実行できず、偽物を作れないので見ない。
function placed(version: string) {
  const archon = join(home, ".local/bin/archon");
  mkdirSync(join(home, ".local/bin"), { recursive: true });
  writeFileSync(archon, `#!/bin/sh\necho "Archon CLI ${version}"\n`, { mode: 0o755 });
  return archon;
}

test.skipIf(process.platform === "win32")("置く先の Archon が固定した版より新しければ、置き換えずに、終了コード 1 で止まる", async () => {
  const archon = placed("v0.1.0");
  const r = await install(SHA);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith(`install-archon: ${archon} is v0.1.0, newer than v0.0.1;`);
  expect(readFileSync(archon, "utf8")).toContain("Archon CLI v0.1.0");
});

test.skipIf(process.platform === "win32")("置く先の Archon が固定した版より古ければ、置き換える", async () => {
  const archon = placed("v0.0.0");
  const r = await install(SHA);
  expect(r.code).toBe(0);
  expect(readFileSync(archon, "utf8")).toBe(BODY);
});
