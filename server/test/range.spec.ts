import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import type { ModelAlani } from '../src/tipler';

const a = (ad: string, tablo = 'Hareket'): ModelAlani => ({ ad, farkli: 10, tablolar: [tablo] });
const MODEL = { sectionAccess: false, tablolar: [{ ad: 'Hareket', satir: 1e6 }, { ad: 'Urun', satir: 100 }], alanlar: [a('Tutar'), a('Kar'), a('Ciro'), a('No'), a('Durum'), a('Tip'), a('KpiAdi'), a('Grup', 'Urun')] };
const bul = (metin: string, limit = {}, v: Record<string, string> = { vS: '1' }) =>
  denetle(
    { nesneler: [{ id: 'n', tip: 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: [{ alanlar: ['KpiAdi'] }], ifadeler: [{ yer: 'Ölçü', metin }] }], degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: MODEL },
    { ...VARSAYILAN_AYAR, limit: { ...VARSAYILAN_AYAR.limit, ...limit } },
  );
const a15 = (x: string, limit?: object, v?: Record<string, string>) => bul(x, limit, v).bulgular.filter((b) => b.kural === 'A15');
const oneri = (x: string, v?: Record<string, string>) => a15(x, {}, v)[0]?.oneriler?.[0];
const S = (d: string, alan = 'Durum', ne = 'Tutar', op = '=') => `Sum({<${alan}${op}{${d}}>} ${ne})`;

it.each([
  [`RangeSum(${S("'A'")}, ${S("'B'")})`, "Sum({<Durum={'A','B'}>} Tutar)"],
  [`RangeSum(${S("'A','C'", 'Durum', 'Tutar', '*=')}, ${S("'B'", 'Durum', 'Tutar', '*=')}, ${S('1', 'Tip')})`, "RangeSum(Sum({<Durum*={'A','C','B'}>} Tutar), Sum({<Tip={1}>} Tutar))"],
  [`RangeSum(RangeSum(${S('1', 'Tip')}, ${S('2', 'Tip')}), ${S('3', 'Tip')})/1000`, 'Sum({<Tip={1,2,3}>} Tutar)'],
  ["RangeMax(Max({<Tip={1}, Durum={'A'}>} Tutar), Max({<Durum={'A'}, Tip={1,2}>} Tutar))", "Max({<Tip={1,2}, Durum={'A'}>} Tutar)"],
  ["RangeSum(Count({<Tip={1}>} No), Count({<Tip={2}>} No))", 'Count({<Tip={1,2}>} No)'],
])('birleşir: %s', (x, y) => {
  expect(a15(x)).toHaveLength(1);
  expect(oneri(x)!.parcalar[0].metin).toBe(y);
  expect(oneri(x)!.uyari).toBe('Rakam aynı kalır.');
});
it('filtre alanı başka tablodaysa varsayım yazılır', () => {
  expect(oneri(`RangeSum(${S("'A'", 'Grup')}, ${S("'B'", 'Grup')})`)!.uyari).toContain('birden çok değerine bağlı değil');
});

it.each([
  ['RangeOnly(If(vS=1, Sum(Tutar)), If(vS=2, Count(No)))', "$(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Count(No)', 'Null()')))"],
  ['RangeSum(If(vS=1, Sum(Tutar), 0), If(vS=2, Sum(Kar)))*2', "($(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Sum(Kar)', '0'))))"],
])('koşula bağlı: %s', (x, y) => {
  expect(oneri(x)).toMatchObject({ parcalar: [{ metin: y }], uyari: expect.stringContaining('yalnız biri doğru') });
});
it('koşula bağlı: Aggr varsa Kritik; koşul boyuta bakıyorsa öneri yerine nedeni', () => {
  expect(a15('RangeOnly(If(vS=1, Sum(Tutar)), If(vS=2, Max(Aggr(Sum(Tutar), No))))')[0].onem).toBe('kritik');
  const b = a15("RangeSum(If(KpiAdi='Ciro', Sum(Ciro)), If(KpiAdi='Kar', Sum(Kar)))")[0];
  expect([b.oneriler, b.oneriYok]).toEqual([undefined, expect.stringContaining('satıra göre')]);
});

