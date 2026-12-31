import { ayAdi, bayrakAdi, oranAdi, zamanAdi } from '../src/kural/alan-adi';
import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import { modelCevir } from '../src/qlik/engine';
import type { AppIcerik, HamIfade, HamNesne, Model, ModelAlani } from '../src/tipler';

// Siparis (1) - Detay (çok); Kur bağlantısız ve tek değerli
const a = (ad: string, farkli: number, tablolar = 'Siparis', ek: Partial<ModelAlani> = {}): ModelAlani => ({ ad, farkli, tablolar: tablolar.split(' '), ...ek });
const MODEL: Model = {
  tablolar: [{ ad: 'Siparis', satir: 50_000 }, { ad: 'Detay', satir: 90_000 }, { ad: 'KurTablo', satir: 1 }],
  alanlar: [
    a('SiparisNo', 50_000, 'Siparis Detay'), a('Yil', 3), a('Ay', 12), a('AyNo', 12), a('Musteri', 9000), a('Tutar', 8000), a('Ciro', 8000), a('Kar', 7000), a('KarOrani', 900), a('BuYilMi', 2), a('Tip', 2), a('Yon', 2),
    a('Tarih', 700, 'Siparis', { tarih: 'tarih' }), a('Zaman', 40_000, 'Siparis', { tarih: 'zaman' }), a('TarihNo', 700, 'Siparis', { tarih: 'degil' }), a('Urun', 40, 'Detay'), a('KayitNo', 90_000, 'Detay'), a('Kur', 1, 'KurTablo'),
  ],
};
type N = { boyut?: string[]; tip?: string; ifadeler?: HamIfade[]; model?: Model; v?: Record<string, string> };
const calis = (olcu: string | undefined, o: N = {}) => {
  const n: HamNesne = { id: 'n', tip: o.tip ?? 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: (o.boyut ?? []).map((x) => ({ alanlar: [x] })), ifadeler: [...(olcu ? [{ yer: 'Ölçü' as const, metin: olcu }] : []), ...(o.ifadeler ?? [])] };
  const ic: AppIcerik = { nesneler: [n], degiskenler: Object.entries(o.v ?? {}).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: o.model ?? MODEL };
  return denetle(ic, { ...VARSAYILAN_AYAR, kapali: [] });
};
const kod = (x: string, o?: N) => calis(x, o).bulgular.map((b) => b.kural);
const bul = (k: string, x: string | undefined, o?: N) => calis(x, o).bulgular.find((b) => b.kural === k);

