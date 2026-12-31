import type { AppOzet, AramaDizini, AramaNesnesi, Bulgu, IfadeOzet, Isaret, KanitDosyasi, KanitSatiri, Kural, ModelIsi, NesneOzet, OgeGrubu, Onem, Sonuc } from './tipler';

export const ONEMLER: Onem[] = ['kritik', 'uyari', 'bilgi', 'cozulemedi', 'dinamik'];
export const ONEM_AD: Record<Onem, string> = { kritik: 'Kritik', uyari: 'Uyarı', bilgi: 'Bilgi', cozulemedi: 'Ayrıştırılamadı', dinamik: 'Dinamik ifade' };
/** Kuralın önemi değil, ifadenin sınıfı: ayarlanmaz, kural rehberinde yer almaz */
export const sinifMi = (o: Onem) => o === 'cozulemedi' || o === 'dinamik';
export const TUR_AD: Record<Kural['tur'], string> = { hiz: 'Hız', dogruluk: 'Doğruluk', bakim: 'Bakım' };
export const kucuk = (x: string) => x.toLocaleLowerCase('tr');

export interface Suzgec {
  onem: Onem[];
  tur: Kural['tur'][];
  /** kural kodları */
  kural: string[];
  /** nesne tipleri */
  tip: string[];
  q: string;
  kisiselHaric: boolean;
  toplulukHaric: boolean;
  /** yalnız onay bekleyen işaretliler */
  bekleyen: boolean;
  /** onaylı bilinçliler listede görünmesin (sayılara hiç girmezler) */
  onayliHaric: boolean;
}
export const BOS_SUZGEC: Suzgec = { onem: [], tur: [], kural: [], tip: [], q: '', kisiselHaric: false, toplulukHaric: false, bekleyen: false, onayliHaric: false };
export const suzgecVar = (f: Suzgec) => JSON.stringify(f) !== JSON.stringify(BOS_SUZGEC);
export const onayli = (b: Bulgu) => b.bilincli?.durum === 'onayli';
export const bekliyor = (b: Bulgu) => !!b.bilincli && (b.bilincli.durum ?? 'bekliyor') === 'bekliyor';
const sayfaUyar = (d: NesneOzet['sayfaDurum'], f: Suzgec) => !(f.kisiselHaric && d === 'kisisel') && !(f.toplulukHaric && d === 'topluluk');

