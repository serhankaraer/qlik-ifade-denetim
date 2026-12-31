import { describe, expect, it } from 'vitest';
import { alanBazinda, appSecenek, appSuz, baytYaz, BOS_APP_SUZGECI, BOS_SUZGEC, bulguSuz, kuralBazinda, modelBazinda, nesneAdresi, nesneBazinda, ogeBazinda, sayfaBazinda } from '../src/suz';
import type { AppOzet, Bulgu, Kural, Sonuc } from '../src/tipler';

const b = (id: string, kural: string, onem: Bulgu['onem'], nesneId: string, ek: Partial<Bulgu> = {}): Bulgu => ({ id, kural, onem, nesneId, ifade: 0, parca: 'Sum(X)', aciklama: '', anahtar: id, ...ek });
const kural = new Map<string, Kural>([['A1', { id: 'A1', ad: 'Toplam içinde If', tur: 'hiz' } as Kural], ['G4', { id: 'G4', ad: 'Aynı başlık', tur: 'dogruluk' } as Kural]]);
const s = {
  nesneler: [{ id: 'n1', baslik: 'İptal', sayfa: 'Özet' }, { id: 'n2', baslik: 'Taslak', sayfa: 'Kişisel', sayfaDurum: 'kisisel' }],
  ifadeler: [{ metin: 'Sum(X)' }],
  bulgular: [b('1', 'G4', 'uyari', 'n1'), b('2', 'A1', 'kritik', 'n2'), b('3', 'A1', 'kritik', 'n1', { bilincli: { kapsam: 'nesne', not: '', kim: '', zaman: '' } })],
  modelIsleri: [{ anahtar: 'x', bulgular: ['2', '3'], onem: 'kritik' }, { anahtar: 'y', bulgular: ['3'], onem: 'kritik' }],
} as unknown as Sonuc;

describe('süzgeç ve gruplama', () => {
  it('bilinçliler varsayılanda gizli', () => {
    expect(bulguSuz(s, BOS_SUZGEC, kural).map((x) => x.id)).toEqual(['1', '2']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, bilincli: true }, kural)).toHaveLength(3);
  });
  it('Türkçe arama, tür, kişisel sayfa', () => {
    expect(bulguSuz(s, { ...BOS_SUZGEC, q: 'iptal' }, kural).map((x) => x.id)).toEqual(['1']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, tur: ['hiz'] }, kural).map((x) => x.id)).toEqual(['2']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, yayimli: true }, kural).map((x) => x.id)).toEqual(['1']);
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
