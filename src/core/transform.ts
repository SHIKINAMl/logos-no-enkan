// 言葉を変えるベクトルの計算。どれも乱数を使わず、同じ入力なら同じ結果になる
import { sum, type Vector } from './words.ts';

/** a × x + b × y */
export const combine = (a: Vector, x: number, b: Vector, y: number): Vector => a.map((v, j) => v * x + b[j]! * y);

/** 引き算：a から b の意味を抜く */
export const subtract = (a: Vector, b: Vector) => combine(a, 1, b, -1);
/** たとえ：from から to への変化を、target にも起こす */
export const analogy = (target: Vector, from: Vector, to: Vector) => sum([target, subtract(to, from)]);
/** 間をとる */
export const blend = (a: Vector, b: Vector) => combine(a, 1, b, 1);
/** 正反対の向き */
export const invert = (a: Vector): Vector => a.map((v) => -v);

/** 外積：次元を3つずつの組に分け、組ごとに外積をとる。a と b を入れ替えると、正反対の向きになる */
export function cross(a: Vector, b: Vector): Vector {
  const out = new Float32Array(a.length);
  for (let j = 0; j + 2 < a.length; j += 3) for (let i = 0; i < 3; i++) {
    const p = j + ((i + 1) % 3), q = j + ((i + 2) % 3);
    out[j + i] = a[p]! * b[q]! - a[q]! * b[p]!;
  }
  return out;
}

/** 回転：次元を2つずつの組に分け、すべての組を同じ角度だけ回す。言葉同士の角度は変わらない */
export function rotate(a: Vector, degrees: number): Vector {
  const out = Float32Array.from(a), t = (degrees * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t);
  for (let j = 0; j + 1 < a.length; j += 2) {
    out[j] = cos * a[j]! - sin * a[j + 1]!;
    out[j + 1] = sin * a[j]! + cos * a[j + 1]!;
  }
  return out;
}
