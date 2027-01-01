import { oncelikBul } from '../../server/src/kural/oncelik';
import type { AppOzet, Bulgu, IfadeOzet, Isaret, KanitDosyasi, KanitSatiri, Fayda, Kolaylik, DenetimAyari, Kural, ModelIsi, NesneOzet, OgeGrubu, Oncelik, Onem, Sonuc } from './tipler';

export const ONEMLER: Onem[] = ['kritik', 'uyari', 'bilgi', 'cozulemedi', 'dinamik'];
export const ONEM_AD: Record<Onem, string> = { kritik: 'Kritik', uyari: 'Uyarı', bilgi: 'Bilgi', cozulemedi: 'Ayrıştırılamadı', dinamik: 'Dinamik ifade' };
/** Kuralın önemi değil, ifadenin sınıfı: ayarlanmaz, kural rehberinde yer almaz */
export const sinifMi = (o: Onem) => o === 'cozulemedi' || o === 'dinamik';
export const TUR_AD: Record<Kural['tur'], string> = { hiz: 'Hız', dogruluk: 'Doğruluk', bakim: 'Bakım' };
/** Sınıflandırmaların ekrandaki adları; değerlerin adları yanlarındaki *_AD listelerinde. Hepsi yalnız burada değişir */
export const SINIF_AD = { onem: 'Önem', tur: 'Etki', fayda: 'Fayda', kolaylik: 'Kolaylık', oncelik: 'Öncelik' };
export const FAYDA_AD: Record<Fayda, string> = { yuksek: 'Yüksek', orta: 'Orta', dusuk: 'Düşük' };
export const KOLAYLIK_AD: Record<Kolaylik, string> = { kolay: 'Kolay', orta: 'Orta', zor: 'Zor' };
const ONCELIKLER: Oncelik[] = [1, 2, 3];
export const ONCELIK_AD: Record<Oncelik, string> = { 1: 'Hemen', 2: 'Planla', 3: 'Fırsat olursa' };
/** Açıklamalar: süzgeç listesindeki bilgi simgesi, kural rehberindeki Sınıflandırma bölümü ve kural sayfası buradan okur. Öncelik tablosu server/src/kural/oncelik.ts'ten gelir */
export const SINIF_BILGI: { [A in keyof typeof SINIF_AD]: { soru: string; not?: string; degerler: Record<string, string> } } = {
  onem: {
    soru: 'Sorun ne kadar zararlı?',
    not: 'Her kuralın bir önemi vardır; bazı kurallarda ifadeye göre değişir, örneğin içinde Aggr varsa Kritik olur. Düzeltmenin kolay olup olmadığını söylemez.',
    degerler: {
      kritik: 'çoğu, rakamı yanlış gösterebilecek hatalar; ayrıca ekranı çok yavaşlatanlar',
      uyari: 'yavaşlatan ya da bazı durumlarda rakamı bozabilen yazımlar',
      bilgi: 'bakım kolaylığı ve küçük kazançlar',
      cozulemedi: 'önem değil ifade sınıfı: ifade okunamadı, kurallardan geçmedi; önceliği yoktur',
      dinamik: 'önem değil ifade sınıfı: ifadenin bir parçası çalışırken üretiliyor, elle bakılmalı; hata sayılmaz, önceliği yoktur',
    },
  },
  tur: { soru: 'Neyi bozuyor?', degerler: { hiz: 'ekranın açılma süresini', dogruluk: 'görünen rakamı', bakim: 'ifadenin okunmasını ve sonradan değiştirilmesini' } },
  fayda: { soru: 'Düzeltince ne kazanılır?', degerler: { yuksek: 'rakam yanlış çıkabiliyor, ağır hesaplama seçimi kaldıran set içinde ya da testte çok büyük hız farkı ölçüldü', orta: 'fark daha küçük ya da yalnız geniş seçimlerde hissedilir', dusuk: 'bakım kolaylığı ya da ölçülmemiş küçük kazanç' } },
  kolaylik: { soru: 'Düzeltmek ne kadar iş?', degerler: { kolay: 'yalnız ifade ya da nesne ayarı değişir', orta: 'ifade değişir, rakamı kontrol etmek gerekir', zor: 'script ya da model değişir' } },
  oncelik: { soru: 'Hangisinden başlanır?', not: 'Fayda ve kolaylıktan hesaplanır, önemi değiştirmez. Kritik bir bulgu model değişikliği istiyorsa "2 Planla" olabilir.', degerler: { 1: 'faydası yüksek ve script değişmiyor ya da faydası orta ve düzeltmesi kolay', 2: 'yüksek faydalı ama zor, orta faydalı ve orta zorlukta ya da düşük faydalı ama kolay', 3: 'kalanlar: kazancı emeğine göre küçük' } },
};
/** "Yüksek fayda, kolay" */
export const oncelikNedeni = (x: { fayda?: Fayda; kolaylik?: Kolaylik }) => (x.fayda && x.kolaylik ? `${FAYDA_AD[x.fayda]} fayda, ${x.kolaylik === 'orta' ? 'orta zorlukta' : KOLAYLIK_AD[x.kolaylik].toLocaleLowerCase('tr')}` : '');
export const kucuk = (x: string) => x.toLocaleLowerCase('tr');

