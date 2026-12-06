// 仕様の 7 章の形で、標準エラーに 1 行を出して、終了コード 1 で終わる。
export function fail(kind: "auth-missing" | "version-mismatch" | "settings-sync-failed", detail: string): never {
  console.error(`launch: ${kind}: ${detail}`);
  process.exit(1);
}
