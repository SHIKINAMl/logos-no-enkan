// Web Worker の計算を、普通の非同期関数として呼べるようにする
import type { Message, Operations, Request } from './worker.ts';

export type Engine = { [K in keyof Operations]: (...args: Parameters<Operations[K]>) => Promise<ReturnType<Operations[K]>> };

/** 言葉のデータを読み終えたら使えるようになる */
export function startEngine(onProgress: (bytes: number) => void): Promise<Engine> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  let lastId = 0;
  const call = (operation: keyof Operations) => (...args: unknown[]) => new Promise<unknown>((resolve, reject) => {
    const id = ++lastId;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, operation, args } satisfies Request);
  });
  const engine = {
    newGame: call('newGame'), bonds: call('bonds'), chooseHand: call('chooseHand'), takePrize: call('takePrize'),
    tryEvent: call('tryEvent'), chooseTrial: call('chooseTrial'), proceed: call('proceed'),
    choosePath: call('choosePath'), pathOmens: call('pathOmens'), openDeck: call('openDeck'), encodeDeck: call('encodeDeck'), decodeDeck: call('decodeDeck'),
    rivals: call('rivals'), startDuel: call('startDuel'), castDuel: call('castDuel'),
    omens: call('omens'), cast: call('cast'), wordCircle: call('wordCircle'), recall: call('recall'),
  } satisfies Record<keyof Operations, unknown> as Engine; // 登録漏れは、ここで型エラーになる

  return new Promise((ready, broken) => {
    const fail = (message: string) => {
      const error = new Error(message);
      broken(error);
      for (const { reject } of waiting.values()) reject(error);
      waiting.clear();
    };
    worker.onerror = (event) => fail(event.message || '計算の準備に失敗しました');
    worker.onmessage = ({ data }: MessageEvent<Message>) => {
      if (data.type === 'progress') onProgress(data.bytes);
      else if (data.type === 'ready') ready(engine);
      else if (data.type === 'broken') fail(data.message);
      else {
        const request = waiting.get(data.id);
        waiting.delete(data.id);
        if (data.type === 'done') request?.resolve(data.value);
        else request?.reject(new Error(data.message));
      }
    };
  });
}