export interface Suzgec {
  onem: Onem[];
  tur: Kural['tur'][];
  fayda: Fayda[];
  kolaylik: Kolaylik[];
  oncelik: Oncelik[];
  /** kural kodları */
  kural: string[];
  /** nesne tipleri */
  tip: string[];
  q: string;
  /** yalnız onay bekleyen işaretliler */
  bekleyen: boolean;
  /** onaylı bilinçliler listede görünmesin (sayılara hiç girmezler) */
  onayliHaric: boolean;
}
export const BOS_SUZGEC: Suzgec = { onem: [], tur: [], fayda: [], kolaylik: [], oncelik: [], kural: [], tip: [], q: '', bekleyen: false, onayliHaric: false };
/** "Sınıflandırma" menüsünün başlıkları, ekrandaki sırasıyla */
export type SinifAlani = keyof typeof SINIF_AD;
export const SINIF_ALANLARI = Object.keys(SINIF_AD) as SinifAlani[];
type Siniflar = { [A in SinifAlani]?: Suzgec[A][number] };
export type SinifSecimi = Pick<Suzgec, SinifAlani>;
/** Aynı başlıkta seçilenlerden biri, farklı başlıkların hepsi tutmalı; tutmayan başlıklar */
const uymayan = (x: Siniflar, f: SinifSecimi) => SINIF_ALANLARI.filter((a) => f[a].length && !(f[a] as unknown[]).includes(x[a]));
const bulguSinifi = (b: Bulgu, kural: Map<string, Kural>): Siniflar => ({ onem: b.onem, tur: kural.get(b.kural)?.tur, fayda: b.fayda, kolaylik: b.kolaylik, oncelik: b.oncelik });
export const SINIFSIZ: SinifSecimi = { onem: [], tur: [], fayda: [], kolaylik: [], oncelik: [] };
/** "onem:kritik" → bulgu sayısı; her başlık kendi dışındaki süzgeçlere göre sayılır */
export type SinifSayisi = Map<string, number>;
function sinifSay(l: Iterable<[Siniflar, number]>, f: SinifSecimi): SinifSayisi {
  const m: SinifSayisi = new Map();
  for (const [x, n] of l) {
    const u = uymayan(x, f);
    for (const a of u.length > 1 ? [] : u.length ? u : SINIF_ALANLARI) if (x[a]) m.set(`${a}:${x[a]}`, (m.get(`${a}:${x[a]}`) ?? 0) + n);
  }
  return m;
}
export const bulguSinifSay = (s: Sonuc, f: Suzgec, kural: Map<string, Kural>) => sinifSay(bulguSuz(s, { ...f, ...SINIFSIZ }, kural).map((b) => [bulguSinifi(b, kural), onayli(b) ? 0 : 1]), f);
/** Kuralın sınıfları, kural ayarlarındaki değişikliklerle */
export const kuralSinifi = (k: Kural, ayar: Pick<DenetimAyari, 'onem' | 'fayda' | 'kolaylik'>): Siniflar => {
  const fayda = ayar.fayda[k.id] ?? k.fayda;
  const kolaylik = ayar.kolaylik[k.id] ?? k.kolaylik;
  return { onem: ayar.onem[k.id] ?? k.onem, tur: k.tur, fayda, kolaylik, oncelik: fayda && kolaylik && oncelikBul(fayda, kolaylik) };
};
/** Kural rehberinin süzgeçleri: uyan kurallar ve "onem:kritik" → kural sayısı */
export function kuralSuz(l: Kural[], f: SinifSecimi, ayar: Parameters<typeof kuralSinifi>[1]) {
  const x = l.map((k) => [k, kuralSinifi(k, ayar)] as const);
  return { uyan: x.filter(([, s]) => !uymayan(s, f).length).map(([k]) => k), sayi: sinifSay(x.map(([, s]) => [s, 1]), f) };
}
/** Bulgunun bütün sınıfları: "Önem: Kritik", "Etki: Hız"... */
export const sinifYazilari = (b: Bulgu, k?: Kural): [string, string][] => {
  const x: Siniflar = { ...bulguSinifi(b, new Map()), tur: k?.tur };
  return SINIF_ALANLARI.filter((a) => x[a] && !(a === 'onem' && sinifMi(b.onem))).map((a) => [SINIF_AD[a], sinifAdi(a, String(x[a]))]);
};
const ADLAR: Record<SinifAlani, Record<string, string>> = { onem: ONEM_AD, tur: TUR_AD, fayda: FAYDA_AD, kolaylik: KOLAYLIK_AD, oncelik: ONCELIK_AD };
export const sinifAdi = (a: SinifAlani, v: string) => (a === 'oncelik' ? `${v} ` : '') + ADLAR[a][v];
export const sinifDegerleri = (a: SinifAlani) => Object.keys(ADLAR[a]);
export const suzgecVar = (f: Suzgec) => JSON.stringify(f) !== JSON.stringify(BOS_SUZGEC);
export const onayli = (b: Bulgu) => b.bilincli?.durum === 'onayli';
export const bekliyor = (b: Bulgu) => !!b.bilincli && (b.bilincli.durum ?? 'bekliyor') === 'bekliyor';

