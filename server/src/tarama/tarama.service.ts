import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as path from 'path';
import type { AppConfig, OrtamConfig, TaramaConfig } from '../config';
import { denetle, karariAnahtari, VARSAYILAN_AYAR, VARSAYILAN_LIMIT } from '../kural/denetle';
import { KURAL, SINIF } from '../kural/katalog';
import { QlikKaynagi } from '../qlik/engine';
import type { AppKaydi, Kaynak } from '../qlik/kaynak';
import { MockKaynak } from '../qlik/mock';
import type { AppListesi, AppOzet, AramaDizini, AramaNesnesi, DenetimAyari, Karar, Limitler, Sayilar, Sonuc } from '../tipler';
import { ayarOku, ayarYaz, Depo, KAYIT_SURUMU, type Kararlar, type Kayit } from './depo';

export const APP_CONFIG = 'APP_CONFIG';
export const KAYNAK_FABRIKASI = 'KAYNAK_FABRIKASI';
export type KaynakFabrikasi = (o: OrtamConfig) => Kaynak;

/** Hata veren app, içeriği değişmese de bu süre sonra yeniden denenir */
const HATA_BEKLE_MS = 60 * 60_000;
/** Bellekte tutulan denetim sonucu sayısı (gerisi diskteki kayıttan yeniden hesaplanır) */
const SONUC_SAYISI = 12;

/** Saatin bir sonraki `dakika` katı. 1 sn pay: zamanlayıcı birkaç ms erken çalışırsa aynı an iki kez okunmaz. */
export function sonrakiOkuma(simdi: number, dakika: number): number {
  const p = dakika * 60_000;
  return (Math.floor((simdi + 1000) / p) + 1) * p;
}

interface AppDurumu {
  kayit: AppKaydi;
  /** diskteki son okuma */
  imza?: string;
  yukleme?: string;
  okundu?: string;
  ozet?: Pick<AppOzet, 'sayilar' | 'nesne' | 'ifade' | 'modelIsi' | 'modelHata'>;
  arama?: AramaNesnesi[];
  hata?: string;
  hataAni?: number;
  hataImza?: string;
  durum: 'bos' | 'beklemede' | 'okunuyor';
}
interface OrtamDurumu {
  cfg: OrtamConfig;
  kaynak?: Kaynak;
  depo: Depo;
  appler: Map<string, AppDurumu>;
  kararlar: Kararlar;
  kuyruk: string[];
  calisan: number;
  listeleniyor: boolean;
  sonOkuma?: string;
  hata?: string;
  uyari?: string;
  tur: { tam: number; model: number };
  surum: number;
  sonuclar: Map<string, Sonuc>;
  zamanlayici?: NodeJS.Timeout;
}

/**
 * Qlik'e giden tek yol. App listesi saatin `dakika` katlarında QRS'ten (yalnız değişen kayıtlar) okunur; app yalnız
 * ifadelerini taşıyan nesneleri değiştiyse açılır, yalnız yeniden yüklendiyse modeli yenilenir. Ekranlar önbellekten döner.
 */
