import type { AppOzet, Bulgu, Kural, ModelIsi, NesneOzet, Onem, Sonuc } from './tipler';

export const ONEMLER: Onem[] = ['kritik', 'uyari', 'bilgi'];
export const ONEM_AD: Record<Onem, string> = { kritik: 'Kritik', uyari: 'Uyarı', bilgi: 'Bilgi' };
export const TUR_AD: Record<Kural['tur'], string> = { hiz: 'Hız', dogruluk: 'Doğruluk', bakim: 'Bakım' };
export const kucuk = (x: string) => x.toLocaleLowerCase('tr');

export interface Suzgec {
  onem: Onem[];
  tur: Kural['tur'] | '';
  q: string;
  /** bilinçli işaretliler de görünsün */
  bilincli: boolean;
  /** yalnız yayımlanmış sayfalar */
  yayimli: boolean;
}
export const BOS_SUZGEC: Suzgec = { onem: [], tur: '', q: '', bilincli: false, yayimli: false };

export function bulguSuz(s: Sonuc, f: Suzgec, kural: Map<string, Kural>): Bulgu[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const q = kucuk(f.q.trim());
  return s.bulgular.filter((b) => {
    if (b.bilincli && !f.bilincli) return false;
    if (f.onem.length && !f.onem.includes(b.onem)) return false;
    const k = kural.get(b.kural);
    if (f.tur && k?.tur !== f.tur) return false;
    const o = n.get(b.nesneId);
    if (f.yayimli && o?.sayfaDurum === 'kisisel') return false;
    if (!q) return true;
    const i = b.ifade === undefined ? undefined : s.ifadeler[b.ifade];
    return kucuk([b.kural, k?.ad, b.parca, b.aciklama, o?.baslik, o?.sayfa, o?.id, i?.etiket, i?.metin].join(' ')).includes(q);
  });
}

export const say = (l: Bulgu[]): Record<Onem, number> => ({ kritik: l.filter((b) => b.onem === 'kritik').length, uyari: l.filter((b) => b.onem === 'uyari').length, bilgi: l.filter((b) => b.onem === 'bilgi').length });
const sira = (a: Record<Onem, number>, b: Record<Onem, number>) => b.kritik - a.kritik || b.uyari - a.uyari || b.bilgi - a.bilgi;

export interface NesneGrubu {
  nesne: NesneOzet;
  bulgular: Bulgu[];
  sayi: Record<Onem, number>;
}
/** Nesne bazında: en çok kritik bulgusu olan önce */
export function nesneBazinda(s: Sonuc, l: Bulgu[]): NesneGrubu[] {
  const m = new Map<string, Bulgu[]>();
  for (const b of l) m.set(b.nesneId, [...(m.get(b.nesneId) ?? []), b]);
  return s.nesneler
    .filter((n) => m.has(n.id))
    .map((nesne) => {
      const bulgular = m.get(nesne.id)!.sort((a, b) => ONEMLER.indexOf(a.onem) - ONEMLER.indexOf(b.onem) || a.kural.localeCompare(b.kural, 'tr', { numeric: true }));
      return { nesne, bulgular, sayi: say(bulgular) };
    })
    .sort((a, b) => sira(a.sayi, b.sayi));
}
export interface KuralGrubu {
  kural: Kural;
  bulgular: Bulgu[];
  sayi: Record<Onem, number>;
  nesne: number;
}
export function kuralBazinda(l: Bulgu[], kural: Map<string, Kural>): KuralGrubu[] {
  const m = new Map<string, Bulgu[]>();
  for (const b of l) m.set(b.kural, [...(m.get(b.kural) ?? []), b]);
  return [...m].map(([k, bulgular]) => ({ kural: kural.get(k)!, bulgular, sayi: say(bulgular), nesne: new Set(bulgular.map((b) => b.nesneId)).size })).sort((a, b) => sira(a.sayi, b.sayi));
}
export interface IsGrubu {
  is: ModelIsi;
  bulgular: Bulgu[];
  nesneler: string[];
}
/** Modele taşınacaklar: süzgeçten geçen bulguları olan işler, en çok nesneyi sadeleştiren önce */
export function modelBazinda(s: Sonuc, l: Bulgu[]): IsGrubu[] {
  const m = new Map(l.map((b) => [b.id, b]));
  return s.modelIsleri
    .map((is) => {
      const bulgular = is.bulgular.flatMap((x) => m.get(x) ?? []);
      return { is, bulgular, nesneler: [...new Set(bulgular.map((b) => b.nesneId))] };
    })
    .filter((x) => x.bulgular.length)
    .sort((a, b) => b.nesneler.length - a.nesneler.length || ONEMLER.indexOf(a.is.onem) - ONEMLER.indexOf(b.is.onem));
}

export type AppSira = 'kritik' | 'ad' | 'yukleme';
export function appSuz(l: AppOzet[], q: string, stream: string, sirala: AppSira): AppOzet[] {
  const k = kucuk(q.trim());
  return l
    .filter((a) => (!stream || a.stream === stream) && (!k || kucuk(`${a.ad} ${a.sahip ?? ''} ${a.id}`).includes(k)))
    .sort((a, b) =>
      sirala === 'ad' ? a.ad.localeCompare(b.ad, 'tr')
      : sirala === 'yukleme' ? (b.sonYukleme ?? '').localeCompare(a.sonYukleme ?? '')
      : (b.sayilar?.kritik ?? -1) - (a.sayilar?.kritik ?? -1) || (b.sayilar?.uyari ?? -1) - (a.sayilar?.uyari ?? -1) || a.ad.localeCompare(b.ad, 'tr'),
    );
}

export const zaman = (x?: string) => (x ? new Date(x).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
export const sayiYaz = (n?: number) => (n === undefined ? '' : n.toLocaleString('tr-TR'));