export const TR = new Intl.Collator('tr', { numeric: true });
/** Listeyi her eklemede kopyalamaz: binlerce bulgulu app'te ekranı bekletir */
function biriktir<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
}

export function bulguSuz(s: Sonuc, f: Suzgec, kural: Map<string, Kural>): Bulgu[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const q = kucuk(f.q.trim());
  return s.bulgular.filter((b) => {
    if (f.onayliHaric && onayli(b)) return false;
    if (f.bekleyen && !bekliyor(b)) return false;
    if (f.kural.length && !f.kural.includes(b.kural)) return false;
    if (uymayan(bulguSinifi(b, kural), f).length) return false;
    const k = kural.get(b.kural);
    const o = n.get(b.nesneId);
    if (f.tip.length && !f.tip.includes(o?.tip ?? '')) return false;
    if (!q) return true;
    const i = b.ifade === undefined ? undefined : s.ifadeler[b.ifade];
    return kucuk([b.kural, k?.ad, b.parca, b.aciklama, o?.baslik, o?.sayfa, o?.id, i?.etiket, i?.metin].join(' ')).includes(q);
  });
}

export type OnemSayisi = Record<Onem, number>;
export const sifir = (): OnemSayisi => ({ kritik: 0, uyari: 0, bilgi: 0, cozulemedi: 0, dinamik: 0 });
/** Onaylı bilinçliler sayılmaz */
export function say(l: Bulgu[]): OnemSayisi {
  const s = sifir();
  for (const b of l) if (!onayli(b)) s[b.onem]++;
  return s;
}
/** Satır ve başlıkların zemin rengi: içindeki en ağır önem */
export const tonu = (s?: OnemSayisi) => { const o = s && ONEMLER.find((x) => s[x]); return o ? `t-${o}` : ''; };
/** Dinamik ifade hata değildir, toplama girmez */
export const toplam = (s: OnemSayisi) => ONEMLER.reduce((t, o) => t + (o === 'dinamik' ? 0 : s[o] ?? 0), 0);
const sira = (a: OnemSayisi, b: OnemSayisi) => ONEMLER.reduce((t, o) => t || (b[o] ?? 0) - (a[o] ?? 0), 0);
export type Sira = 'kritik' | 'toplam' | 'ad';
export const SIRA_AD: Record<Sira, string> = { kritik: 'Kritik çoktan aza', toplam: 'Toplam hata çoktan aza', ad: 'Ada göre' };
export const sirala = (s: Sira) => <T extends { sayi: OnemSayisi }>(ad: (x: T) => string) => (a: T, b: T) =>
  (s === 'ad' ? 0 : s === 'toplam' ? toplam(b.sayi) - toplam(a.sayi) || sira(a.sayi, b.sayi) : sira(a.sayi, b.sayi)) || TR.compare(ad(a), ad(b));
