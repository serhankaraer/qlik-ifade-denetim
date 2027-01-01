import { denetle } from '../src/kural/denetle';
import type { HamIfade, HamNesne } from '../src/tipler';

const calis = (metin: string, o: Partial<HamNesne> & { v?: Record<string, string>; yer?: HamIfade['yer'] } = {}) => {
  const { v = {}, yer = 'Ölçü', ...n } = o;
  const nesne: HamNesne = { id: 'n', tip: 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [{ alanlar: ['Sube'] }], ifadeler: [{ yer, metin }], ...n };
  return denetle({ nesneler: [nesne], degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [] });
};
const a14 = (...x: Parameters<typeof calis>) => {
  const l = calis(...x).bulgular.filter((b) => /^A(4|5|6|7|14)$/.test(b.kural));
  expect(l.map((b) => b.kural)).toEqual(['A14']); // aynı If için tek bulgu
  return l[0];
};
const v = { vKpi: 'Tutar', vDonem: '=Only(Donem)' };

it('kullanıcı seçimi: kod döndüren değişken ve hesaplama başına değişken önerilir', () => {
  const b = a14("If('$(vKpi)'='Adet', Count(No), If(vDonem='YTD', Sum(X), If(vDonem='AY', Sum(Y), Sum( X ))))", { v });
  expect(b.onem).toBe('uyari');
  expect(b.oneri).toBe(["vSecim:  =If('$(vKpi)'='Adet', 'HESAPLAMA_1', If(vDonem='YTD', 'HESAPLAMA_2', If(vDonem='AY', 'HESAPLAMA_3', 'HESAPLAMA_2')))", 'vOlcu_HESAPLAMA_1:  Count(No)', 'vOlcu_HESAPLAMA_2:  Sum(X)', 'vOlcu_HESAPLAMA_3:  Sum(Y)', 'Grafikte:  $(vOlcu_$(vSecim))'].join('\n'));
});
it('seçimde Aggr varsa Kritik; değilse sonucu eksikse boş hesaplama yazılır', () => {
  const b = a14("If(vKpi=1, Sum(X), If(vKpi=2, Sum(Aggr(Sum(X), Y)), If(vKpi=3, Sum(Z))))", { v });
  expect(b.onem).toBe('kritik');
  expect(b.oneri).toContain('vOlcu_BOS:  Null()');
});
it('satırdaki değer: KPI tablosu, değişken önerilmez', () => {
  const s = calis("If(Kpi='A', Sum(X), If(Kpi='B', Sum(Y), If(Kpi='C', Sum(Z))))", { boyutlar: [{ alanlar: ['Kpi'] }] });
  const b = s.bulgular.find((x) => x.kural === 'A14')!;
  expect(b.aciklama).toContain('Değişken bunu çözmez');
  expect(b.oneri).toBeUndefined();
  expect(s.modelIsleri.map((x) => x.tur)).toContain('Özet tablo');
});
it('kod çevirme: script kolonu', () => {
  const s = calis("=If(Durum=1,'Açık',If(Durum=2,'Kapalı',If(Durum=3,'İptal','?')))", { yer: 'Boyut' });
  expect(s.bulgular.map((b) => b.kural)).toEqual(['A14']);
  expect(s.modelIsleri[0]).toMatchObject({ tur: 'Kolon', alanlar: ['Durum'] });
});
it('eşik: kalabilir, Bilgi', () => {
  expect(a14('If(Sum(X)>vA, Red(), If(Sum(X)>5, Yellow(), If(Sum(X)>1, Green(), Blue())))', { yer: 'Renk/öznitelik', v: { vA: '10' } })).toMatchObject({ onem: 'bilgi', oneri: undefined });
});
it('boyutta olmayan alan: tür tahmin edilmez; boyutsuz nesnede seçimdir', () => {
  const x = "If(Kpi='A', Sum(X), If(Kpi='B', Sum(Y), If(Kpi='C', Sum(Z))))";
  expect(a14(x).aciklama).toContain('Türü ifadeden anlaşılmıyor');
  expect(a14(x, { boyutlar: [], tip: 'kpi' }).oneri).toContain('vSecim');
});
it('karışık koşullar ayrı ayrı yazılır', () => {
  const b = a14("If(vKpi='A', Sum(X), If(Sube='1', Sum(Y), If(Sum(Z)>5, Sum(T), 0)))", { v });
  expect(b.aciklama).toContain('koşulları karışık');
  expect(b.oneri).toBeUndefined();
});
it('iki kademe eski kurallarda kalır; toplamın içindeki derin If A1 ailesinde kalır', () => {
  expect(calis("If(vKpi=1, Sum(X), If(vKpi=2, Sum(Y), Sum(Z)))", { v }).bulgular.map((b) => b.kural)).toContain('A6');
  expect(calis("Sum(If(A=1, X, If(A=2, Y, If(A=3, Z))))").bulgular.map((b) => b.kural)).not.toContain('A14');
});
