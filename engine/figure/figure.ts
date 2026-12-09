// 流れの図。ワークフローごとに、段をカード、depends_on を線にした図を、YAML から作る（docs/flows/<名前>.svg と <名前>.html）。
// SVG は PR の画面で見る物。HTML は同じ SVG に、ステップごとの、AI に渡る文（組み立てた結果）を足した 1 枚で、カードを押すと図の上に重なって開く（HTML の dialog。閉じるボタン、Esc、ダイアログの外を押すかで閉じる）。
// 使い方: bun run --cwd dev fix が、作り直して書く。bun run --cwd dev check は --check を付けて呼び、書かずに比べて、違えば失敗する（Biome の check と --write の分け方と同じ）。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// ここが持つのは、描き方（色、形、並べ方）だけである。ほかの知識は、持ち主から引く: 置き場のフォルダの名前と、script: のコードの置き場は展開（engine/expand/）、
// 部品の種類の呼び方は展開の KINDS、モデルの値は aliases.yaml。AI に渡る文は、展開した形で、ステップの script: のコード（つなぐコード）を実際に動かして作る。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せ、ここは計算せずに描くだけにする。見た目は、オーナーが選んだ試作を下限にした。
// 入れた日: 2026-12-09
// 外す条件: Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ELK from "../../dev/node_modules/elkjs/lib/elk.bundled.js";
import type { ElkExtendedEdge, ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { expand, KINDS, NAME, PLACE, SCRIPTS } from "../expand/expand";

export const FLOWS = "docs/flows"; // 図の置き場。中身は全部ここで作るので、ワークフローの無い図は消す

type Node = Record<string, unknown> & { id: string; depends_on?: string[] };
type Doc = { inputs?: Record<string, unknown>; returns?: string; nodes: Node[] }; // returns は、結果を返すワークフローだけが書く
type Card = { w: number; h: number; draw: (x: number, y: number) => string; dialog?: { id: string; html: string } }; // dialog は、HTML 版でカードを押すと開く中身と、その名前
type Point = { x: number; y: number };
type Aliases = Record<string, Record<string, string>>;
type Run = (script: string, values: Record<string, unknown>) => Record<string, string>; // script: のコードを動かし、出力の JSON を返す

// 展開した形（pack）で、script: のコードを、Archon と同じ渡し方（PACK_DIR と、with: の値を JSON にした INPUTS_<名前>）で動かす。同じ入力は、1 度だけ動かす。
const runner = (pack: string): Run => {
  const done = new Map<string, Record<string, string>>();
  return (script, values) => {
    const key = JSON.stringify([script, values]);
    const cached = done.get(key);
    if (cached !== undefined) return cached;
    const env = Object.fromEntries(Object.entries(values).map(([name, value]) => [`INPUTS_${name.toUpperCase()}`, JSON.stringify(value)]));
    const child = Bun.spawnSync([process.execPath, join(pack, SCRIPTS, `${script}.ts`)], { env: { ...process.env, ...env, PACK_DIR: pack } });
    if (child.exitCode !== 0) throw new Error(`${script} が失敗した: ${child.stderr.toString()}`);
    const output = JSON.parse(child.stdout.toString()) as Record<string, string>;
    done.set(key, output);
    return output;
  };
};
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキー（when:、loop_group: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "workflow", "runtime", "with", "output_format"]);
// ステップの AI のノードで、図にするキー（と、図にしないと決めたキー）。ほかのキーが来たら、同じく止める（skills: と plugins: を黙って落とし、渡した道具が図から読めなかった。issue #56）。
const KNOWN_AI = new Set(["id", "depends_on", "context", "model", "allowed_tools", "skills", "plugins", "systemPrompt", "prompt", "output_type", "output_format"]);

// ---- 描き方 ----
const COLOR: Record<keyof typeof KINDS, string> = { personas: "#8b5cf6", knowledge: "#0ea5e9", policies: "#10b981", instructions: "#f59e0b", "runtime-notes": "#64748b" };
// 札の字の色。札の薄い地の上で読めるように、種類の色より一段濃くする。
const DEEP: Record<keyof typeof KINDS, string> = { personas: "#6d28d9", knowledge: "#0369a1", policies: "#047857", instructions: "#b45309", "runtime-notes": "#475569" };
// 色の決まり。図と HTML で同じ物を使う。
const INK = { strong: "#0f172a", body: "#334155", muted: "#64748b", faint: "#94a3b8", line: "#e2e8f0", soft: "#f1f5f9", accent: "#4f46e5" };
const FONT = "Inter,'Noto Sans JP','Hiragino Sans',system-ui,sans-serif";
const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const width = (body: string, px: number) => [...body].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? px : px * 0.6), 0); // 字の幅の見積もり（全角は 1 字、半角は 0.6 字）
const text = (x: number, y: number, body: string, attrs: string) => `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`;
const HEAD = 92; // SVG 版の、頭の見出しの高さ
const FRAME = { top: 48, side: 18 }; // 呼んだワークフローの枠の、見出しと余白
const card = (x: number, y: number, w: number, h: number) => `<rect class="card" x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff" stroke="${INK.line}" filter="url(#lift)"/>`;
const chipWidth = (label: string, px = 10) => width(label, px) + 14;
const chip = (x: number, y: number, label: string, fill: string, color: string, px = 10, stroke?: string) => {
  const w = chipWidth(label, px);
  return `<rect x="${x}" y="${y}" width="${w}" height="18" rx="6" fill="${fill}"${stroke === undefined ? "" : ` stroke="${stroke}"`}/>${text(x + w / 2, y + 12.5, label, `text-anchor="middle" font-size="${px}" font-weight="600" fill="${color}"`)}`;
};

