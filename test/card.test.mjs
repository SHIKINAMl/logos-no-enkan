// 呪文の画像：詠唱の折り返し
import test from 'node:test';
import assert from 'node:assert/strict';
import { chantOf, chantText } from '../src/core/spell.ts';
import { wrapChant } from '../src/ui/card.ts';

const edges = ['resonance', 'repulsion', 'unrelated'].map((kind) => ({ kind, swing: 90 })), kinds = edges.map((e) => e.kind);
const measure = (text) => text.length * 40;

test('画像の詠唱は、節の切れ目だけで折り返し、文字を落とさない', () => {
  for (const names of [['竜'], ['竜', '夜'], ['惨劇', '沈黙', '悪夢', '幽霊'], ['ファンタジー', 'コンサートホール', 'プレミアム', 'アルバイト']]) {
    const chant = chantOf(names, edges.slice(0, names.length - 1)), lines = wrapChant(chant, kinds, 940, measure);
    const texts = lines.map((line) => line.map((r) => r.text).join(''));
    assert.equal(texts.join(''), chantText(chant));
    assert.ok(texts.every((t) => /[、。]$/.test(t) && measure(t) <= 940), texts.join('／'));
    assert.ok(lines.length <= 3);
  }
});
