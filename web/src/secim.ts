import {
  ALAN_AD, APP_ALANLARI, appUyan, BOS_APP_SUZGECI, BOS_SUZGEC, bulguSinifSay, bulguSuz, onayli, SINIF_AD, SINIF_ALANLARI, sinifDegerleri, SINIFSIZ, suzgecVar,
  type AppAlani, type AppSuzgeci, type SinifAlani, type SinifSecimi, type Suzgec,
} from './suz';
import { dizinSay, dizinSuz, listeSuzgeci } from './indeks';
import type { AppOzet, AramaDizini, Kural, Sonuc } from './tipler';

/** Qlik Sense'teki çağrışımlı seçim: bir alanın değerleri öbür süzgeçlere göre mümkün ya da dışlanmıştır. */
export type AlanId = AppAlani | SinifAlani | 'kural' | 'tip';
export const ALANLAR: { id: AlanId; ad: string; bolum: string }[] = [
  ...APP_ALANLARI.map((id) => ({ id, ad: ALAN_AD[id], bolum: "App'ler" })),
  ...SINIF_ALANLARI.map((id) => ({ id, ad: SINIF_AD[id], bolum: 'Sınıflandırma' })),
  { id: 'kural', ad: 'Hata türü', bolum: 'Bulgular' },
  { id: 'tip', ad: 'Nesne tipi', bolum: 'Bulgular' },
];
export interface Secim {
  suz: AppSuzgeci;
  f: Suzgec;
}
export const BOS_SECIM: Secim = { suz: BOS_APP_SUZGECI, f: BOS_SUZGEC };
/** Bütün app'lerin arama dizini ve app açıksa onun sonucu. sonuc varsa bulgu alanları ona, app alanları dizine bakar */
export interface Kapsam {
  appler: AppOzet[];
  sonuc?: Sonuc;
  dizin?: AramaDizini;
}

const appMi = (id: AlanId): id is AppAlani => (APP_ALANLARI as string[]).includes(id);
export const alanSecimi = (s: Secim, id: AlanId): string[] => (appMi(id) ? s.suz[id] : (s.f[id] as unknown[]).map(String));
export const alanYaz = (s: Secim, id: AlanId, v: string[]): Secim => (appMi(id) ? { ...s, suz: { ...s.suz, [id]: v } } : { ...s, f: { ...s.f, [id]: id === 'oncelik' ? v.map(Number) : v } });

/**
 * "kural:A1" → bulgu, "tip:kpi" → nesne, "stream:X" → app sayısı; her alan kendi dışındaki süzgeçlere göre. Anahtarı olmayan
 * değer dışlanmıştır; 0 yalnız onaylı bilinçlisi olandır. Açık app'te bulgu alanları o app'e, app alanları bütün app'lere bakar.
 */
export function secimSayilari(k: Kapsam, s: Secim, kural: Map<string, Kural>): Map<string, number> {
  const { f, suz } = s;
  if (k.dizin && !k.sonuc) return dizinSay(k.dizin, k.appler, suz, f, kural);
  const m = k.sonuc ? bulguSinifSay(k.sonuc, f, kural) : new Map<string, number>();
  const ekle = (a: string, n = 1) => m.set(a, (m.get(a) ?? 0) + n);
  if (k.sonuc) {
    for (const b of bulguSuz(k.sonuc, { ...f, kural: [] }, kural)) ekle(`kural:${b.kural}`, onayli(b) ? 0 : 1);
    const n = new Set(bulguSuz(k.sonuc, { ...f, tip: [] }, kural).map((b) => b.nesneId));
    for (const x of k.sonuc.nesneler) if (n.has(x.id)) ekle(`tip:${x.tip}`);
  }
  const fl = listeSuzgeci(f, true);
  if (k.dizin && suzgecVar(fl)) {
    for (const [x, n] of dizinSay(k.dizin, k.appler, suz, fl, kural)) if (appMi(x.slice(0, x.indexOf(':')) as AlanId)) m.set(x, n);
    return m;
  }
  for (const id of APP_ALANLARI)
    for (const a of appUyan(k.appler, { ...suz, [id]: [] })) {
      const v = id === 'app' ? a.ad : a[id];
      if (v) ekle(`${id}:${v}`);
    }
  return m;
}

