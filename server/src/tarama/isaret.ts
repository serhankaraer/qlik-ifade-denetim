import { createHash } from 'crypto';
import { AyristirmaHatasi, sozcukler } from '../ifade/sozcuk';
import { karariAnahtari } from '../kural/denetle';
import type { Bulgu, Dayanak, IsaretYeri, Karar, Sonuc } from '../tipler';

/**
 * Bilinçli işaretlerin bulgularla eşlenmesi. İşaret, verildiği andaki ifadeyi ve ona giren değişken tanımlarını taşır;
 * bunlardan biri değişince işaret onaya düşer ve onaylayan eskiyle yeniyi karşılaştırır.
 */
export type AppKararlari = Record<string, Karar>;

/** Boşluk ve açıklama farkı sayılmaz; tırnak içi aynen karşılaştırılır */
function sade(x: string): string {
  try {
    return sozcukler(x).map((y) => `${y.t}${y.v}`).join('\u0001');
  } catch (e) {
    if (!(e instanceof AyristirmaHatasi)) throw e;
    return x.replace(/\s+/g, ' ').trim();
  }
}
const esitlik = (m?: string) => m?.replace(/^\s*=/, '') ?? '';
const kayit = (r?: Record<string, string>) => Object.entries(r ?? {}).map(([k, v]) => [k, sade(v)]).sort(([a], [b]) => (a < b ? -1 : 1));

export function ayniDayanak(a: Dayanak, b: Dayanak): boolean {
  if (sade(esitlik(a.metin)) !== sade(esitlik(b.metin)) || JSON.stringify(kayit(a.tanimlar)) !== JSON.stringify(kayit(b.tanimlar))) return false;
  // model bazen eksik okunur: iki yanda da bilinen özellikler karşılaştırılır
  return Object.entries(a.ozellik ?? {}).every(([k, v]) => b.ozellik?.[k] === undefined || b.ozellik[k] === v);
}
export const dayanakOzeti = (d: Dayanak) => createHash('sha1').update(JSON.stringify([sade(esitlik(d.metin)), kayit(d.tanimlar), Object.entries(d.ozellik ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))])).digest('base64url').slice(0, 16);

/** Bulgunun dayandığı yazım; ifadesi olmayan bulguda nesnenin ya da alanın tanımı */
export function dayanak(s: Pick<Sonuc, 'ifadeler' | 'nesneler' | 'degiskenTanimlari'>, b: Bulgu): Dayanak {
  if (b.ifade === undefined) return { nesne: b.nesneId, ozellik: s.nesneler.find((n) => n.id === b.nesneId)?.ozellik };
  const i = s.ifadeler[b.ifade];
  return {
    nesne: b.nesneId, yer: [i.yer, i.konum, i.etiket].filter(Boolean).join('|'), metin: i.metin,
    tanimlar: i.dayandigi && Object.fromEntries(i.dayandigi.map((v) => [v, s.degiskenTanimlari[v] ?? ''])),
  };
}

interface Esleme {
  anahtar: string;
  yeni: Dayanak;
  /** işaretteki karşılığı; birebir aynı değilse yerine geçtiği eski hali */
  yer?: IsaretYeri;
  ayni: boolean;
  /** sorunlu parça da değişti: işaret artık başka bir bulgu anahtarında duruyor */
  tasinan?: boolean;
}

/** bulgu id → işareti. Eski sürümden kalan, yazımı saklanmamış işaretlere bugünkü yazım yazılır (baslangic) */
export function esle(s: Sonuc, k: AppKararlari): { m: Map<string, Esleme>; baslangic?: AppKararlari } {
  const m = new Map<string, Esleme>();
  if (!Object.keys(k).length) return { m };
  let baslangic: AppKararlari | undefined;
  const grup = new Map<string, Bulgu[]>();
  const isaretsiz: Bulgu[] = [];
  const isaretliKural = new Set(Object.keys(k).map(kuraliNe));
  for (const b of s.bulgular) {
    if (!isaretliKural.has(b.kural)) continue;
    const a = [karariAnahtari(b.nesneId, b), karariAnahtari(null, b)].find((x) => k[x]);
    if (a) grup.set(a, [...(grup.get(a) ?? []), b]);
    else isaretsiz.push(b);
  }
  const d = new Map<string, Dayanak>();
  for (const b of [...isaretsiz, ...[...grup.values()].flat()]) d.set(b.id, dayanak(s, b));
  const kullanilan = new Set<IsaretYeri>();
  const acikta: { b: Bulgu; anahtar: string }[] = [];
  for (const [anahtar, l] of grup) {
    let karar = k[anahtar];
    if (!karar.yerler) {
      karar = { ...karar, yerler: tekille(l.map((b) => d.get(b.id)!)) };
      baslangic = { ...(baslangic ?? k), [anahtar]: karar };
    }
    for (const b of l) {
      const yeni = d.get(b.id)!;
      const yer = karar.yerler!.find((y) => y.nesne === b.nesneId && ayniDayanak(y, yeni));
      if (yer) {
        kullanilan.add(yer);
        m.set(b.id, { anahtar, yeni, yer, ayni: true });
      } else acikta.push({ b, anahtar });
    }
  }
  const son = baslangic ?? k;
  /** aynı yerdeki eski hal; yeri değişmişse nesnede tek aday kaldıysa o */
  const eskisi = (b: Bulgu, l: IsaretYeri[], rakip: number) => {
    const aday = l.filter((y) => y.nesne === b.nesneId && !kullanilan.has(y));
    const y = aday.find((x) => x.yer === d.get(b.id)!.yer) ?? (aday.length === 1 && rakip === 1 ? aday[0] : undefined);
    if (y) kullanilan.add(y);
    return y;
  };
  for (const { b, anahtar } of acikta)
    m.set(b.id, { anahtar, yeni: d.get(b.id)!, yer: eskisi(b, son[anahtar].yerler!, acikta.filter((x) => x.anahtar === anahtar && x.b.nesneId === b.nesneId).length), ayni: false });
  // parçası değişen bulgu yeni bir anahtar alır: aynı nesnede, aynı kuralın açıkta kalan işaretiyle eşlenir
  for (const [anahtar, karar] of Object.entries(son)) {
    if (karar.durum === 'red') continue;
    const l = (karar.yerler ?? []).filter((y) => !y.red && !kullanilan.has(y));
    if (!l.length) continue;
    const kural = kuraliNe(anahtar);
    for (const b of isaretsiz) {
      if (b.kural !== kural || m.has(b.id)) continue;
      const yer = eskisi(b, l, isaretsiz.filter((x) => x.kural === kural && x.nesneId === b.nesneId && !m.has(x.id)).length);
      if (yer) m.set(b.id, { anahtar, yeni: d.get(b.id)!, yer, ayni: false, tasinan: true });
    }
  }
  return { m, baslangic };
}
/** "<nesne>|<kural>|<özet>": nesne id'sinde | olabilir */
const kuraliNe = (a: string) => a.split('|').slice(-2)[0];
const tekille = (l: Dayanak[]) => l.filter((x, i) => l.findIndex((y) => y.nesne === x.nesne && ayniDayanak(x, y)) === i);

