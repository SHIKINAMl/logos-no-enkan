// 唱えた呪文を画像で残す小窓。保存、共有、コピーができる
import SHARE from '../data/share.json';
import type { CastRecord } from '../game/game.ts';
import { drawCard } from './card.ts';
import { byId, element } from './dom.ts';
import type { Engine } from './engine.ts';

const PNG = 'image/png';

/** 開くための関数を返す。enemy は、呪文をぶつけた魔物 */
export function createKeepsake(engine: Engine) {
  const dialog = byId<HTMLDialogElement>('keepsake'), view = byId('keepsake-view'), message = byId('keepsake-message');
  const save = byId<HTMLButtonElement>('keepsake-save'), share = byId<HTMLButtonElement>('keepsake-share'), copy = byId<HTMLButtonElement>('keepsake-copy');
  let url = '', opened = 0;
  const release = () => { if (url) URL.revokeObjectURL(url); url = ''; };
  byId<HTMLButtonElement>('keepsake-close').onclick = () => dialog.close();
  dialog.onclick = (event) => { if (event.target === dialog) dialog.close(); };
  dialog.onclose = () => { opened++; view.replaceChildren(); release(); };

  return async (record: CastRecord, enemy: string) => {
    const turn = ++opened;
    for (const button of [save, share, copy]) button.hidden = true;
    message.textContent = '呪文を写し取っています';
    dialog.showModal();
    try {
      const { circle, chant, kinds } = await engine.recall(record.words, record.powers);
      const blob = await drawCard({ title: record.title, damage: record.damage, enemy, chant, kinds, circle });
      if (turn !== opened) return; // 描いている間に閉じられた
      const file = new File([blob], `ロゴスの円環_${record.title}.png`, { type: PNG });
      const text = `「${record.title}」${record.words.join('→')} ${SHARE.tag}`;
      url = URL.createObjectURL(blob);
      const image = element('img');
      image.src = url;
      image.alt = `呪文「${record.title}」の画像`;
      view.replaceChildren(image);
      message.textContent = '';

      save.onclick = () => {
        const link = element('a');
        link.href = url;
        link.download = file.name;
        link.click();
        message.textContent = '画像を保存しました';
      };
      share.onclick = () => navigator.share({ files: [file], text: `${text}\n${SHARE.url}` }).catch((error: Error) => {
        if (error.name !== 'AbortError') message.textContent = '共有できませんでした。画像を保存してお使いください。';
      });
      copy.onclick = () => navigator.clipboard.write([new ClipboardItem({ [PNG]: blob })]).then(
        () => { message.textContent = '画像をコピーしました'; },
        () => { message.textContent = 'コピーできませんでした。画像を保存してお使いください。'; });
      save.hidden = false;
      share.hidden = !navigator.canShare?.({ files: [file] });
      copy.hidden = typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write;
    } catch (error) {
      console.error(error);
      if (turn === opened) message.textContent = '呪文を写し取れませんでした。閉じて、もう一度お試しください。';
    }
  };
}
export type Keepsake = ReturnType<typeof createKeepsake>;
