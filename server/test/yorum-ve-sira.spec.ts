import { ac, yorumsuz } from '../src/ifade/ac';
import { denetle } from '../src/kural/denetle';
import type { AppIcerik, HamIfade, HamNesne } from '../src/tipler';

const nesne = (id: string, ifadeler: HamIfade[]): HamNesne => ({ id, tip: 'barchart', baslik: id, hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [], ifadeler });
const olcu = (metin: string, etiket?: string): HamIfade => ({ yer: 'Ölçü', metin, etiket });
const calis = (nesneler: HamNesne[], v: Record<string, string> = {}, ek: Partial<AppIcerik> = {}) =>
  denetle({ nesneler, degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], ...ek });
const kod = (...x: string[]) => calis(x.map((m, i) => nesne(`n${i}`, [olcu(m)]))).bulgular.map((b) => b.kural);

describe('açıklamalar', () => {
  it.each([
    ["Sum(X) // Sum(If(A='x', X))", 'Sum(X)'],
    ["/* Qlik'in eski\n hali */ Sum(X)", 'Sum(X)'],
    ["If(A='http://x', 1) // b", "If(A='http://x', 1)"],
    ["Sum([a//b]) + \"c/*d*/\"", "Sum([a//b]) + \"c/*d*/\""],
    ['Sum(X /* brüt */)', 'Sum(X )'],
    ['Sum(X) /* kapanmadı', 'Sum(X) /* kapanmadı'],
  ])('%s', (x, y) => expect(yorumsuz(x)).toBe(y));

  it('açıklamadaki hesaplama, değişken ve alan bulgu üretmez', () => {
    const s = calis([nesne('n', [olcu("/* $(vYok) Sum(If(A='x', X)) */ Sum(X) // Sum(Max(X))")])], { vEski: 'Sum(Y)' });
    expect(s.bulgular).toEqual([]);
    expect(s.ifadeler[0].metin).toContain('$(vYok)');
    expect(ac('Sum(X) // $(vEski)', new Map([['vEski', 'Sum(Y)']])).degiskenler).toEqual([]);
  });
  it('bulgunun yeri açıklama çıkınca da doğru', () => {
    const s = calis([nesne('n', [olcu("// eski\nSum(X) +\n/* yeni */ Sum(If(A='x', X))")])]);
    const b = s.bulgular.find((x) => x.kural === 'A1')!;
    const i = s.ifadeler[0];
    expect((i.acik ?? i.metin).slice(b.bas, b.son)).toBe(b.parca);
  });
  it('değişken tanımındaki açıklama atılır, adres kalır', () => {
    const v = new Map([['v', "Sum(X) // eski: $(yok)"], ['url', 'http://a/b']]);
    expect(ac('$(v)/2', v)).toMatchObject({ metin: 'Sum(X)/2', tanimsiz: [] });
    expect(ac("'$(url)'", v).metin).toBe("'http://a/b'");
  });
  it('yalnız açıklaması farklı olan ifadeler aynı yazılmış sayılır', () => {
    const k = kod("Sum({<A={'x'}>} X)", "Sum({<A={'x'}>} X) // not", "/* n */ Sum({<A={'x'}>} X)");
    expect(k).toContain('G2');
    expect(k).not.toContain('G1');
  });
  it('yalnız açıklamada geçen alan kullanılmıyor sayılır', () => {
    const s = calis([nesne('n', [olcu('Sum(X) // Sum(Y)')])], {}, { gecenAlanlar: [], model: { tablolar: [{ ad: 'T', satir: 5 }], alanlar: ['X', 'Y'].map((ad) => ({ ad, tablolar: ['T'], farkli: 5 })) } });
    expect(s.bulgular.filter((b) => b.kural === 'J2').map((b) => b.nesneId)).toEqual(['alan:Y']);
  });
});

describe('set içinde sıra, tırnak ve $ farkı', () => {
  const A = "{<A={'x','y'}, B={1}>}";
  const B = "{$<B={1}, A={'y','x'}>}";
  it('E12: aynı ifadede', () => {
    const s = calis([nesne('n', [olcu(`Sum(${A} X)/Sum(${B} Y)`)])]);
    expect(s.bulgular.find((b) => b.kural === 'E12')).toMatchObject({ aciklama: 'Aynı set bu ifadede 2 kez yazılmış, yazımları farklı.', oneri: `${A} Sum(X)/Sum(Y)` });
  });
  it('birleşim ve kesişimde terim sırası; farkta sıra önemli', () => {
    expect(kod("Sum({<A={1}>+<B={2}>} X)/Sum({<B={2}>+<A={1}>} Y)")).toContain('E12');
    expect(kod("Sum({<A={1}>-<B={2}>} X)/Sum({<B={2}>-<A={1}>} Y)")).not.toContain('E12');
  });
  it('A10, I3, C3', () => {
    expect(kod(`If(Sum(${A} X)>0, Sum(${B} X))`)).toContain('A10');
    expect(calis([nesne('n', [olcu(`Sum(${A} X)`), { yer: 'Renk/öznitelik', metin: `If(Sum(${B} X)>0, Green(), Red())` }])]).bulgular.map((b) => b.kural)).toContain('I3');
    expect(kod(`Sum(Aggr(Sum(${A} X), C))`, `Max(Aggr(Sum(${B} X), C))`, `Min(Aggr(Sum(${A} X), C))`)).toContain('C3');
  });
  it('G4: aynı başlıkta yalnız sıra farkı bulgu değil; G3: kalıpta sıra farkı önemsiz', () => {
    const iki = (x: string, y: string) => calis([nesne('a', [olcu(x, 'Oran')]), nesne('b', [olcu(y, 'Oran')])]).bulgular.map((b) => b.kural);
    expect(iki(`Sum(${A} X)`, `Sum(${B} X)`)).not.toContain('G4');
    expect(iki("Sum({<A={'x'}, B={1}>} X)", "Sum({<B={2}, A={'z'}>} X)")).toContain('G3');
  });
});

it('ayrıştırılamayan ifade ayrı önemde bulgudur; Engine hatası bildirdiyse H1', () => {
  const s = calis([nesne('n', [olcu('Sum(X')])]);
  expect(s.bulgular).toMatchObject([{ kural: 'X1', onem: 'cozulemedi' }]);
  expect(calis([nesne('n', [olcu('Sum(X')])], {}, { sozdizimi: { 'Sum(X': ') expected' } }).bulgular).toMatchObject([{ kural: 'H1', onem: 'kritik' }]);
});