/** Ekrana giden işaret: saklanan yazımlar yerine yalnız bu bulgunun değişikliği */
export function gorunum(k: AppKararlari, e: Esleme): NonNullable<Bulgu['bilincli']> {
  const { yerler: _, ...karar } = k[e.anahtar];
  const ozet = dayanakOzeti(e.yeni);
  if (e.ayni) return { ...karar, ozet, ...(e.yer?.red ? { durum: 'red' as const } : {}), onay: e.yer?.onay ?? karar.onay };
  return { ...karar, ozet, durum: karar.durum === 'red' ? 'red' : 'bekliyor', degisim: { eski: e.yer && { nesne: e.yer.nesne, yer: e.yer.yer, metin: e.yer.metin, tanimlar: e.yer.tanimlar, ozellik: e.yer.ozellik }, yeni: e.yeni, onayliydi: karar.durum === 'onayli' }, onay: e.yer?.onay ?? karar.onay };
}

const yersiz = (k: AppKararlari, anahtar: string, cik: (y: IsaretYeri) => boolean): AppKararlari => {
  const karar = k[anahtar];
  if (!karar?.yerler) return k;
  const yerler = karar.yerler.filter((y) => !cik(y));
  const { [anahtar]: _, ...kalan } = k;
  return yerler.length ? { ...kalan, [anahtar]: { ...karar, yerler } } : kalan;
};

/** Onaylayanın kararı, gördüğü yazım için geçerlidir */
export function kararla(k: AppKararlari, b: Bulgu, e: Esleme, sonuc: 'onayli' | 'red', onay: NonNullable<Karar['onay']>): AppKararlari {
  const karar = k[e.anahtar];
  const yeni: IsaretYeri = { ...e.yeni, onay, ...(sonuc === 'red' ? { red: true as const } : {}) };
  if (e.tasinan) return { ...yersiz(k, e.anahtar, (y) => y === e.yer), [karariAnahtari(b.nesneId, b)]: { ...karar, kapsam: 'nesne', durum: sonuc, onay, yerler: [e.yeni] } };
  if (e.ayni && karar.durum !== 'onayli') return { ...k, [e.anahtar]: { ...karar, durum: sonuc, onay } };
  const yerler = (karar.yerler ?? []).filter((y) => y !== e.yer);
  // ilk onayı bekleyen işarette karar işaretin tamamına verilir
  if (karar.durum !== 'onayli') return { ...k, [e.anahtar]: { ...karar, durum: sonuc, onay, yerler: [...yerler, e.yeni] } };
  return { ...k, [e.anahtar]: { ...karar, yerler: [...yerler, yeni] } };
}

export function isaretKoy(k: AppKararlari, s: Sonuc, b: Bulgu, karar: Karar): AppKararlari {
  const nesneAnahtari = karariAnahtari(b.nesneId, b);
  const appAnahtari = karariAnahtari(null, b);
  let yeni = isaretKaldir(k, s, b, karar.kapsam);
  if (karar.kapsam === 'nesne') yeni = yersiz(yeni, appAnahtari, (y) => y.nesne === b.nesneId);
  const yerler = tekille(s.bulgular.filter((x) => x.kural === b.kural && x.anahtar === b.anahtar && (karar.kapsam === 'app' || x.nesneId === b.nesneId)).map((x) => dayanak(s, x)));
  return { ...yeni, [karar.kapsam === 'app' ? appAnahtari : nesneAnahtari]: { ...karar, yerler } };
}

/** kapsam verilirse yalnız yeni işaretin gölgeleyeceği eski işaret silinir */
export function isaretKaldir(k: AppKararlari, s: Sonuc, b: Bulgu, kapsam?: Karar['kapsam']): AppKararlari {
  const e = esle(s, k).m.get(b.id);
  let yeni = { ...k };
  if (e?.tasinan) yeni = yersiz(yeni, e.anahtar, (y) => y === e.yer);
  delete yeni[karariAnahtari(b.nesneId, b)];
  if (kapsam !== 'nesne') delete yeni[karariAnahtari(null, b)];
  return yeni;
}
