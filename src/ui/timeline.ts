// 演出の間合い。途中で早送りすると、残りをすべてすぐに進める
export function createTimeline() {
  let hurried = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let release = () => {};
  return {
    /** 動きを省いて、結果だけを見せるか */
    get hurried() { return hurried; },
    wait: (ms: number) => (hurried ? Promise.resolve() : new Promise<void>((done) => {
      const timer = setTimeout(done, ms);
      release = () => { clearTimeout(timer); done(); };
    })),
    hurry() { hurried = true; release(); },
  };
}
export type Timeline = ReturnType<typeof createTimeline>;