export type Durum = 'secili' | 'mumkun' | 'alternatif' | 'dislanmis';
const DURUM_SIRASI: Durum[] = ['secili', 'mumkun', 'alternatif', 'dislanmis'];
export const DURUM_AD: Record<Durum, string> = { secili: 'seçili', mumkun: 'mümkün', alternatif: 'alternatif: bu alanda başka değer seçili', dislanmis: 'dışlanmış: öbür süzgeçlere uymuyor' };
export interface Deger {
  deger: string;
  ad: string;
  durum: Durum;
  /** seçili ama öbür süzgeçlere uymuyor */
  uymuyor: boolean;
  /** veri gelmediyse yok */
  sayi?: number;
}
/** Alanın verideki bütün değerleri (sınıflandırmada hepsi), seçili, mümkün, alternatif, dışlanmış sırasıyla */
export function degerler(id: AlanId, s: Secim, evren: Map<string, number>, sayilar: Map<string, number> | undefined, ad: (id: AlanId, v: string) => string): Deger[] {
  const secili = alanSecimi(s, id);
  const sabit = (SINIF_ALANLARI as string[]).includes(id);
  const hepsi = sabit ? sinifDegerleri(id as SinifAlani) : [...evren.keys()].filter((x) => x.startsWith(`${id}:`)).map((x) => x.slice(id.length + 1));
  const l = [...new Set([...hepsi, ...secili])].map((deger): Deger => {
    const var_ = !sayilar || sayilar.has(`${id}:${deger}`);
    return { deger, ad: ad(id, deger), uymuyor: !var_, sayi: sayilar && (sayilar.get(`${id}:${deger}`) ?? 0), durum: secili.includes(deger) ? 'secili' : !var_ ? 'dislanmis' : secili.length ? 'alternatif' : 'mumkun' };
  });
  return sabit ? l : l.sort((a, b) => DURUM_SIRASI.indexOf(a.durum) - DURUM_SIRASI.indexOf(b.durum) || a.ad.localeCompare(b.ad, 'tr', { numeric: true }));
}

/** Kural rehberinde değeri seçer ya da bırakır; dışlanmış değer seçilince öbür başlıkların seçimi kalkar */
export const sinifSec = (f: SinifSecimi, a: SinifAlani, v: string, l: Deger[]): SinifSecimi => {
  const eski = (f[a] as unknown[]).map(String);
  const yeni = eski.includes(v) ? eski.filter((x) => x !== v) : [...eski, v];
  const cakisan = l.some((d) => d.deger === v && d.durum === 'dislanmis');
  return { ...(cakisan ? SINIFSIZ : f), [a]: a === 'oncelik' ? yeni.map(Number) : yeni };
};

/** Seçime uyan app ya da bulgu var mı; id hangi tarafın (app listesi, bulgular) değiştiğini söyler */
function sonucVar(k: Kapsam, s: Secim, id: AlanId, kural: Map<string, Kural>): boolean {
  if (k.sonuc && !appMi(id)) return bulguSuz(k.sonuc, s.f, kural).length > 0;
  const l = appUyan(k.appler, s.suz);
  const f = listeSuzgeci(s.f, !!k.sonuc);
  return !!l.length && (!k.dizin || !suzgecVar(f) || dizinSuz(k.dizin, l, f, kural, 1).length > 0);
}

/**
 * Değeri seçer ya da seçimini kaldırır. Dışlanmış değer seçilince onunla çelişen öbür süzgeçler kalkar: öbürleri sırayla
 * geri konur, değeri boşa çıkaran konmaz. Değerin veride hiç karşılığı yoksa öbürlerine dokunulmaz.
 */
export function degerSec(k: Kapsam, s: Secim, id: AlanId, v: string, kural: Map<string, Kural>): Secim {
  const eski = alanSecimi(s, id);
  if (eski.includes(v)) return alanYaz(s, id, eski.filter((x) => x !== v));
  const yeni = alanYaz(s, id, [...eski, v]);
  if (sonucVar(k, alanYaz(s, id, [v]), id, kural)) return yeni;
  let t = alanYaz({ suz: { ...BOS_APP_SUZGECI, sira: s.suz.sira }, f: BOS_SUZGEC }, id, [v]);
  if (!sonucVar(k, t, id, kural)) return yeni;
  for (const taraf of ['suz', 'f'] as const)
    for (const a of Object.keys(s[taraf])) {
      if (a === id) continue;
      const dene = { ...t, [taraf]: { ...t[taraf], [a]: (s[taraf] as unknown as Record<string, unknown>)[a] } };
      if (sonucVar(k, dene, id, kural)) t = dene;
    }
  return alanYaz(t, id, [...eski, v]);
}
