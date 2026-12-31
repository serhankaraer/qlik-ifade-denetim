import { describe, expect, it } from 'vitest';
import { alanBazinda, appSecenek, appSuz, baytYaz, BOS_APP_SUZGECI, BOS_SUZGEC, boyutListesi, bulguSuz, degisimSatirlari, dizinAppleri, dizinKurallari, dizinSuz, ifadeBazinda, isaretBazinda, kanitGrupla, kuralBazinda, modelBazinda, nesneAdresi, nesneBazinda, ogeBazinda, say, sayfaBazinda, katYaz, toplam, type Suzgec } from '../src/suz';
import type { AppOzet, AramaDizini, Bulgu, Kural, Sonuc } from '../src/tipler';

const b = (id: string, kural: string, onem: Bulgu['onem'], nesneId: string, ek: Partial<Bulgu> = {}): Bulgu => ({ id, kural, onem, nesneId, ifade: 0, parca: 'Sum(X)', aciklama: '', anahtar: id, ...ek });
const kural = new Map<string, Kural>([['A1', { id: 'A1', ad: 'Toplam içinde If', tur: 'hiz' } as Kural], ['G4', { id: 'G4', ad: 'Aynı başlık', tur: 'dogruluk' } as Kural]]);
const s = {
  nesneler: [{ id: 'n1', baslik: 'İptal', sayfa: 'Özet' }, { id: 'n2', baslik: 'Taslak', sayfa: 'Kişisel', sayfaDurum: 'kisisel' }],
  ifadeler: [{ metin: 'Sum(X)' }],
  bulgular: [b('1', 'G4', 'uyari', 'n1'), b('2', 'A1', 'kritik', 'n2'), b('3', 'A1', 'kritik', 'n1', { bilincli: { kapsam: 'nesne', not: '', kim: '', zaman: '', durum: 'onayli' } })],
  modelIsleri: [{ anahtar: 'x', bulgular: ['2', '3'], onem: 'kritik' }, { anahtar: 'y', bulgular: ['3'], onem: 'kritik' }],
} as unknown as Sonuc;

