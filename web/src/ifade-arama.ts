import { ARAMA_ALANI } from '../../server/src/ifade/arama-alanlari';
import type { Deger } from './secim';
import type { AramaDegeri, AramaGorunumu } from './tipler';

export { ARAMA_ALANI, ARAMA_ALANLARI, ARAMA_BOLUMLERI } from '../../server/src/ifade/arama-alanlari';

/** Geri alınabilen kısım */
export interface IfadeSecimi {
  secim: Record<string, string[]>;
  q: string;
  /** yapı sorgusu */
  yapi: string;
}
export interface AramaDurumu {
  simdi: IfadeSecimi;
  geri: IfadeSecimi[];
  ileri: IfadeSecimi[];
  /** son adım arama kutusuna yazmaktı */
  metin?: boolean;
  /** seçilen dışlanmış değer: sunucu onunla çelişen seçimleri kaldırır */
  son?: { alan: string; deger: string };
  gorunum: AramaGorunumu;
}
export const BOS_ARAMA: AramaDurumu = { simdi: { secim: {}, q: '', yapi: '' }, geri: [], ileri: [], gorunum: 'fn' };
const EN_COK = 100;

const duz = (x: IfadeSecimi) => JSON.stringify([Object.entries(x.secim).filter(([, v]) => v.length).sort(([a], [b]) => (a < b ? -1 : 1)), x.q, x.yapi]);
function adim(d: AramaDurumu, simdi: IfadeSecimi, ek: Partial<AramaDurumu> = {}): AramaDurumu {
  if (duz(simdi) === duz(d.simdi)) return d;
  return { ...d, simdi, geri: [...d.geri, d.simdi].slice(-EN_COK), ileri: [], metin: undefined, son: undefined, ...ek };
}
export const alanYaz = (d: AramaDurumu, alan: string, v: string[], son?: AramaDurumu['son']): AramaDurumu => {
  const { [alan]: _, ...kalan } = d.simdi.secim;
  return adim(d, { ...d.simdi, secim: v.length ? { ...kalan, [alan]: v } : kalan }, { son });
};
export function degerCevir(d: AramaDurumu, alan: string, deger: string, dislanmis: boolean): AramaDurumu {
  const eski = d.simdi.secim[alan] ?? [];
  return eski.includes(deger) ? alanYaz(d, alan, eski.filter((x) => x !== deger)) : alanYaz(d, alan, [...eski, deger], dislanmis ? { alan, deger } : undefined);
}
/** Art arda yazılanlar tek adımdır */
export const metinYaz = (d: AramaDurumu, q: string): AramaDurumu => (d.metin ? { ...d, simdi: { ...d.simdi, q }, ileri: [] } : adim(d, { ...d.simdi, q }, { metin: true }));
export const yapiYaz = (d: AramaDurumu, yapi: string): AramaDurumu => adim(d, { ...d.simdi, yapi });
export const temizle = (d: AramaDurumu): AramaDurumu => adim(d, BOS_ARAMA.simdi);
/** Sunucunun kaldırdığı çelişen seçimler ayrı adım sayılmaz */
export const duzeltildi = (d: AramaDurumu, secim: IfadeSecimi['secim']): AramaDurumu => ({ ...d, simdi: { ...d.simdi, secim }, son: undefined });
export const geriAl = (d: AramaDurumu): AramaDurumu => (d.geri.length ? { ...d, simdi: d.geri[d.geri.length - 1], geri: d.geri.slice(0, -1), ileri: [d.simdi, ...d.ileri], metin: undefined, son: undefined } : d);
export const ileriAl = (d: AramaDurumu): AramaDurumu => (d.ileri.length ? { ...d, simdi: d.ileri[0], geri: [...d.geri, d.simdi], ileri: d.ileri.slice(1), metin: undefined, son: undefined } : d);

/** Sunucudan gelen değerler, Qlik'teki dört durumla. Veri gelmediyse yalnız seçililer */
export function aramaDegerleri(alan: string, secili: string[], l?: AramaDegeri[]): Deger[] {
  const gelen = new Set(l?.map((x) => x.deger));
  const kip = ARAMA_ALANI.get(alan)?.kip;
  return [...secili.filter((x) => !gelen.has(x)).map((deger) => ({ deger, sayi: undefined, ad: undefined })), ...(l ?? [])].map((x): Deger => {
    const sec = secili.includes(x.deger);
    // "geçmesin" seçilince o değerin sayısı zaten sıfırlanır
    const uymuyor = x.sayi === 0 && !(sec && kip === 'hic');
    return { deger: x.deger, ad: x.ad ?? x.deger, sayi: x.sayi, uymuyor, durum: sec ? 'secili' : uymuyor ? 'dislanmis' : secili.length && !kip ? 'alternatif' : 'mumkun' };
  });
}

/** Uzun ifadede aranan parçanın çevresi; bas ve son kesilen metne göre */
export function kesit(metin: string, bas: number, son: number, enCok = 260): { metin: string; bas: number; son: number; kesik: boolean } {
  if (metin.length <= enCok) return { metin, bas, son, kesik: false };
  const b = Math.max(0, Math.min(bas - 50, metin.length - enCok));
  const e = Math.min(metin.length, b + enCok);
  const on = b ? '… ' : '';
  return { metin: on + metin.slice(b, e) + (e < metin.length ? ' …' : ''), bas: bas - b + on.length, son: Math.min(son, e) - b + on.length, kesik: true };
}