const pill = (label: string): Card => {
  const w = Math.max(96, width(label, 12.5) + 36);
  return {
    w,
    h: 32,
    draw: (x, y) =>
      `<rect x="${x}" y="${y}" width="${w}" height="32" rx="16" fill="${INK.accent}"/>${text(x + w / 2, y + 20.5, label, 'text-anchor="middle" fill="#fff" font-size="12.5" font-weight="600"')}`,
  };
};
const scriptCard = (id: string, script: string): Card => {
  const sub = `スクリプト ${script}`;
  const w = Math.max(180, width(id, 13) + 76, width(sub, 11) + 76);
  const draw = (x: number, y: number) =>
    card(x, y, w, 54) +
    `<rect x="${x + 14}" y="${y + 13}" width="28" height="28" rx="8" fill="${INK.soft}"/>` +
    text(x + 28, y + 31, "{ }", `text-anchor="middle" font-size="11" font-weight="700" fill="${INK.muted}"`) +
    text(x + 54, y + 24, id, `font-size="13" font-weight="700" fill="${INK.strong}"`) +
    text(x + 54, y + 41, sub, `font-size="11" fill="${INK.muted}"`);
  return { w, h: 54, draw };
};
const frame = (x: number, y: number, w: number, h: number, id: string, workflow: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#eef2ff" fill-opacity="0.6" stroke="#c7d2fe" stroke-dasharray="5 5"/>` +
  text(x + FRAME.side, y + 22, `ワークフロー ${workflow} を呼ぶ`, 'font-size="12" font-weight="700" fill="#4338ca"') +
  text(x + FRAME.side, y + 38, id, 'font-size="10.5" fill="#818cf8"');

// ステップのカード。AI のノード（prompt: を持つ物）と、その前に部品を並べるスクリプトのノードを、1 枚に描く。
// AI に渡る文は、そのスクリプトを実際に動かして作る（execute。動かし方は、上の runner）。
function stepCard(id: string, step: string, doc: Doc, aliases: Aliases, execute: Run, tall = 0): Card {
  const ai = doc.nodes.find((node) => typeof node.prompt === "string") as
    | (Node & { prompt: string; model: string; systemPrompt?: string; allowed_tools?: string[]; context?: string; skills?: string[]; plugins?: string[] })
    | undefined;
  const assemble = doc.nodes.find((node) => typeof node.script === "string") as (Node & { script: string; with: Record<string, string[]> }) | undefined;
  if (ai === undefined || assemble === undefined) throw new Error(`${step}: AI のノードと、部品を並べるスクリプトのノードが無い`);
  const unknown = Object.keys(ai).filter((key) => !KNOWN_AI.has(key));
  if (unknown.length > 0) throw new Error(`${step} の ${ai.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
  const groups = Object.entries(assemble.with).map(([key, names]) => ({
    key,
    materials: names.map((name) => {
      const [kind = "", ...rest] = name.split("/");
      if (!Object.hasOwn(KINDS, kind)) throw new Error(`${step}: 部品 ${name} の種類（${kind}）が engine/expand/expand.ts の KINDS に無い`);
      return { label: KINDS[kind as keyof typeof KINDS], color: COLOR[kind as keyof typeof KINDS], deep: DEEP[kind as keyof typeof KINDS], name: rest.join("/"), path: name };
    }),
  }));
  const alias = aliases[ai.model];
  if (alias === undefined) throw new Error(`${step}: モデルの別名 ${ai.model} が aliases.yaml に無い`);
  const model = `${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [ai.model, ...(ai.context === "fresh" ? ["新しい会話"] : [])].join("  ·  ");
  // 渡す道具（使えるツール、スキル、プラグイン）。YAML の値をそのまま、AI の箱の中に、札を付けた行で出す（ツールは 1 行にまとめ、スキルとプラグインは 1 つ 1 行）。書いていない物の行は出さない。
  const allowed = ai.allowed_tools ?? [];
  const tools = [
    ...(allowed.length === 0 ? [] : [{ label: "ツール", name: allowed.join(" / ") }]),
    ...(ai.skills ?? []).map((name) => ({ label: "スキル", name })),
    ...(ai.plugins ?? []).map((name) => ({ label: "プラグイン", name })),
  ];
  // 部品の並びの見出し。その並びが入る、AI のノードの欄の名前（開いた文の見出しと同じ字）にする。入る先が無ければ、with: の欄の名前のまま。
  const into = (key: string) => (["systemPrompt", "prompt"] as const).find((name) => ai[name]?.includes(`$${assemble.id}.output.${key}`)) ?? key;
  const col = Math.max(0, ...groups.flatMap((group) => group.materials.map((m) => chipWidth(m.label)))); // 部品の名前を、いちばん広い札の右で縦に揃える
  const rows = groups.reduce((sum, group) => sum + 1 + group.materials.length, 0);
  const w = Math.max(
    280,
    width(id, 15) + width(step, 10) + 70,
    width(model, 12) + 80,
    width(detail, 10.5) + 50,
    ...tools.map((tool) => chipWidth(tool.label, 9.5) + width(tool.name, 11) + 52),
    ...groups.flatMap((group) => group.materials.map((m) => width(m.name, 11.5) + col + 46)),
  );
  const box = 44 + (tools.length === 0 ? 0 : 4 + tools.length * 22); // AI の箱の高さ。道具の行があれば、下に余白を足す
  const h = Math.max(52 + rows * 24 + 20 + box, tall); // tall は、同じワークフローのステップのカードで揃える高さ。AI の箱は、下の端に置く
  const draw = (x: number, y: number) => {
    const out = [
      card(x, y, w, h),
      text(x + 16, y + 28, id, `font-size="15" font-weight="700" fill="${INK.strong}"`),
      chip(x + w - 14 - chipWidth(step), y + 14, step, INK.soft, INK.muted),
      `<line x1="${x + 16}" y1="${y + 44}" x2="${x + w - 16}" y2="${y + 44}" stroke="${INK.soft}"/>`,
    ];
    let top = y + 52;
    for (const group of groups) {
      out.push(text(x + 16, top + 13, into(group.key), `font-size="10.5" font-weight="600" letter-spacing="0.3" fill="${INK.muted}"`));
      top += 24;
      for (const m of group.materials) {
        out.push(chip(x + 16, top, m.label, `${m.color}1f`, m.deep), text(x + 24 + col, top + 13, m.name, `font-size="11.5" fill="${INK.body}"`));
        top += 24;
      }
    }
    top = y + h - 14 - box;
    out.push(`<rect x="${x + 12}" y="${top}" width="${w - 24}" height="${box}" rx="10" fill="#f5f3ff" stroke="#ede9fe"/>`);
    out.push(chip(x + 22, top + 8, "AI", "#7c3aed", "#fff", 9.5));
    out.push(text(x + 52, top + 20.5, model, 'font-size="12" font-weight="600" fill="#4c1d95"'));
    out.push(text(x + 22, top + 37, detail, `font-size="10.5" fill="${INK.muted}"`));
    tools.forEach((tool, i) => {
      const at = top + 44 + i * 22;
      // 道具の札は、部品の札（塗り）と見分けるために、白地に枠の形にする
      out.push(chip(x + 22, at, tool.label, "#fff", "#5b21b6", 9.5, "#ddd6fe"), text(x + 30 + chipWidth(tool.label, 9.5), at + 13, tool.name, `font-size="11" font-weight="500" fill="${INK.body}"`));
    });
    return out.join("");
  };
  // AI に渡る文。スクリプトの出力（$<id>.output.<欄>）は、動かした結果で埋め、部品ごとの範囲に分けて出す。ほかの $ の記号は、動かすときに入る値なので、置き札にする。
  // 範囲は、つなぎ方を写さずに、つなぐコードを部品を 1 つずつ増やして動かした出力の差で取る（with: の欄と、同じ名前の出力の欄を見る）。差の頭の、部品だけで動かした出力に無い字は、部品の間のつなぎの字。
  const output = execute(assemble.script, assemble.with);
  const parts = (field: string) => {
    const group = groups.find((g) => g.key === field);
    if (group === undefined) throw new Error(`${step}: 出力の欄 ${field} と同じ名前の with: の欄が無い`);
    let done = "";
    const out = group.materials.map((m, i) => {
      const upto = execute(assemble.script, { ...assemble.with, [field]: group.materials.slice(0, i + 1).map((x) => x.path) })[field] ?? "";
      const alone = execute(assemble.script, { ...assemble.with, [field]: [m.path] })[field] ?? "";
      const added = upto.slice(done.length);
      if (!upto.startsWith(done) || !added.endsWith(alone)) throw new Error(`${step}: ${assemble.script} の ${field} が、部品を後ろへ足す形でない`);
      done = upto;
      return { ...m, join: added.slice(0, added.length - alone.length), body: alone };
    });
    if (done !== output[field]) throw new Error(`${step}: ${assemble.script} の ${field} が、部品を足した物と合わない`); // 壊れた配線を、区切りで正しそうに見せない
    return out;
  };
  // 範囲 1 つを、薄い地の色と右の札の付いた div にする。頭と末尾の改行は、div の間の隙間（1 行の空き）にする（字は消さず、見せない span に残す）。字は esc した後の物を受ける（esc は改行を変えない）。
  const gap = (body: string) => (body === "" ? "" : `<span class="gap">${body}</span>`);
  const block = (label: string, color: string, html: string, own = false) => {
    const [, head = "", inner = "", tail = ""] = html.match(/^(\n*)([\s\S]*?)(\n*)$/) ?? [];
    if (inner === "") return gap(html);
    return `${gap(head)}<div class="part${own ? " own" : ""}" style="--c:${color}"><div class="tag">${esc(label)}</div>${inner}</div>${gap(tail)}`;
  };
  const fill = (template: string) => {
    const out: string[] = [];
    let own = ""; // ステップの YAML が直に書いた字と、入力の置き札。次の部品の前か終わりで、1 つの箱にする
    const flush = () => {
      out.push(block("ステップの YAML が書いた字", INK.faint, own, true));
      own = "";
    };
    for (const [i, part] of template.split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/).entries()) {
      const from = `$${assemble.id}.output.`;
      if (i % 2 === 0) {
        own += esc(part);
        continue;
      }
      if (!part.startsWith(from)) {
        own += `<mark title="動かすときに入る値">${esc(part)}</mark>`;
        continue;
      }
      const field = part.slice(from.length);
      if (output[field] === undefined) throw new Error(`${step}: ${part} の欄 ${field} を、${assemble.script} が返さない`); // 壊れた配線を、置き札で正しそうに見せない
      flush();
      for (const p of parts(field)) out.push(gap(esc(p.join)), block(`${p.label}  ${p.path}`, p.color, esc(p.body)));
    }
    flush();
    return out.join("");
  };
  const shown = [...(ai.systemPrompt === undefined ? [] : [["systemPrompt", ai.systemPrompt]]), ["prompt", ai.prompt]] as [string, string][];
  const body = shown.map(([key, template]) => `<h3>${key}</h3>\n<div class="text">${fill(template)}</div>`).join("\n");
  const head = `<header><h2>${esc(id)}<small>${esc(step)}</small></h2><form method="dialog"><button type="submit" class="close" aria-label="閉じる">×</button></form></header>`;
  const name = esc(`step-${id}`); // id の字をそのまま使う（/ を替えると、別の id と重なりうる）
  return {
    w,
    h,
    draw,
    dialog: {
      id: name,
      html: `<dialog id="${name}">\n${head}\n<section tabindex="-1">\n<p class="legend">薄い地は部品、地の無い所はステップの YAML の字（右の札は部品の種類と名前）、<mark>$…</mark> は動かすときに入る値</p>\n${body}\n</section>\n</dialog>`,
    },
  };
}

// HTML 版の、ページの中のスクリプト。題名と下の帯は画面に固定で、動くのは図だけ。図をつかむかホイールで動かす、Ctrl 付きのホイールと下のボタンで拡大と縮小をする、
// 開いたときは、題名の下から下の帯の上までに全体が入る大きさにする、カードを押すと文を開く。つかんで動かした直後の押しは、カードを開かない。
// 開いたら、本文に焦点を置く（閉じるボタンに置くと、読もうとして押す Space で閉じ、↓ と PageDown が効かない）。「全体」は、開いたときと同じく 100% を上限にする。
// 開いた文は、ダイアログの外（暗い所）で押して離すと閉じる。中で押し始めた押し（字をなぞって選び、外で離した物を含む）では閉じない。
const VIEWER = `
const stage = document.getElementById("stage"), svg = stage.querySelector("svg");
const W = svg.width.baseVal.value, H = svg.height.baseVal.value;
let k = 1, x = 0, y = 0, moved = false, from = null, touched = false; // touched は、見る人が図を動かしたか
const rate = document.querySelector('[data-zoom="one"]'); // 今の倍率を出すボタン。押すと 100% に戻る
const put = () => { svg.style.transform = \`translate(\${x}px,\${y}px) scale(\${k})\`; rate.textContent = \`\${Math.round(k * 100)}%\`; };
const zoom = (to, cx, cy) => { touched = true; const n = Math.min(4, Math.max(0.1, to)); x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n; put(); };
const fit = (max) => { const top = document.querySelector(".top").getBoundingClientRect().bottom, room = document.querySelector(".zoom").getBoundingClientRect().top - top; k = Math.max(0.1, Math.min(max, stage.clientWidth / W, room / H)); touched = false; x = (stage.clientWidth - W * k) / 2; y = top + Math.max(0, (room - H * k) / 2); put(); };
// ホイールとトラックパッドの 2 本指は、図を動かす。Ctrl か Cmd を押しながら（トラックパッドのつまむ動きも、Ctrl 付きで届く）は、カーソルの所を中心に拡大と縮小をする。図を描く道具の定番の割り当て。
stage.addEventListener("wheel", (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoom(k * Math.exp(Math.max(-0.2, Math.min(0.2, -e.deltaY * 0.01))), e.clientX, e.clientY); else { touched = true; x -= e.deltaX; y -= e.deltaY; put(); } }, { passive: false });
stage.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; from = { x: e.clientX - x, y: e.clientY - y, sx: e.clientX, sy: e.clientY }; moved = false; });
addEventListener("pointermove", (e) => { if (!from) return; if (Math.abs(e.clientX - from.sx) + Math.abs(e.clientY - from.sy) > 4) { moved = true; stage.classList.add("drag"); } if (moved) { touched = true; x = e.clientX - from.x; y = e.clientY - from.y; put(); } });
for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => { from = null; stage.classList.remove("drag"); });
const center = () => [stage.clientWidth / 2, stage.clientHeight / 2];
const act = { in: () => zoom(k * 1.25, ...center()), out: () => zoom(k / 1.25, ...center()), fit: () => fit(1), one: () => zoom(1, ...center()) };
for (const b of document.querySelectorAll("[data-zoom]")) b.addEventListener("click", () => act[b.dataset.zoom]());
for (const a of svg.querySelectorAll("a")) a.addEventListener("click", (e) => { e.preventDefault(); if (moved) { moved = false; return; } const d = document.getElementById(a.getAttribute("href").slice(1)); if (d instanceof HTMLDialogElement) { d.showModal(); d.querySelector("section").focus({ preventScroll: true }); } });
addEventListener("resize", () => { if (!touched) fit(1); });
// 箱に載せている間、その箱に出入りする線だけを濃くし、ほかを薄くする（線が多い図で、つながりを 1 本ずつ追える）。
for (const g of svg.querySelectorAll("[data-node]")) { const mine = [...svg.querySelectorAll(".edge")].filter((e) => e.dataset.from === g.dataset.node || e.dataset.to === g.dataset.node); g.addEventListener("pointerenter", () => { svg.classList.add("lit"); for (const e of mine) e.classList.add("on"); }); g.addEventListener("pointerleave", () => { svg.classList.remove("lit"); for (const e of mine) e.classList.remove("on"); }); }
// ダイアログの余白は 0 なので、ダイアログ自身に届く押しは、ふつうは暗い所の物。念のため、枠の外かを位置でも見る（枠の線の上の押しでは閉じない）。
const outside = (d, e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
for (const d of document.querySelectorAll("dialog")) { let down = false; d.addEventListener("pointerdown", (e) => { down = e.target === d && outside(d, e); }); d.addEventListener("click", (e) => { if (down && e.target === d && outside(d, e)) d.close(); down = false; }); }
fit(1);
`;

// 線の折れ目を丸める。
function path(points: Point[]): string {
  const far = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y); // 線は縦か横なので、これが長さ
  return points
    .map((p, i) => {
      const prev = points[i - 1];
      const next = points[i + 1];
      if (prev === undefined) return `M${p.x} ${p.y}`;
      if (next === undefined) return `L${p.x} ${p.y}`;
      const r = Math.min(8, far(prev, p) / 2, far(p, next) / 2); // 短い区間では、行き過ぎて戻らないように丸みを小さくする
      return `L${p.x - Math.sign(p.x - prev.x) * r} ${p.y - Math.sign(p.y - prev.y) * r} Q${p.x} ${p.y} ${p.x + Math.sign(next.x - p.x) * r} ${p.y + Math.sign(next.y - p.y) * r}`;
    })
    .join(" ");
}

const LAYOUT = {
  "elk.algorithm": "layered",
  "elk.direction": "DOWN",
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.hierarchyHandling": "INCLUDE_CHILDREN", // 呼んだワークフローの枠をまたぐ線も、まとめて引かせる
  "elk.spacing.nodeNode": "28",
  "elk.layered.spacing.nodeNodeBetweenLayers": "48",
  "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
};

// HTML 版の CSS。色は、INK を変数にして 1 度だけ渡す。
const STYLE =
  `:root{${Object.entries(INK)
    .map(([name, color]) => `--${name}:${color}`)
    .join(";")}}` +
  `html,body{height:100%;overflow:hidden}body{font-family:${FONT};margin:0;color:var(--strong)}` +
  "#stage{position:fixed;inset:0;overflow:hidden;cursor:grab;touch-action:none;user-select:none;background:radial-gradient(#eceff3 1px,transparent 1.5px) 0 0/24px 24px #f8fafc}#stage.drag,#stage.drag *{cursor:grabbing}#stage svg{position:absolute;left:0;top:0;transform-origin:0 0}" +
  ".top{position:fixed;z-index:1;left:0;right:0;top:0;display:flex;align-items:flex-end;padding:18px 28px 14px;background:#f8fafcd9;backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}" +
  ".top p{margin:0;font-size:10.5px;font-weight:700;letter-spacing:2.5px;color:var(--accent)}.top h1{margin:2px 0 0;font-size:26px;font-weight:800;letter-spacing:-.5px}" +
  ".zoom{position:fixed;z-index:1;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;padding:4px;white-space:nowrap;background:#ffffffeb;backdrop-filter:blur(8px);border:1px solid var(--line);border-radius:999px;box-shadow:0 8px 24px #0f172a1f}" +
  ".zoom span{padding:0 14px 0 12px;margin-left:4px;border-left:1px solid var(--line);color:var(--muted);font-size:12px}.legend{margin:14px 0 0;color:var(--muted);font-size:12px}@media (max-width:560px){.zoom span{display:none}}" +
  ".z{border:none;background:none;color:var(--body);font:inherit;font-weight:600;font-size:13px;min-width:32px;height:32px;padding:0 10px;border-radius:999px;cursor:pointer}.z[data-zoom=one]{min-width:56px;font-variant-numeric:tabular-nums}" +
  ".edge{transition:opacity .12s}svg.lit .edge{opacity:.22}svg.lit .edge.on{opacity:1;stroke:var(--accent);stroke-width:1.75;marker-end:url(#ar-on)}" +
  "svg a{cursor:pointer}.card{transition:stroke .15s}svg a:hover .card{stroke:var(--accent);stroke-width:1.5}" +
  "dialog{width:min(740px,92vw);max-height:86vh;padding:0;overflow:hidden;border:1px solid var(--line);border-radius:18px;box-shadow:0 24px 64px #0f172a40;color:var(--strong)}dialog::backdrop{background:#0f172a59;backdrop-filter:blur(4px)}" +
  "dialog[open]{display:flex;flex-direction:column}dialog header{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 22px;background:#ffffffeb;backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}" +
  "dialog header h2{margin:0;font-size:17px;font-weight:700}dialog header small{margin-left:10px;padding:2px 8px;border-radius:6px;background:var(--soft);color:var(--muted);font-size:12px;font-weight:600}" +
  ".close{border:none;background:var(--soft);color:var(--muted);font-size:16px;width:32px;height:32px;border-radius:50%;cursor:pointer}.z:hover{background:var(--soft)}.close:hover{background:var(--line);color:var(--strong)}.close:focus{outline:none}.close:focus-visible{outline:2px solid var(--accent);outline-offset:2px}" +
  "dialog section{overflow:auto;padding:6px 24px 24px}" +
  "dialog h3{font-size:12px;font-weight:700;letter-spacing:.3px;color:var(--muted);margin:22px 0 10px}dialog section:focus{outline:none}.text+h3{padding-top:20px;border-top:1px solid var(--line)}" +
  `.text{white-space:pre-wrap;font:14px/1.85 ${FONT};color:var(--body)}.gap{display:none}` +
  ".part{margin:0 -12px;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--c) 4%,transparent)}.part:not(:last-of-type){margin-bottom:calc(1.85em - 16px)}.part.own{background:none}.part:hover{background:color-mix(in srgb,var(--c) 7%,transparent)}" +
  `.tag{float:right;margin-left:12px;color:color-mix(in srgb,var(--c) 75%,#0f172a);opacity:.55;transition:opacity .15s;font:500 11.5px/2 ${FONT};white-space:normal;user-select:none}` +
  ".part:hover .tag{opacity:1}" +
  "mark{background:#fef3c7;color:#92400e;border-radius:5px;padding:1px 5px;font:12.5px ui-monospace,'SF Mono',Menlo,monospace}";
// 線の矢じりと、カードの影。図の本体が使うので、SVG 版にも HTML 版にも入れる。
const DEFS =
  `<marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="#cbd5e1"/></marker>` +
  `<marker id="ar-on" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="${INK.accent}"/></marker>` +
  '<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.07"/></filter>';
const PAD = 28; // 図の本体の周りの余白

// repo のワークフロー 1 本を、SVG と HTML の字にする。execute は、script: のコードを動かす物（runner）。
// 図の本体（枠、線、カード）は 1 度だけ描き、SVG 版は見出しと地模様を足して包み、HTML 版は本体だけを入れて、見出しは HTML で出す。
export async function render(repo: string, workflow: string, execute: Run): Promise<{ svg: string; html: string }> {
  const read = (file: string) => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as Doc;
  const aliases = (Bun.YAML.parse(readFileSync(join(repo, "aliases.yaml"), "utf8")) as { aliases: Aliases }).aliases;
  const cards = new Map<string, Card>();
  const frames = new Map<string, string>(); // 枠の id と、呼んだワークフローの名前
  const edges: [string, string][] = [];
  // 1 本のワークフローの段を足し、入口の段と、親へ返す段（returns）を返す。呼んだワークフローは、枠の中に同じく足す。
  const add = (name: string, prefix: string, calling: string[]): { nodes: ElkNode[]; entries: string[]; exit?: string } => {
    if (calling.includes(name)) throw new Error(`${[...calling, name].join(" → ")}: ワークフローの呼び出しが輪になっている`);
    const file = `${PLACE.workflow}/${name}.yaml`;
    if (!existsSync(join(repo, file))) throw new Error(`${calling.at(-1)}: 呼んだワークフロー ${name}（${file}）が無い`);
    const doc = read(file);
    const nodes: ElkNode[] = [];
    // ステップのカードの高さを、このワークフローの中でいちばん高い物に揃える（段の中で上端と AI の箱が揃う）。
    const tall = Math.max(
      0,
      ...doc.nodes.flatMap((node) => (typeof node.include === "string" ? [stepCard(`${prefix}${node.id}`, node.include, read(`${PLACE.step}/${node.include}.yaml`), aliases, execute).h] : [])),
    );
    const exits: Record<string, string> = {}; // 段の id と、そこから線が出る箱。箱に入る線は、いつもその段の箱（prefix + id）に入る
    for (const node of doc.nodes) {
      const id = `${prefix}${node.id}`;
      const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
      if (unknown.length > 0) throw new Error(`${name} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
      if (typeof node.workflow === "string") {
        const inner = add(node.workflow, `${id}/`, [...calling, name]);
        frames.set(id, node.workflow);
        nodes.push({ id, children: inner.nodes, layoutOptions: { ...LAYOUT, "elk.padding": `[top=${FRAME.top},left=${FRAME.side},bottom=${FRAME.side},right=${FRAME.side}]` } }); // 間隔の設定は子の箱に引き継がれないので、枠にも渡す
        exits[node.id] = inner.exit ?? id; // 親から読めるのは、呼んだワークフローの returns だけなので、線はそこから出す。returns が無ければ、枠から出す
        continue;
      }
      let card: Card;
      if (typeof node.include === "string") {
        card = stepCard(id, node.include, read(`${PLACE.step}/${node.include}.yaml`), aliases, execute, tall);
      } else if (typeof node.script === "string") {
        card = scriptCard(id, node.script);
      } else throw new Error(`${name} の ${node.id}: 図にしていない種類のノード。engine/figure/figure.ts を広げる`);
      cards.set(id, card);
      nodes.push({ id, width: card.w, height: card.h });
      exits[node.id] = id;
    }
    const exit = (from: string, of: string) => {
      const found = exits[from];
      if (found === undefined) throw new Error(`${name}: ${of} の ${from} が無い`);
      return found;
    };
    for (const node of doc.nodes) for (const from of node.depends_on ?? []) edges.push([exit(from, "depends_on"), `${prefix}${node.id}`]);
    const entries = doc.nodes.filter((node) => (node.depends_on ?? []).length === 0).map((node) => `${prefix}${node.id}`);
    return { nodes, entries, exit: doc.returns === undefined ? undefined : exit(doc.returns, "returns") };
  };
  const doc = read(`${PLACE.workflow}/${workflow}.yaml`);
  const top = add(workflow, "", []);
  // 入力と、返す物のラベル。返す物は、returns を書いたワークフローにだけ出す。
  const ends: [string, Card][] = [["(入力)", pill(["入力", ...Object.keys(doc.inputs ?? {})].join("  "))]];
  for (const entry of top.entries) edges.push(["(入力)", entry]);
  if (top.exit !== undefined) {
    ends.push(["(返す)", pill(`返す  ${doc.returns}`)]);
    edges.push([top.exit, "(返す)"]);
  }
  for (const [id, card] of ends) cards.set(id, card);
  const laid: ElkNode = {
    id: "root",
    layoutOptions: LAYOUT,
    children: [...top.nodes, ...ends.map(([id, card]) => ({ id, width: card.w, height: card.h }))],
    edges: edges.map(([from, to], i): ElkExtendedEdge => ({ id: `e${i}`, sources: [from], targets: [to] })),
  };
  const graph = await new ELK().layout(laid);
  // 図の本体。位置は、親の箱からの相対で返るので、根からの位置に直して描く。線の位置は、線を置いた箱（container）からの相対で返る。
  const root = { x: 0, y: 0 };
  const origin = new Map<string, Point>([["root", root]]);
  const shapes: string[] = [];
  const boxes: { svg: string; link?: string }[] = []; // link は、HTML 版で、押すと開く文の名前
  const walk = (node: ElkNode, at: Point) => {
    for (const child of node.children ?? []) {
      const p = { x: at.x + (child.x ?? 0), y: at.y + (child.y ?? 0) };
      origin.set(child.id, p);
      const called = frames.get(child.id);
      if (called !== undefined) shapes.push(frame(p.x, p.y, child.width ?? 0, child.height ?? 0, child.id, called));
      else {
        const card = cards.get(child.id);
        if (card === undefined) throw new Error(`${workflow}: ${child.id} のカードが無い`);
        boxes.push({ svg: `<g data-node="${esc(child.id)}">${card.draw(p.x, p.y)}</g>`, link: card.dialog?.id });
      }
      walk(child, p);
    }
  };
  walk(graph, root);
  const lines = (graph.edges ?? []).flatMap((edge) => {
    const container = edge.container ?? "root"; // container が無い線は、根に置いた線
    const at = origin.get(container);
    if (at === undefined) throw new Error(`${workflow}: 線 ${edge.id} を置いた箱 ${container} の位置が無い`);
    const shift = (p: Point) => ({ x: p.x + at.x, y: p.y + at.y });
    return (edge.sections ?? []).map(
      (s) =>
        `<path d="${path([s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(shift))}" class="edge" data-from="${esc(edge.sources[0] ?? "")}" data-to="${esc(edge.targets[0] ?? "")}" fill="none" stroke="#cbd5e1" stroke-width="1.25" marker-end="url(#ar)"/>`,
    );
  });
  // SVG 版は静的な図なので、カードを押せる形にするのは HTML 版だけ。
  const body = (linked: boolean) => [...shapes, ...lines, ...boxes.map((box) => (linked && box.link !== undefined ? `<a href="#${box.link}">${box.svg}</a>` : box.svg))].join("\n");
  const [gw, gh] = [graph.width ?? 0, graph.height ?? 0];
  const title = `<title>${esc(`${workflow} の流れの図（engine/figure/figure.ts が YAML から作る。手で直さない）`)}</title>`;

  // SVG 版: 見出しと地模様を足し、本体を見出しの下の、横の真ん中に置く。
  const w = Math.max(gw + PAD * 2, width(workflow, 26) + PAD * 2);
  const h = gh + HEAD + PAD;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}">`,
    title,
    `<defs>${DEFS}</defs>`,
    '<rect width="100%" height="100%" fill="#f8fafc"/>',
    text(PAD, 34, "WORKFLOW", `font-size="10.5" font-weight="700" letter-spacing="2.5" fill="${INK.accent}"`),
    text(PAD, 64, workflow, `font-size="26" font-weight="800" letter-spacing="-0.5" fill="${INK.strong}"`),
    `<g transform="translate(${(w - gw) / 2},${HEAD})">`,
    body(false),
    "</g>",
    "</svg>",
    "",
  ].join("\n");

  // HTML 版: 本体だけの SVG を入れ、見出しと操作の帯は HTML で出す。
  const [sw, sh] = [gw + PAD * 2, gh + PAD * 2];
  const stageSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}" viewBox="${-PAD} ${-PAD} ${sw} ${sh}" font-family="${FONT}">\n${title}\n<defs>${DEFS}</defs>\n${body(true)}\n</svg>`;
  const dialogs = [...cards.values()].flatMap((card) => (card.dialog === undefined ? [] : [card.dialog.html]));
  const html = [
    "<!doctype html>",
    '<html lang="ja">',
    `<head><meta charset="utf-8"><title>${esc(workflow)} の流れの図</title>`,
    `<style>${STYLE}</style></head>`,
    "<body>",
    `<!-- ${FLOWS}/${workflow}.html は、engine/figure/figure.ts が YAML から作る。手で直さない。 -->`,
    `<header class="top"><div><p>WORKFLOW</p><h1>${esc(workflow)}</h1></div></header>`,
    `<main id="stage">\n${stageSvg}\n</main>`,
    '<div class="zoom" title="つかむかホイールで動かす · Ctrl か ⌘ とホイールで拡大と縮小"><button type="button" class="z" data-zoom="out" aria-label="縮小">−</button><button type="button" class="z" data-zoom="fit">全体</button><button type="button" class="z" data-zoom="one" title="100% に戻す">100%</button><button type="button" class="z" data-zoom="in" aria-label="拡大">＋</button><span>カードを押すと、AI に渡る文が開く</span></div>',
    ...dialogs,
    `<script>${VIEWER}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
  return { svg, html };
}

// 図を作り直す。check なら書かずに比べ、違う図の、根からのパスを返す（無い図、古い図、ワークフローの無い図）。
export async function figures(repo: string, check: boolean): Promise<string[]> {
  const workflows = readdirSync(join(repo, PLACE.workflow)).flatMap((file) => file.match(NAME)?.[1] ?? []);
  const tmp = mkdtempSync(join(tmpdir(), "arsenal-figure-"));
  const want = new Map<string, string>();
  try {
    const execute = runner(expand(repo, tmp));
    for (const name of workflows) {
      const { svg, html } = await render(repo, name, execute);
      want.set(`${FLOWS}/${name}.svg`, svg).set(`${FLOWS}/${name}.html`, html);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const have = existsSync(join(repo, FLOWS))
    ? readdirSync(join(repo, FLOWS))
        .filter((file) => /\.(svg|html)$/.test(file)) // OS やエディターが作るファイル（.DS_Store など）は見ない
        .map((file) => `${FLOWS}/${file}`)
    : [];
  const stale = [...new Set([...want.keys(), ...have])].filter((file) => !existsSync(join(repo, file)) || readFileSync(join(repo, file), "utf8") !== want.get(file)).sort();
  if (!check) {
    mkdirSync(join(repo, FLOWS), { recursive: true });
    for (const file of stale) {
      const body = want.get(file);
      if (body === undefined) rmSync(join(repo, file));
      else writeFileSync(join(repo, file), body);
    }
  }
  return stale;
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  const stale = await figures(join(import.meta.dir, "../.."), check);
  // elkjs は、読み込んだときに、ワーカーの中だと見なして全体の onmessage に受け口を置き、Bun はそれが在ると終わらない。外して、自然に終わらせる。
  globalThis.onmessage = null;
  if (check && stale.length > 0) {
    console.error(`${stale.join(", ")}: error[figure-matches-yaml]: 流れの図が、ワークフローの YAML（取り込んだステップ、部品、aliases.yaml を含む）と合わない。理由: 古い図は、流れを誤って見せる。`);
    console.error(" = 直し方: bun run --cwd dev fix で作り直し、図を commit する。図は手で直さない。");
    process.exitCode = 1;
  } else for (const file of stale) console.log(`書いた: ${file}`);
}
