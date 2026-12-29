import { sep } from "node:path";

// 置き場のファイルに書くこの印を、展開のときに、展開先の絶対パスに替える。Archon は、MCP の設定の相対パスを、対象のリポジトリの中でしか探さない（Archon の文書 guides/mcp-servers.md の「Optional Servers」）。
// パックの中を探すようになったら外せる。
export const PACK = "@PACK@";
export const placed = (body: Buffer, target: string) => (body.includes(PACK) ? body.toString().replaceAll(PACK, target.replaceAll(sep, "/")) : body);
