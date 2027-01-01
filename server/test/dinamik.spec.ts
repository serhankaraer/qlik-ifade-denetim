import { katmanlar } from '../src/ifade/ac';
import { denetle, VARSAYILAN_AYAR } from '../src/kural/denetle';
import type { AppIcerik, HamNesne, Model } from '../src/tipler';

const MODEL: Model = {
  tablolar: [{ ad: 'F', satir: 1000 }],
  alanlar: ['A', 'B', 'Yil', 'Durum', 'Tutar', 'Tarih'].map((ad) => ({ ad, tablolar: ['F'], farkli: 50 })).concat([{ ad: 'KpiFormul', tablolar: ['F'], farkli: 5, sayisal: false } as never]),
};
const calis = (olcu: string, v: Record<string, string> = {}) => {
  const n: HamNesne = { id: 'n', tip: 'kpi', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 1, boyutlar: [], ifadeler: [{ yer: 'Ölçü', metin: olcu }] };
  const ic: AppIcerik = { nesneler: [n], degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model: MODEL };
  const s = denetle(ic, { ...VARSAYILAN_AYAR, kapali: [] });
  const b = s.bulgular.filter((x) => x.nesneId === 'n');
  return { s, b, kod: b.map((x) => x.kural), i: s.ifadeler[0] };
};

describe('$ açılımının dört türü', () => {
  it('sabit değişken: tanımı yerine konur', () => {
    const r = calis('Sum({<$(vFiltre), Durum={1}>} Tutar)', { vFiltre: 'Yil={"2025"}' });
    expect(r.kod).toContain('E3');
    expect(r.kod).not.toContain('X2');
    expect(r.i.olasi).toBeUndefined();
  });
  it.each([
    ['Sum({<Yil={$(=Max(Yil))}>} Tutar)'], ['Sum(Tutar)/$(=Max(A))'], ["Sum({<Tarih={'$(=Date(Max(Tarih)) & '')'}>} Tutar)"], ['Sum(Tutar)*$(=If(vS=1,1,1000))'], ["Sum({<Durum={$(=chr(39)&Max(Durum)&chr(39))}>} Tutar)"], ['Sum({<Yil={$(=Concat(distinct Yil,\',\'))}>} Tutar)'], ["Sum(Tutar)&$(=chr(39)&Max(A)&chr(39))"],
  ])('değer hesaplayan dinamik sayılmaz: %s', (x) => {
    const r = calis(x, { vS: '1' });
    expect(r.kod).not.toContain('X1');
    expect(r.kod).not.toContain('X2');
    expect(r.i.olasi).toBeUndefined();
  });
  it('değer hesaplayan: içteki hesaplama da denetlenir', () => expect(calis("Sum({<Yil={$(=Max(If(Durum='x',Yil)))}>} Tutar)").kod).toContain('A1'));
  it('metin seçen: her olası metin denetlenir, yeri işaretlenir', () => {
    const x = "$(=If(vS=1,'Sum(A)','Avg(If(Durum=1,B))'))/Count(A)";
    const r = calis(x, { vS: '1' });
    expect(r.i.olasi).toEqual({ n: 2, l: ['Sum(A)/Count(A)', 'Avg(If(Durum=1,B))/Count(A)'] });
    const b = r.b.find((y) => y.kural === 'A1')!;
    expect(x.slice(b.bas, b.son)).toBe('If(Durum=1,B)');
    expect(r.kod).not.toContain('X2');
  });
  it('metin seçen set filtresi: yer tutucuyla ayrıştırılamasa da geçer', () => {
    const r = calis("Sum({<Durum={1} $(=If(vS=1,', Yil={\"2025\"}'))>} Tutar)", { vS: '1' });
    expect(r.kod).not.toContain('X1');
    expect(r.kod).toContain('E3');
  });
  it('$(vOlcu_$(vSecim)): her değişken denetlenir, tanımsızı yazılır', () => {
    const v = { vSecim: "=If(vS=1,'T','M')", vS: '1', vOlcu_T: 'Sum(If(Durum=1,A))', vOlcu_M: 'Sum(B)' };
    const r = calis('$(vOlcu_$(vSecim))', v);
    expect(r.i.olasi!.l).toEqual(['Sum(If(Durum=1,A))', 'Sum(B)']);
    expect(r.kod).toEqual(['A1']);
    const { vOlcu_M: _, ...eksik } = v;
    expect(calis('$(vOlcu_$(vSecim))', eksik).b.find((x) => x.kural === 'H1')!.aciklama).toContain('vOlcu_M');
  });
  it.each([
    ["$(='Sum(' & vAlan & ')')"], ["Sum({<$(='Yil={' & Max(Yil) & '}')>} Tutar)"], ["Sum({<Durum={1} $(vEk)>} Tutar)"], ['$(=Only(KpiFormul))'], ['Sum({<$(=Only(KpiFormul))>} Tutar)'], ["$(=Concat('Sum(['&KpiFormul&'])','+'))"], ['$(vOlcu_$(=Only(KpiFormul)))'],
  ])('metin üreten dinamik ifadedir, ayrıştırılamayan değildir: %s', (x) => {
    const r = calis(x, { vAlan: 'A', vEk: "=', ' & GetFieldSelections(Yil)" });
    expect(r.kod).toContain('X2');
    expect(r.kod).not.toContain('X1');
    expect(r.b.find((b) => b.kural === 'X2')).toMatchObject({ onem: 'dinamik' });
    expect(r.s.cozulemeyen).toBe(0);
  });
  it('sınır aşılınca yazılır', () => {
    const p = (a: string) => `$(=Pick(vS,${[1, 2, 3, 4, 5].map((n) => `'${a}${n}'`).join(',')}))`;
    const r = calis(`Sum(${p('A')})+Sum(${p('B')})`, { vS: '1' });
    expect(r.i.olasi!.n).toBe(25);
    expect(r.i.olasi!.l).toHaveLength(20);
    expect(r.b.find((b) => b.kural === 'X2')!.aciklama).toMatch(/25 ayrı ifade.*ilk 20/);
  });
  it('olası metinlerden biri bozuksa söylenir; gerçek yazım hatası ayrıştırılamadı kalır', () => {
    const r = calis("$(=If(vS=1,'Sum(A)','Sum(B'))", { vS: '1' });
    expect(r.b.find((b) => b.kural === 'X1')!.aciklama).toContain('Sum(B');
    expect(calis('Sum({<Yil={$(=Max(Yil))} Tutar)').kod).toEqual(['X1']);
  });
});

