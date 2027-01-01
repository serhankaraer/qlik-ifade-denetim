import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { VARSAYILAN_AYAR } from '../src/kural/denetle';
import { AramaDizini } from '../src/tarama/arama-dizini';
import { calistir } from '../src/tarama/denetim-isi';
import { appYolu, jsonYaz, KAYIT_SURUMU } from '../src/tarama/depo';
import type { AppIcerik, IfadeAramaIstegi } from '../src/tipler';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qid-'));
afterAll(() => fs.rmSync(dir, { recursive: true }));
let no = 0;
const kur = (olculer: string[], v: Record<string, string> = {}, boyutlar: string[] = []) => {
  const id = `a${++no}`;
  const ic: AppIcerik = {
    nesneler: olculer.map((metin, i) => ({ id: `n${i + 1}`, tip: 'kpi', baslik: `G${i + 1}`, sayfa: 'S', hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: i ? [] : boyutlar.map((a) => ({ alanlar: [a] })), ifadeler: [{ yer: 'Ölçü', konum: 'Ölçü 1', metin }] })),
    degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [],
  };
  jsonYaz(appYolu(dir, id), { surum: KAYIT_SURUMU, imza: 'i', okundu: '1', icerik: ic });
  calistir({ dir, id, okundu: '1', ayar: VARSAYILAN_AYAR });
  const d = new AramaDizini();
  return (yapi: string, x: Partial<IfadeAramaIstegi> = {}) => d.sorgula({ dir, ayar: VARSAYILAN_AYAR, appler: [{ id, ad: 'Satış Panosu', stream: 'Şube', okundu: '1' }], istek: { gorunum: 'fn', secim: {}, yapi, ...x } });
};
/** ifade bu kalıba uyuyor mu */
const uyar = (kalip: string, ifade: string, v?: Record<string, string>) => {
  const r = kur([ifade], v)(kalip);
  return r.satirlar.filter((s) => s.yer === 'Ölçü').map((s) => s.metin.slice(s.bas, s.son));
};