@Injectable()
export class TaramaService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Tarama');
  private readonly ortamlar = new Map<string, OrtamDurumu>();
  private ayar: DenetimAyari;
  private kapandi = false;

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(KAYNAK_FABRIKASI) fabrika: KaynakFabrikasi | null,
  ) {
    this.ayar = ayarDuzelt(ayarOku(cfg.server.dataDir) ?? {});
    for (const o of cfg.ortamlar) {
      const depo = new Depo(path.join(cfg.server.dataDir, o.id));
      const st: OrtamDurumu = { cfg: o, depo, appler: new Map(), kararlar: depo.kararlar(), kuyruk: [], calisan: 0, listeleniyor: false, tur: { tam: 0, model: 0 }, surum: 1, sonuclar: new Map() };
      try {
        st.kaynak = fabrika ? fabrika(o) : o.qlik.mode === 'mock' ? new MockKaynak() : new QlikKaynagi(o.qlik);
      } catch (e) {
        st.hata = (e as Error).message;
        this.log.error(`[${o.id}] ${st.hata}`);
      }
      this.ortamlar.set(o.id, st);
    }
  }

  onModuleInit() {
    for (const st of this.ortamlar.values()) {
      void this.listele(st);
      this.kur(st);
    }
  }
  onModuleDestroy() {
    this.kapandi = true;
    for (const st of this.ortamlar.values()) clearTimeout(st.zamanlayici);
  }
  private kur(st: OrtamDurumu) {
    const d = st.cfg.tarama.dakika;
    if (!d) return;
    st.zamanlayici = setTimeout(() => {
      void this.listele(st);
      this.kur(st);
    }, sonrakiOkuma(Date.now(), d) - Date.now());
    st.zamanlayici.unref?.();
  }

  // ---------- okuma ----------
  /** App listesini okur, değişenleri kuyruğa koyar */
  async listele(st: OrtamDurumu | string): Promise<void> {
    const o = typeof st === 'string' ? this.st(st) : st;
    if (!o.kaynak || o.listeleniyor) return;
    o.listeleniyor = true;
    try {
      const { appler, uyari } = await o.kaynak.liste();
      const kapsam = appler.filter((a) => kapsamda(a, o.cfg.tarama));
      const idler = new Set(kapsam.map((a) => a.id));
      const ilk = !o.sonOkuma;
      let degisti = ilk || o.uyari !== uyari || !!o.hata;
      for (const id of o.appler.keys())
        if (!idler.has(id)) {
          o.appler.delete(id);
          o.sonuclar.delete(id);
          o.kuyruk = o.kuyruk.filter((x) => x !== id);
          degisti = true;
        }
      // kapsam dışına çıkan ya da silinen app'in önbelleği temizlenir (bilinçli işaretleri kalır)
      if (ilk) for (const id of o.depo.idler()) if (!idler.has(id)) o.depo.sil(id);
      for (const a of kapsam) {
        const d = o.appler.get(a.id);
        if (!d) {
          const k = o.depo.oku(a.id);
          const y: AppDurumu = { kayit: a, imza: k?.imza, yukleme: k?.yukleme, okundu: k?.okundu, durum: 'bos' };
          o.appler.set(a.id, y);
          if (k) this.sonucKur(o, y, k);
          degisti = true;
          await new Promise((r) => setImmediate(r));
        } else {
          if (JSON.stringify(d.kayit) !== JSON.stringify(a)) degisti = true;
          d.kayit = a;
        }
      }
      o.sonOkuma = new Date().toISOString();
      o.hata = undefined;
      o.uyari = uyari;
      const is = [...o.appler.values()].filter((d) => d.durum === 'bos' && gerekli(d)).sort((a, b) => (b.kayit.modifiedDate ?? '').localeCompare(a.kayit.modifiedDate ?? ''));
      if (is.length && !o.kuyruk.length && !o.calisan) o.tur = { tam: 0, model: 0 };
      for (const d of is) {
        d.durum = 'beklemede';
        o.kuyruk.push(d.kayit.id);
      }
      if (degisti || is.length) o.surum++;
      if (is.length) this.log.log(`[${o.cfg.id}] ${kapsam.length} app, ${is.length} değişen app sıraya alındı`);
      this.yurut(o);
    } catch (e) {
      const m = (e as Error).message;
      if (o.hata !== m) o.surum++;
      o.hata = m;
      this.log.error(`[${o.cfg.id}] App listesi okunamadı: ${m}`);
    } finally {
      o.listeleniyor = false;
    }
  }

  private yurut(o: OrtamDurumu) {
    while (!this.kapandi && o.calisan < o.cfg.tarama.paralel && o.kuyruk.length) {
      const d = o.appler.get(o.kuyruk.shift()!);
      if (!d) continue;
      o.calisan++;
      d.durum = 'okunuyor';
      o.surum++;
      void this.appOku(o, d).finally(() => {
        o.calisan--;
        d.durum = 'bos';
        o.surum++;
        this.yurut(o);
      });
    }
  }

  private async appOku(o: OrtamDurumu, d: AppDurumu) {
    const a = d.kayit; // okuma sırasında liste yenilenirse eski sürüm yazılır, app bir sonraki turda yeniden okunur
    const t0 = Date.now();
    try {
      const eski = d.imza === a.imza ? o.depo.oku(a.id) : undefined;
      const icerik = eski ? await o.kaynak!.hafif(a, eski.icerik) : await o.kaynak!.tam(a);
      // model bu kez okunamadıysa eldeki eski model bozulmaz
      if (!icerik.model && eski?.icerik.model) Object.assign(icerik, { model: eski.icerik.model });
      if (o.appler.get(a.id) !== d) return; // bu arada kapsamdan çıktı
      const k: Kayit = { surum: KAYIT_SURUMU, imza: a.imza, yukleme: a.lastReloadTime, okundu: new Date().toISOString(), icerik };
      o.depo.yaz(a.id, k);
      Object.assign(d, { imza: k.imza, yukleme: k.yukleme, okundu: k.okundu, hata: undefined, hataAni: undefined, hataImza: undefined });
      this.sonucKur(o, d, k);
      if (eski) o.tur.model++;
      else o.tur.tam++;
      this.log.log(`[${o.cfg.id}] ${a.name}: ${eski ? 'model yenilendi' : `${icerik.nesneler.length} nesne okundu`} (${Date.now() - t0} ms)${icerik.modelHata ? `; model okunamadı: ${icerik.modelHata}` : ''}`);
    } catch (e) {
      d.hata = (e as Error).message;
      d.hataAni = Date.now();
      d.hataImza = surumu(a);
      this.log.warn(`[${o.cfg.id}] ${a.name} okunamadı: ${d.hata}`);
    }
  }

  // ---------- denetim ----------
  private sonucKur(o: OrtamDurumu, d: AppDurumu, k: Kayit): Sonuc {
    const c = denetle(k.icerik, this.ayar);
    const s: Sonuc = {
      ortam: o.cfg.id, app: this.appOzeti(d), ...c, sayilar: bosSayi(),
      modelHata: k.icerik.model ? undefined : k.icerik.modelHata, modelOzet: k.icerik.model && { tablo: k.icerik.model.tablolar.length, alan: k.icerik.model.alanlar.length }, okunamayan: k.icerik.okunamayan,
    };
    this.kararIsle(o, d, s);
    o.sonuclar.delete(d.kayit.id);
    o.sonuclar.set(d.kayit.id, s);
    while (o.sonuclar.size > SONUC_SAYISI) o.sonuclar.delete(o.sonuclar.keys().next().value!);
    return s;
  }

  private kararIsle(o: OrtamDurumu, d: AppDurumu, s: Sonuc) {
    const k = o.kararlar[d.kayit.id] ?? {};
    const say = bosSayi();
    for (const b of s.bulgular) {
      b.bilincli = k[karariAnahtari(b.nesneId, b)] ?? k[karariAnahtari(null, b)];
      if (onayli(b)) say.bilincli++;
      else say[b.onem]++;
      if (bekliyor(b)) say.bekleyen++;
    }
    s.sayilar = say;
    const acik = new Set(s.bulgular.filter((b) => !onayli(b)).map((b) => b.id));
    d.ozet = { sayilar: say, nesne: s.nesneler.filter((n) => !n.grup).length, ifade: s.ifadeler.length, modelIsi: s.modelIsleri.filter((m) => m.bulgular.some((x) => acik.has(x))).length, modelHata: s.modelHata };
    d.arama = aramaNesneleri(s);
    s.app = this.appOzeti(d);
  }

  private appOzeti(d: AppDurumu): AppOzet {
    const a = d.kayit;
    return {
      id: a.id, ad: a.name, stream: a.stream?.name, sahip: a.owner?.name || a.owner?.userId, degistiren: a.degistiren, sonYukleme: tarih(a.lastReloadTime), degisti: tarih(a.modifiedDate), boyut: a.fileSize,
      okundu: d.okundu, ...d.ozet, hata: d.hata,
      durum: d.durum !== 'bos' ? d.durum : d.hata ? 'hata' : d.okundu ? 'tamam' : 'yok',
      eski: !!d.okundu && d.imza !== a.imza,
    };
  }

  // ---------- ekran ----------
  private st(id: string): OrtamDurumu {
    const st = this.ortamlar.get(id);
    if (!st) throw new Error(`Bilinmeyen ortam: ${id}`);
    return st;
  }
  surum(ortam: string) {
    return String(this.st(ortam).surum);
  }
  appler(ortam: string, gorur: (a: AppOzet) => boolean): AppListesi {
    const o = this.st(ortam);
    const appler = [...o.appler.values()].map((d) => this.appOzeti(d)).filter(gorur);
    return {
      ortam, kaynak: o.kaynak?.tur ?? 'qlik', surum: String(o.surum), hubUrl: o.cfg.qlik.hubUrl.replace(/\/+$/, '') || undefined, appler,
      tarama: {
        dakika: o.cfg.tarama.dakika, sonOkuma: o.sonOkuma, hata: o.hata, uyari: o.uyari, toplam: appler.length, sonTur: o.tur,
        kalan: appler.filter((a) => a.durum === 'beklemede' || a.durum === 'okunuyor').length, okunan: appler.filter((a) => a.durum === 'okunuyor').map((a) => a.ad),
      },
    };
  }
  /** Bütün app'lerde arama için bulgusu olan nesneler */
  arama(ortam: string, gorur: (a: AppOzet) => boolean): AramaDizini {
    const appler: AramaDizini['appler'] = {};
    for (const d of this.st(ortam).appler.values()) if (d.arama?.length && gorur(this.appOzeti(d))) appler[d.kayit.id] = d.arama;
    return { appler };
  }
  app(ortam: string, id: string): AppOzet | undefined {
    const d = this.st(ortam).appler.get(id);
    return d && this.appOzeti(d);
  }
  sonuc(ortam: string, id: string): Sonuc | undefined {
    const o = this.st(ortam);
    const d = o.appler.get(id);
    if (!d) return undefined;
    const s = o.sonuclar.get(id);
    if (s) return { ...s, app: this.appOzeti(d) };
    const k = o.depo.oku(id);
    return k && this.sonucKur(o, d, k);
  }

  /** İşareti onaylar ya da reddeder. undefined: bulgu ya da onay bekleyen işaret yok */
  onayla(ortam: string, appId: string, bulguId: string, sonuc: 'onayli' | 'red', onay: NonNullable<Karar['onay']>): Sonuc | undefined {
    const b = this.sonuc(ortam, appId)?.bulgular.find((x) => x.id === bulguId);
    return b?.bilincli && bekliyor(b) ? this.karar(ortam, appId, bulguId, { ...b.bilincli, durum: sonuc, onay }) : undefined;
  }

  /** Bulguyu bilinçli işaretler (karar) ya da işareti kaldırır (null) */
  karar(ortam: string, appId: string, bulguId: string, karar: Karar | null): Sonuc | undefined {
    const o = this.st(ortam);
    const s = this.sonuc(ortam, appId);
    const b = s?.bulgular.find((x) => x.id === bulguId);
    if (!s || !b) return undefined;
    const k = { ...(o.kararlar[appId] ?? {}) };
    // aynı bulgunun öbür kapsamdaki eski işareti yenisini gölgelemesin
    if (karar?.kapsam === 'app') delete k[karariAnahtari(b.nesneId, b)];
    if (karar) k[karariAnahtari(karar.kapsam === 'app' ? null : b.nesneId, b)] = karar;
    else {
      delete k[karariAnahtari(b.nesneId, b)];
      delete k[karariAnahtari(null, b)];
    }
    const yeni = { ...o.kararlar, [appId]: k };
    if (!Object.keys(k).length) delete yeni[appId];
    o.depo.kararYaz(yeni);
    o.kararlar = yeni;
    this.kararIsle(o, o.appler.get(appId)!, s);
    o.surum++;
    o.sonuclar.set(appId, s);
    return s;
  }

  get kuralAyari(): DenetimAyari {
    return this.ayar;
  }
  /** Ayar değişince bütün app'ler diskteki kayıttan yeniden denetlenir; Qlik'e gidilmez */
  async ayarla(x: unknown): Promise<DenetimAyari> {
    const yeni = ayarDuzelt(x);
    ayarYaz(this.cfg.server.dataDir, yeni);
    this.ayar = yeni;
    for (const o of this.ortamlar.values()) {
      o.sonuclar.clear();
      for (const d of o.appler.values()) {
        const k = o.depo.oku(d.kayit.id);
        if (k) this.sonucKur(o, d, k);
        await new Promise((r) => setImmediate(r));
      }
      o.surum++;
    }
    return this.ayar;
  }
}

