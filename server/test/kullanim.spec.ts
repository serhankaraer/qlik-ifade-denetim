import { kullanimCikar, type FnSatiri, type IfadeKullanimi } from '../src/ifade/kullanim';
import { denetle } from '../src/kural/denetle';
import type { AppIcerik } from '../src/tipler';

const app = (olculer: string[], ek: Partial<AppIcerik> = {}, v: Record<string, string> = {}): AppIcerik => ({
  nesneler: olculer.map((metin, i) => ({ id: `n${i + 1}`, tip: 'barchart', baslik: `G${i + 1}`, sayfa: 'S', hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [], ifadeler: [{ yer: 'Ölçü', konum: 'Ölçü 1', metin }] })),
  degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [],
  model: { alanlar: ['Tutar', 'Yil', 'Durum', 'KpiFormul'].map((ad) => ({ ad, tablolar: ['T'], farkli: 5, sayisal: ad !== 'KpiFormul' })), tablolar: [{ ad: 'T', satir: 10 }] },
  ...ek,
});
const cikar = (x: AppIcerik) => kullanimCikar(x, denetle(x));
const tek = (m: string, v = {}) => cikar(app([m], {}, v)).ifadeler[0];
const yazi = (i: IfadeKullanimi, f: { bas: number; son: number }) => i.metin.slice(f.bas, f.son);
const ozet = (i: IfadeKullanimi) => i.f.map((f) => [f.fn, yazi(i, f)]);