describe('yapı sorgusu', () => {
  const S = "Sum({<Tarih={$(=Max({<Yil={2025}>} Tarih))}>} Tutar)";
  it.each<[string, string, string[]]>([
    ['Max(*, *)', 'Max(A,2)+Max(A)', ['Max(A,2)']],
    ['Max(...)', 'Max(A,2)+Max(A)', ['Max(A,2)', 'Max(A)']],
    ['Round(*, #sayı)', 'Round(Sum(A), 0.1)', ['Round(Sum(A), 0.1)']],
    ['Round(*, #sayı{>1})', 'Round(Sum(A), 0.1)', []],
    ['#sayı{<0}', 'If(Sum(A)>0, 5, -1)', ['-1']],
    ['If(*, *, If(*, *, If(...)))', 'If(A=1,1,If(A=2,2,If(A=3,3)))', ['If(A=1,1,If(A=2,2,If(A=3,3)))']],
    ['If(*, *, If(*, *, If(...)))', 'If(A=1,If(A=2,2,If(A=3,3)))', []],
    ['If(...){kat>=3}', 'If(A=1,If(A=2,2,If(A=3,3)))', ['If(A=1,If(A=2,2,If(A=3,3)))']],
    ['Aggr(>> Aggr(...), ...)', 'Sum(Aggr(Max(Aggr(Sum(A),B)),C))', ['Aggr(Max(Aggr(Sum(A),B)),C)']],
    ['Sum(>>{1} If(...))', 'Sum(If(A=1,B))', ['Sum(If(A=1,B))']],
    ['Sum(>>{2,} If(...))', 'Sum(If(A=1,B))', []],
    ['Sum(>>{2} If(...))', 'Sum(Fabs(If(A=1,B)))', ['Sum(Fabs(If(A=1,B)))']],
    ['Sum(>> If(...)) VE DEĞİL Aggr(...)', 'Sum(If(A=1,B))', ['Sum(If(A=1,B))']],
    ['Sum(>> If(...)) VE DEĞİL Aggr(...)', 'Sum(If(A=1,B))+Max(Aggr(Sum(A),B))', []],
    ['Sum({<Tarih={$(=Max({<...>} *))}>} ...)', S, [S]],
    ['Sum({<Tarih={$(=Min(...))}>} ...)', S, []],
    ['Sum({>> Max(...)} ...)', S, [S]],
    ['Sum(>> Max(...))', S.replace('Tutar', 'If(A, Max(B))'), [S.replace('Tutar', 'If(A, Max(B))')]],
    ['Max({<Yil=#kaldır>} ...)', 'Max({<Yil=,Ay={1}>} A)', ['Max({<Yil=,Ay={1}>} A)']],
    ['{<[T*]-=...>}', 'Sum({<Tarih-={1}>} A)', ['Sum({<Tarih-={1}>} A)']],
    ['{<Tarih={#arama}>}', 'Sum({<Tarih={">1"}>} A)+Sum({<Tarih={1}>} A)', ['Sum({<Tarih={">1"}>} A)']],
    ['Sum(!{...} ...)', 'Sum({<A={1}>} B)+Sum(C)', ['Sum(C)']],
    ['Sum(*)', 'Sum({<A={1}>} distinct B)', ['Sum({<A={1}>} distinct B)']],
    ['Count(!distinct *)', 'Count(distinct A)+Count(B)', ['Count(B)']],
    ['{<Musteri={"=Sum(...) > 0"}>}', 'Count({<Musteri={"=Sum(X)>0"}>} A)', ['Count({<Musteri={"=Sum(X)>0"}>} A)']],
    ['{<Gun={">=$(=Max(*))"}>}', 'Sum({<Gun={">=$(=Max(Gun))"}>} A)', ['Sum({<Gun={">=$(=Max(Gun))"}>} A)']],
    ["{<D={'*iptal*'}>}", "Sum({<D={'x','Kredi İPTAL edildi'}>} A)", ["Sum({<D={'x','Kredi İPTAL edildi'}>} A)"]],
    ['{<A=P(...)>}', 'Sum({<A=P({1<B={2}>} A)>} X)', ['Sum({<A=P({1<B={2}>} A)>} X)']],
    ['{1<...>}', 'Sum({1<A={1}>} X)+Sum({<A={1}>} X)', ['Sum({1<A={1}>} X)']],
    ['If(?x = 0, *, ?x)', 'If(Sum(A)=0, 1, Sum( A ))', ['If(Sum(A)=0, 1, Sum( A ))']],
    ['If(?x ~ *, ?x, ...)', 'If(Sum(A)>0, Sum(B), 0)', []],
    ['If(?x:Sum(...) ~ *, ?x, ...)', 'If(Sum(A)>0, Sum(A), 0)', ['If(Sum(A)>0, Sum(A), 0)']],
    ['Match(...){parametre>3}', "If(Match(A,'a','b','c'),1)", ["Match(A,'a','b','c')"]],
    ['(Min|Max)(...)', 'Min(A)+Max(B)+Sum(C)', ['Min(A)', 'Max(B)']],
    ['[Range*](...)', 'RangeSum(A,1)', ['RangeSum(A,1)']],
    ['#toplam(#toplam(*))', 'Sum(Max(A))', ['Sum(Max(A))']],
    ['#toplam(...)/#toplam(...)', 'Sum(A)/Count(B)', ['Sum(A)/Count(B)']],
    ['Sum(!If(...))', 'Sum(A)+Sum(If(B,1))', ['Sum(A)']],
    ['Sum([Tu*])', 'Sum(Tutar)+Sum(Adet)', ['Sum(Tutar)']],
    ['Sum(total <Yil> *)', 'Sum(total <Yil,Ay> A)+Sum(total A)', ['Sum(total <Yil,Ay> A)']],
    ['Max(#dse)', 'Max($(=Sum(A)))', ['Max($(=Sum(A)))']],
    ['Max($(=Sum(*)))', 'Max($(=Sum(A)))', ['Max($(=Sum(A)))']],
    ['DEĞİL Aggr(...) VE yer:ölçü', 'Min(A)+Max(B)', ['Min(A)', 'Max(B)']],
    ['app:satış* Min(*)', 'Min(A)+Max(B)', ['Min(A)']],
    ['app:Risk Min(*)', 'Min(A)+Max(B)', []],
  ])('%s  ·  %s', (k, x, y) => expect(uyar(k, x)).toEqual(y));

  it('değişkenden gelen parça', () => {
    const v = { vT: 'Sum(If(A=1,B))', vK: "Yil={2025}", vS: 'Aggr(Sum(X),Y)' };
    expect(uyar('Round(Sum(>> If(...)))', 'Round($(vT))', v)).toEqual(['Round($(vT))']);
    expect(uyar('Round(#değişken)', 'Round($(vT))', v)).toEqual(['Round($(vT))']);
    expect(uyar('Round($(vT*))', 'Round($(vT))', v)).toEqual(['Round($(vT))']);
    expect(uyar('{<Yil=...>}', 'Sum({<$(vK)>} A)', v)).toEqual(['Sum({<$(vK)>} A)']);
    // bütünüyle değişkende olan, tanımında sayılır
    const r = kur(['$(vT)+Max($(vS))'], v);
    expect(r('Sum(If(...))').satirlar.map((s) => s.yer)).toEqual(['Değişken tanımı']);
    // iki parça ayrı değişkenlerde: çağıran ifade gösterilir
    expect(r('If(...) VE Aggr(...)').satirlar.map((s) => [s.yer, s.metin.slice(s.bas, s.son)])).toEqual([['Ölçü', '$(vT)']]);
    expect(r('{<Yil=...>}').satirlar.map((s) => s.konum)).toEqual(['vK']);
  });
  it('?? yerine gelen değerler sıklıklarıyla', () => {
    const r = kur(['Sum(If(A=1,B))', 'Sum(Tutar)', 'Sum({<Yil={2025},Ay=>} Tutar)', 'Max(A)'], {}, ['Bolge']);
    expect(r('Sum(??)').delik).toEqual([{ deger: '[Tutar]', sayi: 2 }, { deger: '#alan', sayi: 2 }, { deger: '#seçme(...)', sayi: 1 }, { deger: 'If(...)', sayi: 1 }]);
    expect(r('{<??=...>}').delik).toEqual([{ deger: 'Ay', sayi: 1 }, { deger: 'Yil', sayi: 1 }]);
    expect(r('{<Yil=??>}').delik).toEqual([{ deger: '#sayı', sayi: 1 }, { deger: '2025', sayi: 1 }]);
    expect(r('{<Ay=??>}').delik).toEqual([{ deger: '#kaldır', sayi: 1 }]);
    expect(r('Sum(>> ??)').delik).toContainEqual({ deger: '#koşul', sayi: 1 });
    expect(r('Sum(??)', { secim: { set: ['yok'] } }).delik).toContainEqual({ deger: '[Tutar]', sayi: 1 });
    expect(r('[Bol*]').satirlar.map((s) => s.metin)).toEqual(['Bolge']);
  });
  it('süzgeçlerle birlikte çalışır', () => {
    const r = kur(["Sum({<Yil={2025}>} If(A=1,B))", 'Sum(Fabs(C))', 'Max(A)'])('Sum(*(...))', { alanlar: ['ic', 'fn'], secim: { ic: ['If'] } });
    expect(r.sayilar.kullanim).toBe(1);
    expect(r.alanlar.ic.l.map((x) => [x.deger, x.sayi])).toEqual([['If', 1], ['Fabs', 1]]);
    expect(Object.fromEntries(r.alanlar.fn.l.map((x) => [x.deger, x.sayi]))).toMatchObject({ Sum: 1, Max: 0 });
  });
});
