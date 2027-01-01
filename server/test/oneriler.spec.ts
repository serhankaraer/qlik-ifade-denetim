import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import type { AppIcerik, HamIfade, HamNesne, Model, ModelAlani } from '../src/tipler';

const a = (ad: string, farkli: number, tablolar = 'Hareket', ek: Partial<ModelAlani> = {}): ModelAlani => ({ ad, farkli, tablolar: tablolar.split(' '), ...ek });
const N = 2_000_000;
const MODEL: Model = {
  sectionAccess: false,
  tablolar: [{ ad: 'Hareket', satir: N }, { ad: 'Takvim', satir: 1000 }, { ad: 'Musteri', satir: 12_000 }],
  alanlar: [
    a('KayitNo', N, 'Hareket', { sayisal: true, dolu: N }), a('Tutar', 9000), a('Kar', 9000), a('Ciro', 9000), a('Izin', 20, 'Hareket', { dolu: N - 500 }), a('Durum', 4, 'Hareket', { dolu: N - 70 }), a('Kanal', 5),
    a('Seyrek', 900, 'Hareket', { dolu: 40_000 }), a('Zaman', 900_000, 'Hareket', { tarih: 'zaman' }),
    a('Tarih', 1000, 'Hareket Takvim', { tarih: 'tarih' }), a('Yil', 3, 'Takvim'), a('Ay', 12, 'Takvim'), a('YilAy', 36, 'Takvim'), a('MusteriNo', 10_000, 'Hareket Musteri'), a('Ad', 9900, 'Musteri'),
  ],
};
type O = { boyut?: string[]; tip?: string; model?: Model | null; v?: Record<string, string>; ham?: Partial<HamIfade>; nesne?: Partial<HamNesne> };
const nesne = (id: string, olcu: string, o: O = {}): HamNesne => ({ id, tip: o.tip ?? 'barchart', baslik: id, hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: (o.boyut ?? []).map((x) => ({ alanlar: [x] })), ifadeler: [{ yer: 'Ölçü', metin: olcu, ...o.ham }], ...o.nesne });
const calis = (nesneler: HamNesne[], o: O = {}, ek: Partial<AppIcerik> = {}) =>
  denetle({ nesneler, degiskenler: Object.entries(o.v ?? {}).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: o.model === null ? undefined : (o.model ?? MODEL), ...ek }, { ...VARSAYILAN_AYAR }).bulgular;
const bul = (k: string, x: string, o?: O) => calis([nesne('n', x, o)], o).find((b) => b.kural === k);
/** her öneri: parçaların metinleri */
const metin = (b: ReturnType<typeof bul>) => b?.oneriler?.map((x) => x.parcalar.map((p) => p.metin));

const YENI_YIL = 'Sum({<Yil={$(=Max(Yil)-1)}, Tarih=, YilAy=>} Tutar)';

