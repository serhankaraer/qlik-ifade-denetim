import type { Fayda, Kolaylik, Onem, Oncelik } from '../tipler';

/**
 * Öncelik = fayda × kolaylık. Önem (Kritik, Uyarı, Bilgi) sorunun zararını söyler, öncelik neyin önce düzeltileceğini.
 * fayda  yuksek: rakam yanlış çıkabiliyor ya da testte çok büyük hız farkı ölçüldü · orta: fark daha küçük · dusuk: bakım ya da ölçülmemiş küçük kazanç
 * kolay: yalnız ifade ya da nesne ayarı değişir · orta: ifade değişir, rakamı ya da amacı kontrol etmek gerekir · zor: script ya da model değişir
 */
const FAYDA: Record<Fayda, string> = {
  yuksek: `A1 A3 A6 A9 A12 A13 B2 C2 C3 C4 C5 C7 C8 C9 D1 D6 D8 D9 D10 D12 D13 D14 E1 E2 E5 E6 E10 E11 E13 E14 E16 F2 F3 G1 G4 H1 H3 H5 H6 H8 H9 H10 H11
    I4 I5 I7 J6 J9 K1 K2 K3 K4 K5 K6 K7 K8 K9 K11 K12 K13 K14 K15 K16`,
  orta: 'A4 A5 A7 A8 A11 A14 A15 B1 B3 B4 B5 B6 C1 C6 C10 C11 C12 C13 D2 D3 D4 D5 D7 D15 E4 E15 F1 H2 H7 I1 I3 I6 I8 J1 J3 J8 K10',
  dusuk: 'A2 A10 D11 D16 E3 E7 E8 E9 E12 G2 G3 H4 I2 J2 J4 J5 J10',
};
const KOLAYLIK: Record<Kolaylik, string> = {
  kolay: 'A1 A3 A6 A8 A10 A11 A12 A13 A15 B5 B6 C3 C4 C8 D16 E2 E3 E5 E6 E10 E12 F2 G1 H7 H9 H10 I1 I2 I3 I4 I5 I6 I7 I8 K1 K2 K3 K4 K5 K6 K7 K8 K9 K11 K12 K13 K15',
  orta: 'A9 A14 C5 C6 C9 C10 C11 C12 C13 D5 D6 D9 D10 D12 D14 D15 E4 E13 E14 E15 E16 F1 F3 G2 G3 G4 H1 H2 H3 H4 H5 H6 H8 H11 K10 K14 K16',
  zor: 'A2 A4 A5 A7 B1 B2 B3 B4 C1 C2 C7 D1 D2 D3 D4 D7 D8 D11 D13 E1 E7 E8 E9 E11 J1 J2 J3 J4 J5 J6 J8 J9 J10',
};
const ters = <T extends string>(x: Record<T, string>) => new Map((Object.entries(x) as [T, string][]).flatMap(([k, l]) => l.split(/\s+/).map((id) => [id, k] as const)));
export const KURAL_FAYDA = ters(FAYDA);
export const KURAL_KOLAYLIK = ters(KOLAYLIK);

const FAYDALAR: Fayda[] = ['yuksek', 'orta', 'dusuk'];
const ONEMLER: Onem[] = ['kritik', 'uyari', 'bilgi'];
/** Önemi duruma göre değişen bulguda fayda da aynı basamak kadar değişir; Kritik bulgunun faydası hep yüksektir */
export function bulguFaydasi(kural: Fayda, varsayilan: Onem, onem: Onem): Fayda {
  if (onem === 'kritik') return 'yuksek';
  const i = FAYDALAR.indexOf(kural) + ONEMLER.indexOf(onem) - ONEMLER.indexOf(varsayilan);
  return FAYDALAR[Math.min(2, Math.max(0, i))];
}
/** hazir: yalnız ifadeyi değiştiren hazır öneri var · yok: öneri yazılamadı */
export const bulguKolayligi = (kural: Kolaylik, hazir: boolean, yok: boolean): Kolaylik => (kural === 'kolay' && yok && !hazir ? 'orta' : kural === 'zor' && hazir ? 'orta' : kural);

const TABLO: Record<Fayda, Record<Kolaylik, Oncelik>> = { yuksek: { kolay: 1, orta: 1, zor: 2 }, orta: { kolay: 1, orta: 2, zor: 3 }, dusuk: { kolay: 2, orta: 3, zor: 3 } };
export const oncelikBul = (f: Fayda, k: Kolaylik): Oncelik => TABLO[f][k];
