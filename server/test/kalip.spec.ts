import { KalipHatasi, sorguOku, sorguYaz } from '../src/ifade/kalip';

describe('yapı sorgusunun yazımı', () => {
  it.each([
    'Max(*, *)', 'Round(*, #sayı)', 'If(*, *, If(*, *, If(...)))', 'Aggr(>> Aggr(...), ...)', 'Sum({<Tarih={$(=Max({<...>} *))}>} ...)', 'Sum(>> If(...)) VE DEĞİL Aggr(...)',
    '(Sum|Avg|Count)(...)', 'Sum(>>{2,} If(...))', 'Sum(>>{1,3} If(...))', 'If(...){kat>=3}', 'Match(...){parametre>4}', 'If(*, !If(...), ...)', '#toplam(distinct *)', 'Sum(!distinct *)', '[Range*](...)', '*(...)',
    'Left([Tarih*], #sayı{>5, <=9})', 'If(?x:Sum(...) ~ *, ?x, ...)', 'If(?x = 0, *, ?x)', 'Sum({<Tarih-=...>} ...)', 'Sum({1<Yil=#kaldır, Ay>} *)', 'Sum(!{...} *)', 'Sum({>> Max(...)} ...)', '{<[Tarih Alanı]*={#arama}>}',
    `Sum({<Yil={2025, 'A*', ">=$(=Max(*))"}, Ay=P({1<Durum={'A'}>} Ay)>} *)`, 'Sum({<Musteri={"=Sum(...) > 0"}>} *)', 'Sum({$<A={1}> + 1<B=*>} *)', 'Sum(total <Yil, *> *)', 'Num(Sum(*)/Count(*), \'*%\')', '(* + *)*100', '$(vTutar*)', 'Sum($(=Only(*)))',
    'yer:Ölçü VE app:"Satış Pano*"', '(If(...) VEYA Pick(...)) VE Aggr(...)', '-5 + *', 'not IsNull(*)', "(#alan | 'A')", '{<*=...>} Sum(*)', 'Sum({<#dse=...>} ...)', '??', 'If(??, ...)', 'Concat(distinct Ad, \',\')', 'Above(*, 0)',
  ])('%s', (x) => expect(sorguYaz(sorguOku(x))).toBe(x));
  it('farklı yazımlar aynı sorgudur', () => {
    const y = (x: string) => sorguYaz(sorguOku(x));
    expect(y('Match(…){params>4}')).toBe('Match(...){parametre>4}');
    expect(y('yer:ölçü app:Satış* kural:B3 Sum(*)')).toBe('yer:ölçü VE app:Satış* VE kural:B3 VE Sum(*)');
    expect(y('Sum({<A={$(=...)}>} *)')).toBe('Sum({<A={$(=*)}>} *)');
    expect(y('#sayi')).toBe('#sayı');
    expect(y('A(...) VE DEGIL B(...)')).toBe('A(...) VE DEĞİL B(...)');
    expect(y('Sum( {<Yil=>}  * )')).toBe('Sum({<Yil=#kaldır>} *)');
    expect(y('Sum(A)*2')).toBe('Sum(A)*2');
    expect(y('* * 2')).toBe('* * 2');
    expect(y('Sum({...})')).toBe('Sum({...} ...)');
    expect(y("(A(*) VE B(*)) VEYA C(*)")).toBe('A(*) VE B(*) VEYA C(*)');
  });
  it.each([['Sum(', 4], ['Sum(* VE If(...))', 6], ['#yok', 0], ["Sum('a)", 4], ['yok:1', 0], ['Sum(*) If(*)', 7], ['Sum(...*2)', 7], ['', 0], ['Sum({<Yil={1}} *)', 13], ['Sum({<A={"=Sum("}>} *)', 15], ['Match(...){x>1}', 11]])('hatanın yeri: %s', (x, k) => {
    try {
      sorguOku(x);
    } catch (e) {
      expect(e).toBeInstanceOf(KalipHatasi);
      return expect([(e as KalipHatasi).konum, (e as Error).message]).toEqual([k, expect.any(String)]);
    }
    throw new Error('hata vermedi');
  });
});