describe('öneriler', () => {
  it.each<[string, string, string[][], O?]>([
    ['A6', "If(vS=1, Sum(Tutar), Count(KayitNo))", [["$(=If(vS=1, 'Sum(Tutar)', 'Count(KayitNo)'))"]], { v: { vS: '1' } }],
    ['A6', "If('$(vS)'='a', Sum({<Durum={'x'}>} Tutar), Sum(Kar))/1000", [["($(=If('$(vS)'='a', 'Sum({<Durum={''x''}>} Tutar)', 'Sum(Kar)')))"]], { v: { vS: 'a' } }],
    ['A6', "Pick(Match(vS,'a','b'), Sum(Tutar), Sum(Kar))", [["$(=Pick(1+Match(vS,'a','b'), 'Null()', 'Sum(Tutar)', 'Sum(Kar)'))"]], { v: { vS: 'a' } }],
    ['A6', "Pick(1+Match(vS,'a'), Sum(Tutar), Sum(Kar))", [["$(=Pick(1+Match(vS,'a'), 'Sum(Tutar)', 'Sum(Kar)'))"]], { v: { vS: 'a' } }],
    ['A6', 'If(vS=1, $(vT), Sum(Kar))', [["$(=If(vS=1, 'Sum(Tutar)', 'Sum(Kar)'))"]], { v: { vS: '1', vT: 'Sum(Tutar)' } }],
    ['A6', "If(vS=1, Sum({<Yil={$(=Date(Max(Yil),'YYYY'))}>} Tutar), Sum(Kar))", [["=If(vS=1, 'HESAPLAMA_1', 'HESAPLAMA_2')", "Sum({<Yil={$(=Date(Max(Yil),'YYYY'))}>} Tutar)", 'Sum(Kar)', '$(vOlcu_$(vSecim))']], { v: { vS: '1' } }],
    ['B5', "Num(Sum(Tutar),'#.##0') & ' TL'", [['Sum(Tutar)', '#.##0 TL']]],
    ['B5', "Sum(Tutar) & ' TL'", [['Sum(Tutar)', '#.##0,## TL']]],
    ['B5', "Num(Sum(Kar)/Sum(Ciro)*100,'0,0') & '%'", [["Dual(Num(Sum(Kar)/Sum(Ciro)*100,'0,0') & '%', Sum(Kar)/Sum(Ciro)*100)"]]],
    ['B5', "If(vS=1, Sum(Tutar)&' TL', Sum(Kar))", [["If(vS=1, Dual(Sum(Tutar)&' TL', Sum(Tutar)), Sum(Kar))"]], { v: { vS: '1' } }],
    ['I5', 'Sum(Kar)/Sum(Ciro)*100', [['Sum(Kar)/Sum(Ciro)']], { ham: { bicim: '0,0%' } }],
    ['I5', '=100*(Sum(Kar)/Sum(Ciro))', [['(Sum(Kar)/Sum(Ciro))']], { ham: { bicim: '0,0%' } }],
    ['I5', "Num(Sum(Kar)*100/Sum(Ciro),'0%')", [["Num(Sum(Kar)/Sum(Ciro),'0%')"]]],
    ['I5', 'If(vS=1, (Sum(Kar)*100), 100*Sum(Ciro)/Sum(Tutar))', [['If(vS=1, (Sum(Kar)), Sum(Ciro)/Sum(Tutar))'], ['If(vS=1, (Sum(Kar)), Sum(Ciro)/Sum(Tutar))']].slice(0, 1), { v: { vS: '1' }, ham: { bicim: '0%' } }],
    ['D15', 'Avg({<Kanal={1}>} Izin)', [['Avg({<Kanal={1}>} Alt(Izin,0))']]],
    ['H3', 'vT', [['Sum(Tutar)', '$(vT)']], { boyut: ['Kanal'], v: { vT: '=Sum(Tutar)' } }],
    ['H3', 'Sum(Kar)/$(vT)', [['(Sum(Tutar)-1)']], { boyut: ['Kanal'], v: { vT: '=Sum(Tutar)-1' } }],
    ['H4', '$(vA(x))', [["Sum({<Durum={'$1'}>} Tutar)*2"]], { v: { vA: '$(vB($1))*2', vB: "Sum({<Durum={'$1'}>} Tutar)" } }],
    ['D14', 'FirstSortedValue(Durum,-Tarih)', [['FirstSortedValue(Durum,-(Tarih*10000000000+KayitNo))']]],
    ['D14', 'FirstSortedValue(Durum,Tarih)', [['FirstSortedValue(Durum,Tarih*10000000000+KayitNo)']]],
    ['E11', 'Sum({<Ay={$(=Max(Ay)-1)}, Yil={$(=Max(Yil))}, Kanal={2}>} Tutar)', [['{<Tarih={">=$(=Date(MonthStart(Max(Tarih),-1)))<=$(=Date(MonthEnd(Max(Tarih),-1)))"}, Yil=, Ay=, YilAy=, Kanal={2}>}']]],
    ['E14', YENI_YIL, [['Above(Sum(Tutar))']], { boyut: ['Yil'] }],
    ['E14', YENI_YIL, [['Above(Sum(Tutar), 12)']], { boyut: ['YilAy'] }],
    ['E14', 'Sum({<Yil={$(=Max(Yil)-2)}, Kanal={2}, Tarih=, YilAy=>} Tutar)', [['Above(Sum({<Kanal={2}>} Tutar), 2)']], { boyut: ['Kanal', 'Yil'] }],
    ['E16', "Sum({<Durum-={'İptal'}, Kanal={2}>} Tutar)", [["{<KayitNo=E({<Durum={'İptal'}>} KayitNo), Kanal={2}>}"], ["If(Len(Trim(Durum))=0, 'Bilinmiyor', Durum) as Durum"]]],
    ['A10', 'If(Sum(Kar)>0, Sum(Kar)/Sum(Ciro))', [['Sum(Kar)/Sum(Ciro)'], ['Sum(Kar)', 'If($(vHesap)>0, $(vHesap)/Sum(Ciro))']]],
    ['A10', '1-If(Sum(Ciro)=0, 0, Sum(Kar)/Sum(Ciro))', [['1-(Sum(Kar)/Sum(Ciro))'], ['Sum(Ciro)', '1-If($(vHesap)=0, 0, Sum(Kar)/$(vHesap))']]],
    ['A10', 'If(Sum(Kar)>Sum(Ciro), Sum(Kar), Sum(Ciro))', [['Sum(Kar)', 'If($(vHesap)>Sum(Ciro), $(vHesap), Sum(Ciro))']]],
    ['H5', 'Sum(If(Tarih=Max(Tarih), Tutar))', [['Sum(If(Tarih=Max(total Tarih), Tutar))']]],
    ['H5', 'Sum(Max(Tutar))', [['Sum(Aggr(Max(Tutar), MusteriNo))']]],
    ['H11', "$(vD('Açık','Kapalı'))", [['Sum({<Durum={$1,$2}>} Tutar)'], ["$(vD('Açık'))"]], { v: { vD: 'Sum({<Durum={$1}>} Tutar)' } }],
    ['H11', '$(vK(0,5))', [['$(vK(0.5))'], ['$(vK(0))']], { v: { vK: 'Sum(Tutar)*$1' } }],
    ['H11', '$(vK(5))', [['$(vK)']], { v: { vK: 'Sum(Tutar)' } }],
    ['F1', 'Sum(Tutar)-Above(Sum(Tutar))', [['Aggr(Sum(Tutar)-Above(Sum(Tutar)), (YilAy,(NUMERIC,ASCENDING)))']], { boyut: ['YilAy'] }],
    ['I4', 'Count(distinct MusteriNo)', [['Otomatik']], { boyut: ['Kanal'], ham: { toplamTuru: 'Sum' } }],
    ['D16', 'Sum(Tutar/100)', [['Sum(Tutar)/100']]],
    ['D16', 'Sum(Kar)/Sum({<Kanal={2}>} 100*Tutar/12)', [['(Sum({<Kanal={2}>} Tutar)*100/12)']]],
    ['D16', 'Avg(Tutar*$(vK))', [['Avg(Tutar)*$(vK)']], { v: { vK: '1.2' } }],
    ['D16', 'Sum(Tutar/vK)', [['Sum(Tutar)/vK']], { v: { vK: '100' } }],
    ['D16', 'Sum(Tutar*(1+0.2))', [['Sum(Tutar)*(1+0.2)']]],
    ['D16', 'Sum(Tutar/$(=Max(Yil)))', [['Sum(Tutar)/$(=Max(Yil))']]],
    ['D16', 'Max(Tutar/1000)', [['Max(Tutar)/1000']]],
    ['D16', 'Sum((Kar+Tutar)/100)', [['Sum(Kar+Tutar)/100']]],
  ])('%s: %s', (...r) => {
    const [k, x, y, o] = r;
    const b = bul(k, x, o);
    expect(metin(b)).toEqual(y);
    expect(b!.oneriler!.every((z) => z.uyari)).toBe(true);
  });

  it.each<[string, string, O?]>([
    ['A9', "Pick(Match(Kanal,'A','B','C'), 1, 2)"],
    ['A6', "Pick(Match(Sum(Tutar),1,2), Sum(Tutar), Sum(Kar))"],
    ['B5', "Sum(Tutar) & ' / ' & Sum(Kar)"],
    ['D14', 'FirstSortedValue(Durum,-Tarih)', { model: { ...MODEL, alanlar: MODEL.alanlar.filter((x) => x.ad !== 'KayitNo') } }],
    ['D14', 'FirstSortedValue(Durum,-Zaman)'],
    ['D14', 'FirstSortedValue(Ad,-Tarih)'],
    ['D14', 'FirstSortedValue(Durum,-Tarih)', { model: null }],
    ['E11', 'Sum({<Ay={$(=Max(Ay)-1)}>} Tutar)', { model: { ...MODEL, alanlar: MODEL.alanlar.filter((x) => x.ad !== 'Tarih') } }],
    ['E11', 'Sum({<Ay={$(=Max(Ay)-1)}>} Tutar)', { boyut: ['Ay'] }],
    ['E14', YENI_YIL, { boyut: ['Yil', 'Kanal'] }],
    ['F1', 'Sum(Tutar)-Above(Sum(Tutar))', { boyut: ['Kanal'] }],
    ['H5', 'Sum(Max(Ad))', { model: null }],
  ])('neden önerilmediği yazar: %s %s', (...r) => {
    const b = bul(...(r as [string, string, O?]));
    expect(b).toBeDefined();
    expect(b!.oneriler).toBeUndefined();
    expect(b!.oneriYok).toBeTruthy();
  });

  it.each([
    'Sum(Tutar+1)', 'Count(Tutar/100)', 'Min(Tutar*-1)', 'Max(Tutar*vK)', 'Sum(100/Tutar)', 'Sum(Tutar*Kar/100)', 'Avg(Kar/Ciro*100)', "Sum((Durum='x')*-1)", 'Sum(If(Tutar>100, Tutar))', 'Sum(If(Kanal=1, Tutar/100))', 'Sum(Tutar)/100', "Sum(Tutar*$(=If(vK=1,'Kar','Ciro')))",
  ])('D16 çıkmaz: %s', (x) => expect(bul('D16', x, { v: { vK: '1' } })).toBeUndefined());

  it('G2: master measure adı ve ifadesi; zaten varsa yeni tanım yazılmaz', () => {
    const x = "Sum({<Durum={'Açık'}>} Tutar)";
    const l = ['a', 'b', 'c'].map((id) => nesne(id, `=${x}`, { ham: { etiket: 'Açık tutar' } }));
    expect(metin(calis(l).find((b) => b.kural === 'G2'))).toEqual([['Açık tutar', x]]);
    expect(calis(l, {}, { anaOlculer: [{ id: 'm', ad: 'M', ifade: x }] }).find((b) => b.kural === 'G2')!.oneriler).toBeUndefined();
  });

  it('G3: değişen değerler parametre olur, sıra farkı sorun değil; çok değerli filtrede nedeni yazar', () => {
    const g = (...x: string[]) => calis(x.map((y, n) => nesne(`n${n}`, y))).filter((b) => b.kural === 'G3');
    expect(g("Sum({<Durum={'A'}, Kanal={1}>} Tutar)", "Sum({<Kanal={1}, Durum={'B'}>} Tutar)").map(metin)).toEqual([
      [['Sum({<Durum={$1}, Kanal={1}>} Tutar)', "$(vOlcu('A'))"]],
      [['Sum({<Durum={$1}, Kanal={1}>} Tutar)', "$(vOlcu('B'))"]],
    ]);
    expect(metin(g("Sum({<Durum={'A'}>} Tutar)/Sum({<Durum={'A'}, Yil={1}>} Kar)", "Sum({<Durum={'B'}>} Tutar)/Sum({<Durum={'A'}, Yil={2}>} Kar)")[1])).toEqual([['Sum({<Durum={$1}>} Tutar)/Sum({<Durum={\'A\'}, Yil={$2}>} Kar)', "$(vOlcu('B', 2))"]]);
    expect(g("Sum({<Durum={'A'}>} Tutar)", "Sum({<Durum={'B','C'}>} Tutar)")[0].oneriYok).toBeTruthy();
  });

  it('G4: her tanım ayrı öneri; dörtten sonra yalnız neden', () => {
    const g = (...x: string[]) => calis(x.map((y, n) => nesne(`n${n}`, y, { ham: { etiket: 'Oran' } }))).find((b) => b.kural === 'G4')!;
    const b = g('Sum(Kar)/Sum(Ciro)', 'Avg(Kar)');
    expect(metin(b)).toEqual([['Sum(Kar)/Sum(Ciro)'], ['Avg(Kar)']]);
    expect(b.oneriler![1].niyet).toContain('n1');
    expect(g('Sum(Kar)', 'Avg(Kar)', 'Max(Kar)', 'Min(Kar)').oneriYok).toContain('4 farklı');
  });

  it('I1, I6, I7: koşul en kalabalık boyuttan; boyut ayarı ve script', () => {
    const t = (boyut: string[]) => calis([nesne('n', 'Sum(Tutar)', { tip: 'table', boyut, nesne: { hesaplamaKosulu: false, kolon: 12 } })]);
    expect(metin(t(['Kanal', 'KayitNo']).find((b) => b.kural === 'I1'))![0][0]).toBe('GetPossibleCount(KayitNo)<=1000');
    expect(metin(t(['Kanal']).find((b) => b.kural === 'I1'))![0][0]).toBe('GetSelectedCount(Kanal)>0');
    expect(metin(t(['Kanal', 'KayitNo', 'Durum', 'Yil', 'Ay']).find((b) => b.kural === 'I7'))![1]).toEqual(['Kanal, Durum, Yil, Ay']);
    expect(metin(bul('I6', 'Sum(Tutar)', { nesne: { boyutlar: [{ alanlar: ['[Durum]'], bosGizli: true }] } }))![1]).toEqual(["If(Len(Trim(Durum))=0, 'Tanımsız', Durum) as Durum"]);
  });

  it('J2, J5, J10', () => {
    const l = calis([nesne('n', 'Sum(Tutar)+Max(Seyrek)')], { model: { ...MODEL, tablolar: [...MODEL.tablolar, { ad: 'Bos', satir: 0 }], alanlar: [...MODEL.alanlar, a('B', 0, 'Bos')] } }, { gecenAlanlar: [] });
    expect(metin(l.find((b) => b.kural === 'J2' && b.parca === 'Kanal'))).toEqual([['DROP FIELD Kanal;']]);
    expect(l.find((b) => b.kural === 'J5')!.oneriYok).toBeTruthy();
    expect(metin(l.find((b) => b.kural === 'J10'))![0][0]).toBe('[Seyrek_Dolu]:\nLOAD [KayitNo], [Seyrek]\nResident [Hareket]\nWhere Len(Trim([Seyrek]))>0;\n\nDROP FIELD [Seyrek] FROM [Hareket];');
    const m = { ...MODEL, alanlar: MODEL.alanlar.map((x) => (x.ad === 'KayitNo' ? { ...x, farkli: N - 1 } : x)) };
    expect(calis([nesne('n', 'Max(Seyrek)')], { model: m }).find((b) => b.kural === 'J10')!.oneriYok).toBeTruthy();
  });
});
