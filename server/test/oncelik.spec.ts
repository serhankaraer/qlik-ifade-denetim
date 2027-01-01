import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import { KURALLAR, KURAL, SINIF } from '../src/kural/katalog';
import { bulguFaydasi, bulguKolayligi, oncelikBul } from '../src/kural/oncelik';
import { ayarDuzelt } from '../src/tarama/tarama.service';
import type { DenetimAyari, HamNesne } from '../src/tipler';

const nesne = (id: string, metin: string, ek: object = {}): HamNesne => ({ id, tip: 'barchart', baslik: id, hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: [], ifadeler: [{ yer: 'Ölçü', metin, ...ek }] });
const bul = (n: HamNesne[], v: Record<string, string> = {}, ayar: Partial<DenetimAyari> = {}) =>
  denetle({ nesneler: n, degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [] }, { ...VARSAYILAN_AYAR, ...ayar }).bulgular;

it('her kuralın tek bir faydası ve kolaylığı var; sınıfların yok', () => {
  expect(KURALLAR.filter((k) => !k.fayda || !k.kolaylik).map((k) => k.id)).toEqual([]);
  expect([...SINIF].map((k) => KURAL.get(k)!.fayda)).toEqual([undefined, undefined]);
});
it('tablo', () => {
  expect((['yuksek', 'orta', 'dusuk'] as const).map((f) => (['kolay', 'orta', 'zor'] as const).map((k) => oncelikBul(f, k)))).toEqual([[1, 1, 2], [1, 2, 3], [2, 3, 3]]);
});
it('fayda önemle birlikte, kolaylık önerinin olup olmamasıyla değişir', () => {
  expect([bulguFaydasi('orta', 'uyari', 'kritik'), bulguFaydasi('yuksek', 'kritik', 'uyari'), bulguFaydasi('dusuk', 'uyari', 'bilgi'), bulguFaydasi('dusuk', 'bilgi', 'uyari')]).toEqual(['yuksek', 'orta', 'dusuk', 'orta']);
  expect([bulguKolayligi('kolay', false, true), bulguKolayligi('zor', true, false), bulguKolayligi('zor', false, true), bulguKolayligi('kolay', false, false)]).toEqual(['orta', 'orta', 'zor', 'kolay']);
});
it('bulguya yazılır; kural ayarı sabitler, önem ayarı önceliği değiştirmez', () => {
  const x = (a?: Partial<DenetimAyari>) => bul([nesne('n', "Sum(If(Durum='a', X))")], {}, a).find((b) => b.kural === 'A1')!;
  expect(x()).toMatchObject({ fayda: 'yuksek', kolaylik: 'kolay', oncelik: 1 });
  expect(x({ onem: { A1: 'bilgi' } })).toMatchObject({ onem: 'bilgi', oncelik: 1 });
  expect(x({ fayda: { A1: 'dusuk' }, kolaylik: { A1: 'zor' } })).toMatchObject({ fayda: 'dusuk', kolaylik: 'zor', oncelik: 3 });
  const d = bul([nesne('n', "$(='Sum(' & vAlan & ')')")]).filter((b) => SINIF.has(b.kural));
  expect(d.length).toBeGreaterThan(0);
  expect(d.map((b) => b.oncelik)).toEqual(d.map(() => undefined));
});
it('aynı değişkenden ya da ana ölçüden gelenler birlikte düzelir, elle yazılan kopyalar ayrı', () => {
  const A = "Sum(If(Durum='a', X))";
  const k = (n: HamNesne[], v?: Record<string, string>) => bul(n, v).filter((b) => b.kural === 'A1').map((b) => b.duzeltme);
  const d = k([nesne('a', '$(v)'), nesne('b', '$(v)/2')], { v: A });
  expect([d.length, new Set(d).size, !!d[0]]).toEqual([2, 1, true]);
  const o = k([nesne('a', A, { kutuphane: 'M' }), nesne('b', A, { kutuphane: 'M' })]);
  expect([o.length, new Set(o).size, !!o[0]]).toEqual([2, 1, true]);
  expect(k([nesne('a', A), nesne('b', A)])).toEqual([undefined, undefined]);
});
it('ayar: geçersiz değer ve bilinmeyen kural atılır, eski ayarda alan yoksa boş gelir', () => {
  expect(ayarDuzelt({ fayda: { A1: 'dusuk', A2: 'x', YOK: 'orta', X1: 'orta' }, kolaylik: { A1: 'zor' } })).toMatchObject({ fayda: { A1: 'dusuk' }, kolaylik: { A1: 'zor' } });
  expect(ayarDuzelt({ onem: {} })).toMatchObject({ fayda: {}, kolaylik: {} });
});
