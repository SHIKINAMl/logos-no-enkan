// クリアしたデッキを1つだけ、ブラウザ（localStorage）に残す。名前は残さず、読むたびに言葉から計算し直す
import type { Deck } from '../game/deck.ts';
import type { Engine } from './engine.ts';

const KEY = 'logos-no-enkan.deck';

/** 残せたかどうかを返す。保存を許さない設定のブラウザもある */
export function saveDeck({ hand }: Deck): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(hand)); return true; } catch { return false; }
}

/** 残したデッキ。まだないか、壊れていて使えなければ null */
export async function loadDeck(engine: Engine): Promise<Deck | null> {
  try {
    const text = localStorage.getItem(KEY);
    return text ? await engine.openDeck(JSON.parse(text)) : null;
  } catch (error) { console.error(error); return null; }
}
