import { describe, expect, it } from 'vitest';
import { alanBazinda, appSuz, baytYaz, BOS_APP_SUZGECI, BOS_SUZGEC, boyutListesi, bulguSuz, degisimSatirlari, ifadeBazinda, isaretBazinda, kanitGrupla, kuralBazinda, kuralSuz, SINIFSIZ, modelBazinda, nesneAdresi, nesneBazinda, ogeBazinda, oncelikBazinda, say, secimYazisi, SINIF_ALANLARI, SINIF_BILGI, sinifDegerleri, sayfaBazinda, katYaz, toplam, type Suzgec } from '../src/suz';
import { dizinAppleri, dizinKurallari, dizinSay, dizinSirala, dizinSuz, listeSuz, listeSuzgeci } from '../src/indeks';
import { BOS_SECIM, degerler, degerSec, secimSayilari, sinifSec, type Kapsam, type Secim } from '../src/secim';
import { dose } from '../src/components/Mozaik';
import { gecmisBasla, gecmisYaz, geriAl, ileriAl } from '../src/gecmis';
import { boyutla, sigdir } from '../src/components/SuzgecPenceresi';
import type { AppOzet, AramaDizini, Bulgu, Kural, Sonuc } from '../src/tipler';

const b = (id: string, kural: string, onem: Bulgu['onem'], nesneId: string, ek: Partial<Bulgu> = {}): Bulgu => ({ id, kural, onem, nesneId, ifade: 0, parca: 'Sum(X)', aciklama: '', anahtar: id, ...ek });
const kural = new Map<string, Kural>([['A1', { id: 'A1', ad: 'Toplam içinde If', tur: 'hiz' } as Kural], ['G4', { id: 'G4', ad: 'Aynı başlık', tur: 'dogruluk' } as Kural]]);
const s = {
  nesneler: [{ id: 'n1', baslik: 'İptal', sayfa: 'Özet' }, { id: 'n2', baslik: 'Taslak', sayfa: 'Kişisel' }],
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
  it('hata türü, nesne tipi ve onay bekleyen süzgeçleri', () => {
    const x = { ...s, nesneler: [{ id: 'n1', baslik: 'A', tip: 'kpi' }, { id: 'n2', baslik: 'B', tip: 'table' }], bulgular: [b('1', 'G4', 'uyari', 'n1'), b('2', 'A1', 'kritik', 'n2', { bilincli: { kapsam: 'nesne', not: '', kim: '', zaman: '' } })] } as unknown as Sonuc;
    const id = (f: Partial<Suzgec>) => bulguSuz(x, { ...BOS_SUZGEC, ...f }, kural).map((y) => y.id);
    expect(id({ kural: ['A1', 'G4'] })).toEqual(['1', '2']);
    expect(id({ kural: ['G4'] })).toEqual(['1']);
    expect(id({ tip: ['table'] })).toEqual(['2']);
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
  it('öncelik: birlikte düzelenler tek satır, çok nesneyi düzelten önce; onaylı bilinçli ve önceliği olmayan girmez', () => {
    const o = { onayli: { kapsam: 'nesne', not: '', kim: '', zaman: '', durum: 'onayli' } } as const;
    const l = [
      b('1', 'A1', 'kritik', 'n1', { oncelik: 1 }), b('2', 'G4', 'uyari', 'n1', { oncelik: 1, duzeltme: 'd|v' }), b('3', 'G4', 'uyari', 'n2', { oncelik: 1, duzeltme: 'd|v' }),
      b('4', 'A1', 'kritik', 'n3', { oncelik: 1, bilincli: o.onayli }), b('5', 'X2', 'dinamik', 'n1'), b('6', 'J1', 'uyari', 'alan:A', { oncelik: 3, ilgili: ['n1', 'n2', 'n3'] }),
    ];
    expect(oncelikBazinda(l).map((g) => [g.oncelik, g.bulgu, g.l.map((d) => [d.anahtar, d.nesne])])).toEqual([[1, 3, [['d|v', 2], ['1', 1]]], [3, 1, [['6', 3]]]]);
    expect(bulguSuz({ ...s, bulgular: l }, { ...BOS_SUZGEC, oncelik: [3] }, kural).map((x) => x.id)).toEqual(['6']);
  });
  it('seçimler çubuğu: tek değerin adı, çoğunda sayısı', () => {
    expect([[], ['a'], ['a', 'b'], ['a', 'b', 'c']].map((x) => secimYazisi(x, 101))).toEqual(['seçim yok', 'a', '2 / 101', '3 / 101']);
  });
  it('bütün app’lerde arama: kaç app, kaç nesne', () => {
    const appler = [{ id: 'a', ad: 'A' }, { id: 'c', ad: 'C' }] as AppOzet[];
    const d: AramaDizini = { appler: { a: [{ id: 'n1', baslik: 'X', tip: 'kpi', b: [['A1', 'kritik', 2, 1, 1], ['G4', 'uyari', 1, 0, 2]] }, { id: 'n2', baslik: 'Y', tip: 'table', b: [['A1', 'kritik', 1, 0, 1]] }], c: [{ id: 'n3', baslik: 'Z', tip: 'kpi', b: [['A1', 'kritik', 1, 0, 1]] }], gizli: [{ id: 'n4', baslik: 'Q', tip: 'kpi', b: [['A1', 'kritik', 9, 0, 1]] }] } };
    const f = (x: Partial<Suzgec>) => ({ ...BOS_SUZGEC, ...x });
    const l = dizinSuz(d, appler, BOS_SUZGEC, kural);
    expect(dizinKurallari(l, BOS_SUZGEC, kural).map((x) => [x.kural.id, x.app, x.nesne, toplam(x.sayi)])).toEqual([['A1', 2, 3, 4], ['G4', 1, 1, 1]]);
    expect(dizinAppleri(l).get('a')).toMatchObject({ nesne: 2, sayi: { kritik: 3, uyari: 1 } });
    expect(dizinSuz(d, appler, f({ tip: ['kpi'], onem: ['kritik'] }), kural).map((x) => x.nesne.id)).toEqual(['n1', 'n3']);
    expect(dizinSuz(d, appler, f({ tip: ['kpi'], kural: ['A1'] }), kural).map((x) => x.nesne.id)).toEqual(['n1', 'n3']);
    expect(dizinSuz(d, appler, f({ bekleyen: true }), kural).map((x) => toplam(x.sayi))).toEqual([1]);
    expect(dizinAppleri(l).get('a')!.hemen).toBe(3);
    expect(dizinKurallari(l, BOS_SUZGEC, kural).map((x) => x.hemen)).toEqual([4, 0]);
    expect(dizinSuz(d, appler, f({ oncelik: [2] }), kural).map((x) => [x.nesne.id, toplam(x.sayi), x.hemen])).toEqual([['n1', 1, 0]]);
    expect([...dizinSay(d, appler, BOS_APP_SUZGECI, f({ onem: ['uyari'] }), kural)].sort().filter(([x]) => x.startsWith('onem') || x.startsWith('oncelik'))).toEqual([['oncelik:2', 1], ['onem:kritik', 4], ['onem:uyari', 1]]);
    expect(dizinSay(d, appler, BOS_APP_SUZGECI, f({ onem: ['uyari'], oncelik: [1] }), kural).get('onem:kritik')).toBe(4);
    expect(dizinSay(d, appler, BOS_APP_SUZGECI, f({ onem: ['uyari'], oncelik: [1] }), kural).has('onem:uyari')).toBe(false);
    expect(dizinSuz(d, appler, f({ q: 'başlık' }), kural).map((x) => x.nesne.id)).toEqual(['n1']);
  });
  it('her sınıflandırma değerinin açıklaması var', () => {
    for (const x of SINIF_ALANLARI) expect(Object.keys(SINIF_BILGI[x].degerler)).toEqual(sinifDegerleri(x));
  });
  it('mozaik: kutu en kısa sütuna gelir, araya boşluk girmez', () => {
    expect(dose([100, 40, 60, 50], 2, 10)).toEqual({ yer: [{ sutun: 0, ust: 0 }, { sutun: 1, ust: 0 }, { sutun: 1, ust: 50 }, { sutun: 0, ust: 110 }], boy: 160 });
    expect(dose([], 3, 10)).toEqual({ yer: [], boy: 0 });
  });
  it('seçim geçmişi: geri, ileri, yeni seçim ileriyi siler, art arda yazılan arama tek adım, sıralama adım değil', () => {
    const s0: Secim = BOS_SECIM;
    const f = (x: Partial<Suzgec>): Secim => ({ ...s0, f: { ...BOS_SUZGEC, ...x } });
    let g = gecmisBasla(s0);
    for (const x of [f({ onem: ['kritik'] }), f({ onem: ['kritik'], q: 'a' }), f({ onem: ['kritik'], q: 'ab' }), s0]) g = gecmisYaz(g, x);
    expect(g.geri).toHaveLength(3);
    expect(geriAl(g).simdi.f).toMatchObject({ onem: ['kritik'], q: 'ab' });
    const iki = geriAl(geriAl(g));
    expect(iki.simdi.f).toMatchObject({ onem: ['kritik'], q: '' });
    expect(ileriAl(ileriAl(iki)).simdi).toEqual(s0);
    expect(gecmisYaz(iki, iki.simdi)).toBe(iki);
    expect(gecmisYaz(iki, { ...iki.simdi, suz: { ...iki.simdi.suz, sira: 'ad' } })).toBe(iki);
    expect(gecmisYaz(iki, f({ onem: ['uyari'] })).ileri).toEqual([]);
    expect(gecmisYaz(gecmisYaz(gecmisBasla(s0), f({ q: 'a' })), s0).geri).toEqual([]);
  });
  it('süzgeç penceresi: karşı kenar sabit, en küçük boyut, ekrandan taşmaz', () => {
    const y = { x: 100, y: 100, w: 600, h: 400 };
    expect(boyutla(y, 'nw', 50, -30)).toEqual({ x: 150, y: 70, w: 550, h: 430 });
    expect(boyutla(y, 'w', 900, 0)).toMatchObject({ x: 440, w: 260 });
    expect(boyutla(y, 'se', -900, 20)).toEqual({ x: 100, y: 100, w: 260, h: 420 });
    expect(sigdir({ x: 1200, y: -50, w: 600, h: 400 }, 1000, 700)).toEqual({ x: 396, y: 4, w: 600, h: 400 });
    expect(sigdir(y, 390, 300)).toEqual({ x: 4, y: 4, w: 382, h: 292 });
  });
  describe('çağrışımlı seçim', () => {
    const appler = [{ id: 'a', ad: 'A', stream: 'X' }, { id: 'c', ad: 'C', stream: 'Y' }, { id: 'd', ad: 'D', stream: 'Z' }] as AppOzet[];
    const dizin: AramaDizini = { appler: { a: [{ id: 'n1', baslik: 'X', tip: 'kpi', b: [['A1', 'kritik', 2, 1, 1, 'yuksek', 'kolay'], ['G4', 'uyari', 1, 0, 2, 'orta', 'orta']] }], c: [{ id: 'n3', baslik: 'Z', tip: 'table', b: [['A1', 'kritik', 1, 0, 1, 'yuksek', 'kolay']] }] } };
    const k: Kapsam = { appler, dizin };
    const sec = (f: Partial<Suzgec>, suz: Partial<Secim['suz']> = {}): Secim => ({ f: { ...BOS_SUZGEC, ...f }, suz: { ...BOS_APP_SUZGECI, ...suz } });
    const durum = (id: Parameters<typeof degerler>[0], x: Secim) => degerler(id, x, secimSayilari(k, BOS_SECIM, kural), secimSayilari(k, x, kural), (_, v) => v).map((d) => [d.deger, d.durum, d.sayi]);
    it('seçili, mümkün, alternatif, dışlanmış; sayılar öbür süzgeçlere göre', () => {
      expect(durum('stream', BOS_SECIM)).toEqual([['X', 'mumkun', 1], ['Y', 'mumkun', 1], ['Z', 'mumkun', 1]]);
      const x = sec({ kural: ['G4'] }, { stream: ['X'] });
      expect(durum('kural', x)).toEqual([['G4', 'secili', 1], ['A1', 'alternatif', 2]]);
      expect(durum('stream', x)).toEqual([['X', 'secili', 1], ['Y', 'dislanmis', 0], ['Z', 'dislanmis', 0]]);
      expect(durum('tip', x)).toEqual([['kpi', 'mumkun', 1], ['table', 'dislanmis', 0]]);
      expect(durum('onem', x).slice(0, 2)).toEqual([['kritik', 'dislanmis', 0], ['uyari', 'mumkun', 1]]);
    });
    it('dışlanmış değer seçilince yalnız çelişen süzgeç kalkar', () => {
      const y = degerSec(k, sec({ kural: ['G4'], onem: ['uyari'], fayda: ['yuksek', 'orta'] }, { stream: ['X'], sira: 'ad' }), 'tip', 'table', kural);
      expect([y.f.tip, y.f.kural, y.f.onem, y.f.fayda, y.suz.stream, y.suz.sira]).toEqual([['table'], [], [], ['yuksek', 'orta'], [], 'ad']);
    });
    it('alternatif değer eklenir, seçili değer kalkar, verisi olmayan değer öbürlerine dokunmaz', () => {
      expect(degerSec(k, sec({ kural: ['G4'], tip: ['kpi'] }), 'kural', 'A1', kural).f).toMatchObject({ kural: ['G4', 'A1'], tip: ['kpi'] });
      expect(degerSec(k, sec({ oncelik: [1] }), 'oncelik', '1', kural).f.oncelik).toEqual([]);
      expect(degerSec(k, sec({ kural: ['G4'] }), 'onem', 'dinamik', kural).f).toMatchObject({ kural: ['G4'], onem: ['dinamik'] });
    });
    it('açık app: bulgu alanları app’in bulgularından, app alanları yalnız sol listeden', () => {
      const a: Kapsam = { appler, sonuc: { ...s, nesneler: [{ id: 'n1', tip: 'kpi' }, { id: 'n2', tip: 'table' }] } as unknown as Sonuc };
      const m = secimSayilari(a, sec({ kural: ['G4'] }, { stream: ['X'] }), kural);
      expect([m.get('kural:A1'), m.get('tip:kpi'), m.has('tip:table'), m.get('stream:Y'), m.has('app:C')]).toEqual([1, 1, false, 1, false]);
      expect(degerSec(a, sec({ kural: ['G4'] }, { stream: ['X'] }), 'tip', 'table', kural)).toMatchObject({ f: { kural: [], tip: ['table'] }, suz: { stream: ['X'] } });
    });
    it('açık app: sol liste ve app alanları bulgu süzgecine uyar, app içi aramaya uymaz', () => {
      const ozet = appler.map((a) => ({ ...a, sayilar: { kritik: 9, uyari: 9, bilgi: 0, cozulemedi: 0, dinamik: 0, bekleyen: 9, bilincli: 0 } }));
      const l = (f: Partial<Suzgec>, acik: boolean) => listeSuz(dizin, ozet, BOS_APP_SUZGECI, listeSuzgeci({ ...BOS_SUZGEC, ...f }, acik), kural).appler.map((a) => [a.id, a.sayilar!.kritik, a.sayilar!.uyari, a.sayilar!.bekleyen]);
      expect(l({ kural: ['G4'] }, true)).toEqual([['a', 0, 1, 0]]);
      expect(l({ q: 'yok böyle bir şey' }, false)).toEqual([]);
      expect(l({ q: 'yok böyle bir şey', onayliHaric: true }, true)).toHaveLength(3);
      const a: Kapsam = { appler, dizin, sonuc: { ...s, nesneler: [{ id: 'n1', tip: 'kpi' }, { id: 'n2', tip: 'table' }] } as unknown as Sonuc };
      const x = sec({ kural: ['G4'], q: 'yok' });
      const m = secimSayilari(a, x, kural);
      expect([m.has('app:A'), m.has('app:C')]).toEqual([true, false]);
      expect(degerSec(a, x, 'app', 'C', kural)).toMatchObject({ f: { kural: [] }, suz: { app: ['C'] } });
    });
    it('süzgeçlerin her birleşiminde sayılar tek tek süzmekle aynı', () => {
      for (const kr of [[], ['A1'], ['G4']]) for (const tip of [[], ['kpi'], ['table']]) for (const stream of [[], ['X'], ['Y']]) for (const q of ['', 'z']) for (const bekleyen of [false, true]) {
        const x = sec({ kural: kr, tip, q, bekleyen }, { stream });
        const m = secimSayilari(k, x, kural);
        for (const v of ['A1', 'G4']) {
          const l = dizinSuz(dizin, appSuz(appler, x.suz), { ...x.f, kural: [v] }, kural);
          expect(m.get(`kural:${v}`) ?? 0).toBe(l.reduce((t, r) => t + r.b.reduce((u, y) => u + (bekleyen ? y[3] : y[2]), 0), 0));
        }
        for (const v of ['X', 'Y']) expect(m.get(`stream:${v}`) ?? 0).toBe(new Set(dizinSuz(dizin, appSuz(appler, { ...x.suz, stream: [v] }), x.f, kural).map((r) => r.app.id)).size);
      }
      expect(dizinSirala(dizinSuz(dizin, appler, BOS_SUZGEC, kural)).map((r) => r.nesne.id)).toEqual(['n1', 'n3']);
    });
  });
  it('Türkçe arama, tür, kişisel sayfa', () => {
    expect(bulguSuz(s, { ...BOS_SUZGEC, q: 'iptal' }, kural).map((x) => x.id)).toEqual(['1', '3']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, tur: ['hiz'] }, kural).map((x) => x.id)).toEqual(['2', '3']);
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

it('kural rehberi süzgeçleri: ayardaki değer geçerlidir, sayılar öbür başlıklara göredir', () => {
  const k = (id: string, tur: Kural['tur'], onem: Kural['onem'], fayda: Kural['fayda'], kolaylik: Kural['kolaylik']) => ({ id, tur, onem, fayda, kolaylik }) as Kural;
  const l = [k('A', 'hiz', 'kritik', 'yuksek', 'kolay'), k('B', 'hiz', 'uyari', 'orta', 'zor'), k('C', 'dogruluk', 'uyari', 'yuksek', 'zor')];
  const ayar = { onem: { B: 'bilgi' as const }, fayda: {}, kolaylik: { C: 'kolay' as const } };
  const r = kuralSuz(l, { ...SINIFSIZ, tur: ['hiz'] }, ayar);
  expect([r.uyan.map((x) => x.id), r.sayi.get('tur:dogruluk'), r.sayi.get('onem:bilgi'), r.sayi.get('onem:uyari')]).toEqual([['A', 'B'], 1, 1, undefined]);
  expect(kuralSuz(l, { ...SINIFSIZ, oncelik: [1] }, ayar).uyan.map((x) => x.id)).toEqual(['A', 'C']);
  const d = (deger: string, durum: 'mumkun' | 'dislanmis') => [{ deger, ad: '', durum, uymuyor: false }];
  expect(sinifSec({ ...SINIFSIZ, tur: ['hiz'] }, 'oncelik', '3', d('3', 'mumkun'))).toEqual({ ...SINIFSIZ, tur: ['hiz'], oncelik: [3] });
  expect(sinifSec({ ...SINIFSIZ, tur: ['hiz'] }, 'onem', 'uyari', d('uyari', 'dislanmis'))).toEqual({ ...SINIFSIZ, onem: ['uyari'] });
});
