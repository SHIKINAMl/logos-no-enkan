// 種から決まる乱数。状態は整数1つなので、ゲームの状態と一緒に保存できる
export interface RandomState { random: number }

/** 0以上1未満の乱数を返し、state.random を次へ進める（mulberry32） */
export function nextRandom(state: RandomState): number {
  state.random = (state.random + 0x6d2b79f5) >>> 0;
  let t = state.random;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const pickOne = <T>(state: RandomState, items: readonly T[]): T => items[Math.floor(nextRandom(state) * items.length)]!;

/** 重ならないように count 個になるまで選び、chosen に足す */
export function fillFrom<T>(state: RandomState, chosen: Set<T>, count: number, items: readonly T[]) {
  if (new Set([...chosen, ...items]).size < count) throw new Error('選べる候補が足りない');
  while (chosen.size < count) chosen.add(pickOne(state, items));
}

/** 並びを混ぜる。もとの並びは変えない */
export function shuffled<T>(state: RandomState, items: readonly T[]): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}