const bulguSirasi = (a: Bulgu, b: Bulgu) => Number(onayli(a)) - Number(onayli(b)) || ONEMLER.indexOf(a.onem) - ONEMLER.indexOf(b.onem) || TR.compare(a.kural, b.kural);

export interface NesneGrubu {
  nesne: NesneOzet;
  bulgular: Bulgu[];
  sayi: OnemSayisi;
}
/** Nesne bazında: varsayılanda en çok kritik bulgusu olan önce */
export function nesneBazinda(s: Sonuc, l: Bulgu[], sr: Sira = 'kritik'): NesneGrubu[] {
  const m = new Map<string, Bulgu[]>();
  for (const b of l) biriktir(m, b.nesneId, b);
  return s.nesneler
    .filter((n) => m.has(n.id))
    .map((nesne) => {
      const bulgular = m.get(nesne.id)!.sort(bulguSirasi);
      return { nesne, bulgular, sayi: say(bulgular) };
    })
    .sort(sirala(sr)((g) => g.nesne.baslik));
}
export interface IfadeGrubu {
  no: number;
  ifade: IfadeOzet;
  nesne: NesneOzet;
  bulgular: Bulgu[];
  sayi: OnemSayisi;
}
/** İfade bazında; nesne ayarı bulguları (ifadesi olmayan) burada yoktur */
export function ifadeBazinda(s: Sonuc, l: Bulgu[], sr: Sira = 'kritik'): IfadeGrubu[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const m = new Map<number, Bulgu[]>();
  for (const b of l) if (b.ifade !== undefined) biriktir(m, b.ifade, b);
  return [...m]
    .map(([no, bulgular]) => ({ no, ifade: s.ifadeler[no], nesne: n.get(s.ifadeler[no].nesneId)!, bulgular: bulgular.sort(bulguSirasi), sayi: say(bulgular) }))
    .sort(sirala(sr)((g) => `${g.nesne?.baslik} ${g.ifade.konum ?? g.ifade.yer}`));
}
export interface SayfaGrubu {
  id: string;
  ad: string;
  nesneler: NesneGrubu[];
  sayi: OnemSayisi;
}
/** Nesneler sayfalarına göre: en çok kritik bulgusu olan sayfa önce, sayfa içinde de nesne sırası korunur */
export function sayfaBazinda(l: NesneGrubu[], sr: Sira = 'kritik'): SayfaGrubu[] {
  const m = new Map<string, SayfaGrubu>();
  for (const g of l) {
    const id = g.nesne.sayfaId ?? `ad:${g.nesne.sayfa ?? ''}`;
    const s = m.get(id) ?? { id, ad: g.nesne.sayfa || 'Adsız sayfa', nesneler: [], sayi: sifir() };
    s.nesneler.push(g);
    for (const o of ONEMLER) s.sayi[o] += g.sayi[o];
    m.set(id, s);
  }
  return [...m.values()].sort(sirala(sr)((x) => x.ad));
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
      .filter((n) => n.grup === grup && (!f.tip.length || f.tip.includes(n.tip)))
      .filter((n) => !q || uyan.has(n.id) || kucuk([n.baslik, n.tanim, n.aciklama, ...n.boyutlar, ...(n.secimler ?? []).map((x) => x.alan)].join(' ')).includes(q))
      .map((nesne) => {
        const bulgular = [...(m.get(nesne.id)?.values() ?? [])].sort((a, b) => ONEMLER.indexOf(a.onem) - ONEMLER.indexOf(b.onem));
        return { nesne, bulgular, sayi: say(bulgular) };
      })
      .filter((g) => g.bulgular.length || (SINIF_ALANLARI.every((a) => !f[a].length) && !f.kural.length && !f.bekleyen))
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
  for (const b of l) biriktir(m, b.kural, b);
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
  return [...m.values()].sort((a, b) => TR.compare(a.kural.id, b.kural.id));
}
export interface IsGrubu {
  is: ModelIsi;
  bulgular: Bulgu[];
  nesneler: string[];
}
/** Modele taşınacaklar: süzgeçten geçen bulguları olan işler, en çok nesneyi sadeleştiren önce */
export function modelBazinda(s: Sonuc, l: Bulgu[]): IsGrubu[] {
  const m = new Map(l.filter((b) => !onayli(b)).map((b) => [b.id, b]));
  return s.modelIsleri
    .map((is) => {
      const bulgular = is.bulgular.flatMap((x) => m.get(x) ?? []);
      return { is, bulgular, nesneler: [...new Set(bulgular.flatMap((b) => (alanMi(b) ? (b.ilgili ?? []) : [b.nesneId])))] };
    })
    .filter((x) => x.bulgular.length)
    .sort((a, b) => b.nesneler.length - a.nesneler.length || ONEMLER.indexOf(a.is.onem) - ONEMLER.indexOf(b.is.onem));
}

