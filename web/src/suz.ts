import type { AppOzet, Bulgu, Kural, ModelIsi, NesneOzet, OgeGrubu, Onem, Sonuc } from './tipler';

export const ONEMLER: Onem[] = ['kritik', 'uyari', 'bilgi'];
export const ONEM_AD: Record<Onem, string> = { kritik: 'Kritik', uyari: 'Uyarı', bilgi: 'Bilgi' };
export const TUR_AD: Record<Kural['tur'], string> = { hiz: 'Hız', dogruluk: 'Doğruluk', bakim: 'Bakım' };
export const kucuk = (x: string) => x.toLocaleLowerCase('tr');

export interface Suzgec {
  onem: Onem[];
  tur: Kural['tur'][];
  q: string;
  /** bilinçli işaretliler de görünsün */
  bilincli: boolean;
  /** yalnız yayımlanmış sayfalar */
  yayimli: boolean;
}
export const BOS_SUZGEC: Suzgec = { onem: [], tur: [], q: '', bilincli: false, yayimli: false };

export function bulguSuz(s: Sonuc, f: Suzgec, kural: Map<string, Kural>): Bulgu[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const q = kucuk(f.q.trim());
  return s.bulgular.filter((b) => {
    if (b.bilincli && !f.bilincli) return false;
    if (f.onem.length && !f.onem.includes(b.onem)) return false;
    const k = kural.get(b.kural);
    if (f.tur.length && !(k && f.tur.includes(k.tur))) return false;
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
export interface SayfaGrubu {
  id: string;
  ad: string;
  durum?: NesneOzet['sayfaDurum'];
  nesneler: NesneGrubu[];
  sayi: Record<Onem, number>;
}
/** Nesneler sayfalarına göre: en çok kritik bulgusu olan sayfa önce, sayfa içinde de nesne sırası korunur */
export function sayfaBazinda(l: NesneGrubu[]): SayfaGrubu[] {
  const m = new Map<string, SayfaGrubu>();
  for (const g of l) {
    const id = g.nesne.sayfaId ?? `ad:${g.nesne.sayfa ?? ''}`;
    const s = m.get(id) ?? { id, ad: g.nesne.sayfa || 'Adsız sayfa', durum: g.nesne.sayfaDurum, nesneler: [], sayi: { kritik: 0, uyari: 0, bilgi: 0 } };
    s.nesneler.push(g);
    for (const o of ONEMLER) s.sayi[o] += g.sayi[o];
    m.set(id, s);
  }
  return [...m.values()].sort((a, b) => sira(a.sayi, b.sayi));
}
export const OGE_AD: Record<OgeGrubu, string> = { anaOlcu: 'Ana ölçüler', anaBoyut: 'Ana boyutlar', anaNesne: 'Ana görselleştirmeler', degisken: 'Değişkenler', yerImi: 'Yer imleri', alan: 'Veri modeli' };
export interface OgeListesi {
  grup: OgeGrubu;
  ogeler: NesneGrubu[];
}
/**
 * Sayfada durmayan öğeler; bulgusu olmayanlar da listelenir. Kullanılan ana ölçü, ana boyut ve değişkenin satırında, kullanıldığı
 * nesnelerde o öğeden gelen bulgular da görünür (aynı bulgu bir kez). Önem ya da tür süzülüyorsa yalnız uyan bulgusu olanlar kalır.
 */
export function ogeBazinda(s: Sonuc, l: Bulgu[], f: Suzgec, qsuz: Bulgu[]): OgeListesi[] {
  const m = new Map<string, Map<string, Bulgu>>();
  const ekle = (id: string, b: Bulgu) => m.set(id, (m.get(id) ?? new Map()).set(`${b.kural}|${b.anahtar}`, b));
  const ad = new Map(s.nesneler.filter((n) => n.grup === 'anaOlcu' || n.grup === 'anaBoyut').map((n) => [`${n.grup}|${n.baslik}`, n.id]));
  // arama öğenin kendisinde yapılır; bulgular aramasız süzgeçten gelir
  for (const b of qsuz) {
    const i = b.ifade === undefined ? undefined : s.ifadeler[b.ifade];
    const k = i?.kutuphane && ad.get(`${i.yer === 'Boyut' ? 'anaBoyut' : 'anaOlcu'}|${i.kutuphane}`);
    if (k) ekle(k, b);
    if (b.degisken) ekle(`degisken:${b.degisken}`, b);
    ekle(b.nesneId, b);
  }
  const uyan = new Set(l.map((b) => b.nesneId));
  const q = kucuk(f.q.trim());
  const out: OgeListesi[] = [];
  for (const grup of (Object.keys(OGE_AD) as OgeGrubu[]).filter((g) => g !== 'alan')) {
    const ogeler = s.nesneler
      .filter((n) => n.grup === grup && !(f.yayimli && n.sayfaDurum === 'kisisel'))
      .filter((n) => !q || uyan.has(n.id) || kucuk([n.baslik, n.tanim, n.aciklama, ...n.boyutlar, ...(n.secimler ?? []).map((x) => x.alan)].join(' ')).includes(q))
      .map((nesne) => {
        const bulgular = [...(m.get(nesne.id)?.values() ?? [])].sort((a, b) => ONEMLER.indexOf(a.onem) - ONEMLER.indexOf(b.onem));
        return { nesne, bulgular, sayi: say(bulgular) };
      })
      .filter((g) => g.bulgular.length || (!f.onem.length && !f.tur.length))
      .sort((a, b) => sira(a.sayi, b.sayi) || a.nesne.baslik.localeCompare(b.nesne.baslik, 'tr'));
    if (ogeler.length) out.push({ grup, ogeler });
  }
  return out;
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
/** Veri modeli alanının bulgusu (J kuralları) */
export const alanMi = (b: Bulgu) => b.nesneId.startsWith('alan:');
export interface AlanGrubu {
  kural: Kural;
  l: { b: Bulgu; n: NesneOzet }[];
  bayt: number;
}
/** Alanlar: kural başına, bellekte en çok yer kaplayan önce */
export function alanBazinda(s: Sonuc, l: Bulgu[], kural: Map<string, Kural>): AlanGrubu[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const m = new Map<string, AlanGrubu>();
  for (const b of l.filter(alanMi)) {
    const g = m.get(b.kural) ?? { kural: kural.get(b.kural)!, l: [], bayt: 0 };
    const x = n.get(b.nesneId)!;
    g.l.push({ b, n: x });
    g.bayt += x.alan?.bayt ?? 0;
    m.set(b.kural, g);
  }
  for (const g of m.values()) g.l.sort((a, b) => (b.n.alan?.bayt ?? 0) - (a.n.alan?.bayt ?? 0) || (b.n.alan?.farkli ?? 0) - (a.n.alan?.farkli ?? 0));
  return [...m.values()].sort((a, b) => a.kural.id.localeCompare(b.kural.id, 'tr', { numeric: true }));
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
      return { is, bulgular, nesneler: [...new Set(bulgular.flatMap((b) => (alanMi(b) ? (b.ilgili ?? []) : [b.nesneId])))] };
    })
    .filter((x) => x.bulgular.length)
    .sort((a, b) => b.nesneler.length - a.nesneler.length || ONEMLER.indexOf(a.is.onem) - ONEMLER.indexOf(b.is.onem));
}

export type AppSira = 'kritik' | 'ad' | 'yukleme';
/** Birden çok seçimli alanlar: aynı alanda seçilenlerden biri, farklı alanların hepsi tutmalı */
export type AppAlani = 'stream' | 'app' | 'sahip' | 'degistiren';
export interface AppSuzgeci extends Record<AppAlani, string[]> {
  q: string;
  sira: AppSira;
}
export const BOS_APP_SUZGECI: AppSuzgeci = { q: '', stream: [], app: [], sahip: [], degistiren: [], sira: 'kritik' };
export const APP_ALANLARI: AppAlani[] = ['stream', 'app', 'sahip', 'degistiren'];
const deger = (a: AppOzet, k: AppAlani) => (k === 'app' ? a.ad : a[k]);

function uyar(a: AppOzet, f: AppSuzgeci, kelimeler: string[], haric?: AppAlani): boolean {
  if (APP_ALANLARI.some((k) => k !== haric && f[k].length && !f[k].includes(deger(a, k) ?? ''))) return false;
  if (!kelimeler.length) return true;
  const m = kucuk([a.ad, a.stream, a.sahip, a.degistiren, a.id].filter(Boolean).join(' '));
  return kelimeler.every((x) => m.includes(x));
}
const kelime = (q: string) => kucuk(q).split(/\s+/).filter(Boolean);

export function appSuz(l: AppOzet[], f: AppSuzgeci): AppOzet[] {
  const k = kelime(f.q);
  return l
    .filter((a) => uyar(a, f, k))
    .sort((a, b) =>
      f.sira === 'ad' ? a.ad.localeCompare(b.ad, 'tr')
      : f.sira === 'yukleme' ? (b.sonYukleme ?? '').localeCompare(a.sonYukleme ?? '')
      : (b.sayilar?.kritik ?? -1) - (a.sayilar?.kritik ?? -1) || (b.sayilar?.uyari ?? -1) - (a.sayilar?.uyari ?? -1) || a.ad.localeCompare(b.ad, 'tr'),
    );
}
/** Bir süzgecin seçenekleri, öbür süzgeçlere uyan app'lerden çıkar (stream seçilince yalnız o stream'in app'leri, kişileri) */
export function appSecenek(l: AppOzet[], f: AppSuzgeci, alan: AppAlani): string[] {
  const k = kelime(f.q);
  return [...new Set(l.filter((a) => uyar(a, f, k, alan)).map((a) => deger(a, alan)).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'tr'));
}
export const appSuzgeciVar = (f: AppSuzgeci) => !!f.q.trim() || APP_ALANLARI.some((k) => f[k].length);

export const zaman = (x?: string) => (x ? new Date(x).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
export const baytYaz = (n?: number) => {
  if (n === undefined) return '';
  const i = n < 1024 ? 0 : Math.min(3, Math.floor(Math.log2(n) / 10));
  return `${(n / 1024 ** i).toLocaleString('tr-TR', { maximumFractionDigits: i ? 1 : 0 })} ${['bayt', 'KB', 'MB', 'GB'][i]}`;
};
export const sayiYaz = (n?: number) => (n === undefined ? '' : n.toLocaleString('tr-TR'));

const e = encodeURIComponent;
export const sayfaAdresi = (hub: string, app: string, sayfa: string) => `${hub}/sense/app/${e(app)}/sheet/${e(sayfa)}/state/analysis`;
/** Tek nesne (Single Integration API); seçim çubuğu ve sağ tık menüsü açık */
export const nesneAdresi = (hub: string, app: string, nesne: string) => `${hub}/single/?appid=${e(app)}&obj=${e(nesne)}&opt=currsel,ctxmenu`;