const bosSayi = (): Sayilar => ({ kritik: 0, uyari: 0, bilgi: 0, cozulemedi: 0, dinamik: 0, bilincli: 0, bekleyen: 0 });
export const onayli = (b: { bilincli?: Karar }) => b.bilincli?.durum === 'onayli';
export const bekliyor = (b: { bilincli?: Karar }) => !!b.bilincli && (b.bilincli.durum ?? 'bekliyor') === 'bekliyor';

function aramaNesneleri(s: Sonuc): AramaNesnesi[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const m = new Map<string, Map<string, AramaNesnesi['b'][number]>>();
  for (const b of s.bulgular) {
    if (onayli(b)) continue;
    const l = m.get(b.nesneId) ?? new Map<string, AramaNesnesi['b'][number]>();
    const x = l.get(`${b.kural}|${b.onem}`) ?? [b.kural, b.onem, 0, 0];
    x[2]++;
    if (bekliyor(b)) x[3]++;
    m.set(b.nesneId, l.set(`${b.kural}|${b.onem}`, x));
  }
  return [...m].map(([id, l]) => ({ id, baslik: n.get(id)?.baslik ?? id, tip: n.get(id)?.tip ?? '', sayfa: n.get(id)?.sayfa, sayfaDurum: n.get(id)?.sayfaDurum, b: [...l.values()] }));
}

