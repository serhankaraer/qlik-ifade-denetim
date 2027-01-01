import { APP_ALANLARI, appSirala, appUyan, BOS_SUZGEC, kucuk, ONEMLER, sifir, SINIF_ALANLARI, suzgecVar, TR, type AppAlani, type AppSuzgeci, type OnemSayisi, type SinifAlani, type Suzgec } from './suz';
import type { AppOzet, AramaDizini, AramaNesnesi, Kural } from './tipler';

/**
 * Bütün app'lerin bulguları sütun sütun: her alanın farklı değerleri bir kez numaralandırılır (Qlik'in sembol tablosu gibi), satırlar
 * yalnız numara taşır. Süzgeç değişince satırların üstünden bir kez geçilir; 1.000 app ve 200 bin satırda birkaç milisaniye sürer.
 */
type Alan = SinifAlani | 'kural' | 'tip';
const ALANLAR: Alan[] = [...SINIF_ALANLARI, 'kural', 'tip'];
const TIP = ALANLAR.indexOf('tip');
const KURAL = ALANLAR.indexOf('kural');
interface Indeks {
  kural: Map<string, Kural>;
  /** alan başına değer adları; 0 "değeri yok" */
  sembol: string[][];
  /** alan başına satırın değer numarası */
  sutun: Uint16Array[];
  /** satırın bulgu ve onay bekleyen sayısı */
  say: Uint32Array;
  bekleyen: Uint32Array;
  nesneler: { x: AramaNesnesi; metin: string; baslikSirasi: number }[];
  /** nesnenin ilk satırı; son öğe toplam satır */
  ilkSatir: Uint32Array;
  /** app → nesne aralığı */
  app: Map<string, [number, number]>;
}
const ONBELLEK = new WeakMap<AramaDizini, Indeks>();

function indeksle(d: AramaDizini, kural: Map<string, Kural>): Indeks {
  const eski = ONBELLEK.get(d);
  if (eski?.kural === kural) return eski;
  const nesneler: Indeks['nesneler'] = [];
  const app: Indeks['app'] = new Map();
  for (const [id, l] of Object.entries(d.appler)) {
    app.set(id, [nesneler.length, nesneler.length + l.length]);
    for (const x of l) nesneler.push({ x, metin: kucuk([x.baslik, x.sayfa, x.id].join(' ')), baslikSirasi: 0 });
  }
  const basliklar = new Map([...new Set(nesneler.map((n) => n.x.baslik))].sort(TR.compare).map((b, i) => [b, i]));
  const toplam = nesneler.reduce((t, n) => t + n.x.b.length, 0);
  const sembol = ALANLAR.map(() => ['']);
  const numara = ALANLAR.map(() => new Map<unknown, number>([[undefined, 0]]));
  const sutun = ALANLAR.map(() => new Uint16Array(toplam));
  const say = new Uint32Array(toplam);
  const bekleyen = new Uint32Array(toplam);
  const ilkSatir = new Uint32Array(nesneler.length + 1);
  let s = 0;
  nesneler.forEach((n, i) => {
    n.baslikSirasi = basliklar.get(n.x.baslik)!;
    ilkSatir[i] = s;
    for (const [k, onem, adet, bek, oncelik, fayda, kolaylik] of n.x.b) {
      const v: Record<Alan, unknown> = { onem, tur: kural.get(k)?.tur, fayda, kolaylik, oncelik, kural: k, tip: n.x.tip };
      ALANLAR.forEach((a, j) => {
        let no = numara[j].get(v[a]);
        if (no === undefined) {
          no = sembol[j].push(String(v[a])) - 1;
          numara[j].set(v[a], no);
        }
        sutun[j][s] = no;
      });
      say[s] = adet;
      bekleyen[s++] = bek;
    }
  });
  ilkSatir[nesneler.length] = s;
  const ix = { kural, sembol, sutun, say, bekleyen, nesneler, ilkSatir, app };
  ONBELLEK.set(d, ix);
  return ix;
}

/** Süzgecin numaralara çevrilmiş hali */
function hazirla(ix: Indeks, f: Suzgec) {
  const q = kucuk(f.q.trim());
  const maske = ALANLAR.map((a, j) => {
    const secili = (f[a] as unknown[]).map(String);
    return secili.length ? Uint8Array.from(ix.sembol[j], (v, i) => (i && secili.includes(v) ? 1 : 0)) : undefined;
  });
  return { q, maske, etkin: ALANLAR.map((_, j) => j).filter((j) => maske[j]), kuralda: ix.sembol[KURAL].map((k) => !q || kucuk(`${k} ${ix.kural.get(k)?.ad}`).includes(q)) };
}

