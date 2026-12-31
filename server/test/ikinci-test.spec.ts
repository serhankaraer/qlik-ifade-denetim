import { denetle } from '../src/kural/denetle';
import type { AppIcerik, HamNesne, Model } from '../src/tipler';

const N = 2_000_000;
const a = (ad: string, tablo = 'H', dolu?: number) => ({ ad, tablolar: tablo.split(' '), farkli: 50, dolu });
const MODEL: Model = { tablolar: [{ ad: 'H', satir: N }, { ad: 'K', satir: 900 }], alanlar: [a('Tutar'), a('No', 'H', N), a('EkNo', 'H', N - 5), a('Belirsiz'), a('Ay'), a('Bolge'), a('Tarih'), a('Tarih2'), a('Hesap'), a('KAd', 'K')] };
const bul = (kural: string, metin: string, yer: 'Ölçü' | 'Boyut' | 'Hesaplama koşulu' = 'Ölçü') => {
  const n: HamNesne = { id: 'n', tip: 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: [{ alanlar: [yer === 'Boyut' ? metin : 'Ay'] }], ifadeler: [{ yer, metin }] };
  const ic: AppIcerik = { nesneler: [n], degiskenler: [], anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: MODEL };
  return denetle(ic).bulgular.find((b) => b.kural === kural);
};

it('E1: farklı değer sayısına bakmaz, Kritik', () => expect(bul('E1', 'Sum({<Tarih=Tarih2>} Tutar)')).toMatchObject({ onem: 'kritik' }));
it('B3: boyutta büyük tablonun alanı Kritik, küçüğünki Uyarı', () => {
  expect(bul('B3', "=SubField(Hesap,'-',2)", 'Boyut')!.onem).toBe('kritik');
  expect(bul('B3', "=SubField(KAd,'-',2)", 'Boyut')!.onem).toBe('uyari');
});
it('C12: yalnız dışta Uyarı, yalnız içte Bilgi', () => {
  expect(bul('C12', 'Avg({<Bolge={1}>} Aggr(Sum(Tutar), Ay))')!.onem).toBe('uyari');
  expect(bul('C12', 'Max(Aggr(Sum({<Bolge={1}>} Tutar), Ay))')!.onem).toBe('bilgi');
});
it('C5: boş anahtar varsa payda NullCount ile, bilinmiyorsa uyarı notu', () => {
  expect(bul('C5', 'Avg(Aggr(Sum(Tutar), No))')).toMatchObject({ oneri: 'Sum(Tutar)/Count(distinct No)', aciklama: 'Ortalama için No başına ara tablo kuruluyor.' });
  expect(bul('C5', 'Avg(Aggr(Sum({<Bolge={1}>} Tutar), EkNo))')!.oneri).toBe('Sum({<Bolge={1}>} Tutar)/(Count({<Bolge={1}>} distinct EkNo)+If(NullCount({<Bolge={1}>} EkNo)>0,1,0))');
  expect(bul('C5', 'Avg(Aggr(Sum(Tutar), Belirsiz))')).toMatchObject({ oneri: 'Sum(Tutar)/Count(distinct Belirsiz)', aciklama: expect.stringContaining('NullCount(Belirsiz)') });
});
it('C6: Max(Aggr(NODISTINCT …)) sarmalı; Sum sarmalında hazır öneri yok', () => {
  expect(bul('C6', 'Sum(Tutar)/Max(Aggr(NODISTINCT Sum(Tutar), Bolge))')).toMatchObject({ parca: 'Max(Aggr(NODISTINCT Sum(Tutar), Bolge))', oneri: 'Sum(TOTAL <Bolge> Tutar)' });
  expect(bul('C6', 'Sum(Aggr(NODISTINCT Sum(Tutar), Bolge))')!.oneri).toBeUndefined();
  expect(bul('C6', 'Max(Aggr(Sum(Tutar), Bolge))')).toBeUndefined();
});
it('I2: yalın toplam Bilgi, Aggr varsa Kritik', () => {
  expect(bul('I2', 'Count(distinct No)<1000', 'Hesaplama koşulu')!.onem).toBe('bilgi');
  expect(bul('I2', 'Sum(Aggr(Sum(Tutar),No))<1000', 'Hesaplama koşulu')!.onem).toBe('kritik');
});