describe('süzgeç ve gruplama', () => {
  it('onaylı bilinçli kendi kategorisinde görünür ama sayılmaz; istenirse gizlenir', () => {
    const l = bulguSuz(s, BOS_SUZGEC, kural);
    expect(l).toHaveLength(3);
    expect(say(l)).toEqual({ kritik: 1, uyari: 1, bilgi: 0, cozulemedi: 0, dinamik: 0 });
    expect(bulguSuz(s, { ...BOS_SUZGEC, onayliHaric: true }, kural).map((x) => x.id)).toEqual(['1', '2']);
    expect(isaretBazinda(l).map((x) => [x.durum, x.bulgular.length])).toEqual([['onayli', 1]]);
  });
  it('hata türü, nesne tipi, topluluk ve onay bekleyen süzgeçleri', () => {
    const x = { ...s, nesneler: [{ id: 'n1', baslik: 'A', tip: 'kpi', sayfaDurum: 'topluluk' }, { id: 'n2', baslik: 'B', tip: 'table' }], bulgular: [b('1', 'G4', 'uyari', 'n1'), b('2', 'A1', 'kritik', 'n2', { bilincli: { kapsam: 'nesne', not: '', kim: '', zaman: '' } })] } as unknown as Sonuc;
    const id = (f: Partial<Suzgec>) => bulguSuz(x, { ...BOS_SUZGEC, ...f }, kural).map((y) => y.id);
    expect(id({ kural: ['A1', 'G4'] })).toEqual(['1', '2']);
    expect(id({ kural: ['G4'] })).toEqual(['1']);
    expect(id({ tip: ['table'] })).toEqual(['2']);
    expect(id({ toplulukHaric: true })).toEqual(['2']);
    expect(id({ bekleyen: true })).toEqual(['2']);
  });
  it('ifade ve nesne: toplam ya da kritik sıralaması', () => {
    const x = {
      nesneler: [{ id: 'n1', baslik: 'A' }, { id: 'n2', baslik: 'B' }],
      ifadeler: [{ nesneId: 'n1', metin: 'a', yer: 'Ölçü' }, { nesneId: 'n2', metin: 'b', yer: 'Ölçü' }],
      bulgular: [b('1', 'A1', 'kritik', 'n1'), b('2', 'G4', 'uyari', 'n2', { ifade: 1 }), b('3', 'A1', 'uyari', 'n2', { ifade: 1 }), b('4', 'I1', 'uyari', 'n2', { ifade: undefined })],
    } as unknown as Sonuc;
    expect(nesneBazinda(x, x.bulgular).map((g) => g.nesne.id)).toEqual(['n1', 'n2']);
    expect(nesneBazinda(x, x.bulgular, 'toplam').map((g) => [g.nesne.id, toplam(g.sayi)])).toEqual([['n2', 3], ['n1', 1]]);
    expect(ifadeBazinda(x, x.bulgular, 'toplam').map((g) => [g.no, toplam(g.sayi)])).toEqual([[1, 2], [0, 1]]);
  });
  it('bütün app’lerde arama: kaç app, kaç nesne', () => {
    const appler = [{ id: 'a', ad: 'A' }, { id: 'c', ad: 'C' }] as AppOzet[];
    const d: AramaDizini = { appler: { a: [{ id: 'n1', baslik: 'X', tip: 'kpi', b: [['A1', 'kritik', 2, 1], ['G4', 'uyari', 1, 0]] }, { id: 'n2', baslik: 'Y', tip: 'table', sayfaDurum: 'topluluk', b: [['A1', 'kritik', 1, 0]] }], c: [{ id: 'n3', baslik: 'Z', tip: 'kpi', b: [['A1', 'kritik', 1, 0]] }], gizli: [{ id: 'n4', baslik: 'Q', tip: 'kpi', b: [['A1', 'kritik', 9, 0]] }] } };
    const f = (x: Partial<Suzgec>) => ({ ...BOS_SUZGEC, ...x });
    const l = dizinSuz(d, appler, BOS_SUZGEC, kural);
    expect(dizinKurallari(l, BOS_SUZGEC, kural).map((x) => [x.kural.id, x.app, x.nesne, toplam(x.sayi)])).toEqual([['A1', 2, 3, 4], ['G4', 1, 1, 1]]);
    expect(dizinAppleri(l).get('a')).toMatchObject({ nesne: 2, sayi: { kritik: 3, uyari: 1 } });
    expect(dizinSuz(d, appler, f({ tip: ['kpi'], onem: ['kritik'] }), kural).map((x) => x.nesne.id)).toEqual(['n1', 'n3']);
    expect(dizinSuz(d, appler, f({ toplulukHaric: true, kural: ['A1'] }), kural).map((x) => x.nesne.id)).toEqual(['n1', 'n3']);
    expect(dizinSuz(d, appler, f({ bekleyen: true }), kural).map((x) => toplam(x.sayi))).toEqual([1]);
    expect(dizinSuz(d, appler, f({ q: 'başlık' }), kural).map((x) => x.nesne.id)).toEqual(['n1']);
  });
  it('Türkçe arama, tür, kişisel sayfa', () => {
    expect(bulguSuz(s, { ...BOS_SUZGEC, q: 'iptal' }, kural).map((x) => x.id)).toEqual(['1', '3']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, tur: ['hiz'] }, kural).map((x) => x.id)).toEqual(['2', '3']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, kisiselHaric: true }, kural).map((x) => x.id)).toEqual(['1', '3']);
  });
  it('kritik olan önce; bilinçli bulgusu kalan model işi düşer', () => {
    const l = bulguSuz(s, BOS_SUZGEC, kural);
    expect(nesneBazinda(s, l).map((x) => x.nesne.id)).toEqual(['n2', 'n1']);
    expect(kuralBazinda(l, kural).map((x) => x.kural.id)).toEqual(['A1', 'G4']);
    expect(modelBazinda(s, l).map((x) => x.is.anahtar)).toEqual(['x']);
  });
  it('nesneler sayfalarına göre gruplanır', () => {
    const g = sayfaBazinda(nesneBazinda(s, bulguSuz(s, BOS_SUZGEC, kural)));
    expect(g.map((x) => [x.ad, x.nesneler.length, x.sayi.kritik])).toEqual([['Kişisel', 1, 1], ['Özet', 1, 0]]);
  });
  it('sayfada olmayan öğeler: bulgusuz da listelenir, kullanıldığı yerdeki bulgu bir kez görünür, önem süzülünce daralır', () => {
    const x = {
      nesneler: [{ id: 'n1', baslik: 'A' }, { id: 'n2', baslik: 'B' }, { id: 'olcu:1', baslik: 'Ciro', grup: 'anaOlcu', tanim: 'Sum(X)', boyutlar: [] }, { id: 'degisken:v', baslik: 'v', grup: 'degisken', tanim: '2', boyutlar: [] }],
      ifadeler: [{ yer: 'Ölçü', metin: 'Sum(X)', kutuphane: 'Ciro' }],
      bulgular: [b('1', 'A1', 'kritik', 'n1', { anahtar: 'k' }), b('2', 'A1', 'kritik', 'n2', { anahtar: 'k' })],
    } as unknown as Sonuc;
    const say = (f: typeof BOS_SUZGEC) => ogeBazinda(x, bulguSuz(x, f, kural), f, bulguSuz(x, { ...f, q: '' }, kural)).flatMap((g) => g.ogeler.map((o) => [o.nesne.id, o.bulgular.length]));
    expect(say(BOS_SUZGEC)).toEqual([['olcu:1', 1], ['degisken:v', 0]]);
    expect(say({ ...BOS_SUZGEC, onem: ['kritik'] })).toEqual([['olcu:1', 1]]);
    expect(say({ ...BOS_SUZGEC, q: 'ciro' })).toEqual([['olcu:1', 1]]);
  });
  it('app süzgeci: alan içinde VEYA, alanlar arası VE; seçenekler öbür süzgeçlere göre daralır', () => {
    const a = [
      { id: '1', ad: 'Pano', stream: 'Ops', sahip: 'Ali', degistiren: 'ayse' }, { id: '2', ad: 'Karne', stream: 'Finans', sahip: 'Ali', degistiren: 'can' }, { id: '3', ad: 'İzleme', stream: 'Risk', sahip: 'Veli' },
    ] as unknown as AppOzet[];
    const f = (x: object) => ({ ...BOS_APP_SUZGECI, ...x });
    expect(appSuz(a, f({ stream: ['Ops', 'Finans'] })).map((x) => x.id)).toEqual(['2', '1']);
    expect(appSuz(a, f({ stream: ['Ops', 'Risk'], sahip: ['Ali'] })).map((x) => x.id)).toEqual(['1']);
    expect(appSuz(a, f({ q: 'finans CAN' })).map((x) => x.id)).toEqual(['2']);
    expect(appSuz(a, f({ q: 'izleme' })).map((x) => x.id)).toEqual(['3']);
    expect(appSecenek(a, f({ stream: ['Finans'] }), 'app')).toEqual(['Karne']);
    expect(appSecenek(a, f({ stream: ['Finans'] }), 'stream')).toEqual(['Finans', 'Ops', 'Risk']);
    expect(appSecenek(a, f({ stream: ['Finans'] }), 'degistiren')).toEqual(['can']);
  });
  it('app sırası', () => {
    const a = [{ id: '1', ad: 'B', sayilar: { kritik: 1 } }, { id: '2', ad: 'A' }, { id: '3', ad: 'C', sayilar: { kritik: 5 } }] as unknown as AppOzet[];
    expect(appSuz(a, BOS_APP_SUZGECI).map((x) => x.id)).toEqual(['3', '1', '2']);
    expect(appSuz(a, { ...BOS_APP_SUZGECI, sira: 'ad' }).map((x) => x.id)).toEqual(['2', '1', '3']);
  });
  it('tek nesne adresi', () => expect(nesneAdresi('https://q/vp', 'a-1', 'x y')).toBe('https://q/vp/single/?appid=a-1&obj=x%20y&opt=currsel,ctxmenu'));
});

