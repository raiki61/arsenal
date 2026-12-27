// 抜き書きの上限（1 つの種類ごとの数 count と、1 つの字数の下限 chars）を返す。値の正本は、抜き書きを照合するスクリプト（recheck-excerpts）にある。
// 照合で外す境と、抜き書きを書く側に頼む上限を、1 つの値にするため（方式設計書の「設計の考え方」の 2）。
import { MAX_PER_CLASS, MIN_CHARS } from "./recheck-excerpts";

process.stdout.write(JSON.stringify({ count: MAX_PER_CLASS, chars: MIN_CHARS }));
