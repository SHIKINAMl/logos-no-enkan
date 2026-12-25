// 言葉のデータの読み込み
import vocabUrl from '../../prototype/vocab.json?url';
import powerUrl from '../../prototype/power.json?url';
import table from '../../prototype/tab.json';
import { createWords, type PowerFile, type VocabFile } from '../core/words.ts';

async function load<T>(url: string, onProgress?: (bytes: number) => void): Promise<T> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`読み込めませんでした: ${url}`);
  const chunks: BlobPart[] = [];
  let bytes = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onProgress?.((bytes += value.length));
  }
  return JSON.parse(await new Blob(chunks).text()) as T;
}

/** onProgress には、読み込んだバイト数を渡す */
export async function loadWords(onProgress?: (bytes: number) => void) {
  const [vocab, power] = await Promise.all([load<VocabFile>(vocabUrl, onProgress), load<PowerFile>(powerUrl)]);
  return { words: createWords(vocab, power), table };
}