/** Birlikte düzelen bulgular */
export interface Duzeltme {
  anahtar: string;
  bulgular: Bulgu[];
  /** bu düzeltmenin iyileştirdiği nesne sayısı */
  nesne: number;
}
export interface OncelikGrubu {
  oncelik: Oncelik;
  l: Duzeltme[];
  bulgu: number;
}
/** Yapılacaklar: öncelik sırasıyla; aynı öncelikte tek düzeltmeyle en çok nesneyi iyileştiren önce */
export function oncelikBazinda(l: Bulgu[]): OncelikGrubu[] {
  return ONCELIKLER.map((oncelik) => {
    const m = new Map<string, Bulgu[]>();
    for (const b of l) if (b.oncelik === oncelik && !onayli(b)) biriktir(m, b.duzeltme ?? b.id, b);
    const d = [...m].map(([anahtar, bulgular]) => ({ anahtar, bulgular, nesne: new Set(bulgular.flatMap((b) => (alanMi(b) ? (b.ilgili ?? []) : [b.nesneId]))).size }));
    return { oncelik, l: d.sort((a, b) => b.nesne - a.nesne || bulguSirasi(a.bulgular[0], b.bulgular[0])), bulgu: d.reduce((t, x) => t + x.bulgular.length, 0) };
  }).filter((x) => x.l.length);
}