describe('yeni kurallar: bulgu ve öneri', () => {
  it.each<[string, string, string | undefined, N?]>([
    ['A11', 'Sum(Tutar*BuYilMi)', 'Sum({<BuYilMi*={1}>} Tutar)'],
    ['A11', 'Sum((Tutar-Kar)*BuYilMi)', 'Sum({<BuYilMi*={1}>} Tutar-Kar)'],
    ['B6', "Concat(distinct Urun, ',', KayitNo)", "Concat(distinct Urun,',')"],
    ['C9', 'Sum(Aggr(Sum(Tutar), Yil))', 'Aggr(Sum(Tutar), Yil, Ay)', { boyut: ['Ay'] }],
    ['C10', 'Sum(Aggr(Tutar, Musteri))', 'Aggr(Sum(Tutar), Musteri)'],
    ['C11', 'Aggr(Sum(Tutar), Musteri)', 'Sum(Aggr(Sum(Tutar), Musteri))'],
    ['C12', 'Avg({<Yil={2026}>} Aggr(Sum(Tutar), Ay))', 'Avg({<Yil={2026}>} Aggr(Sum({<Yil={2026}>} Tutar), Ay))'],
    ['C12', 'Max(Aggr(Sum({<Yil={2026}>} Tutar), Ay))', 'Max({<Yil={2026}>} Aggr(Sum({<Yil={2026}>} Tutar), Ay))'],
    ['D1', 'Sum(Tutar/Kur)', "Sum(Tutar/$(=Replace(Only(Kur),',','.')))"],
    ['D9', 'Count(SiparisNo)', 'Count(distinct SiparisNo)'],
    ['D9', "Count({<Tip={'a'}>} If(Yil=2, SiparisNo))", "Count({<Tip={'a'}>} distinct If(Yil=2,SiparisNo))"],
    ['D10', 'Avg({<Yil={1}>} Kar/Ciro)', 'Sum({<Yil={1}>} Kar)/Sum({<Yil={1}>} Ciro)'],
    ['D10', 'Avg(KarOrani)', undefined],
    ['E10', 'Sum({<Tarih={$(=Max(Tarih))}>} Tutar)', "{<Tarih={'$(=Date(Max(Tarih)))'}>}"],
    ['E10', "Sum({<Tarih={'$(=Today()-1)'}>} Tutar)", "{<Tarih={'$(=Date(Today()-1))'}>}"],
    ['E10', 'Sum({<Zaman={"$(=Max(Zaman))"}>} Tutar)', "{<Zaman={'$(=Timestamp(Max(Zaman)))'}>}"],
    ['E10', 'Sum({<Tarih={$(vSon)}>} Tutar)', "{<Tarih={'$(=Date($(vSon)))'}>}", { v: { vSon: '=Max(Tarih)' } }],
    ['E11', 'Sum({<Ay={$(=Max(Ay)-1)}>} Tutar)', undefined],
    ['E11', 'Sum({<AyNo={$(=Num(Month(Max(Tarih)))-1)}>} Tutar)', undefined],
    ['E12', "=Sum({<Tip={'a'}>} Kar)/Sum({<Tip={'a'}>}Ciro)", "{<Tip={'a'}>} Sum(Kar)/Sum(Ciro)"],
    ['E12', "Sum({<Tip={'a'}>} Kar)/Sum({<Tip={'a'}>} Ciro)-Sum(Kar)", undefined],
    ['F3', 'RangeSum(Above(Sum(Tutar),0,3))', 'RangeSum(Above(Sum(Tutar)+Sum({1} 0),0,3))', { boyut: ['Ay'] }],
    ['H7', 'If(Sum(Kar)=Sum(Ciro), 1)', 'fabs(Sum(Kar)-Sum(Ciro))<0.005'],
    ['H7', 'If(Sum(Kar)-Sum(Ciro)<>0, 1)', 'fabs(Sum(Kar)-Sum(Ciro))>=0.005'],
  ])('%s: %s', (...r) => {
    const [k, x, y, o] = r;
    const b = bul(k, x, o);
    expect(b).toBeDefined();
    expect(b!.oneri).toBe(y);
  });

  it.each<[string, string, N?]>([
    ['A11', 'Sum(Tutar*Yon)'], ['A11', 'Sum(Tutar*Kar)'], ['A11', 'Sum(BuYilMi)'],
    ['B6', "Concat(distinct Ay, ',', AyNo)"], ['B6', "Concat(Urun, ',', KayitNo)"], ['B6', "Concat(distinct Urun, ',')"],
    ['C9', 'Sum(Aggr(Sum(Tutar), Musteri))', { boyut: ['Ay'] }], ['C9', 'Sum(TOTAL Aggr(Sum(Tutar), Yil))', { boyut: ['Ay'] }], ['C9', 'Sum(Aggr(Sum(Tutar), Yil, Ay))', { boyut: ['Ay'] }], ['C9', 'Sum(Aggr(NODISTINCT Sum(Tutar), Yil))', { boyut: ['Ay'] }],
    ['C10', 'Count(Aggr(If(Sum(Tutar)>5, Musteri), Musteri))'], ['C10', 'Sum(Aggr(Rank(Sum(Tutar)), Musteri))'],
    ['C11', 'Aggr(Sum(Tutar), Ay)', { boyut: ['Ay'] }], ['C11', 'Sum(Aggr(Sum(Tutar), Musteri))'], ['C11', 'Aggr(Sum(Tutar), Yil)', { boyut: ['Ay'] }],
    ['C12', 'Avg({<Yil={1}>} Aggr(Sum({<Yil={1}>} Tutar), Ay))'], ['C12', 'Avg(Aggr(Sum({<Yil={1}>} Tutar)/Sum(Kar), Ay))'],
    ['D9', 'Count(distinct SiparisNo)'], ['D9', 'Count(Musteri)'], ['D9', 'Count(If(SiparisNo>5, Musteri))'],
    ['D10', 'Sum(Kar/Ciro)'], ['D10', 'Avg(Tutar/1000)'], ['D10', 'Avg(Tutar)'],
    ['D11', 'Avg(Aggr(Sum(Tutar), SiparisNo))'], ['D11', 'Max(Aggr(Sum(Tutar), Musteri))'],
    ['E10', 'Sum({<Tarih={$(=Date(Max(Tarih)))}>} Tutar)'], ['E10', 'Sum({<TarihNo={$(=Max(TarihNo))}>} Tutar)'], ['E10', 'Sum({<Tarih={">=$(=Min(Tarih))"}>} Tutar)'], ['E10', 'Sum({<Yil={$(=Max(Yil)-1)}>} Tutar)'], ['E10', 'Sum({<Tarih={$(=Today())}>} Tutar)'],
    ['E11', 'Sum({<Yil={$(=Max(Yil)-1)}>} Tutar)'], ['E11', 'Sum({<Ay={$(=Max(Ay))}>} Tutar)'],
    ['E12', "Sum({<Tip={'a'}>} Kar)/Sum({<Tip={'b'}>} Ciro)"], ['E12', '$(v(a))/$(v(a))', { v: { v: "Sum({<Tip={'$1'}>} Kar)" } }], ['E12', "Avg({<Tip={'a'}>} Aggr(Sum({<Tip={'a'}>} Kar), Ay))"],
    ['F3', 'RangeSum(Above(Sum(Tutar),0,RowNo()))', { boyut: ['Ay'] }], ['F3', 'RangeSum(Above(Sum(Tutar),0,3))', { boyut: ['Urun'] }], ['F3', 'RangeSum(Above(Sum(Tutar)+Sum({1} 0),0,3))', { boyut: ['Ay'] }],
    ['H7', 'If(Count(Kar)=Count(Ciro), 1)'], ['H7', 'If(Round(Sum(Kar))=Round(Sum(Ciro)), 1)'], ['H7', 'If(Sum(Kar)=0, 1)'],
  ])('%s çıkmaz: %s', (...r) => expect(kod(r[1], r[2])).not.toContain(r[0]));

  it('A11: adı bayrağa benzemeyen iki değerli alan Bilgi; aynı çarpım D1 olarak yinelenmez', () => {
    expect(bul('A11', 'Sum(Tutar*Tip)')).toMatchObject({ onem: 'bilgi' });
    expect(kod('Sum(Tutar*BuYilMi)')).toEqual(['A11']);
    expect(kod('Avg(Kar/Ciro)')).toEqual(['D10']);
  });
  it('D11: kopya anahtar işi, küçük anahtarda çıkmaz', () => {
    expect(calis('Max(Aggr(Sum(Tutar), SiparisNo))').modelIsleri.find((x) => x.kural.includes('D11'))).toMatchObject({ script: 'SiparisNo as [SiparisNo_Kopya]', not: 'Siparis tablosuna ekle, Aggr’da onu kullan.' });
    const m = { ...MODEL, alanlar: MODEL.alanlar.map((x) => (x.ad === 'SiparisNo' ? { ...x, farkli: 400 } : x)) };
    expect(kod('Max(Aggr(Sum(Tutar), SiparisNo))', { model: m })).not.toContain('D11');
  });
  it('D1, D8: bağlı olmayan tek değerli alan için modelde iş çıkmaz', () => {
    expect(calis('Sum(Tutar/Kur)').modelIsleri).toEqual([]);
    const s = calis('Max(Kur)', { boyut: ['Yil'] });
    expect(s.bulgular.map((b) => [b.kural, b.onem, b.oneri])).toEqual([['D8', 'bilgi', "$(=Replace(Only(Kur),',','.'))"]]);
    expect(s.modelIsleri).toEqual([]);
  });
});