const tarih = (x?: string) => (x && !x.startsWith('1753') ? x : undefined);
const surumu = (a: AppKaydi) => `${a.imza}|${a.lastReloadTime ?? ''}`;

function gerekli(d: AppDurumu): boolean {
  if (d.hataAni && d.hataImza === surumu(d.kayit)) return Date.now() - d.hataAni > HATA_BEKLE_MS;
  return d.imza !== d.kayit.imza || d.yukleme !== d.kayit.lastReloadTime;
}

export function kapsamda(a: AppKaydi, t: TaramaConfig): boolean {
  const k = (l: string[], x?: string) => !!x && l.some((y) => y.toLocaleLowerCase('tr') === x.toLocaleLowerCase('tr'));
  if (k(t.appler, a.id) || k(t.appler, a.name)) return true;
  const stream = a.stream?.name;
  if (!stream) return t.yayimlanmamis;
  return !k(t.haricStreamler, stream) && (!t.streamler.length || k(t.streamler, stream));
}

/** Dışarıdan gelen ayarı doğrular; bilinmeyen kural ve geçersiz sayılar atılır */
export function ayarDuzelt(x: unknown): DenetimAyari {
  const g = (x ?? {}) as Partial<DenetimAyari>;
  const limit = { ...VARSAYILAN_LIMIT };
  for (const k of Object.keys(limit) as (keyof Limitler)[]) {
    const v = Number(g.limit?.[k]);
    if (Number.isFinite(v) && v >= 1) limit[k] = Math.floor(v);
  }
  // D11 1.5'te varsayılan olarak kapandı; o sürümden önce kaydedilmiş ayarda (kayitBoyut sınırı yok) da kapatılır
  const kapali = !Array.isArray(g.kapali) ? VARSAYILAN_AYAR.kapali : g.limit?.kayitBoyut === undefined ? [...new Set([...g.kapali, ...VARSAYILAN_AYAR.kapali])] : g.kapali;
  const onem: DenetimAyari['onem'] = {};
  for (const [k, v] of Object.entries(g.onem ?? {})) if (KURAL.has(k) && !SINIF.has(k) && ['kritik', 'uyari', 'bilgi'].includes(v)) onem[k] = v;
  return { ...VARSAYILAN_AYAR, kapali: kapali.filter((k) => KURAL.has(k) && !SINIF.has(k)), onem, limit };
}