/** İşaretli bulgular, duruma göre */
export function isaretBazinda(l: Bulgu[]): { durum: NonNullable<NonNullable<Bulgu['bilincli']>['durum']>; ad: string; bulgular: Bulgu[] }[] {
  const d = (['bekliyor', 'onayli', 'red'] as const).map((durum) => ({ durum, ad: ISARET_AD[durum], bulgular: l.filter((b) => b.bilincli && (b.bilincli.durum ?? 'bekliyor') === durum).sort(bulguSirasi) }));
  return d.filter((x) => x.bulgular.length);
}
export const ISARET_AD = { bekliyor: 'Onay bekliyor', onayli: 'Onaylı bilinçli', red: 'Reddedildi' };

export const topla = (l: { sayi: OnemSayisi }[]) => l.reduce((t, x) => (ONEMLER.forEach((o) => (t[o] += x.sayi[o])), t), sifir());

export type AppSira = 'kritik' | 'toplam' | 'ad' | 'yukleme';
/** Birden çok seçimli alanlar: aynı alanda seçilenlerden biri, farklı alanların hepsi tutmalı */
export type AppAlani = 'stream' | 'app' | 'sahip' | 'degistiren';
export interface AppSuzgeci extends Record<AppAlani, string[]> {
  q: string;
  sira: AppSira;
}
export const BOS_APP_SUZGECI: AppSuzgeci = { q: '', stream: [], app: [], sahip: [], degistiren: [], sira: 'kritik' };
export const APP_ALANLARI: AppAlani[] = ['stream', 'app', 'sahip', 'degistiren'];
export const ALAN_AD: Record<AppAlani, string> = { stream: 'Stream', app: 'App', sahip: 'Sahip', degistiren: 'Son değiştiren' };
/** Seçimler çubuğundaki kutucuk, Qlik Sense'teki gibi: tek değerin kendisi, çoğunda "3 / 74" */
export const secimYazisi = (adlar: string[], toplam: number) => (!adlar.length ? 'seçim yok' : adlar.length === 1 ? adlar[0] : `${sayiYaz(adlar.length)} / ${sayiYaz(Math.max(toplam, adlar.length))}`);
const deger = (a: AppOzet, k: AppAlani) => (k === 'app' ? a.ad : a[k]);

function uyar(a: AppOzet, f: AppSuzgeci, kelimeler: string[]): boolean {
  if (APP_ALANLARI.some((k) => f[k].length && !f[k].includes(deger(a, k) ?? ''))) return false;
  if (!kelimeler.length) return true;
  const m = kucuk([a.ad, a.stream, a.sahip, a.degistiren, a.id].filter(Boolean).join(' '));
  return kelimeler.every((x) => m.includes(x));
}
const kelime = (q: string) => kucuk(q).split(/\s+/).filter(Boolean);

export function appUyan(l: AppOzet[], f: AppSuzgeci): AppOzet[] {
  const k = kelime(f.q);
  return l.filter((a) => uyar(a, f, k));
}
export function appSirala(l: AppOzet[], sira: AppSira): AppOzet[] {
  return [...l].sort((a, b) =>
    sira === 'ad' ? a.ad.localeCompare(b.ad, 'tr')
    : sira === 'yukleme' ? (b.sonYukleme ?? '').localeCompare(a.sonYukleme ?? '')
    : sira === 'toplam' && a.sayilar && b.sayilar && toplam(a.sayilar) !== toplam(b.sayilar) ? toplam(b.sayilar) - toplam(a.sayilar)
    : (b.sayilar?.kritik ?? -1) - (a.sayilar?.kritik ?? -1) || (b.sayilar?.uyari ?? -1) - (a.sayilar?.uyari ?? -1) || a.ad.localeCompare(b.ad, 'tr'),
  );
}
export const appSuz = (l: AppOzet[], f: AppSuzgeci): AppOzet[] => appSirala(appUyan(l, f), f.sira);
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