it('alan bulguları kural başına, en çok yer kaplayan önce; model işi kullanıldığı nesneleri sayar', () => {
  const x = {
    nesneler: [{ id: 'alan:A', baslik: 'A', grup: 'alan', alan: { tablolar: ['T'], farkli: 5, bayt: 10 } }, { id: 'alan:B', baslik: 'B', grup: 'alan', alan: { tablolar: ['T'], farkli: 5, bayt: 5_000_000 } }],
    ifadeler: [], bulgular: [b('1', 'A1', 'bilgi', 'alan:A', { ilgili: ['n1', 'n2'] }), b('2', 'A1', 'bilgi', 'alan:B')], modelIsleri: [{ anahtar: 'x', bulgular: ['1'], onem: 'bilgi' }],
  } as unknown as Sonuc;
  const [g] = alanBazinda(x, x.bulgular, kural);
  expect([g.l.map((y) => y.n.baslik), g.bayt]).toEqual([['B', 'A'], 5_000_010]);
  expect(nesneBazinda(x, x.bulgular).filter((y) => !y.nesne.grup)).toEqual([]);
  expect(ogeBazinda(x, x.bulgular, BOS_SUZGEC, x.bulgular)).toEqual([]);
  expect(modelBazinda(x, x.bulgular)[0].nesneler).toEqual(['n1', 'n2']);
  expect([baytYaz(500), baytYaz(5_000_000)]).toEqual(['500 bayt', '4,8 MB']);
});