export interface AramaSatiri {
  app: AppOzet;
  nesne: AramaNesnesi;
  b: AramaNesnesi['b'];
  sayi: OnemSayisi;
  /** 1. öncelikli bulgu sayısı */
  hemen: number;
  /** nesne adının Türkçe sırası */
  baslikSirasi: number;
}
const ekle = (sayi: OnemSayisi, b: AramaNesnesi['b'][number], f: Suzgec) => {
  const n = f.bekleyen ? b[3] : b[2];
  sayi[b[1]] += n;
  return b[4] === 1 ? n : 0;
};
/** Süzgece uyan nesneler; appler sol panelin süzgecinden geçmiş listedir. enCok: yalnız uyan var mı diye bakılırken 1 */
export function dizinSuz(d: AramaDizini, appler: AppOzet[], f: Suzgec, kural: Map<string, Kural>, enCok = Infinity): AramaSatiri[] {
  const ix = indeksle(d, kural);
  const { q, maske, etkin, kuralda } = hazirla(ix, f);
  const out: AramaSatiri[] = [];
  for (const app of appler) {
    const [bas, son] = ix.app.get(app.id) ?? [0, 0];
    for (let i = bas; i < son; i++) {
      const { x, metin, baslikSirasi } = ix.nesneler[i];
      const adda = !q || metin.includes(q);
      const ilk = ix.ilkSatir[i];
      let r: AramaSatiri | undefined;
      for (let s = ilk; s < ix.ilkSatir[i + 1]; s++) {
        if ((!adda && !kuralda[ix.sutun[KURAL][s]]) || (f.bekleyen && !ix.bekleyen[s]) || etkin.some((j) => !maske[j]![ix.sutun[j][s]])) continue;
        r ??= { app, nesne: x, b: [], sayi: sifir(), hemen: 0, baslikSirasi };
        r.b.push(x.b[s - ilk]);
        r.hemen += ekle(r.sayi, x.b[s - ilk], f);
      }
      if (r && out.push(r) >= enCok) return out;
    }
  }
  return out;
}
/** En çok kritik bulgusu olan önce */
export const dizinSirala = (l: AramaSatiri[]) =>
  [...l].sort((a, b) => {
    for (const o of ONEMLER) if (a.sayi[o] !== b.sayi[o]) return b.sayi[o] - a.sayi[o];
    return a.baslikSirasi - b.baslikSirasi;
  });

/**
 * "kural:A1" → bulgu, "tip:kpi" → nesne, "stream:X" → app sayısı. Tek geçiş: satır hiçbir alanın seçimine aykırı değilse bütün
 * alanlara, yalnız bir alanınkine aykırıysa yalnız o alana değer verir.
 */
export function dizinSay(d: AramaDizini, tumu: AppOzet[], suz: AppSuzgeci, f: Suzgec, kural: Map<string, Kural>): Map<string, number> {
  const ix = indeksle(d, kural);
  const { q, maske, etkin, kuralda } = hazirla(ix, f);
  const sayac = ix.sembol.map((l) => new Uint32Array(l.length));
  const goruldu = ix.sembol.map((l) => new Uint8Array(l.length));
  const m = new Map<string, number>();
  const appDegeri = (a: AppOzet, k: AppAlani) => (k === 'app' ? a.ad : a[k]);
  const appSay = (a: AppOzet, k: AppAlani) => {
    const v = appDegeri(a, k);
    if (v) m.set(`${k}:${v}`, (m.get(`${k}:${v}`) ?? 0) + 1);
  };
  const bulguSuzgeci = suzgecVar(f);
  for (const app of appUyan(tumu, { ...suz, stream: [], app: [], sahip: [], degistiren: [] })) {
    const aykiri = APP_ALANLARI.filter((k) => suz[k].length && !suz[k].includes(appDegeri(app, k) ?? ''));
    if (aykiri.length > 1) continue;
    let uyanVar = !bulguSuzgeci;
    const [bas, son] = ix.app.get(app.id) ?? [0, 0];
    for (let i = bas; i < son; i++) {
      const adda = !q || ix.nesneler[i].metin.includes(q);
      let tipte = false;
      for (let s = ix.ilkSatir[i]; s < ix.ilkSatir[i + 1]; s++) {
        if ((!adda && !kuralda[ix.sutun[KURAL][s]]) || (f.bekleyen && !ix.bekleyen[s])) continue;
        let n = 0;
        let hangi = -1;
        for (const j of etkin) if (!maske[j]![ix.sutun[j][s]] && ++n && (hangi = j) >= 0 && n > 1) break;
        if (!n) uyanVar = true;
        if (n + aykiri.length > 1 || (aykiri.length && !n)) continue;
        const adet = f.bekleyen ? ix.bekleyen[s] : ix.say[s];
        for (let j = n ? hangi : 0; j < (n ? hangi + 1 : ALANLAR.length); j++) {
          const v = ix.sutun[j][s];
          goruldu[j][v] = 1;
          if (j !== TIP) sayac[j][v] += adet;
          else if (!tipte) {
            sayac[j][v]++;
            tipte = true;
          }
        }
      }
    }
    if (uyanVar) for (const k of aykiri.length ? aykiri : APP_ALANLARI) appSay(app, k);
  }
  ALANLAR.forEach((a, j) => ix.sembol[j].forEach((v, no) => no && goruldu[j][no] && m.set(`${a}:${v}`, sayac[j][no])));
  return m;
}