/** Kuralın testleri; aynı test birden çok koşuda (Qlik sürümünde) ölçüldüyse sonuçlar yan yana gelir */
export function kanitGrupla(d: KanitDosyasi | undefined, kural: string) {
  const l = d?.kurallar[kural]?.kanit ?? [];
  return [...new Set(l.map((x) => x.test))].map((test) => {
    const t = l.filter((x) => x.test === test);
    const kosular = d!.kosular.filter((c) => t.some((x) => x.kosu === c.id));
    const son = t.find((x) => x.kosu === kosular.at(-1)?.id) ?? t[0];
    const kim = (s: KanitSatiri) => [s.ad, s.ifade, ...(s.boyutlar ?? [])].join('|');
    const ifadeler = [...new Map(t.flatMap((x) => x.satirlar).map((s) => [kim(s), s])).values()];
    return {
      test, ad: son.ad, kosul: son.kosul, yorum: son.yorum, kosular,
      satirlar: ifadeler.map((s) => ({ anahtar: kim(s), rol: s.rol, ad: s.ad, boyutlar: s.boyutlar ?? [], ifade: s.ifade, deger: kosular.map((c) => t.find((x) => x.kosu === c.id)?.satirlar.find((y) => kim(y) === kim(s))) })),
    };
  });
}
/** Hatalı yazıma göre hız */
export function katYaz(kat: number): string {
  if (kat === 1) return 'fark yok';
  const x = kat > 1 ? kat : 1 / kat;
  return `${x.toLocaleString('tr-TR', { maximumFractionDigits: x < 10 ? 1 : 0 })} kat ${kat > 1 ? 'hızlı' : 'yavaş'}`;
}

/** "SubeAd, =Year(Tarih, 1), [A, B]": parantez, köşeli parantez ve tırnak içindeki virgül ayırmaz */
export function boyutListesi(x: string): string[] {
  const l = [''];
  let ic = 0;
  let son = '';
  for (const c of x) {
    if (son) {
      if (c === son) son = '';
    } else if (c === '[') son = ']';
    else if (c === "'" || c === '"') son = c;
    else if (c === '(') ic++;
    else if (c === ')') ic = Math.max(0, ic - 1);
    else if (c === ',' && !ic) {
      l.push('');
      continue;
    }
    l[l.length - 1] += c;
  }
  return l.map((y) => y.trim()).filter(Boolean);
}

export interface DegisimSatiri {
  ad: string;
  eski?: string;
  yeni?: string;
  /** eski ve yeni metinde ortak baş ve son dışında kalan aralık */
  fark?: [[number, number], [number, number]];
}
/** Onaylayanın göreceği farklar: önce ifade, sonra yalnız değişen değişkenler ve özellikler */
export function degisimSatirlari({ eski, yeni }: NonNullable<Isaret['degisim']>): DegisimSatiri[] {
  if (!eski) return [];
  const l: DegisimSatiri[] = [];
  const ekle = (ad: string, x?: string, y?: string) => x !== y && l.push({ ad, eski: x, yeni: y, fark: x === undefined || y === undefined ? undefined : farkAraligi(x, y) });
  ekle('İfade', eski.metin, yeni.metin);
  const adlar = (a?: Record<string, string>, b?: Record<string, string>) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])];
  for (const v of adlar(eski.tanimlar, yeni.tanimlar)) ekle(`${v} değişkeni`, eski.tanimlar?.[v], yeni.tanimlar?.[v]);
  for (const v of adlar(eski.ozellik, yeni.ozellik)) ekle(v, eski.ozellik?.[v], yeni.ozellik?.[v]);
  return l;
}
function farkAraligi(x: string, y: string): DegisimSatiri['fark'] {
  const n = Math.min(x.length, y.length);
  let b = 0;
  while (b < n && x[b] === y[b]) b++;
  let s = 0;
  while (s < n - b && x[x.length - 1 - s] === y[y.length - 1 - s]) s++;
  return [[b, x.length - s], [b, y.length - s]];
}
