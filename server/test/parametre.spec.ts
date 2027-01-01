import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import type { HamIfade, HamNesne, Model, ModelAlani } from '../src/tipler';

const a = (ad: string, ek: Partial<ModelAlani> = {}): ModelAlani => ({ ad, farkli: 50, tablolar: ['T'], sayisal: true, tarih: 'degil', ...ek });
const MODEL: Model = {
  tablolar: [{ ad: 'T', satir: 100 }],
  alanlar: [
    ...['Tutar', 'Limit', 'Kar', 'Ciro', 'Oran', 'Bakiye', 'No', 'Sira', 'Sure', 'X', 'Yas'].map((x) => a(x)),
    ...['Durum', 'Kod', 'Ad', 'Unvan', 'Kanal', 'TutarMetin'].map((x) => a(x, { sayisal: false })),
    ...['Tarih', 'DogumTarihi', 'AySonu', 'VadeTarihi', 'AcilisTarihi'].map((x) => a(x, { tarih: 'tarih' })),
    a('Zaman', { tarih: 'zaman' }),
  ],
};
type O = { v?: Record<string, string>; nesne?: Partial<HamNesne>; ek?: HamIfade[]; model?: null; yer?: HamIfade['yer'] };
const calis = (x: string, o: O = {}) =>
  denetle(
    {
      nesneler: [{ id: 'n', tip: 'table', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: [{ alanlar: ['Kanal'] }], ifadeler: [{ yer: o.yer ?? 'Ölçü', metin: x }, ...(o.ek ?? [])], ...o.nesne }],
      degiskenler: Object.entries(o.v ?? {}).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: o.model === null ? undefined : MODEL,
    },
    VARSAYILAN_AYAR,
  );
const k = (x: string, o?: O) => calis(x, o).bulgular.filter((b) => b.kural[0] === 'K');
const vl = (x: string): HamIfade => ({ yer: 'Boyut', metin: x });
const BOYUT3: O = { ek: [vl("=ValueList('A','B','C')")], nesne: { boyutlar: [{ alanlar: ["=ValueList('A','B','C')"] }] } };

