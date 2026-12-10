// 実行の再生のページ。ステップごとの出来事の並び（timeline.ts）と、名前の箱の図のデータ（流れの図の Figure の compact）と、ページの中のスクリプト（view/。入口は view/main.ts）を、1 枚の HTML にする。
// HTML は 1 枚で完結させる（ほかのファイルを読まない）。VS Code のビューアは body の中身を div で包み、body に左右の余白を持つので、画面の枠（#app）は、body の高さにも 100vw × 100vh にも頼らず、窓に固定する（100vw にすると、余白の分だけ右が切れた）。
// 会話の列は 1 列にし、送り手は左の欄の印で分ける（W はワークフロー、AI は AI、番号の丸は sub-agent）。色は 1 つの意味に 1 つにする: ワークフローが送った物は薄い藍、ほかのステップから入れた値は琥珀、AI は灰青（slate）、答えは緑（緑は答えと済みと、差分の足した行にだけ使う）。
// 図はページの上に全幅で置き、その下の左にステップの一覧、右に会話の列を置く。図の描き方は view/map.ts、置き方は view/main.ts の頭にある。
// 字は切らず、畳まない（オーナーの決め）。狭い所では、折り返すか、次の行へ送る。
// ページの操作と説明の字は英語にする（skill、sub-agent などの語はそのまま）。埋めた流れの図は、図の日本語の字のまま。
// HTML に入る物: 組み直した実行の記録の全部（AI に渡した文、答え、スクリプトの出力、サブエージェントへの頼みと返事、ツールの失敗の文、ツールの呼び出しごとに引数 1 つ）。ホームのパスは ~ に縮める（tilde）。実行に渡した入力の値は、文に入った所のほかには入れない。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { homedir } from "node:os";
import { join } from "node:path";
import type { Figure } from "../figure/figure";
import type { Timeline } from "./timeline";
import type { Data } from "./view/state";
import { STYLE } from "./view/style";

// 記録の字の中の、ホームのパスを ~ に縮める（例: /home/<名前>/.arsenal/… → ~/.arsenal/…）。HTML は人に渡せる 1 枚なので、使う人の名前を出さない。
// 縮めるのは表示のためだけで、記録の字を置き換えるのはこれだけにする（ほかの字は変えない）。パスの区切りの前か、パスに使う字の続かない所にあるホームだけを縮める（/home/ab が /home/abc を縮めない）。
// 記録の字には、JSON の字のまま入った物（スクリプトの出力など）があるので、JSON の中の形（\ が \\ になる）も縮める。Windows のホーム（\ を含む）は、/ で書いた形も縮める。ホームが空か区切りだけなら、何もしない。
// パスをフォルダの名前にした形（区切りと . を - にした物。例: -home-<名前>-src-… は、AI のツールが会話を置くフォルダの名前に出る）も縮める。この形は後ろに - が続くので、- の前でも縮める。
export function tilde<T>(value: T, home: string): T {
  if (home.replace(/[\\/]/g, "") === "") return value;
  const flat = home.replace(/[\\/:.]/g, "-");
  const forms = [...new Set([home, JSON.stringify(home).slice(1, -1), ...(home.includes("\\") ? [home.replaceAll("\\", "/")] : []), flat])].sort((a, b) => b.length - a.length);
  const shrink = (x: string, form: string) => {
    let out = "";
    let from = 0;
    for (let at = x.indexOf(form); at >= 0; at = x.indexOf(form, at + form.length)) {
      const next = x[at + form.length];
      if (next !== undefined && (form === flat ? /[\w.]/ : /[\w.-]/).test(next)) continue;
      out += `${x.slice(from, at)}~`;
      from = at + form.length;
    }
    return out + x.slice(from);
  };
  const walk = (x: unknown): unknown => {
    if (typeof x === "string") return forms.reduce(shrink, x);
    if (Array.isArray(x)) return x.map(walk);
    if (typeof x === "object" && x !== null) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]));
    return x;
  };
  return walk(value) as T;
}

// 殻の HTML。実行ごとに変わる物は、データ（data。JSON の入れ物）だけにし、見出しの字、図、会話の列は、ページの中のスクリプトが、データから書く。
// データは、スクリプトとして動かない JSON の入れ物に入れる。< を逃がして、記録の字が入れ物を閉じないようにする。
export async function page(figure: Figure, timeline: Timeline): Promise<string> {
  const data: Data = { timeline: tilde(timeline, homedir()), map: figure.compact };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return [
    "<!doctype html>",
    '<html lang="en">',
    '<head><meta charset="utf-8"><title>Replay</title>',
    `<style>${STYLE}</style>`,
    `<script type="application/json" id="data">${json}</script></head>`,
    "<body>",
    '<div id="app">',
    '<header><span class="tag">REPLAY</span><h1 id="title"></h1><div class="meta"><span>final status <b id="status"></b></span><span>running now <b id="live">0</b></span><span>cost <b id="cost">—</b></span><span id="when"></span></div></header>',
    '<div id="failure"></div>',
    '<div id="band"><div id="stage"></div><div id="zoom"><button type="button" class="b" id="zoomIn" title="Zoom in (Ctrl or ⌘ with the wheel, or pinch)">+</button><button type="button" class="b" id="zoomOut" title="Zoom out (Ctrl or ⌘ with the wheel, or pinch)">−</button><button type="button" class="b" id="zoomReset" title="Back to the original size">Reset</button></div></div>',
    '<div id="main">',
    '<div id="roster"></div>',
    '<div id="side">',
    '<div id="thead"><b id="tName"></b><span id="tState"></span><span class="sp"></span><button type="button" class="b on" id="follow" title="On: the conversation switches to the step that is running and stays at its newest message. Picking a step turns it off.">Following the run</button></div>',
    '<p class="about">What each AI received is rebuilt from the workflow and step definitions in this repository, filled with the values from the run\'s records. Archon does not keep the text as sent.</p>',
    '<div id="jump"></div><div id="thread"></div><button type="button" class="newer" id="newer" hidden>↓ Newest</button></div>',
    "</div>",
    '<footer><div class="ctl"><button type="button" class="b" id="play">▶ Play</button><button type="button" class="b" id="prev" title="Back to the previous message of this step (←). Later messages leave the conversation, as they had not happened yet.">‹ msg</button><button type="button" class="b" id="next" title="Forward to the next message of this step (→)">msg ›</button><button type="button" class="b" data-sp="1">1×</button><button type="button" class="b on" data-sp="2">2×</button><button type="button" class="b" data-sp="5">5×</button></div>',
    '<div id="lanes"><div id="past"></div><div id="headline"></div></div>',
    '<div class="ctl"><span id="clock"></span></div></footer>',
    "</div>",
    `<script>${await script()}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

// ページの中のスクリプト（view/main.ts と、そこから読む物）を、ブラウザで動く 1 本にまとめる。node_modules も、書き込める置き場も要らない（ファイルに書かない）。
// minify の whitespace は外さない: 外すと、まとめた物にソースのファイルの場所が注記で残り、使う人のホームのパスが出る。
// 字の中の </script は、HTML の script を閉じないように <\/script にする（JavaScript では同じ字）。
async function script(): Promise<string> {
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, "view/main.ts")], target: "browser", format: "iife", minify: { whitespace: true } });
  const [out] = built.outputs;
  if (out === undefined) throw new Error("bundling the page script gave no output");
  return (await out.text()).replace(/<\/script/gi, "<\\/script");
}
