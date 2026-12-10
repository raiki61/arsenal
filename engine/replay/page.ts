// 実行の再生のページ。見る側の殻（template/index.html と、そこから読む CSS とスクリプト。スクリプトの入口は template/main.ts）を 1 枚の HTML にまとめ、実行ごとに変わるデータ（ステップごとの出来事の並び（timeline.ts）と、流れの図のカードの図）だけを差す。
// 見た目と動きは、オーナーが選んだデザイナーの試作のまま（「デザイナーのとおりにする。中身を綺麗にするだけでいい」。オーナーの決め）。殻の HTML の形も、試作のまま。
// HTML は 1 枚で完結させる（ほかのファイルを読まない）。VS Code のビューアは body の中身を div で包み、body に左右の余白を持つので、画面の枠（#app）は、body の高さにも 100vw × 100vh にも頼らず、窓に固定する（template/style.css）。
// 左の欄に図と、その下にステップの一覧、右の欄に会話の列を置く。図の描き方と置き方は template/map.ts にある。
// 字は切らず、畳まない（オーナーの決め）。狭い所では、折り返すか、次の行へ送る。
// ページの操作と説明の字は英語にする（skill、sub-agent などの語はそのまま）。埋めた流れの図は、図の日本語の字のまま。
// HTML に入る物: 組み直した実行の記録の全部（timeline.ts の Item の全部の種類。ツールの呼び出しのどの引数が入るかは、timeline.ts の claude が決める）。ホームのパスは ~ に縮める（tilde）。実行に渡した入力の値は、文に入った所のほかには入れない。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { homedir } from "node:os";
import { join } from "node:path";
import { type Figure, toStage } from "../figure/figure";
import { ROOT } from "../figure/stage";
import type { Data } from "./template/state";
import { isObj } from "./template/words";
import type { Timeline } from "./timeline";

// 記録の字の中の、ホームのパスを ~ に縮める（例: /home/<名前>/.arsenal/… → ~/.arsenal/…）。HTML は人に渡せる 1 枚なので、使う人の名前を出さない。
// 縮めるのは表示のためだけで、記録の字を置き換えるのはこれだけにする（ほかの字は変えない）。パスの区切りの前か、パスに使う字の続かない所にあるホームだけを縮める（/home/ab が /home/abc を縮めない）。
// 欄の名前（JSON の中の名前）も縮める。記録の字には、JSON の字のまま入った物（スクリプトの出力など）があるので、JSON の中の形（\ が \\ になる）も縮める。Windows のホーム（\ を含む）は、/ で書いた形も縮める。ホームが空か区切りだけなら、何もしない。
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
    if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, v]) => [walk(k), walk(v)]));
    return x;
  };
  return walk(value) as T;
}

// ページ 1 枚。殻の HTML（template/index.html）を、CSS とスクリプトを中に入れた 1 枚にまとめ、実行ごとに変わる物（data。JSON の入れ物）だけを差す。見出しの字、図、会話の列は、ページの中のスクリプトが、データから書く。
// 図は、カードの中身と位置だけをデータに入れ、ページの中で、流れの図の描く所（engine/figure/stage.ts）が描く（図を描く所を 2 つ作らない）。
// 流れの図と同じ色と字体の CSS の変数（stage.ts の ROOT）も、ここで入れる（殻の CSS に写さない）。データは、スクリプトとして動かない JSON の入れ物に入れる。< を逃がして、記録の字が入れ物を閉じないようにする。
export async function page(figure: Figure, timeline: Timeline): Promise<string> {
  const data: Data = { timeline: tilde(timeline, homedir()), figure: toStage(figure) };
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const html = await shell();
  if (!html.includes("</head>")) throw new Error("the bundled page has no </head> to put the data before");
  return html.replace("</head>", () => `<style>${ROOT}</style><script type="application/json" id="data">${json}</script></head>`);
}

// 殻の HTML を、読むファイル（CSS と、template/main.ts から読むスクリプト）を中に入れた 1 枚にまとめる。node_modules も、書き込める置き場も要らない（ファイルに書かない）。
// minify の whitespace は外さない: 外すと、まとめた物にソースのファイルの場所が注記で残り、使う人のホームのパスが出る。
async function shell(): Promise<string> {
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, "template/index.html")], compile: true, target: "browser", minify: { whitespace: true } });
  const [out] = built.outputs;
  if (out === undefined) throw new Error("bundling the page gave no output");
  return out.text();
}