describe('yanlış parametre: yakalananlar ve önerileri', () => {
  it.each<[string, string, string[], O?]>([
    ['K1', "Count(If(Durum='Açık',1,0))", ["Sum(If(Durum='Açık',1,0))"]],
    ['K1', "Count(If(Durum='a',1,If(Durum='b',1,0)))", ["Sum(If(Durum='a',1,If(Durum='b',1,0)))"]],
    ['K1', "Count(distinct If(Durum='Açık',No,0))", ["Count(distinct If(Durum='Açık',No))"]],
    ['K1', "Count({<Kanal={'x'}>} If(Durum='İptal',0,No))", ["Count({<Kanal={'x'}>} If(Durum='İptal',Null(),No))"]],
    ['K1', "Count(If(Durum='Açık',No,''))", ["Count(If(Durum='Açık',No))"]],
    ['K2', 'Max(Tutar,0)', ['RangeMax(Max(Tutar), 0)']],
    ['K2', "Min({<Durum={'a'}>} Tutar, -1)", ["RangeMin(Min({<Durum={'a'}>} Tutar), -1)"]],
    ['K2', 'Max(Tutar,Limit)', ['Max(RangeMax(Tutar,Limit))', 'RangeMax(Max(Tutar), Max(Limit))']],
    ['K2', 'Max(Sum(Tutar),Sum(Limit))', ['RangeMax(Sum(Tutar), Sum(Limit))']],
    ['K3', "Alt(Ad,'Yok')", ["Coalesce(Ad,'Yok')"]],
    ['K3', "Alt(Only(Ad),Unvan,'-')", ["Coalesce(Only(Ad),Unvan,'-')"]],
    ['K4', "Match(Kod,'A*')", ["WildMatch(Kod,'A*')"]],
    ['K4', "Sum(If(MixMatch(Kod,'B','*Kredi*'),Tutar))", ["WildMatch(Kod,'B','*Kredi*')"]],
    ['K5', 'Round(Sum(Tutar),2)', ['Round(Sum(Tutar),0.01)']],
    ['K5', 'Sum(Floor(Kar/Ciro, 3))', ['Floor(Kar/Ciro, 0.001)']],
    ['K5', 'Round(Sum(Tutar),$(vB))', ['Round(Sum(Tutar),0.01)'], { v: { vB: '2' } }],
    ['K6', 'Sum(If(Date(Zaman)=Today(),Tutar))', ['Floor(Zaman)=Today()']],
    ['K6', "If(Date(Max(Zaman),'DD.MM.YYYY')=Date(Now()),1)", ['Floor(Max(Zaman))=Today()']],
    ['K6', 'Sum(If(Tarih=Date(Now()),Tutar))', ['Tarih=Today()']],
    ['K6', "If(Num(Sum(Kar)/Sum(Ciro),'0%')=0.5,1)", ['Round(Sum(Kar)/Sum(Ciro), 0.01)=0.5']],
    ['K6', "If(Num(Avg(Oran),'#.##0,0')<>1.5,1)", ['Round(Avg(Oran), 0.1)<>1.5']],
    ['K7', 'Sum(InYearToDate(Tarih,Today(),0)*Tutar)', ['-Sum(InYearToDate(Tarih,Today(),0)*Tutar)']],
    ['K8', 'Avg(Age(DogumTarihi,Today()))', ['Age(Today(),DogumTarihi)']],
    ['K8', 'Avg(Age(AcilisTarihi,Today()))', ['Age(Today(),AcilisTarihi)']],
    ['K8', 'Sum(If(InYearToDate(Today(),Tarih,0),Tutar))', ['InYearToDate(Tarih,Today(),0)']],
    ['K8', 'Sum(If(InMonths(3,Today(),Tarih,-1),Tutar))', ['InMonths(3,Tarih,Today(),-1)']],
    ['K9', 'Sum(If(Tarih=MonthEnd(Tarih),Tutar))', ['Tarih=Floor(MonthEnd(Tarih))']],
    ['K9', 'Sum(If(Date(YearEnd(Tarih))=Tarih,Tutar))', ['Floor(YearEnd(Tarih))=Tarih']],
    ['K10', "Sum({<Tarih={'$(=Date(AddMonths(Max(Tarih),-1)))'}>} Bakiye)", ["{<Tarih={'$(=Date(Floor(MonthEnd(Max(Tarih), -1))))'}>}"]],
    ['K10', 'Sum(If(Tarih=AddMonths(Max(total Tarih),-12),Bakiye))', ['Tarih=Floor(MonthEnd(Max(total Tarih), -12))']],
    ['K11', "Pick(WeekDay(Tarih),'Pzt','Sal')", ["Pick(WeekDay(Tarih)+1,'Pzt','Sal')"]],
    ['K11', 'Sum(If(WeekDay(Tarih)=7,Tutar))', ['WeekDay(Tarih)=6']],
    ['K11', 'Sum(If(Match(Num(WeekDay(Tarih)),6,7),Tutar))', ['Match(Num(WeekDay(Tarih))+1,6,7)']],
    ['K12', "PurgeChar(Only(Ad),'TL')", ["Replace(Only(Ad), 'TL', '')"]],
    ['K12', "KeepChar(Only(Ad),'Ltd')", ["If(Index(Only(Ad), 'Ltd')>0, 'Ltd')"]],
    ['K13', 'Sum(X)-Above(Sum(X),0)', ['Above(Sum(X))']],
    ['K13', 'Sum(X)/Below(total Sum(X),0)', ['Below(total Sum(X))']],
    ['K15', "If(ValueList('A','B')='A',Sum(X))", ["ValueList('A', 'B', 'C')"], BOYUT3],
  ])('%s %s', (...[kural, x, oneri, o]) => {
    const l = k(x, o);
    expect(l.map((b) => b.kural)).toEqual([kural]);
    expect([...(l[0].oneri ? [l[0].oneri] : []), ...(l[0].oneriler ?? []).flatMap((y) => y.parcalar.map((p) => p.metin))]).toEqual(oneri);
    expect(l[0].bas).toBeDefined();
  });
  it('K14: ölçü sayısını aşan numara; renk ifadesinde de', () => {
    expect(k('Column(3)/Sum(X)', { ek: [{ yer: 'Ölçü', etiket: 'b', metin: 'Sum(X)' }], nesne: { kolon: 3 } })[0]).toMatchObject({ kural: 'K14', oneriYok: expect.stringContaining('1 ile 2') });
    expect(k('Column(0)').map((b) => b.kural)).toEqual(['K14']);
    expect(k('Sum(X)', { ek: [{ yer: 'Renk/öznitelik', metin: 'If(Column(2)>0,Red())' }] }).map((b) => b.kural)).toEqual(['K14']);
  });
  it('K16: eksik parametre yazı olarak kalır, ifade yine denetlenir', () => {
    const v = { vD: 'Sum({<Durum={$1}, Kanal={$2}>} Tutar)' };
    const s = calis("$(vD('Açık'))/2", { v });
    expect(s.ifadeler[0].acik).toContain('Kanal={$2}');
    expect(s.cozulemeyen).toBe(0);
    expect(s.bulgular.filter((b) => b.kural === 'K16')).toMatchObject([{ parca: expect.stringContaining('$2'), aciklama: expect.stringContaining('$2 de var') }]);
    expect(k('$(vD)', { v })[0].aciklama).toContain('$1, $2');
    expect(k('Sum($(vK(5))*X)', { v: { vK: '$1*$2' } }).map((b) => b.kural)).toEqual(['K16']);
    expect(calis('Sum($(vK(5))*X)', { v: { vK: '$1*$2' } }).bulgular.some((b) => b.kural === 'H1' || b.kural === 'H2')).toBe(false);
    expect(k("Sum({<Tutar={\"=$(vK(5))>1\"}>} X)", { v: { vK: 'Sum(X)*$1*$2' } }).map((b) => b.kural)).toContain('K16');
  });
  it('A3 jokerli Match için set araması önerir', () => {
    expect(calis("Sum(If(Match(Kod,'A*'),Tutar))").bulgular.find((b) => b.kural === 'A3')!.oneri).toBe('{<Kod*={"A*"}>}');
  });
});