describe('başlık, renk ve koşul ifadeleri', () => {
  it('I3: ölçüyü yeniden hesaplayan renk', () => {
    const renk = (metin: string): N => ({ boyut: ['Yil'], ifadeler: [{ yer: 'Ölçü', metin: 'Sum(Kar)' }, { yer: 'Renk/öznitelik', metin }] });
    expect(bul('I3', 'Sum(Tutar)', renk('=If(sum( Kar )>0, Green(), If(Sum(Tutar)>1, Blue(), Red()))'))).toMatchObject({ parca: 'sum( Kar )', oneri: 'If(Column(2)>0, Green(), If(Column(1)>1, Blue(), Red()))' });
    expect(kod('Sum(Tutar)', renk('If(Sum(Ciro)>0, Green(), Red())'))).not.toContain('I3');
  });
  const tek = (yer: HamIfade['yer'], metin: string) => calis('Sum(Tutar)', { boyut: ['Yil'], ifadeler: [{ yer, metin }] }).bulgular.filter((b) => b.kural === 'H2');
  it('H2: toplamasız alan', () => {
    expect(tek('Başlık/metin', "='Ürün: ' & Urun")).toMatchObject([{ onem: 'bilgi', parca: 'Urun' }]);
    expect(tek('Gösterme koşulu', 'IsNull(Urun)')).toMatchObject([{ onem: 'uyari', oneri: 'NullCount(Urun)>0' }]);
    expect(tek('Gösterme koşulu', 'Yil=2026')).toHaveLength(1);
    expect(tek('Renk/öznitelik', "If(Yil=2026, Red(), Blue())")).toEqual([]);
    expect(tek('Renk/öznitelik', "If(Tip='a', Red(), Blue())")).toHaveLength(1);
    expect(tek('Başlık/metin', "='Ürün: ' & Only(Urun) & GetFieldSelections(Yil)")).toEqual([]);
  });
  it('H1: set içindeki olmayan alan', () => expect(bul('H1', "Sum({<Yok={'a'}>} Tutar)")!.aciklama).toMatch(/filtre uygulanmaz/));
});

