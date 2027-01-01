import { expect, it } from 'vitest';
import { aramaDegerleri, BOS_ARAMA, degerCevir, duzeltildi, geriAl, ileriAl, kesit, metinYaz, temizle } from '../src/ifade-arama';

it('seçim adımları: geri, ileri; sunucunun düzeltmesi ve art arda yazma ayrı adım değil', () => {
  let d = degerCevir(BOS_ARAMA, 'fn', 'Sum', false);
  d = degerCevir(d, 'psay', '3', true);
  expect(d.son).toEqual({ alan: 'psay', deger: '3' });
  d = duzeltildi(d, { psay: ['3'] });
  expect([d.simdi.secim, d.son, d.geri.length]).toEqual([{ psay: ['3'] }, undefined, 2]);
  expect(geriAl(d).simdi.secim).toEqual({ fn: ['Sum'] });
  expect(ileriAl(geriAl(d)).simdi.secim).toEqual({ psay: ['3'] });
  d = metinYaz(metinYaz(d, 'a'), 'ag');
  expect([d.geri.length, d.simdi.q]).toEqual([3, 'ag']);
  expect(temizle(d).simdi).toEqual({ secim: {}, q: '', yapi: '' });
  expect(temizle(BOS_ARAMA)).toBe(BOS_ARAMA);
  expect(degerCevir(degerCevir(BOS_ARAMA, 'fn', 'Sum', false), 'fn', 'Sum', false).simdi.secim).toEqual({});
});
it('değer durumları', () => {
  const l = [{ deger: 'Sum', sayi: 3 }, { deger: 'Max', sayi: 1 }, { deger: 'Min', sayi: 0 }];
  const durum = (alan: string, s: string[]) => aramaDegerleri(alan, s, l).map((x) => x.durum);
  expect(durum('fn', [])).toEqual(['mumkun', 'mumkun', 'dislanmis']);
  expect(durum('fn', ['Sum'])).toEqual(['secili', 'alternatif', 'dislanmis']);
  expect(durum('birlikte', ['Sum'])).toEqual(['secili', 'mumkun', 'dislanmis']);
  expect(aramaDegerleri('haric', ['Min'], l)[2]).toMatchObject({ durum: 'secili', uymuyor: false });
  expect(aramaDegerleri('fn', ['Avg']).map((x) => [x.deger, x.sayi])).toEqual([['Avg', undefined]]);
});
it('uzun ifadenin kesiti aranan parçayı gösterir', () => {
  const m = `${'x'.repeat(500)}Sum(A)${'y'.repeat(500)}`;
  const k = kesit(m, 500, 506);
  expect([k.metin.slice(k.bas, k.son), k.kesik, k.metin.length < 280]).toEqual(['Sum(A)', true, true]);
  expect(kesit('Sum(A)', 0, 6)).toMatchObject({ metin: 'Sum(A)', kesik: false });
});