describe('set işlemleri', () => {
  it('=-{…} ayrıştırılır, öneri işareti korur', () => {
    const r = calis('Sum({<Yil=-{"2025"}>} Tutar)');
    expect(r.kod).not.toContain('X1');
    expect(r.b.find((b) => b.kural === 'E3')!.oneri).toBe("{<Yil=-{'2025'}>}");
    expect(r.b.find((b) => b.kural === 'E4')?.oneri).toBeUndefined();
  });
});

describe('değişken katmanları', () => {
  const v = new Map(Object.entries({ vA: "Sum({<Durum={'$1'}>} $(vB))", vB: 'Tutar*$(vC)', vC: '=Max($(vD))', vD: 'Yil', vDongu: 'A+$(vDongu)' }));
  it('en derine kadar, $(=…) içi de açılır', () => {
    expect(katmanlar('$(vA(x))/$(=Max($(vD))) // $(vB)', v)).toEqual({
      ad: [['vA', 'vD'], ['vB'], ['vC'], ['vD']],
      metin: [
        '$(vA(x))/$(=Max($(vD)))',
        "Sum({<Durum={'x'}>} $(vB))/$(=Max(Yil))",
        "Sum({<Durum={'x'}>} Tutar*$(vC))/$(=Max(Yil))",
        "Sum({<Durum={'x'}>} Tutar*$(=Max($(vD))))/$(=Max(Yil))",
        "Sum({<Durum={'x'}>} Tutar*$(=Max(Yil)))/$(=Max(Yil))",
      ],
    });
  });
  it('kendini çağıran, tanımsız ve değişkensiz', () => {
    expect(katmanlar('$(vDongu)+$(yok)', v)).toEqual({ ad: [['vDongu']], metin: ['$(vDongu)+$(yok)', 'A+$(vDongu)+$(yok)'] });
    expect(katmanlar('Sum(A)', v)).toEqual({ ad: [], metin: ['Sum(A)'] });
  });
  it('sonuçta katman sayısı ve tanımlar', () => {
    const r = calis('$(vA(1))', Object.fromEntries(v));
    expect(r.i.katman).toBe(4);
    expect(r.s.degiskenTanimlari).toMatchObject({ vA: v.get('vA'), vB: v.get('vB'), vC: v.get('vC'), vD: v.get('vD') });
  });
});

describe('boyuttaki değişkenler', () => {
  const boyutlu = (alan: string, v: Record<string, string>) => {
    const n: HamNesne = { id: 'n', tip: 'barchart', baslik: 'n', hiperkup: true, hesaplamaKosulu: true, kolon: 2, boyutlar: [{ etiket: 'B', alanlar: [alan] }], ifadeler: [{ yer: 'Ölçü', metin: 'Sum(Tutar)' }] };
    const model = { ...MODEL, alanlar: [...MODEL.alanlar, { ad: 'Müşteri Adı', tablolar: ['F'], farkli: 5 }] };
    const s = denetle({ nesneler: [n], degiskenler: Object.entries(v).map(([ad, tanim]) => ({ ad, tanim })), anaOlculer: [], anaBoyutlar: [], yerImleri: [], model }, { ...VARSAYILAN_AYAR, kapali: [] });
    return { s, kod: s.bulgular.filter((x) => x.nesneId === 'n').map((x) => x.kural), i: s.ifadeler.find((x) => x.yer === 'Boyut') };
  };
  it('= ile başlamayan değişkenli hesaplama da denetlenir ve katmanları bulunur', () => {
    const r = boyutlu('$(vDis)', { vDis: "$(vIc)&'-'&B", vIc: 'Left(Durum,2)' });
    expect(r.kod).toContain('B1');
    expect(r.i).toMatchObject({ metin: '$(vDis)', katman: 2, konum: 'Boyut 1: B' });
    expect(r.s.degiskenTanimlari).toEqual({ vDis: "$(vIc)&'-'&B", vIc: 'Left(Durum,2)' });
    expect(r.s.nesneler.find((x) => x.id === 'n')!.boyutTanim).toEqual([{ ad: 'B', tanim: '$(vDis)' }]);
  });
  it.each(['$(vAlan)', '[$(vAlan)]'])('alan adı veren değişken bulgu değildir: %s', (x) => {
    for (const ad of ['Müşteri Adı', 'Durum']) expect(boyutlu(x, { vAlan: ad }).kod.filter((k) => /^(H1|X)/.test(k))).toEqual([]);
    expect(boyutlu(x, { vAlan: 'Olmayan Alan' }).kod).toContain('H1');
  });
  it('seçime göre alan seçen değişken', () => {
    const r = boyutlu('[$(vAlan)]', { vAlan: "=If(vS=1,'Durum','Müşteri Adı')", vS: '1' });
    expect(r.kod.filter((k) => /^(H1|X)/.test(k))).toEqual([]);
  });
});
