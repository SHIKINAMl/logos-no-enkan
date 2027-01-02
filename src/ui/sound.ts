// 効果音。音声ファイルは使わず、その場で波形を計算して鳴らす。飾りなので、結果には関わらない
import type { Effect, Kind } from '../core/spell.ts';

const KEY = 'logos-no-enkan.sound', VOLUME = 0.9;
/** ニ短調の五音。どの組み合わせで重なっても濁らない */
const SCALE = [146.83, 174.61, 196, 220, 261.63];
const note = (i: number) => SCALE[i % SCALE.length]! * 2 ** Math.floor(i / SCALE.length);
/** 2つ目の音の高さの比。共鳴は澄んだ5度、反発は張りつめた増4度、無関係は重ねない */
const SECOND: Record<Kind, number> = { resonance: 1.5, repulsion: Math.SQRT2, unrelated: 0 };
/** 効くほど、当たった音が明るい */
const BRIGHT: Record<Effect, number> = { weak: 1, good: 0.7, shallow: 0.35, none: 0.15 };

interface Tone { at?: number; length: number; gain: number; type?: OscillatorType; /** 終わりの高さ。なければ変わらない */ to?: number; attack?: number }
interface Noise { at?: number; length: number; gain: number; from: number; to: number; q?: number; attack?: number }