describe('fonksiyon kullanımları', () => {
  it('her kullanım bir satır; parametre, niteleyici, iç içelik', () => {
    const i = tek("sum(distinct If(Match(Durum,'A','B (x)'), Max(Tutar,2)))");
    expect(ozet(i)).toEqual([['Sum', i.metin], ['If', "If(Match(Durum,'A','B (x)'), Max(Tutar,2))"], ['Match', "Match(Durum,'A','B (x)')"], ['Max', 'Max(Tutar,2)']]);
    const [s, f, m, x] = i.f;
    expect([s.nit, s.p, s.ic, s.derin]).toEqual([['distinct'], [["If(Match(Durum,'A','B (x)'), Max(Tutar,2))", 'fonksiyon']], ['If', 'Match', 'Max'], 1]);
    expect([f.dis, m.dis, m.p]).toEqual([['Sum'], ['Sum', 'If'], [['Durum', 'alan'], ["'A'", 'metin'], ["'B (x)'", 'metin']]]);
    expect(x.p).toEqual([['Tutar', 'alan'], ['2', 'sayı']]);
    expect(i.fnler).toEqual(['Sum', 'If', 'Match', 'Max']);
  });
  it('yorumdaki fonksiyon, alan ve değişken sayılmaz', () => {
    const i = tek('/* Max(Yil) */ Sum(Tutar) // Rank($(v))', { v: 'Min(Yil)' });
    expect([ozet(i), i.alan, i.metin]).toEqual([[['Sum', 'Sum(Tutar)']], ['Tutar'], 'Sum(Tutar)']);
  });
  it('boşluk ve harf farkı aynı yazımdır', () => {
    const l = cikar(app(['sum( Tutar )', 'Sum(Tutar)', 'Sum(Yil)'])).ifadeler.map((i) => i.f[0].yazim);
    expect([l[0] === l[1], l[1] === l[2]]).toEqual([true, false]);
  });
  it('değişken tanımında bir kez sayılır, kaç ifadede kullanıldığı yazar', () => {
    const r = cikar(app(['$(vS)/2', 'If($(vS)>0, Avg(Tutar))', 'Max($(vAlan), 2)'], {}, { vS: 'Sum(Tutar)', vAlan: 'Tutar', vUst: '$(vS)+1' }));
    expect(r.ifadeler.map((i) => [i.yer, i.f.map((f) => f.fn), i.cagiran])).toEqual([
      ['Ölçü', ['(fonksiyon yok)'], undefined], ['Ölçü', ['If', 'Avg'], undefined], ['Ölçü', ['Max'], undefined],
      ['Değişken tanımı', ['Sum'], 2], ['Değişken tanımı', ['(fonksiyon yok)'], 1], ['Değişken tanımı', ['(fonksiyon yok)'], 0],
    ]);
    expect(r.ifadeler[2].f[0].p).toEqual([['$(vAlan)', 'değişken'], ['2', 'sayı']]);
    expect(r.ifadeler[1].fnler).toEqual(['If', 'Sum', 'Avg']);
    expect(r.ifadeler[3].nesneler!.map((n) => r.nesneler[n].id)).toEqual(['n1', 'n2']);
    expect(r.ifadeler[1].f[0].ic).toEqual(['Sum', 'Avg']);
  });
  it('değişken çağrısına yazılan parametre, çağrıldığı ifadede sayılır', () => {
    const r = cikar(app(['$(vO(Sum(Tutar),Max(Yil)))'], {}, { vO: 'Round($1/$2)' }));
    expect(ozet(r.ifadeler[0])).toEqual([['Sum', 'Sum(Tutar)'], ['Max', 'Max(Yil)']]);
    expect(r.ifadeler[1].f[0].p).toEqual([['$1/$2', 'işlem']]);
  });
  it('ana ölçü tanımında bir kez sayılır', () => {
    const x = app([]);
    x.anaOlculer = [{ id: 'm1', ad: 'Ciro', ifade: 'Sum(Tutar)' }];
    x.nesneler = ['a', 'b'].map((id) => ({ id, tip: 'kpi', baslik: id, hiperkup: true, hesaplamaKosulu: false, kolon: 1, boyutlar: [{ alanlar: ['Yil'] }], ifadeler: [{ yer: 'Ölçü', metin: 'Sum(Tutar)', kutuphane: 'Ciro' }] }));
    const r = cikar(x);
    expect(r.ifadeler.map((i) => [i.yer, i.f[0].fn, i.cagiran, i.nesneler?.length, i.alan])).toEqual([['Boyut', '(fonksiyon yok)', undefined, undefined, ['Yil']], ['Boyut', '(fonksiyon yok)', undefined, undefined, ['Yil']], ['Ana ölçü tanımı', 'Sum', 2, 2, ['Tutar']]]);
  });
  it('$(=…) içi ve seçilen metinler ayrı işaretlenir; $() dışındaki metin ifade değildir', () => {
    const i = tek("$(=If(Max(Yil)>2020,'Sum(Tutar)','Avg({<Durum={''A''}>} Tutar)'))");
    expect(i.f.map((f) => [f.fn, f.kaynak])).toEqual([['If', '$(=…) içinde'], ['Max', '$(=…) içinde'], ['Sum', 'Metin içinden'], ['Avg', 'Metin içinden']]);
    expect(yazi(i, i.f[1])).toBe('Max(Yil)');
    expect(yazi(i, i.f[2])).toBe('Sum(Tutar)');
    expect(i.f[3].k![0]).toMatchObject({ alan: 'Durum', deger: ["'A'"] });
    expect(ozet(tek("If(Yil=1,'Sum(Tutar)')"))).toEqual([['If', "If(Yil=1,'Sum(Tutar)')"]]);
    expect(tek("=$(=If(Yil=1,'Toplam (TL)','Adet'))").fnler).toEqual(['If']);
  });
  it('okunamayan ve çalışırken üretilen ifade belli olur; okunabilen kısmı sayılır', () => {
    expect(tek('Sum(Tutar').durum).toBe('Ayrıştırılamadı');
    expect(tek('$(=Only(KpiFormul))').durum).toBe('Metni çalışırken üretiliyor');
    const i = tek('Sum(Tutar) $(vK)', { vK: "=If(Yil=1,'*2','/ Max(Yil)')" });
    expect(i.f.map((f) => f.fn)).toEqual(['Sum']);
  });
});

