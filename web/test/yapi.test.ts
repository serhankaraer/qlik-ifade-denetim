import { describe, expect, it } from 'vitest';
import { saranlar, degistir, oneriKoy, oneriYeri, ORNEKLER, ornekten, secenekKalibi, secenekOgesi, sorguOku, sorguYaz, YARDIM } from '../src/yapi';

describe('yapı sorgusu kurma', () => {
  it('hazır örnekler ve yardımdakiler okunur', () => {
    for (const { q } of ORNEKLER) expect(sorguYaz(sorguOku(q))).toBe(sorguYaz(sorguOku(sorguYaz(sorguOku(q)))));
    for (const b of YARDIM) for (const [x] of b.l) if (/^[A-Z{*(>[!]/.test(x) && !/^VE,|^\[Tarih/.test(x)) expect(() => sorguOku(x), x).not.toThrow();
  });
  it.each([
    ['Max(Tutar, 2)', 'Max(*, #sayı)'],
    ["Sum({<Yil={2025}, Tarih={$(=Max({<Ay=>} Tarih))}>} If(A='x', Tutar))", 'Sum({<*={#sayı}, *={$(=Max({<*=#kaldır>} *))}>} If(* = #metin, *))'],
    ["Sum({<A={'x'},B={'y'}>} distinct C)", 'Sum({<*={#metin}>} distinct *)'],
    ['Round($(vSatis)/$(=Count(A)), 0.1)', 'Round(#değişken/$(=Count(*)), #sayı)'],
    ['Count({1<M={"=Sum(X)>0"}, T={">=$(=Max(T))"}, N=P({1<K={1}>} N)>} M)', 'Count({1<*={"=Sum(*) > #sayı"}, *={#aralık}, *=P({1<*={#sayı}>} ...)>} *)'],
    ["Durum={'A'}", '* = #dse'],
    ['<Yil={1}>', '{<*={#sayı}>}'],
    ['{<Yil=>}', '{<*=#kaldır>}'],
  ])('örnekten: %s', (x, y) => {
    if (x.startsWith('Durum')) return expect(sorguYaz(ornekten(x)!)).toBe('{<*={#metin}>}');
    expect(sorguYaz(ornekten(x)!)).toBe(y);
  });
  it('örnekteki değer saklanır', () => {
    const s = ornekten('Max(Tutar, 2)')!;
    expect(sorguYaz(degistir(s, ['x', 'a', 0], (s as never as { x: { a: { ornek: unknown }[] } }).x.a[0].ornek))).toBe('Max(Tutar, #sayı)');
  });
  it('parça değiştirme ve çıkarma', () => {
    const s = sorguOku('Sum({<Yil=*, Ay=*>} If(*, ...))');
    expect(sorguYaz(degistir(s, ['x', 'a', 0], secenekKalibi('#dse')))).toBe('Sum({<Yil=*, Ay=*>} $(=*))');
    expect(sorguYaz(degistir(s, ['x', 'set', 't', 0, 'd', 1], undefined))).toBe('Sum({<Yil=*>} If(*, ...))');
    expect(sorguYaz(degistir(s, ['x', 'set', 't', 0, 'd', 0, 'deger', 0], secenekOgesi("'a b'")))).toBe("Sum({<Yil={'a b'}, Ay=*>} If(*, ...))");
  });
  it.each([
    ['Su', 'ad', 'Su'], ['Sum(#sa', 'tur', 'sa'], ['Sum([Sat', 'alan', 'Sat'], ['$(vK', 'degisken', 'vK'], ['app:Sat', 'yer', 'Sat'], ['app:"Satış Pa', 'yer', 'Satış Pa'], ["Sum('a", undefined, ''], ['Sum(', undefined, ''],
  ])('öneri yeri: %s', (x, tur, q) => {
    const y = oneriYeri(x, x.length);
    expect(y?.tur).toBe(tur);
    if (y) expect(y.q).toBe(q);
  });
  it('tıklanan yeri saran parçalar, içten dışa', () => {
    const x = "Sum({<A={\"=Max(B)>1\"}, C={'(x'}>} If(D and (E=1), $(=Min(F))))";
    const y = (m: string) => saranlar(x, x.indexOf(m)).map(([b, s]) => x.slice(b, s));
    expect(y('B)')).toEqual(['Max(B)', x]);
    expect(y('E=1')).toEqual(['If(D and (E=1), $(=Min(F)))', x]);
    expect(y('F)')).toEqual(['Min(F)', 'If(D and (E=1), $(=Min(F)))', x]);
  });
  it('öneri yerine konur', () => {
    expect(oneriKoy('Sum(Ma', oneriYeri('Sum(Ma', 6)!, 'Max()')).toEqual({ metin: 'Sum(Max()', imlec: 8 });
    expect(oneriKoy('Sum([Sat])', oneriYeri('Sum([Sat])', 8)!, '[Satış Tutarı]').metin).toBe('Sum([Satış Tutarı])');
  });
});
