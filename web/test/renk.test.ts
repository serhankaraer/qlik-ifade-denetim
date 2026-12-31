import { describe, expect, it } from 'vitest';
import { isaretle, renklendir } from '../src/renk';

const r = (x: string, v?: string[]) => renklendir(x, v && new Set(v)).filter((p) => p.t).map((p) => `${p.t}:${x.slice(p.s, p.e)}`);
describe('renklendirme', () => {
  it('fonksiyon, alan, set değeri, sayı, değişken, açıklama', () => {
    expect(r(`Sum({<Yil={"20*"}, [A B]*={1}>} total Tutar)*$(vX) // not`)).toEqual(['fn:Sum', 'alan:Yil', 'metin:"20*"', 'alan:[A B]', 'sayi:1', 'anahtar:total', 'alan:Tutar', 'degisken:$(vX)', 'aciklama:// not']);
    expect(r(`If("Ad Soyad"='x' and vDonem=1, $(=Max(Yil)))`, ['vDonem'])).toEqual(['fn:If', 'alan:"Ad Soyad"', "metin:'x'", 'anahtar:and', 'degisken:vDonem', 'sayi:1', 'fn:Max', 'alan:Yil']);
    expect(r('$(vF(Sum(A)))/$(=Max(B))')).toEqual(['degisken:$(vF', 'fn:Sum', 'alan:A', 'degisken:)', 'fn:Max', 'alan:B']);
  });
  it('düz yazı alan sayılmaz; bozuk ifadede metin eksilmez', () => {
    expect(r('10 milyon satırın bir kısmı')).toEqual(['sayi:10']);
    for (const x of ["Sum({<A={'x", '$(', 'If(A>=1.5e3,"', '😀 A']) expect(renklendir(x).map((p) => x.slice(p.s, p.e)).join('')).toBe(x);
  });
  it('işaret renk parçasını böler', () => {
    const x = 'Sum(Tutar)';
    const p = isaretle(renklendir(x), 2, 6);
    expect([p.once, p.ic, p.sonra].map((l) => l.map((y) => x.slice(y.s, y.e)).join(''))).toEqual(['Su', 'm(Tu', 'tar)']);
  });
});
