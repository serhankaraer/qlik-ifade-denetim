import { denetle } from '../src/kural/denetle';
import { esle, gorunum, isaretKaldir, isaretKoy, kararla, type AppKararlari } from '../src/tarama/isaret';
import type { AppIcerik, HamNesne, Karar, Model, Sonuc } from '../src/tipler';

const nesne = (id: string, l: string[], ek: Partial<HamNesne> = {}): HamNesne => ({ id, tip: 'barchart', baslik: id, hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [], ifadeler: l.map((metin, i) => ({ yer: 'Ölçü', konum: `Ölçü ${i + 1}`, metin })), ...ek });
const oku = (n: HamNesne[], v: Record<string, string> = {}, model?: Model) => {
  const ic: AppIcerik = { nesneler: n, degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], gecenAlanlar: [], model };
  return denetle(ic) as unknown as Sonuc;
};
const K: Karar = { kapsam: 'nesne', not: 'n', kim: 'gel', zaman: 'z', durum: 'bekliyor' };
const ONAY = { kim: 'onay', zaman: 'z2', not: '' };
/** kuralın bulgularının işaret durumu, bulgu sırasıyla */
const durum = (s: Sonuc, k: AppKararlari, kural = 'A1') => {
  const { m } = esle(s, k);
  return s.bulgular.filter((b) => b.kural === kural).map((b) => { const e = m.get(b.id); return e ? gorunum(k, e).durum : '-'; });
};
const bul = (s: Sonuc, kural = 'A1', n = 0) => s.bulgular.filter((b) => b.kural === kural)[n];
const isaret = (s: Sonuc, k: AppKararlari, b = bul(s)) => gorunum(k, esle(s, k).m.get(b.id)!);
const onayla = (s: Sonuc, k: AppKararlari, b = bul(s), sonuc: 'onayli' | 'red' = 'onayli') => kararla(k, b, esle(s, k).m.get(b.id)!, sonuc, ONAY);
const onayli = (s: Sonuc, kapsam: Karar['kapsam'] = 'nesne', b = bul(s)) => onayla(s, isaretKoy({}, s, b, { ...K, kapsam }), b);

const IF = "Sum(If(Durum='a', X))";

it('boşluk, açıklama ve baştaki = farkı işareti düşürmez; tırnak içindeki boşluk düşürür', () => {
  const k = onayli(oku([nesne('n', [`${IF}/Max(Y)`])]));
  expect(durum(oku([nesne('n', [`= Sum( If(Durum='a',X) ) / Max(Y) // not`])]), k)).toEqual(['onayli']);
  const b = onayli(oku([nesne('n', [`${IF}&'a b'`])]));
  expect(durum(oku([nesne('n', [`${IF}&'a  b'`])]), b)).toEqual(['bekliyor']);
});

it('ifadenin başka yeri değişince onaya düşer; eski ve yeni görünür; geri alınınca ya da onaylanınca döner', () => {
  const k = onayli(oku([nesne('n', [`${IF}/Max(Y)`])]));
  const s = oku([nesne('n', [`${IF}/Max(Z)`])]);
  expect(isaret(s, k)).toMatchObject({ durum: 'bekliyor', kim: 'gel', degisim: { onayliydi: true, eski: { metin: `${IF}/Max(Y)` }, yeni: { metin: `${IF}/Max(Z)` } } });
  expect(isaret(s, k)).not.toHaveProperty('yerler');
  expect(durum(oku([nesne('n', [`${IF}/Max(Y)`])]), k)).toEqual(['onayli']);
  const y = onayla(s, k);
  expect(durum(s, y)).toEqual(['onayli']);
  expect(durum(oku([nesne('n', [`${IF}/Max(Y)`])]), y)).toEqual(['bekliyor']); // eski hali artık onaylı değil
  const r = onayla(s, k, bul(s), 'red');
  expect(durum(s, r)).toEqual(['red']);
});

it('sorunlu parça değişince işaret kaybolmaz: yeni parçaya eski haliyle birlikte onaya düşer', () => {
  const k = onayli(oku([nesne('n', [IF])]));
  const s = oku([nesne('n', ["Sum(If(Durum='b', X))"])]);
  expect(isaret(s, k)).toMatchObject({ durum: 'bekliyor', degisim: { eski: { metin: IF } } });
  const y = onayla(s, k);
  expect(durum(s, y)).toEqual(['onayli']);
  expect(Object.keys(y)).toHaveLength(1);
  expect(isaretKaldir(k, s, bul(s))).toEqual({});
  // başka nesnedeki aynı kural etkilenmez
  expect(durum(oku([nesne('m', ["Sum(If(Durum='b', X))"])]), k)).toEqual(['-']);
});

