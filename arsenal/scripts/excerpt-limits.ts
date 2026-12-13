// 抜き書きの上限（1 つの種類ごとの数と、1 つの字数の下限）を返す（count と chars）。受け取る物は無い。
// 値の正本は、抜き書きを照合するスクリプト（recheck-excerpts）の MAX_PER_CLASS と MIN_CHARS である。抜き書きを書く側に同じ値を渡し、照合で外す境と、書く側に頼む上限を 1 つの値にする（方式設計書の「設計の考え方」の 2）。
import { MAX_PER_CLASS, MIN_CHARS } from "./recheck-excerpts";

process.stdout.write(JSON.stringify({ count: MAX_PER_CLASS, chars: MIN_CHARS }));