describe('yanlış alarm vermez', () => {
  it.each<[string, O?]>([
    ["Count(If(Durum='Açık',1))"], ["Count(If(Durum='Açık',No))"], ["Count(If(Durum='İptal',Null(),1))"], ["Sum(If(Durum='Açık',1,0))"], ["Count(distinct If(Durum='a','x','y'))"], ['Count(distinct If(Durum=1,No,Null()))'], ['Count(If(vS=1,No,0))', { v: { vS: '1' } }], ["TextCount(If(Durum='a','x',0))"],
    ['Max(Tutar,2)'], ['Max(Tutar)'], ['Max(Tutar,vN)', { v: { vN: '3' } }], ['Max(total Tutar,Sira)'], ['Max(total Tutar,RowNo())'], ['RangeMax(Max(Tutar),0)'],
    ["Alt(Tutar,'Yok')"], ['Alt(Only(Kod),0)'], ["Alt(Only(Ad),'0')"], ['Alt(Sum(X),0)'], ["Alt(Num#(Only(Kod)),'Yok')"], ["Coalesce(Only(Ad),'Yok')"], ["Alt(Ad,'Yok')", { model: null }], ["Alt(Only(Tarih),'-')"],
    ["WildMatch(Only(Kod),'A*')"], ["Match(Only(Kod),'*')"], ["Match(Only(Kod),'5*10')"], ["Match(Only(Kod),'***')"],
    ['Round(Sum(X),0.01)'], ['Round(Sum(X),5)'], ['Round(Sum(X),100)'], ['Round(Sum(X))'], ['Floor(Hour(Max(Zaman)),2)'], ['Floor(Avg(Yas),3)'], ['Floor(Sum(Sure),4)'], ['=Floor(Tutar,2)', { yer: 'Boyut' }], ['Ceil(RowNo()/50,2)'],
    ['If(Floor(Max(Zaman))=Today(),1)'], ['If(Date(Max(Tarih))=Today(),1)'], ['If(Date(Floor(Max(Zaman)))=Today(),1)'], ['If(Date(Max(Zaman))>=Today(),1)'], ["If(Num(Sum(Kar)/Sum(Ciro),'0%')=0,1)"], ["If(Num(Round(Avg(Oran),0.01),'0%')=0.5,1)"], ['If(Num(Max(No))=5,1)'], ['If(Date(Max(Zaman))=Date(Max(total Zaman)),1)'],
    ['-Sum(InYear(Tarih,Today(),0)*X)'], ['Sum(-InYear(Tarih,Today(),0)*X)'], ['Sum(InYear(Tarih,Today(),0)*X)*-1'], ['fabs(Sum(YearToDate(Tarih)*X))'], ['Sum(InYear(Tarih,Today(),0)*InMonth(Tarih,Today(),0)*X)'], ['Sum(If(InYear(Tarih,Today(),0),X))'],
    ['Avg(Age(Today(),DogumTarihi))'], ['Avg(Age(VadeTarihi,Today()))'], ['Avg(Age(Tarih,DogumTarihi))'], ['Sum(If(InYear(Today(),Tarih,0),X))'], ['Sum(If(InYearToDate(Tarih,Today(),-1),X))'],
    ['Sum(If(Tarih<=MonthEnd(Today()),X))'], ['Sum(If(Tarih=Floor(MonthEnd(Tarih)),X))'], ['Sum(If(AySonu=MonthEnd(Tarih),X))'], ['Sum(If(MonthEnd(Tarih)=MonthEnd(Today()),X))'], ['Sum(If(Tarih=MonthStart(Tarih),X))'],
    ["Sum({<Tarih={'$(=Date(AddMonths(Max(Tarih),-1)))'}>} Tutar)"], ["Sum({<Tarih={'$(=Date(AddMonths(Max(Tarih),-1,1)))'}>} Bakiye)"], ["Sum({<Tarih={'$(=Date(MonthEnd(AddMonths(Max(Tarih),-1))))'}>} Bakiye)"], ["Sum({<Tarih={\">=$(=Date(AddMonths(Max(Tarih),-1)))\"}>} Bakiye)"],
    ["Pick(WeekDay(Max(Tarih))+1,'Pzt','Sal')"], ['If(WeekDay(Max(Tarih))=6,1)'], ['If(Day(Max(Tarih))=7,1)'],
    ["PurgeChar(Only(Ad),'0123456789')"], ["PurgeChar(Only(Ad),'.,- ')"], ["KeepChar(Only(Ad),'ABCDEF')"], ["KeepChar(Only(Ad),'aAbBtTlL')"], ["Num#(PurgeChar(Only(Ad),'TL'))"], ["PurgeChar(Only(Ad),'TL')*1"], ["PurgeChar(Only(TutarMetin),'TL')"], ["PurgeChar(Only(Ad),'aeıioöuü')"],
    ['Above(Sum(X))'], ['Above(Sum(X),1)'], ['RangeSum(Above(Sum(X),0,3))'], ['RangeSum(Above(Sum(X),0))'], ['Above(Sum(X),$(vN))', { v: { vN: '0' } }],
    ['Column(1)'], ['Column(1)', { nesne: { hiperkup: false } }],
    ["If(ValueList('A','B','C')='A',Sum(X))", BOYUT3], ["If(ValueList('C','B','A')='A',Sum(X))", BOYUT3], ["If(ValueList('A','B')='A',Sum(X))"],
    ['$(vD(1,2))', { v: { vD: 'Sum(X)*$1*$2' } }], ['$(vD(1,))', { v: { vD: 'Sum(X)*$1+0$2' } }], ['$(vA(3))', { v: { vA: '$(vB($1))*2', vB: 'Sum(X)*$1' } }], ['$(vR)', { v: { vR: "ReplaceRegEx(Only(Ad),'(a)','$1')" } }],
    // (x, o) yazılırsa tek değerli satırda jest ikinci parametreyi done sanıp bekler
  ])('%s', (...[x, o]) => expect(k(x, o).map((b) => b.kural)).toEqual([]));
});
