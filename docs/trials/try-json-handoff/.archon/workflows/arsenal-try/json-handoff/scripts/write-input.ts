import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = join(process.env.ARTIFACTS_DIR ?? "", "review");
mkdirSync(dir, { recursive: true });
const payload = JSON.parse(process.env.INPUTS_PAYLOAD ?? "null");
const path = join(dir, "input.json");
writeFileSync(path, JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ path }));