describe('J4, J5', () => {
  const m = (alanlar: ModelAlani[], satir?: number): Model => ({ tablolar: [{ ad: 'F', satir: 1e5 }, { ad: 'Bos', satir }], alanlar: [a('X', 5, 'F'), ...alanlar] });
  const s = (model: Model) => calis('Sum(X)', { model });
  it('J4: 8 bayttan geniş sayı ve tarih', () => {
    const r = s(m([a('Tarih', 2000, 'F', { bayt: 2000 * 18, sayisal: true, tarih: 'tarih' }), a('Tutar', 2000, 'F', { bayt: 2000 * 8, sayisal: true }), a('Metin', 2000, 'F', { bayt: 2000 * 18, sayisal: false }), a('Az', 20, 'F', { bayt: 20 * 18, sayisal: true })]));
    expect(r.bulgular.filter((b) => b.kural === 'J4').map((b) => b.nesneId)).toEqual(['alan:Tarih']);
    expect(r.modelIsleri).toMatchObject([{ script: 'Date(Num(Tarih)) as Tarih' }]);
  });
  it('J5: yalnız satır sayısı 0 olarak okunduysa', () => {
    const r = s(m([a('B', 0, 'Bos')], 0));
    expect(r.bulgular).toMatchObject([{ kural: 'J5', parca: 'Bos' }]);
    expect(r.nesneler.find((n) => n.id === 'alan:tablo:Bos')).toMatchObject({ tip: 'tablo', alan: { tablolar: ['Bos'] } });
    expect(s(m([], undefined)).bulgular).toEqual([]);
  });
  it('metadata: satır sayısı ve tarih etiketi', () => {
    const f = (name: string, tags?: string[]) => ({ name, src_tables: ['T'], cardinal: 1, tags });
    const r = modelCevir({ tables: [{ name: 'T', no_of_rows: 0 }, { name: 'U' }], fields: [f('a', ['$numeric', '$timestamp', '$date']), f('b', ['$timestamp']), f('c', ['$text']), f('d')] });
    expect(r.tablolar).toEqual([{ ad: 'T', satir: 0 }, { ad: 'U', satir: undefined }]);
    expect(r.alanlar.map((x) => x.tarih)).toEqual(['tarih', 'zaman', 'degil', undefined]);
  });
});

it('alan adından anlam', () => {
  expect(['Ay', 'AY_NO', 'AyAdı', 'YilAy', 'Tutar', 'Aylik'].map(ayAdi)).toEqual([true, true, true, false, false, false]);
  expect(['BuYilMi', 'AcikFlag', 'IsNew', 'Tip', 'Mimar'].map(bayrakAdi)).toEqual([true, true, true, false, false]);
  expect(['KAR_ORANI', 'Yüzde', 'Forana', 'OranKodu'].map(oranAdi)).toEqual([true, true, false, false]);
  expect(['Dönem', 'AcilisTarihi', 'Gunluk'].map(zamanAdi)).toEqual([true, true, false]);
});