it('farklı hesaplamalar: sınırdan sonra; aynı tablodaki alanlar hazır kolon olur', () => {
  expect(a15('RangeSum(Sum(Tutar), Sum(Kar))')).toEqual([]);
  expect(a15('RangeSum(Sum(Tutar), Sum(Kar))', { rangeHesap: 2 })).toHaveLength(1);
  const c = bul("RangeSum(Sum({<Tip={1}>} Tutar), Sum({<Tip={1}>} Kar), Sum({<Tip={1}>} Ciro))");
  expect(c.modelIsleri.find((m) => m.kural.includes('A15'))).toMatchObject({ tur: 'Kolon', script: 'RangeSum(Tutar, Kar, Ciro) as [Yeni_Kolon]', not: expect.stringContaining('Sum({<Tip={1}>} [Yeni_Kolon])') });
  const b = a15("RangeMax(Sum(Tutar), Count(No), Max({<Durum={'A'}>} Kar))")[0];
  expect([b.oneriler, b.oneriYok]).toEqual([undefined, expect.stringContaining('birleştirilemiyor')]);
});

it('aynı değer iki toplamda da varsa birleştirilmez: bugünkü rakam onu iki kez sayıyor', () => {
  expect(a15(`RangeSum(${S("'A','B'")}, ${S("'B','C'")})`)).toEqual([]);
  expect(a15(`RangeSum(${S("'A','B'")}, ${S("'B','C'")}, ${S("'c'")})`)[0].oneriler?.[0].parcalar[0].metin).toBe(`RangeSum(${S("'A','B','c'")}, ${S("'B','C'")})`);
});

it.each([
  'RangeSum(Above(Sum(Tutar), 0, 12))', 'RangeSum(Above(Total Sum(Tutar), 0, RowNo(Total)), Sum(Tutar))', 'Sum(RangeSum(Tutar, Kar, Ciro))', 'RangeMax(Sum(Tutar), 0)', 'RangeSum(Tutar, Kar, Ciro)',
  "$(=RangeMax(Max(Tip), Max(No), Max(Kar)))", `RangeSum(${S('"A*"')}, ${S("'B'")})`, `RangeSum(${S("'A'")}, ${S("'B'", 'Durum', 'Kar')})`, `RangeSum(${S("'A'", 'Durum', 'Tutar', '-=')}, ${S("'B'", 'Durum', 'Tutar', '-=')})`,
  "RangeSum(Count(distinct {<Tip={1}>} No), Count(distinct {<Tip={2}>} No))", `RangeSum(${S("'$(vS)'")}, ${S("'B'")})`.replace('$(vS)', '$(=Max(Tip))'),
])('çıkmaz: %s', (x) => expect(a15(x)).toEqual([]));