export interface HataTuru {
  kural: Kural;
  sayi: OnemSayisi;
  hemen: number;
  app: number;
  nesne: number;
}
/** Hata türü başına: kaç app'te, kaç nesnede, kaç kez */
export function dizinKurallari(l: AramaSatiri[], f: Suzgec, kural: Map<string, Kural>): HataTuru[] {
  const m = new Map<string, HataTuru & { sonApp?: AppOzet; sonNesne?: AramaNesnesi }>();
  // satırlar app'e göre sıralı gelir
  for (const r of l)
    for (const b of r.b) {
      let g = m.get(b[0]);
      if (!g) m.set(b[0], (g = { kural: kural.get(b[0])!, sayi: sifir(), hemen: 0, app: 0, nesne: 0 }));
      g.hemen += ekle(g.sayi, b, f);
      if (g.sonApp !== r.app) g.app++;
      if (g.sonNesne !== r.nesne) g.nesne++;
      g.sonApp = r.app;
      g.sonNesne = r.nesne;
    }
  return [...m.values()].map(({ sonApp: _, sonNesne: __, ...g }) => g).sort((a, b) => ONEMLER.reduce((t, o) => t || b.sayi[o] - a.sayi[o], 0));
}
export interface AppSayisi {
  nesne: number;
  hemen: number;
  bekleyen: number;
  sayi: OnemSayisi;
}
export function dizinAppleri(l: AramaSatiri[]): Map<string, AppSayisi> {
  const m = new Map<string, AppSayisi>();
  for (const r of l) {
    let g = m.get(r.app.id);
    if (!g) m.set(r.app.id, (g = { nesne: 0, hemen: 0, bekleyen: 0, sayi: sifir() }));
    g.nesne++;
    for (const b of r.b) g.bekleyen += b[3];
    g.hemen += r.hemen;
    for (const o of ONEMLER) g.sayi[o] += r.sayi[o];
  }
  return m;
}

/**
 * App listesine uygulanabilen süzgeç. Açık app'in arama kutusu ifade metninde de arar; dizinde ifade metni yoktur, bu yüzden
 * öbür app'lere uygulanmaz. Onaylı bilinçliler dizinin sayılarına zaten girmez.
 */
export const listeSuzgeci = (f: Suzgec, appAcik: boolean): Suzgec => ({ ...f, q: appAcik ? '' : f.q, onayliHaric: BOS_SUZGEC.onayliHaric });

export interface SuzulmusListe {
  /** süzgece uyan app'ler, sayıları süzgece göre */
  appler: AppOzet[];
  /** uyan nesneler */
  satirlar: AramaSatiri[];
  say: Map<string, AppSayisi>;
}
/** Sol listenin ve "Tüm app'ler" ekranının ortak listesi. Dizin gelene kadar app özetindeki sayılar kullanılır */
export function listeSuz(d: AramaDizini | undefined, tumu: AppOzet[], suz: AppSuzgeci, f: Suzgec, kural: Map<string, Kural>): SuzulmusListe {
  const uyan = appUyan(tumu, suz);
  if (!d) return { appler: appSirala(uyan, suz.sira), satirlar: [], say: new Map() };
  const satirlar = dizinSuz(d, uyan, f, kural);
  const say = dizinAppleri(satirlar);
  if (!suzgecVar(f)) return { appler: appSirala(uyan, suz.sira), satirlar, say };
  const appler = uyan.flatMap((a) => { const x = say.get(a.id); return x ? [{ ...a, sayilar: { ...x.sayi, bekleyen: x.bekleyen, bilincli: a.sayilar?.bilincli ?? 0 } }] : []; });
  return { appler: appSirala(appler, suz.sira), satirlar, say };
}