it('kanıt: aynı test iki sürümde ölçüldüyse yan yana gelir', () => {
  const k = (kosu: string, sonuc: string) => ({ kosu, test: 'T1', ad: 'x', satirlar: [{ rol: 'hatali' as const, ifade: 'A', sonuc }, ...(kosu === 'k2' ? [{ rol: 'dogru' as const, ifade: 'B', sonuc: '9' }] : [])] });
  const d = { kosular: [{ id: 'k1', tarih: '', engine: '1' }, { id: 'k2', tarih: '', engine: '2' }], kurallar: { E13: { kanit: [k('k2', '5'), k('k1', '0')] } } };
  const [t] = kanitGrupla(d, 'E13');
  expect(t.kosular.map((x) => x.id)).toEqual(['k1', 'k2']);
  expect(t.satirlar.map((s) => [s.ifade, ...s.deger.map((y) => y?.sonuc)])).toEqual([['A', '0', '5'], ['B', undefined, '9']]);
  expect(kanitGrupla(d, 'A1')).toEqual([]);
  expect([katYaz(11.2), katYaz(4.9), katYaz(0.5), katYaz(1)]).toEqual(['11 kat hızlı', '4,9 kat hızlı', '2 kat yavaş', 'fark yok']);
});

it('boyut listesi: fonksiyon, köşeli parantez ve tırnak içindeki virgül ayırmaz', () => {
  expect(boyutListesi(" SubeAd, =Date(Tarih, 'YYYY,MM'),[Ad, Soyad],, Ay) ,B")).toEqual(['SubeAd', "=Date(Tarih, 'YYYY,MM')", '[Ad, Soyad]', 'Ay)', 'B']);
});

it('değişiklik satırları: yalnız değişenler, farkın yeri', () => {
  const l = degisimSatirlari({ onayliydi: true, eski: { nesne: 'n', metin: 'Sum(A)/$(v)', tanimlar: { v: '100', w: '1' } }, yeni: { nesne: 'n', metin: 'Sum(AB)/$(v)', tanimlar: { v: '1000', z: '2', w: '1' } } });
  expect(l).toEqual([
    { ad: 'İfade', eski: 'Sum(A)/$(v)', yeni: 'Sum(AB)/$(v)', fark: [[5, 5], [5, 6]] },
    { ad: 'v değişkeni', eski: '100', yeni: '1000', fark: [[3, 3], [3, 4]] },
    { ad: 'z değişkeni', eski: undefined, yeni: '2', fark: undefined },
  ]);
  expect(degisimSatirlari({ onayliydi: true, yeni: { nesne: 'n', metin: 'X' } })).toEqual([]);
});