describe('pivot toplamı: Dimensionality() ile Range', () => {
  const boyutlu = (boyut: string[], metin: string) =>
    denetle(
      { nesneler: [{ id: 'n', tip: 'pivot-table', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: boyut.map((x) => ({ alanlar: [x] })), ifadeler: [{ yer: 'Ölçü', metin }] }], degiskenler: [], anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: MODEL2 },
      VARSAYILAN_AYAR,
    );
  const MODEL2 = { ...MODEL, alanlar: MODEL.alanlar.map((x) => (x.ad === 'Tip' ? { ...x, farkli: 2 } : x)) };
  const p = (metin: string, boyut = ['KpiAdi']) => boyutlu(boyut, metin).bulgular.filter((b) => b.kural === 'A15');
  const m = (b: ReturnType<typeof p>[number]) => b.oneriler?.map((o) => o.parcalar.map((x) => x.metin));
  const [A, B, C] = ["'A'", "'B'", "'C','D'"].map((x) => S(x));
  const secmeli = `Pick(Match(KpiAdi,'Açık iş','Kapalı','Diğer'), ${A}, ${B}, ${C})`;

  it('yalnız filtre farklı: satır tablosu ve modelsiz birleştirme birlikte; If için A7 yinelenmez', () => {
    const x = `If(Dimensionality()=0, RangeSum(${A}, ${B}, ${C}), ${secmeli})`;
    const l = p(x);
    expect(l).toHaveLength(1);
    expect(m(l[0])).toEqual([
      ['SatirTanimi:\nLoad * Inline [\nKpiAdi, Durum\nAçık iş, A\nKapalı, B\nDiğer, C\nDiğer, D\n];', 'Sum(Tutar)'],
      [`If(Dimensionality()=0, Sum({<Durum={'A','B','C','D'}>} Tutar), ${secmeli})`],
    ]);
    expect(l[0].oneriler!.map((o) => o.niyet)).toEqual(['Model değişebiliyorsa (en az hesaplama)', 'Model değişmeden']);
    expect(l[0].oneriler![0].uyari).toContain('Durum seçimini yok sayıyor');
    expect(boyutlu(['KpiAdi'], x).bulgular.filter((b) => b.kural === 'A7')).toHaveLength(1);
  });
  it.each([
    [`If(Dimensionality()>0, If(KpiAdi='X', ${A}, If(KpiAdi='Y', ${B})), RangeSum(${A}, ${B}))`, 'KpiAdi, Durum\nX, A\nY, B\n'],
    [`Pick(Dimensionality()+1, RangeSum(${A}, ${B}), Pick(Match(ValueList('X','Y'),'X','Y'), ${A}, ${B}))`, 'Satir, Durum\nX, A\nY, B\n'],
  ])('öteki yazımlar: %s', (x, y) => expect(m(p(x)[0])![0][0]).toContain(y));
  it('ortak filtre ifadede kalır', () => {
    const f = (d: string) => `Sum({<Tip={1}, Durum*={'${d}'}>} Tutar)`;
    const b = p(`If(Dimensionality()=0, RangeSum(${f('A')}, ${f('B')}), Pick(Match(KpiAdi,'X','Y'), ${f('A')}, ${f('B')}))`)[0];
    expect(m(b)![0][1]).toBe('Sum({<Tip={1}>} Tutar)');
    expect(b.oneriler![0].uyari).not.toContain('yok sayıyor');
  });
  it('detay düz toplamsa Dimensionality gerekmez; toplanamayan hesaplamada Aggr', () => {
    const f = (h: string, v: string) => h.replace('(', `({<Tip={${v}}>} `);
    const y = (h: string, boyut: string[]) => p(`If(Dimensionality()=0, RangeSum(${f(h, '1')}, ${f(h, '2')}), ${h})`, boyut)[0];
    expect(m(y('Sum(Tutar)', ['Tip']))).toEqual([['Sum(Tutar)']]);
    expect(y('Sum(Tutar)', ['Tip']).oneriler![0].uyari).toContain('bütün değerleri var');
    expect(m(y('Avg(Tutar)', ['Tip', 'Grup']))).toEqual([['Sum(Aggr(Avg(Tutar), Tip, Grup))']]);
    expect(y('Avg(Tutar)', ['Tip', 'Grup']).oneriler![0].uyari).toContain('ara toplamları');
  });
  it('farklı hesaplamalar: toplanabilirse özet tablo, değilse nedeni', () => {
    const x = (a: string, b: string) => `If(Dimensionality()=0, RangeSum(${a}, ${b}), Pick(Match(KpiAdi,'X','Y'), ${a}, ${b}))`;
    const s = boyutlu(['KpiAdi', 'Grup'], x('Sum(Tutar)', "Count({<Tip={1}>} No)"));
    expect(s.modelIsleri.find((z) => z.kural.includes('A15'))).toMatchObject({ tur: 'Özet tablo', not: expect.stringContaining('Satır adı, Grup, tarih') });
    expect(p(x('Sum(Tutar)', 'Sum(Kar)/Sum(Ciro)'))[0].oneriYok).toContain('önceden toplanamayanlar');
  });
  it('detayla toplam tutmuyorsa ve yazım farklıysa söyler', () => {
    const x = (d: string) => p(`If(Dimensionality()=0, RangeSum(${A}, ${B}), Pick(Match(KpiAdi,'X','Y'), ${A}, ${d}))`)[0];
    expect(x(C).aciklama).toContain('Detaydaki 1 hesaplama toplamda aynı şekilde yok');
    expect(m(x(C))).toHaveLength(1);
    expect(x(B.replace('{<', '{ <')).aciklama).toContain('farklı yazılmış');
    expect(x(B).aciklama).not.toMatch(/farklı yazılmış|aynı şekilde yok/);
    // birebir aynı hesap: asıl maliyet detaydaki Pick
    expect(x(B).aciklama).toContain('asıl maliyet');
    expect(x(B).oneriler!.at(-1)!.uyari).toContain('kazanç küçük olabilir');
    expect(x(C).aciklama).not.toContain('asıl maliyet');
  });
  describe('ara toplam düzeyleri', () => {
    const R = `RangeSum(${A}, ${B})`;
    const D = `Pick(Match(KpiAdi,'X','Y'), ${A}, ${B})`;
    const iki = ['Grup', 'KpiAdi'];
    it.each([
      ['her düzey ayrı dal', `If(Dimensionality()=0, ${R}, If(Dimensionality()=1, ${R}, ${D}))`, 'Genel toplam ve ara toplam satırları için 4 hesaplama'],
      ['tek koşul', `If(Dimensionality()<2, ${R}, ${D})`, 'Genel toplam ve ara toplam satırları için 2 hesaplama'],
      ['detay önde', `If(Dimensionality()=2, ${D}, ${R})`, 'Genel toplam ve ara toplam satırları için 2 hesaplama'],
      ['Pick', `Pick(Dimensionality()+1, ${R}, ${R}, ${D})`, 'Genel toplam ve ara toplam satırları için 4 hesaplama'],
      ['kolon toplamı', `If(Dimensionality()=0 or SecondaryDimensionality()=0, ${R}, ${D})`, 'Genel toplam ve ara toplam satırları için 2 hesaplama'],
    ])('%s: detay tablosu bütün düzeylere yeter', (_, x, y) => {
      const l = p(x, iki);
      expect(l).toHaveLength(1);
      expect(l[0].aciklama).toContain(y);
      expect(m(l[0])![0]).toEqual(['SatirTanimi:\nLoad * Inline [\nKpiAdi, Durum\nX, A\nY, B\n];', 'Sum(Tutar)']);
      expect(l[0].oneriler![0].uyari).toContain('genel toplamı ve ara toplamları pivot kendisi bulur');
      expect(m(l[0])![1][0]).toBe(x.split(R).join("Sum({<Durum={'A','B'}>} Tutar)"));
    });
    it('aynı toplam ayrı dallarda ise tek koşul önerir', () => {
      expect(p(`If(Dimensionality()=0, ${R}, If(Dimensionality()=1, ${R}, ${D}))`, iki)[0].aciklama).toContain('Dimensionality()<2 koşuluyla');
      expect(p(`If(Dimensionality()<2, ${R}, ${D})`, iki)[0].aciklama).not.toContain('koşuluyla');
    });
    it('yalnız ara toplamda Range: genel toplam dalı korunur', () => {
      const b = p(`If(Dimensionality()=0, Sum(Ciro), If(Dimensionality()=1, ${R}, ${D}))`, iki)[0];
      expect(b.aciklama).toMatch(/^Ara toplam satırları için 2 hesaplama/);
      expect(m(b)).toEqual([[`If(Dimensionality()=0, Sum(Ciro), If(Dimensionality()=1, Sum({<Durum={'A','B'}>} Tutar), ${D}))`]]);
    });
    it('düzeylerden birinde eksik hesaplama varsa söyler, satır tablosu önermez', () => {
      const b = p(`If(Dimensionality()=0, ${R}, If(Dimensionality()=1, RangeSum(${A}, ${C}), ${D}))`, iki)[0];
      expect(b.aciklama).toContain('Detaydaki 1 hesaplama toplamda aynı şekilde yok');
      expect(b.oneriler!.map((o) => o.niyet)).toEqual(['Model değişmeden']);
    });
    it('detay düz toplamsa bütün düzeyler tek ifadeye iner', () => {
      const f = (v: string) => `Sum({<Tip={${v}}>} Tutar)`;
      const T = `RangeSum(${f('1')}, ${f('2')})`;
      expect(m(p(`If(Dimensionality()=0, ${T}, If(Dimensionality()=1, ${T}, Sum(Tutar)))`, ['Grup', 'Tip'])[0])).toEqual([['Sum(Tutar)']]);
    });
    it('Range en alt düzeydeyse toplam sayılmaz; koşulda başka şey varsa ifade kaldırılmaz', () => {
      expect(p(`If(Dimensionality()=2, ${R}, ${D})`, iki).map((b) => b.aciklama).join()).not.toMatch(/toplam satır/i);
      expect(p(`If(Dimensionality()=0 and vX=1, ${R}, ${D})`, iki)[0].oneriler!.map((o) => o.niyet)).toEqual(['Model değişmeden']);
    });
  });
  it('Dimensionality olup Range olmayan ya da tek hesaplamalı ifade A15 değildir', () => {
    expect(p('If(Dimensionality()=0, Sum(Tutar), Avg(Tutar))')).toEqual([]);
    expect(p('If(Dimensionality()=0, RangeSum(Sum(Tutar), 0), Avg(Tutar))')).toEqual([]);
    expect(p(`If(Dimensionality()=0, Sum(Tutar), RangeSum(Sum(Tutar), Sum(Kar), Sum(Ciro)))`)[0].aciklama).toContain('3 ayrı hesaplama');
  });
});

