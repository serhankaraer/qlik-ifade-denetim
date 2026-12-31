import { ac, goster } from '../src/ifade/ac';
import { ayristir } from '../src/ifade/ayristir';
import { yaz } from '../src/ifade/yaz';

const norm = (x: string, v: Record<string, string> = {}) => {
  const a = ac(x, new Map(Object.entries(v)));
  return yaz(ayristir(a.metin), { yt: a.yt, bicim: 'norm' });
};

describe('ayrıştırıcı', () => {
  it.each([
    ['=sum( Tutar )', 'sum(Tutar)'],
    ["Count({$<[Açılış Tarihi]={'x'},Yil-={2025}>} distinct total <Bolge, [Alt Bölge]> No)", "count({$<[Açılış Tarihi]={'x'}, Yil-={2025}>} distinct total <Bolge,[Alt Bölge]> No)"],
    ['(Sum(A)+Sum(B))*2', '(sum(A) + sum(B)) * 2'],
    ['Sum(A)-(Sum(B)-Sum(C))', 'sum(A) - (sum(B) - sum(C))'],
    ["If(not IsNull(A) and B like '*x*' or C<>1, 1)", "if(not isnull(A) and B like '*x*' or C <> 1,1)"],
    ['Aggr(Sum(X), (Ay,(NUMERIC,ASCENDING)), Sube)', 'aggr(sum(X),(Ay,(NUMERIC,ASCENDING)),Sube)'],
    ['Above(total Sum(X), 0, RowNo(total))', 'above(total sum(X),0,rowno(total))'],
    ['Sum(Total)', 'sum(Total)'],
    ['Sum({<Yil=, Ay=>} X)', 'sum({<Yil=, Ay=>} X)'],
    ["Sum({1-$<A={'a'}>+State1<B=P({1<C={1}>} D)>} X)", "sum({1-$<A={'a'}>+State1<B=P({1<C={1}>} D)>} X)"],
    ['Sum({<Tarih={">=$(=Min(T))<=$(=Max(T))"}>} X)', 'sum({<Tarih={">=$(=Min(T))<=$(=Max(T))"}>} X)'],
    ['{<Yil={2026}>} Sum(X)/Sum(Y)', '{<Yil={2026}>} sum(X) / sum(Y)'],
    ['Sum({<Musteri=E({<Urun={1}>})>} X)', 'sum({<Musteri=E({<Urun={1}>} )>} X)'],
    ['Sum({<A=State2::A>} X)', 'sum({<A=State2::A>} X)'],
    ["Num#(Metin, '#.##0,00', ',', '.')", "num#(Metin,'#.##0,00',',','.')"],
    ['Sum(X) // yorum\n /* b */ + 1', 'sum(X) + 1'],
    ['Sum({<A*={1,2}, B={3}>} -X)', 'sum({<A*={1,2}, B={3}>} -X)'],
    ['Sum({<Kod={01-A, 02 B}>} X)', 'sum({<Kod={01-A,02 B}>} X)'],
    ['Sum({<A={1}> * <B={2}>} X)', 'sum({<A={1}>*<B={2}>} X)'],
    ["Sum({<A=-{'a', 'b'}, B-={'c'}>} X)", "sum({<A=-{'a','b'}, B-={'c'}>} X)"],
    ["Sum({<A={'a'}-{'b'}, B=B+({1}-{2}), C=-(C*{'c'})>} X)", "sum({<A={'a'}-{'b'}, B=B+({1}-{2}), C=-(C*{'c'})>} X)"],
    ["Sum({<A={'a'}+{'b'}, B=P()+{'x'}, C=, D, E {1}>} X)", "sum({<A={'a','b'}, B=P()+{'x'}, C=, D, E={1}>} X)"],
    ['Sum({-($+BM01)*1-$_1<A={1}>} X)', 'sum({-($+BM01)*1-$_1<A={1}>} X)'],
    ['Sum({1-($+$1)} X)', 'sum({1-($+$1)} X)'],
    ['-Sum(X)*-1', '-sum(X) * -1'],
  ])('%s', (x, y) => expect(norm(x)).toBe(y));

  it('değişkenleri ve parametreleri açar', () => {
    const v = { vA: "Sum({<Durum={'$1'}>} $(vAlan))", vAlan: 'Tutar', vE: '=Max(Yil)' };
    expect(norm("$(vA(Açık))/$(vE)", v)).toBe("sum({<Durum={'Açık'}>} Tutar) / $(vE)");
    expect(ac('$(vA(x))', new Map(Object.entries(v))).zincir).toEqual(['vA', 'vAlan']);
    expect(ac('$(yok)+1', new Map()).tanimsiz).toEqual(['yok']);
  });
  it('kendini çağıran değişkende sonsuza girmez', () => {
    const a = ac('$(v)', new Map([['v', 'Sum(X)+$(v)']]));
    expect(goster(a.metin, a.yt)).toBe('Sum(X)+$(v)');
  });
  it.each(['Sum(X', 'Sum(X))', "'abc", 'Sum({<A={1} X)', 'A B', '1+'])('hatalı: %s', (x) => expect(() => ayristir(x)).toThrow());
});