/** 鳴らす先を渡すと、音の一式を返す。時刻は context の currentTime から数える */
export function createVoices(context: BaseAudioContext) {
  const out = context.createGain(), squeeze = context.createDynamicsCompressor(), hall = context.createConvolver(), wet = context.createGain(), level = context.createGain();
  out.gain.value = VOLUME;
  wet.gain.value = 0.35;
  // 大きな音が重なっても割れないように抑える
  squeeze.threshold.value = -14;
  squeeze.ratio.value = 8;
  // 石の広間の残響。消えていく雑音を1つ作って使う
  const { sampleRate } = context, echo = context.createBuffer(2, sampleRate * 2.2, sampleRate), hiss = context.createBuffer(1, sampleRate * 2, sampleRate);
  for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
  { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  hall.buffer = echo;
  out.connect(squeeze);
  out.connect(hall).connect(wet).connect(squeeze);
  // 抑える処理は全体を持ち上げるので、最後に下げて、割れない大きさにする
  level.gain.value = 0.55;
  squeeze.connect(level).connect(context.destination);

  function envelope(at: number, length: number, gain: number, attack: number) {
    const e = context.createGain(), t = context.currentTime + at;
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(gain, t + attack);
    e.gain.exponentialRampToValueAtTime(0.0001, t + length);
    e.connect(out);
    return { e, t };
  }
  function tone(pitch: number, { at = 0, length, gain, type = 'sine', to, attack = 0.006 }: Tone) {
    const { e, t } = envelope(at, length, gain, attack), o = context.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(pitch, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
    o.connect(e);
    o.start(t);
    o.stop(t + length);
  }
  function noise({ at = 0, length, gain, from, to, q = 1, attack = 0.004 }: Noise) {
    const { e, t } = envelope(at, length, gain, attack), s = context.createBufferSource(), f = context.createBiquadFilter();
    s.buffer = hiss;
    s.loop = true;
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + length);
    s.connect(f).connect(e);
    s.start(t, Math.random());
    s.stop(t + length);
  }
  /** 鐘。倍音を少しずらすと、金属の響きになる */
  const bell = (pitch: number, gain: number, length: number, at = 0) => [[1, 1], [2.01, 0.5], [2.76, 0.32], [5.4, 0.12]].forEach(([k, g]) => tone(pitch * k!, { at, length: length / Math.sqrt(k!), gain: gain * g! }));

  return {
    /** ボタンを押した */
    tap() { tone(note(5), { length: 0.12, gain: 0.3, type: 'triangle' }); },
    /** 場面が変わる */
    turn() { noise({ length: 0.5, gain: 0.3, from: 300, to: 1800, attack: 0.15 }); },
    /** order 番目のロゴスを置いた。前のロゴスとの関係で、重なる音が変わる */
    pick(order: number, kind?: Kind) {
      const pitch = note(5 + order * 2);
      bell(pitch, 0.16, 0.7);
      if (kind && SECOND[kind]) bell(pitch * SECOND[kind], 0.11, 0.8, 0.05);
    },
    /** ロゴスを外した */
    drop() { tone(note(6), { length: 0.18, gain: 0.3, type: 'triangle', to: note(3) }); },
    /** 陣の step 段目が開く */
    weave(step: number, kind?: Kind) {
      const pitch = note(step * 2);
      noise({ length: 0.7, gain: 0.07, from: 500, to: 3200, q: 3, attack: 0.25 });
      for (const k of [1, kind && SECOND[kind] ? SECOND[kind] : 2]) tone(pitch * k, { length: 1.3, gain: 0.11, type: 'triangle', attack: 0.12 });
      bell(pitch * 4, 0.05, 1.1, 0.1);
    },
    /** 陣から光が飛ぶ。反発は稲妻の音、共鳴は澄んだ音が重なる */
    volley(kind: Kind) {
      if (kind === 'repulsion') { for (let i = 0; i < 4; i++) noise({ at: i * 0.07, length: 0.14, gain: 0.34, from: 5200 - i * 700, to: 700, q: 0.8 }); return; }
      noise({ length: 0.42, gain: 0.3, from: 500, to: 4200, q: 2, attack: 0.3 });
      if (kind === 'resonance') for (const k of [1, 1.5]) tone(note(7) * k, { length: 0.5, gain: 0.09, type: 'triangle', to: note(11) * k, attack: 0.2 });
    },
    /** 陣そのものが、相手へ飛ぶ */
    launch() { noise({ length: 0.5, gain: 0.34, from: 200, to: 2600, q: 1.5, attack: 0.38 }); tone(70, { length: 0.5, gain: 0.3, to: 190, attack: 0.3 }); },
    /** 捧げた陣がほどける */
    unravel() { for (let i = 0; i < 8; i++) bell(note(17 - i), 0.05, 0.7, i * 0.1); noise({ length: 1.3, gain: 0.14, from: 3600, to: 400, q: 2, attack: 0.4 }); },
    /** 儀式で、新しいロゴスが生まれる */
    born() { bell(note(0), 0.3, 2.8); [5, 7, 9, 12].forEach((i, k) => bell(note(i), 0.1, 1.8, 0.05 + k * 0.06)); tone(note(0) / 2, { length: 1.6, gain: 0.3 }); },
    /** 1発が当たる */
    hit(effect: Effect) {
      noise({ length: 0.16, gain: 0.4, from: 900 + 2600 * BRIGHT[effect], to: 200 });
      tone(150, { length: 0.22, gain: 0.45, to: 55 });
      if (BRIGHT[effect] > 0.5) bell(note(12), 0.07 * BRIGHT[effect], 0.5);
    },
    /** 合計の一撃。impact は0〜1 */
    slam(impact: number, effect: Effect) {
      tone(120, { length: 0.5 + 0.5 * impact, gain: 0.5 + 0.4 * impact, to: 32 });
      noise({ length: 0.3 + 0.7 * impact, gain: 0.35 + 0.35 * impact, from: 500 + 3000 * BRIGHT[effect], to: 90, q: 0.7 });
      if (effect === 'weak') [0, 2, 4].forEach((i) => bell(note(10 + i), 0.09, 1.2, 0.03 * i));
    },
    /** 魔物が砕ける */
    shatter() {
      noise({ length: 1.5, gain: 0.3, from: 5200, to: 260, q: 0.8 });
      for (let i = 0; i < 9; i++) bell(note(14 + ((i * 7) % 9)), 0.05, 0.5, 0.05 + i * 0.07);
      [0, 2, 3].forEach((i) => tone(note(i), { at: 0.5, length: 2, gain: 0.13, type: 'triangle', attack: 0.3 }));
    },
    /** 灯が尽きる */
    doom() { for (const k of [1, Math.SQRT2, 0.5]) tone(98 * k, { length: 2.6, gain: 0.2, type: 'sawtooth', to: 41 * k, attack: 0.4 }); noise({ length: 2.4, gain: 0.25, from: 400, to: 60, attack: 0.6 }); },
    /** 魔力が育つ */
    grow() { [0, 1, 2, 4].forEach((i) => bell(note(10 + i), 0.07, 0.6, i * 0.07)); },
    /** 魔物が現れる */
    appear() { bell(note(0) / 2, 0.34, 2.6); noise({ length: 1.4, gain: 0.12, from: 120, to: 600, attack: 0.5 }); },
  };
}
type Voices = ReturnType<typeof createVoices>;

function createSound() {
  let on = true, context: AudioContext | null = null, voices: Voices | null = null;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* 保存を許さない設定。音は出す */ }
  const last = new Map<string, number>();
  return {
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* 残せなくても、いまの切り替えは効く */ }
      if (on) void context?.resume(); else void context?.suspend();
    },
    /** 名前の音を鳴らす。音を出せない環境でも、ゲームは止めない */
    play<K extends keyof Voices>(name: K, ...args: Parameters<Voices[K]>) {
      if (!on || document.hidden) return;
      // 詠唱を急ぐと同じ音が一度に重なるので、1回にまとめる
      const now = performance.now();
      if (now - (last.get(name) ?? -1e9) < 45) return;
      last.set(name, now);
      try {
        context ??= new AudioContext();
        voices ??= createVoices(context);
        // 画面に触れるまで、ブラウザは音を止めている
        if (context.state === 'suspended') void context.resume();
        (voices[name] as (...a: Parameters<Voices[K]>) => void)(...args);
      } catch (error) { console.error(error); on = false; }
    },
  };
}
export const sound = createSound();