describe('set koşulları', () => {
  const k = (m: string, v = {}) => tek(m, v).f[0];
  const duz = (f: FnSatiri) => f.k!.map((x) => [x.alan, x.op.split(' ')[0], x.tur, x.dtur.join('+'), x.yazim.join('+')]);
  it('işleç, değer türü, yazım', () => {
    expect(duz(k(`Sum({<Yil={2025,2026}, Durum*={'A','B'}, Ay=, Kanal-={"W*"}, Tip+={"=Sum(X)>10"}, G={">=$(=Max(G))"}, H={$(vH)}, L=P(M), N=O, R/={[x y]}>} Tutar)`, { vH: '3' }))).toEqual([
      ['Yil', '=', 'Statik', 'sayı', 'tırnaksız'], ['Durum', '*=', 'Statik', 'metin', "'tek tırnak'"], ['Ay', '=', 'Seçim kaldırma', '', ''],
      ['Kanal', '-=', 'Statik', 'joker arama', '"çift tırnak"'], ['Tip', '+=', 'Dinamik', 'hesaplamalı arama', '"çift tırnak"'], ['G', '=', 'Dinamik', 'aralık araması+$(=…) açılımı', '"çift tırnak"'],
      ['H', '=', 'Dinamik', 'değişken', 'tırnaksız'], ['L', '=', 'Dinamik', 'P() olası değerler', 'süslü parantezsiz'], ['N', '=', 'Dinamik', 'başka alanın seçimi', 'süslü parantezsiz'], ['R', '/=', 'Statik', 'metin', '[köşeli]'],
    ]);
  });
  it('küme sayısı, işleçler, tanımlayıcı, kaldırılan seçim', () => {
    const f = k("Sum({$<Yil={2025}>+1<Ay=,Durum=>-BM01} Tutar)");
    expect(f.set).toEqual({ kume: 3, op: ['+ birleşim', '- fark'], kimlik: ['$ geçerli seçim', '1 bütün veri', 'BM01'], kosul: 3, kaldir: 2 });
  });
  it('set içindeki arama ve P() içindeki koşul da okunur', () => {
    const i = tek(`Sum({<Durum={"=Count(Yil)>1"}, Yil=P({1<Durum={'A'}>} Yil)>} Tutar)`);
    expect(i.f.map((f) => [f.fn, f.kaynak, yazi(i, f)])).toEqual([['Sum', 'Doğrudan', i.metin], ['Count', 'Set içindeki aramada', 'Count(Yil)']]);
    expect(i.f[0].k!.map((x) => [x.alan, !!x.ic, i.metin.slice(x.bas, x.son)])).toEqual([['Durum', false, 'Durum={"=Count(Yil)>1"}'], ['Yil', false, "Yil=P({1<Durum={'A'}>} Yil)"], ['Durum', true, "Durum={'A'}"]]);
  });
  it('set parçası tutan değişken: koşul kullanıldığı fonksiyonda görünür ve değişkeni yazar', () => {
    const r = cikar(app(['Sum({<$(vF), Ay=>} Tutar)', 'Avg({<$(vF)>} Tutar)'], {}, { vF: 'Yil={$(=Max(Yil))}', vBos: "<Durum={'A'}>" }));
    expect(r.ifadeler[0].f[0].k!.map((x) => [x.alan, x.degisken, x.tur, x.dtur])).toEqual([['Yil', 'vF', 'Dinamik', ['$(=…) açılımı']], ['Ay', undefined, 'Seçim kaldırma', []]]);
    expect(r.ifadeler.slice(2).map((i) => [i.konum, i.f.map((f) => f.fn), i.f[0].k?.length])).toEqual([['vF', ['(fonksiyon dışı set)', 'Max'], 1], ['vBos', ['(fonksiyon dışı set)'], 1]]);
  });
  it('değişken tanımındaki $1 dinamiktir', () => {
    const r = cikar(app([], {}, { vF: "Sum({<Durum={'$1'}, Yil={$2}, Kanal={'X $1'}>} Tutar)" }));
    expect(duz(r.ifadeler[0].f[0]).map((x) => x.slice(0, 4))).toEqual([['Durum', '=', 'Dinamik', 'değişken parametresi ($1)'], ['Yil', '=', 'Dinamik', 'değişken parametresi ($1)'], ['Kanal', '=', 'Dinamik', 'metin+değişken parametresi ($1)']]);
  });
  it('fonksiyonun dışındaki set', () => {
    expect(ozet(tek('{<Yil={2025}>} Sum(Tutar)+1'))).toEqual([['(fonksiyon dışı set)', expect.stringContaining('{<Yil={2025}>}')], ['Sum', 'Sum(Tutar)']]);
  });
});