it.each([
  ['Alt(If(vS=1, Sum(Tutar)), If(vS=2, Count(No)))', "$(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Count(No)', 'Null()')))"],
  ['Coalesce(If(vS=1, Sum(Tutar)), If(vS=2, Count(No)), 0)', "$(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Count(No)', '0')))"],
  ['(vS=1)*Sum(Tutar)+(vS=2)*Sum(Kar)', "$(=If(vS=1, '-Sum(Tutar)', If(vS=2, '-Sum(Kar)', '0')))"],
  ['-(vS=1)*Sum(Tutar)-(vS=2)*(Sum(Kar)+Sum(Ciro))', "$(=If(vS=1, 'Sum(Tutar)', If(vS=2, '(Sum(Kar)+Sum(Ciro))', '0')))"],
  ['(vS=1)*(Sum(Kar)+Sum(Ciro))+(vS=2)*Sum(Kar)*2', "$(=If(vS=1, '-(Sum(Kar)+Sum(Ciro))', If(vS=2, '-Sum(Kar)*2', '0')))"],
  ['fabs(vS=1)*Sum(Tutar)+fabs(vS=2)*Sum(Kar)', "$(=If(vS=1, 'Sum(Tutar)', If(vS=2, 'Sum(Kar)', '0')))"],
])('Alt, Coalesce ve koşulla çarpma: %s', (x, y) => {
  const b = a15(x);
  expect(b).toHaveLength(1);
  expect(b[0]).toMatchObject({ onem: 'uyari', aciklama: expect.stringContaining('çalış') });
  expect(oneri(x)!.parcalar[0].metin).toBe(y);
});
it('Alt, Coalesce, Match: yedek hesaplamalar; Aggr varsa Uyarı, öneri yerine nedeni', () => {
  const agir = 'Max(Aggr(Sum(Tutar), No))';
  for (const x of [`Alt(Sum(Kar), ${agir})`, `Coalesce(Sum(Kar), ${agir}, 0)`, `Match(Sum(Kar), ${agir}, Sum(Ciro))`, 'Alt(Sum(Kar), Sum(Tutar), Sum(Ciro))']) {
    const b = a15(x);
    expect(b).toHaveLength(1);
    expect([b[0].onem, b[0].oneriler, !!b[0].oneriYok]).toEqual([x.includes('Aggr') ? 'kritik' : 'uyari', undefined, true]);
  }
});
it('and/or: seçime bakan koşul Aggr’lı koşulu atlatmaz', () => {
  const b = a15('If(vS=1 and Max(Aggr(Sum(Tutar), No))>5, 1, 0)');
  expect(b).toHaveLength(1);
  expect(b[0].onem).toBe('kritik');
});
it('eski NumSum da Range sayılır', () => expect(a15('NumSum(Sum(Tutar), Sum(Kar), Count(No))')).toHaveLength(1));
it.each(['Alt(Sum(Tutar), 0)', 'Coalesce(Sum(Tutar), Sum(Tutar), 0)', 'Alt(Sum(Tutar), Sum(Kar))', "Match(KpiAdi, 'a', 'b')", 'Sum(Alt(Tutar, Kar, Ciro))', '$(=Alt(Max(Tip), Max(No), Max(Kar)))', '(vS=1)*Sum(Tutar)+Sum(Kar)', 'Sum(Tutar)*2+Sum(Kar)*3', 'If(vS=1 and Sum(Tutar)>5, 1, 0)'])('benzerleri çıkmaz: %s', (x) => expect(a15(x)).toEqual([]));
it('satıra göre hesaplama seçmede Aggr varsa Kritik (A7)', () => {
  const a7 = (x: string) => bul(x).bulgular.filter((b) => b.kural === 'A7').map((b) => b.onem);
  expect(a7("Pick(Match(KpiAdi,'a','b'), Sum(Tutar), Count(No))")).toEqual(['uyari']);
  expect(a7("Pick(Match(KpiAdi,'a','b'), Sum(Tutar), Max(Aggr(Sum(Tutar), No)))")).toEqual(['kritik']);
});

it.each([
  ['Sum(Aggr(Sum({<Durum=>} Tutar), No))', 'C4', 'kritik'],
  ['Sum(Aggr(Sum({1} Tutar), No))', 'C4', 'kritik'],
  ['Sum(Aggr(Sum(Tutar), No))', 'C4', 'uyari'],
  ['Sum(Aggr(Sum({<Ay=>} Tutar), No))', 'C4', 'uyari'],
  ["Sum(Aggr(Sum({<Durum={'A'}>} Tutar), No))", 'C4', 'uyari'],
  ["Count({<Durum=>} distinct Hash128(No))", 'B4', 'kritik'],
  ["Count(distinct Hash128(No))+Sum({<Durum=>} Tutar)", 'B4', 'uyari'],
  ['{<Durum=>} Sum(Aggr(Sum(Tutar), No))', 'C4', 'uyari'],
])('set seçimi kaldırıyorsa ağır hesaplama Kritik: %s', (x, kural, onem) => {
  const b = bul(x).bulgular.find((y) => y.kural === kural);
  expect(b?.onem).toBe(onem);
  expect(!!b?.aciklama.includes('hızlandırmaz')).toBe(onem === 'kritik');
});
