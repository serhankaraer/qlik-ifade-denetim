import { describe, expect, it } from 'vitest';
import { appSuz, BOS_SUZGEC, bulguSuz, kuralBazinda, modelBazinda, nesneBazinda } from '../src/suz';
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
    expect(bulguSuz(s, { ...BOS_SUZGEC, tur: 'hiz' }, kural).map((x) => x.id)).toEqual(['2']);
    expect(bulguSuz(s, { ...BOS_SUZGEC, yayimli: true }, kural).map((x) => x.id)).toEqual(['1']);
  });
  it('kritik olan önce; bilinçli bulgusu kalan model işi düşer', () => {
    const l = bulguSuz(s, BOS_SUZGEC, kural);
    expect(nesneBazinda(s, l).map((x) => x.nesne.id)).toEqual(['n2', 'n1']);
    expect(kuralBazinda(l, kural).map((x) => x.kural.id)).toEqual(['A1', 'G4']);
    expect(modelBazinda(s, l).map((x) => x.is.anahtar)).toEqual(['x']);
  });
  it('app sırası', () => {
    const a = [{ id: '1', ad: 'B', sayilar: { kritik: 1 } }, { id: '2', ad: 'A' }, { id: '3', ad: 'C', sayilar: { kritik: 5 } }] as unknown as AppOzet[];
    expect(appSuz(a, '', '', 'kritik').map((x) => x.id)).toEqual(['3', '1', '2']);
    expect(appSuz(a, '', '', 'ad').map((x) => x.id)).toEqual(['2', '1', '3']);
  });
});