it('değişken tanımı değişince düşer: $(v), adıyla yazılan ve iç içe değişken', () => {
  const m = `${IF}/$(vA)*vB`;
  const v = { vA: 'Max($(vC))', vB: '10', vC: 'Y', vYok: '1' };
  const k = onayli(oku([nesne('n', [m])], v));
  expect(durum(oku([nesne('n', [m])], { ...v, vYok: '2', vC: ' Y ' }), k)).toEqual(['onayli']);
  for (const d of [{ vA: 'Min($(vC))' }, { vB: '20' }, { vC: 'Z' }]) expect(durum(oku([nesne('n', [m])], { ...v, ...d }), k)).toEqual(['bekliyor']);
});

it('app geneli işaret: sonradan eklenen yer onaysızdır, tek başına onaylanır; biri değişince öbürü kalır', () => {
  const k = onayli(oku([nesne('n1', [IF]), nesne('n2', [`${IF}*2`])]), 'app');
  const s = oku([nesne('n1', [IF]), nesne('n2', [`${IF}*3`]), nesne('n3', [`${IF}*4`])]);
  expect(durum(s, k)).toEqual(['onayli', 'bekliyor', 'bekliyor']);
  expect(isaret(s, k, bul(s, 'A1', 1)).degisim?.eski?.metin).toBe(`${IF}*2`);
  expect(isaret(s, k, bul(s, 'A1', 2)).degisim?.eski).toBeUndefined();
  const r = onayla(s, onayla(s, k, bul(s, 'A1', 1)), bul(s, 'A1', 2), 'red');
  expect(durum(s, r)).toEqual(['onayli', 'onayli', 'red']);
  // reddedilen yer yalnız kendisi için yeniden işaretlenir
  const y = isaretKoy(r, s, bul(s, 'A1', 2), K);
  expect(durum(s, y)).toEqual(['onayli', 'onayli', 'bekliyor']);
});

it('onay beklerken değişen yazım: onay görülen hale verilir', () => {
  const k = isaretKoy({}, oku([nesne('n', [`${IF}/Max(Y)`])]), bul(oku([nesne('n', [`${IF}/Max(Y)`])])), K);
  const s = oku([nesne('n', [`${IF}/Max(Z)`])]);
  expect(isaret(s, k)).toMatchObject({ durum: 'bekliyor', degisim: { onayliydi: false } });
  expect(durum(s, onayla(s, k))).toEqual(['onayli']);
});

it('ölçünün yeri kayınca işaret kalır; birden çok aday varsa eski hali aynı yerden alınır', () => {
  const k = onayli(oku([nesne('n', [IF, `${IF}*2`])]));
  expect(durum(oku([nesne('n', ['Sum(Y)', `${IF}*2`, IF])]), k)).toEqual(['onayli', 'onayli']);
  const s = oku([nesne('n', [`${IF}*5`, `${IF}*6`])]);
  expect([0, 1].map((i) => isaret(s, k, bul(s, 'A1', i)).degisim?.eski?.metin)).toEqual([IF, `${IF}*2`]);
});

it('ifadesi olmayan bulgu: tablo ve boyut değişince düşer, veri artınca düşmez', () => {
  const model = (farkli: number, satir: number, tablo = 'T', sayisal?: boolean): Model => ({ tablolar: [{ ad: tablo, satir }], alanlar: [{ ad: 'A', tablolar: [tablo], farkli, sayisal }, { ad: 'X', tablolar: [tablo], farkli: 5 }] });
  const n = nesne('n', ['Sum(X)']);
  const k = onayli(oku([n], {}, model(10, 100, 'T', true)), 'nesne', bul(oku([n], {}, model(10, 100, 'T', true)), 'J2'));
  expect(durum(oku([n], {}, model(999, 5000, 'T', true)), k, 'J2')).toEqual(['onayli']);
  expect(durum(oku([n], {}, model(10, 100, 'T')), k, 'J2')).toEqual(['onayli']); // tür bu okumada bilinmiyor
  expect(durum(oku([n], {}, model(10, 100, 'U', true)), k, 'J2')).toEqual(['bekliyor']);
  const t = (b: string[]) => oku([nesne('t', ['Sum(X)'], { tip: 'table', kolon: 12, hesaplamaKosulu: false, boyutlar: b.map((x) => ({ etiket: 'Ad', alanlar: [x] })) })]);
  const i = onayli(t(['A']), 'nesne', bul(t(['A']), 'I1'));
  expect([durum(t(['A']), i, 'I1'), durum(t(['B']), i, 'I1')]).toEqual([['onayli'], ['bekliyor']]);
});

it('1.10 öncesi işaret: ilk okumadaki yazım başlangıç sayılır', () => {
  const s = oku([nesne('n', [`${IF}/Max(Y)`])]);
  const [[a, { yerler: _, ...eski }]] = Object.entries(onayli(s));
  const { baslangic, m } = esle(s, { [a]: eski });
  expect(gorunum(baslangic!, m.get(bul(s).id)!).durum).toBe('onayli');
  expect(esle(s, baslangic!).baslangic).toBeUndefined();
  expect(durum(oku([nesne('n', [`${IF}/Max(Z)`])]), baslangic!)).toEqual(['bekliyor']);
});