export function bulguSuz(s: Sonuc, f: Suzgec, kural: Map<string, Kural>): Bulgu[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const q = kucuk(f.q.trim());
  return s.bulgular.filter((b) => {
    if (f.onayliHaric && onayli(b)) return false;
    if (f.bekleyen && !bekliyor(b)) return false;
    if (f.kural.length && !f.kural.includes(b.kural)) return false;
    if (f.onem.length && !f.onem.includes(b.onem)) return false;
    const k = kural.get(b.kural);
    if (f.tur.length && !(k && f.tur.includes(k.tur))) return false;
    const o = n.get(b.nesneId);
    if (!sayfaUyar(o?.sayfaDurum, f) || (f.tip.length && !f.tip.includes(o?.tip ?? ''))) return false;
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
/** Dinamik ifade hata değildir, toplama girmez */
export const toplam = (s: OnemSayisi) => ONEMLER.reduce((t, o) => t + (o === 'dinamik' ? 0 : s[o] ?? 0), 0);
const sira = (a: OnemSayisi, b: OnemSayisi) => ONEMLER.reduce((t, o) => t || (b[o] ?? 0) - (a[o] ?? 0), 0);
export type Sira = 'kritik' | 'toplam' | 'ad';
export const SIRA_AD: Record<Sira, string> = { kritik: 'Kritik çoktan aza', toplam: 'Toplam hata çoktan aza', ad: 'Ada göre' };
export const sirala = (s: Sira) => <T extends { sayi: OnemSayisi }>(ad: (x: T) => string) => (a: T, b: T) =>
  (s === 'ad' ? 0 : s === 'toplam' ? toplam(b.sayi) - toplam(a.sayi) || sira(a.sayi, b.sayi) : sira(a.sayi, b.sayi)) || ad(a).localeCompare(ad(b), 'tr', { numeric: true });
const bulguSirasi = (a: Bulgu, b: Bulgu) => Number(onayli(a)) - Number(onayli(b)) || ONEMLER.indexOf(a.onem) - ONEMLER.indexOf(b.onem) || a.kural.localeCompare(b.kural, 'tr', { numeric: true });

export interface NesneGrubu {
  nesne: NesneOzet;
  bulgular: Bulgu[];
  sayi: OnemSayisi;
}
/** Nesne bazında: varsayılanda en çok kritik bulgusu olan önce */
export function nesneBazinda(s: Sonuc, l: Bulgu[], sr: Sira = 'kritik'): NesneGrubu[] {
  const m = new Map<string, Bulgu[]>();
  for (const b of l) m.set(b.nesneId, [...(m.get(b.nesneId) ?? []), b]);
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
  for (const b of l) if (b.ifade !== undefined) m.set(b.ifade, [...(m.get(b.ifade) ?? []), b]);
  return [...m]
    .map(([no, bulgular]) => ({ no, ifade: s.ifadeler[no], nesne: n.get(s.ifadeler[no].nesneId)!, bulgular: bulgular.sort(bulguSirasi), sayi: say(bulgular) }))
    .sort(sirala(sr)((g) => `${g.nesne?.baslik} ${g.ifade.konum ?? g.ifade.yer}`));
}
export interface SayfaGrubu {
  id: string;
  ad: string;
  durum?: NesneOzet['sayfaDurum'];
  nesneler: NesneGrubu[];
  sayi: OnemSayisi;
}
/** Nesneler sayfalarına göre: en çok kritik bulgusu olan sayfa önce, sayfa içinde de nesne sırası korunur */
export function sayfaBazinda(l: NesneGrubu[], sr: Sira = 'kritik'): SayfaGrubu[] {
  const m = new Map<string, SayfaGrubu>();
  for (const g of l) {
    const id = g.nesne.sayfaId ?? `ad:${g.nesne.sayfa ?? ''}`;
    const s = m.get(id) ?? { id, ad: g.nesne.sayfa || 'Adsız sayfa', durum: g.nesne.sayfaDurum, nesneler: [], sayi: sifir() };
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
      .filter((n) => n.grup === grup && sayfaUyar(n.sayfaDurum, f) && (!f.tip.length || f.tip.includes(n.tip)))
      .filter((n) => !q || uyan.has(n.id) || kucuk([n.baslik, n.tanim, n.aciklama, ...n.boyutlar, ...(n.secimler ?? []).map((x) => x.alan)].join(' ')).includes(q))
      .map((nesne) => {
        const bulgular = [...(m.get(nesne.id)?.values() ?? [])].sort((a, b) => ONEMLER.indexOf(a.onem) - ONEMLER.indexOf(b.onem));
        return { nesne, bulgular, sayi: say(bulgular) };
      })
      .filter((g) => g.bulgular.length || (!f.onem.length && !f.tur.length && !f.kural.length && !f.bekleyen))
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
  const m = new Map(l.filter((b) => !onayli(b)).map((b) => [b.id, b]));
  return s.modelIsleri
    .map((is) => {
      const bulgular = is.bulgular.flatMap((x) => m.get(x) ?? []);
      return { is, bulgular, nesneler: [...new Set(bulgular.flatMap((b) => (alanMi(b) ? (b.ilgili ?? []) : [b.nesneId])))] };
    })
    .filter((x) => x.bulgular.length)
    .sort((a, b) => b.nesneler.length - a.nesneler.length || ONEMLER.indexOf(a.is.onem) - ONEMLER.indexOf(b.is.onem));
}

/** İşaretli bulgular, duruma göre */
export function isaretBazinda(l: Bulgu[]): { durum: NonNullable<NonNullable<Bulgu['bilincli']>['durum']>; ad: string; bulgular: Bulgu[] }[] {
  const d = (['bekliyor', 'onayli', 'red'] as const).map((durum) => ({ durum, ad: ISARET_AD[durum], bulgular: l.filter((b) => b.bilincli && (b.bilincli.durum ?? 'bekliyor') === durum).sort(bulguSirasi) }));
  return d.filter((x) => x.bulgular.length);
}
export const ISARET_AD = { bekliyor: 'Onay bekliyor', onayli: 'Onaylı bilinçli', red: 'Reddedildi' };

// ---------- bütün app'lerde arama ----------
export interface AramaSatiri {
  app: AppOzet;
  nesne: AramaNesnesi;
  b: AramaNesnesi['b'];
  sayi: OnemSayisi;
}
const satirSay = (b: AramaNesnesi['b'], f: Suzgec) => {
  const s = sifir();
  for (const x of b) s[x[1]] += f.bekleyen ? x[3] : x[2];
  return s;
};
/** Süzgece uyan nesneler; appler sol panelin süzgecinden geçmiş listedir */
export function dizinSuz(d: AramaDizini, appler: AppOzet[], f: Suzgec, kural: Map<string, Kural>): AramaSatiri[] {
  const q = kucuk(f.q.trim());
  const out: AramaSatiri[] = [];
  for (const app of appler)
    for (const nesne of d.appler[app.id] ?? []) {
      if (!sayfaUyar(nesne.sayfaDurum, f) || (f.tip.length && !f.tip.includes(nesne.tip))) continue;
      const adda = !q || kucuk([nesne.baslik, nesne.sayfa, nesne.id].join(' ')).includes(q);
      const b = nesne.b.filter(([k, o, , bekleyen]) => {
        const x = kural.get(k);
        return (!f.onem.length || f.onem.includes(o)) && (!f.kural.length || f.kural.includes(k)) && (!f.tur.length || (!!x && f.tur.includes(x.tur))) && (!f.bekleyen || bekleyen > 0) && (adda || kucuk(`${k} ${x?.ad}`).includes(q));
      });
      if (b.length) out.push({ app, nesne, b, sayi: satirSay(b, f) });
    }
  return out;
}
export interface HataTuru {
  kural: Kural;
  sayi: OnemSayisi;
  app: number;
  nesne: number;
}
/** Hata türü başına: kaç app'te, kaç nesnede, kaç kez */
export function dizinKurallari(l: AramaSatiri[], f: Suzgec, kural: Map<string, Kural>): HataTuru[] {
  const m = new Map<string, { sayi: OnemSayisi; app: Set<string>; nesne: number }>();
  for (const r of l)
    for (const k of new Set(r.b.map((x) => x[0]))) {
      const g = m.get(k) ?? { sayi: sifir(), app: new Set<string>(), nesne: 0 };
      const s = satirSay(r.b.filter((x) => x[0] === k), f);
      for (const o of ONEMLER) g.sayi[o] += s[o];
      g.app.add(r.app.id);
      g.nesne++;
      m.set(k, g);
    }
  return [...m].map(([k, g]) => ({ kural: kural.get(k)!, sayi: g.sayi, app: g.app.size, nesne: g.nesne })).sort((a, b) => sira(a.sayi, b.sayi));
}
export function dizinAppleri(l: AramaSatiri[]): Map<string, { nesne: number; sayi: OnemSayisi }> {
  const m = new Map<string, { nesne: number; sayi: OnemSayisi }>();
  for (const r of l) {
    const g = m.get(r.app.id) ?? { nesne: 0, sayi: sifir() };
    g.nesne++;
    for (const o of ONEMLER) g.sayi[o] += r.sayi[o];
    m.set(r.app.id, g);
  }
  return m;
}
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
      : f.sira === 'toplam' && a.sayilar && b.sayilar && toplam(a.sayilar) !== toplam(b.sayilar) ? toplam(b.sayilar) - toplam(a.sayilar)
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
