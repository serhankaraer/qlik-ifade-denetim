import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as path from 'path';
import type { AppConfig, OrtamConfig, TaramaConfig } from '../config';
import { QlikGorusu, qlikKimligi, type Gorus } from '../auth/qlik-gorus';
import { VARSAYILAN_AYAR, VARSAYILAN_LIMIT } from '../kural/denetle';
import { KURAL, SINIF } from '../kural/katalog';
import { QlikKaynagi } from '../qlik/engine';
import type { AppKaydi, Kaynak } from '../qlik/kaynak';
import { MockKaynak } from '../qlik/mock';
import type { AdayApp, AppListesi, AppOzet, AramaDizini, AramaNesnesi, DenetimAyari, IfadeAramaIstegi, IfadeAramaSonucu, Karar, Limitler, Sayilar, Sonuc } from '../tipler';
import { esle, gorunum, isaretKaldir, isaretKoy, kararla, type AppKararlari } from './isaret';
import { Arayici } from './arayici';
import { Denetci } from './denetci';
import type { Deneme, HamSonuc } from './denetim-isi';
import { ayarOku, ayarYaz, Depo, KAYIT_SURUMU, type Kararlar, type Kayit } from './depo';

export const APP_CONFIG = 'APP_CONFIG';
export const KAYNAK_FABRIKASI = 'KAYNAK_FABRIKASI';
export type KaynakFabrikasi = (o: OrtamConfig) => Kaynak;

/** Hata veren app, içeriği değişmese de bu süre sonra yeniden denenir */
const HATA_BEKLE_MS = 60 * 60_000;
/** Bellekte tutulan denetim sonucu sayısı (gerisi diskten okunur) */
const SONUC_SAYISI = 12;
/** İsteyerek okunan yayımlanmamış app bu süre yeniden okunmazsa listeden düşer */
const ISTEK_MS = 7 * 24 * 3600_000;
/** Bir kullanıcı isteği app listesini bu süreden sık okutmaz */
const LISTE_ARA_MS = 15_000;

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
  /** yayımlanmamış app, isteyerek eklendi */
  istek?: boolean;
  /** değişmemiş olsa da baştan okunur */
  zorla?: boolean;
}
interface OrtamDurumu {
  cfg: OrtamConfig;
  kaynak?: Kaynak;
  depo: Depo;
  appler: Map<string, AppDurumu>;
  kararlar: Kararlar;
  istekler: Record<string, string>;
  /** taranmayan yayımlanmamış app'ler */
  yayimsiz: Map<string, AppKaydi>;
  kuyruk: string[];
  calisan: number;
  /** arka planda denetlenen app sayısı */
  hesap: number;
  listeleniyor: boolean;
  sonOkuma?: string;
  hata?: string;
  uyari?: string;
  tur: { tam: number; model: number };
  surum: number;
  sonuclar: Map<string, Sonuc>;
  gorus: QlikGorusu;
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
  private readonly denetci = new Denetci();
  private readonly arayici = new Arayici();
  private ayar: DenetimAyari;
  private kapandi = false;

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(KAYNAK_FABRIKASI) fabrika: KaynakFabrikasi | null,
  ) {
    this.ayar = ayarDuzelt(ayarOku(cfg.server.dataDir) ?? {});
    for (const o of cfg.ortamlar) {
      const depo = new Depo(path.join(cfg.server.dataDir, o.id));
      const st: OrtamDurumu = { cfg: o, depo, appler: new Map(), kararlar: depo.kararlar(), istekler: depo.istekler(), yayimsiz: new Map(), kuyruk: [], calisan: 0, hesap: 0, listeleniyor: false, tur: { tam: 0, model: 0 }, surum: 1, sonuclar: new Map(), gorus: new QlikGorusu(async (user) => {
        if (!st.kaynak) throw new Error(st.hata);
        return st.kaynak.kullaniciAppleri(qlikKimligi(user, cfg.auth.qlikDizini));
      }) };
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
  async onModuleDestroy() {
    this.kapandi = true;
    for (const st of this.ortamlar.values()) clearTimeout(st.zamanlayici);
    await Promise.all([this.denetci.kapat(), this.arayici.kapat()]);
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
      const taranan = new Set(appler.filter((a) => kapsamda(a, o.cfg.tarama)).map((a) => a.id));
      o.yayimsiz = new Map(appler.filter((a) => !a.stream?.name && !taranan.has(a.id)).map((a) => [a.id, a]));
      this.istekTemizle(o);
      const kapsam = appler.filter((a) => taranan.has(a.id) || (o.yayimsiz.has(a.id) && o.istekler[a.id]));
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
          const y: AppDurumu = { kayit: a, imza: k?.imza, yukleme: k?.yukleme, okundu: k?.okundu, durum: 'bos', istek: !taranan.has(a.id) || undefined };
          o.appler.set(a.id, y);
          if (k) this.hesapla(o, y);
          degisti = true;
          await new Promise((r) => setImmediate(r));
        } else {
          if (JSON.stringify(d.kayit) !== JSON.stringify(a)) degisti = true;
          d.kayit = a;
          d.istek = !taranan.has(a.id) || undefined;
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
    const zorla = d.zorla;
    d.zorla = undefined;
    const a = d.kayit; // okuma sırasında liste yenilenirse eski sürüm yazılır, app bir sonraki turda yeniden okunur
    const t0 = Date.now();
    try {
      const eski = !zorla && d.imza === a.imza ? o.depo.oku(a.id) : undefined;
      const icerik = eski ? await o.kaynak!.hafif(a, eski.icerik) : await o.kaynak!.tam(a);
      // model bu kez okunamadıysa eldeki eski model bozulmaz
      if (!icerik.model && eski?.icerik.model) Object.assign(icerik, { model: eski.icerik.model });
      if (o.appler.get(a.id) !== d) return; // bu arada kapsamdan çıktı
      const k: Kayit = { surum: KAYIT_SURUMU, imza: a.imza, yukleme: a.lastReloadTime, okundu: new Date().toISOString(), icerik };
      o.depo.yaz(a.id, k);
      let ayar: DenetimAyari;
      let c: HamSonuc | undefined;
      do c = await this.denetci.calistir({ dir: o.depo.dir, id: a.id, okundu: k.okundu, ayar: (ayar = this.ayar) }, !!zorla);
      while (ayar !== this.ayar);
      if (!c) throw new Error('Okunan kayıt diskten geri okunamadı');
      if (o.appler.get(a.id) !== d) return;
      Object.assign(d, { imza: k.imza, yukleme: k.yukleme, okundu: k.okundu, hata: undefined, hataAni: undefined, hataImza: undefined });
      this.sonucKur(o, d, c, !!zorla || o.sonuclar.has(a.id));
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
  /** sakla: arka plan işleri, ekranda bakılan app'leri bellekten düşürmez */
  private sonucKur(o: OrtamDurumu, d: AppDurumu, c: HamSonuc, sakla: boolean): Sonuc {
    const s: Sonuc = { ortam: o.cfg.id, app: this.appOzeti(d), ...c, sayilar: bosSayi() };
    this.kararIsle(o, d, s);
    if (!sakla) return s;
    o.sonuclar.delete(d.kayit.id);
    o.sonuclar.set(d.kayit.id, s);
    while (o.sonuclar.size > SONUC_SAYISI) o.sonuclar.delete(o.sonuclar.keys().next().value!);
    return s;
  }

  private kararIsle(o: OrtamDurumu, d: AppDurumu, s: Sonuc) {
    const { m, baslangic } = esle(s, o.kararlar[d.kayit.id] ?? {});
    if (baslangic) this.kararYaz(o, d.kayit.id, baslangic);
    const k = o.kararlar[d.kayit.id] ?? {};
    const say = bosSayi();
    for (const b of s.bulgular) {
      const e = m.get(b.id);
      b.bilincli = e && gorunum(k, e);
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
      eski: !!d.okundu && (d.imza !== a.imza || (!!d.istek && d.yukleme !== a.lastReloadTime)),
      yayimsiz: !a.stream?.name || undefined, istek: d.istek,
    };
  }

  // ---------- ekran ----------
  private st(id: string): OrtamDurumu {
    const st = this.ortamlar.get(id);
    if (!st) throw new Error(`Bilinmeyen ortam: ${id}`);
    return st;
  }
  /** Kullanıcının Qlik'te kendi yetkisiyle gördüğü app'ler */
  gorus(ortam: string, user: string): Promise<Gorus> {
    return this.st(ortam).gorus.al(user);
  }
  surum(ortam: string) {
    return String(this.st(ortam).surum);
  }
  appler(ortam: string, gorur: Gorur): AppListesi {
    const o = this.st(ortam);
    const appler = [...o.appler.values()].map((d) => this.appOzeti(d)).filter(gorur);
    return {
      ortam, kaynak: o.kaynak?.tur ?? 'qlik', surum: String(o.surum), hubUrl: o.cfg.qlik.hubUrl.replace(/\/+$/, '') || undefined, appler,
      tarama: {
        dakika: o.cfg.tarama.dakika, sonOkuma: o.sonOkuma, hesaplanan: o.hesap || undefined, hata: o.hata, uyari: o.uyari, toplam: appler.length, sonTur: o.tur,
        kalan: appler.filter((a) => a.durum === 'beklemede' || a.durum === 'okunuyor').length, okunan: appler.filter((a) => a.durum === 'okunuyor').map((a) => a.ad),
      },
    };
  }
  /** Bütün app'lerde arama için bulgusu olan nesneler */
  arama(ortam: string, gorur: Gorur): AramaDizini {
    const appler: AramaDizini['appler'] = {};
    for (const d of this.st(ortam).appler.values()) if (d.arama?.length && gorur(this.appOzeti(d))) appler[d.kayit.id] = d.arama;
    return { appler };
  }
  /** İfadelerde arama: yalnız kullanıcının gördüğü app'lere bakılır, değer listeleri de onlardan gelir */
  ifadeAra(ortam: string, gorur: Gorur, istek: IfadeAramaIstegi): Promise<IfadeAramaSonucu> {
    const o = this.st(ortam);
    const appler = [...o.appler.values()].map((d) => this.appOzeti(d)).filter(gorur).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map(({ id, ad, stream, sahip, degistiren, okundu }) => ({ id, ad, stream, sahip, degistiren, okundu }));
    return this.arayici.ara({ dir: o.depo.dir, ayar: this.ayar, appler, istek });
  }
  app(ortam: string, id: string, gorur: Gorur): AppOzet | undefined {
    const d = this.st(ortam).appler.get(id);
    const a = d && this.appOzeti(d);
    return a && gorur(a) ? a : undefined;
  }
  /** Taranmayan yayımlanmamış app'lerden kullanıcının görebildikleri; en son değişen önce */
  adaylar(ortam: string, gorur: Gorur): AdayApp[] {
    return [...this.st(ortam).yayimsiz.values()]
      .filter((a) => gorur(adayOzeti(a)))
      .map((a) => ({ id: a.id, ad: a.name, sahip: a.owner?.name || a.owner?.userId, degisti: tarih(a.modifiedDate), sonYukleme: tarih(a.lastReloadTime) }))
      .sort((a, b) => (b.degisti ?? '').localeCompare(a.degisti ?? ''));
  }

  /** App'i sırayı beklemeden baştan okutur; listede olmayan yayımlanmamış app'i de ekler. false: app yok ya da görülemez */
  okut(ortam: string, id: string, gorur: Gorur): boolean {
    const o = this.st(ortam);
    let d = o.appler.get(id);
    const y = o.yayimsiz.get(id);
    if (d ? !gorur(this.appOzeti(d)) : !y || !gorur(adayOzeti(y))) return false;
    if (!d) o.appler.set(id, (d = { kayit: y!, durum: 'bos', istek: true }));
    if (d.istek) {
      o.istekler = { ...o.istekler, [id]: new Date().toISOString() };
      o.depo.istekYaz(o.istekler);
    }
    if (d.durum !== 'bos') {
      // sıradaysa öne alınır; okunuyorsa ya da liste tazeleniyorsa o okumanın sonucu gelir
      if (o.kuyruk.includes(id)) {
        d.zorla = true;
        o.kuyruk = o.kuyruk.filter((x) => x !== id);
        o.kuyruk.unshift(id);
      }
      return true;
    }
    d.zorla = true;
    d.durum = 'beklemede';
    o.surum++;
    const is = d;
    // değişiklik zamanı tazelenmezse app bir sonraki turda boşuna yeniden okunur
    const taze = o.sonOkuma && Date.now() - Date.parse(o.sonOkuma) < LISTE_ARA_MS;
    void (taze ? Promise.resolve() : this.listele(o)).then(() => {
      if (o.appler.get(id) !== is) return;
      o.kuyruk.unshift(id);
      this.yurut(o);
    });
    return true;
  }
  private istekTemizle(o: OrtamDurumu) {
    const l = Object.entries(o.istekler).filter(([id, z]) => o.yayimsiz.has(id) && Date.now() - Date.parse(z) < ISTEK_MS);
    if (l.length === Object.keys(o.istekler).length) return;
    o.istekler = Object.fromEntries(l);
    o.depo.istekYaz(o.istekler);
  }

  /** Yapıştırılan ifadeyi app'in değişkenleri, modeli ve öteki ifadeleriyle denetler. Qlik'e gidilmez, sonuç saklanmaz */
  async dene(ortam: string, id: string, x: Deneme): Promise<Sonuc | undefined> {
    const o = this.st(ortam);
    const d = o.appler.get(id);
    if (!d?.okundu) return undefined;
    const c = await this.denetci.calistir({ dir: o.depo.dir, id, okundu: d.okundu, ayar: this.ayar, dene: x }, true);
    return c && { ortam, app: this.appOzeti(d), ...c, sayilar: bosSayi() };
  }

  async sonuc(ortam: string, id: string): Promise<Sonuc | undefined> {
    const o = this.st(ortam);
    const d = o.appler.get(id);
    const s = d && (await this.sonucAl(o, d, true));
    return s && { ...s, app: this.appOzeti(d) };
  }
  /** Bellekteki sonuç; yoksa diskteki, o da yoksa yeniden hesaplanan. undefined: app okunmadı ya da bu arada kapsamdan çıktı */
  private async sonucAl(o: OrtamDurumu, d: AppDurumu, acele: boolean): Promise<Sonuc | undefined> {
    const id = d.kayit.id;
    while (d.okundu && o.appler.get(id) === d) {
      const s = o.sonuclar.get(id);
      if (s) {
        // en son bakılan en sona: bellekten önce ötekiler düşer
        o.sonuclar.delete(id);
        o.sonuclar.set(id, s);
        return s;
      }
      const { okundu } = d;
      const { ayar } = this;
      const c = await this.denetci.calistir({ dir: o.depo.dir, id, okundu, ayar }, acele);
      if (!c) return undefined;
      // beklerken app yeniden okunduysa, ayar değiştiyse ya da başka istek sonucu koyduysa baştan bakılır
      if (d.okundu === okundu && this.ayar === ayar && o.appler.get(id) === d && !o.sonuclar.has(id)) return this.sonucKur(o, d, c, acele);
    }
    return undefined;
  }
  /** Sayıları olmayan app'leri arka planda denetler; ekranda bekleyen isteklerin önüne geçmez */
  private hesapla(o: OrtamDurumu, d: AppDurumu) {
    o.hesap++;
    void this.sonucAl(o, d, false)
      .catch((e: Error) => {
        d.hata = e.message;
        this.log.warn(`[${o.cfg.id}] ${d.kayit.name} denetlenemedi: ${e.message}`);
      })
      .finally(() => {
        o.hesap--;
        o.surum++;
      });
  }

  /** İşareti onaylar ya da reddeder. undefined: bulgu ya da onay bekleyen işaret yok · degisti: onaylayanın gördüğü yazım artık farklı */
  async onayla(ortam: string, appId: string, bulguId: string, sonuc: 'onayli' | 'red', onay: NonNullable<Karar['onay']>, ozet?: string): Promise<Sonuc | 'degisti' | undefined> {
    const o = this.st(ortam);
    const s = await this.sonuc(ortam, appId);
    const b = s?.bulgular.find((x) => x.id === bulguId);
    if (!s || !b?.bilincli || !bekliyor(b)) return undefined;
    if (ozet && ozet !== b.bilincli.ozet) return 'degisti';
    const k = o.kararlar[appId];
    return this.kararSonucu(o, s, kararla(k, b, esle(s, k).m.get(b.id)!, sonuc, onay));
  }

  /** Bulguyu bilinçli işaretler (karar) ya da işareti kaldırır (null) */
  async karar(ortam: string, appId: string, bulguId: string, karar: Karar | null): Promise<Sonuc | undefined> {
    const o = this.st(ortam);
    const s = await this.sonuc(ortam, appId);
    const b = s?.bulgular.find((x) => x.id === bulguId);
    if (!s || !b) return undefined;
    const k = o.kararlar[appId] ?? {};
    return this.kararSonucu(o, s, karar ? isaretKoy(k, s, b, karar) : isaretKaldir(k, s, b));
  }
  private kararSonucu(o: OrtamDurumu, s: Sonuc, k: AppKararlari): Sonuc {
    const id = s.app.id;
    this.kararYaz(o, id, k);
    this.kararIsle(o, o.appler.get(id)!, s);
    o.surum++;
    o.sonuclar.set(id, s);
    return s;
  }
  private kararYaz(o: OrtamDurumu, appId: string, k: AppKararlari) {
    const { [appId]: _, ...yeni } = o.kararlar;
    if (Object.keys(k).length) yeni[appId] = k;
    o.depo.kararYaz(yeni);
    o.kararlar = yeni;
  }

  get kuralAyari(): DenetimAyari {
    return this.ayar;
  }
  /** Ayar değişince bütün app'ler diskteki kayıttan arka planda yeniden denetlenir; Qlik'e gidilmez */
  ayarla(x: unknown): DenetimAyari {
    const yeni = ayarDuzelt(x);
    ayarYaz(this.cfg.server.dataDir, yeni);
    this.ayar = yeni;
    for (const o of this.ortamlar.values()) {
      o.sonuclar.clear();
      for (const d of o.appler.values()) if (d.okundu) this.hesapla(o, d);
      o.surum++;
    }
    return this.ayar;
  }
}

/** Kullanıcı bu app'i görebilir mi */
export type Gorur = (a: AppOzet) => boolean;
const adayOzeti = (a: AppKaydi): AppOzet => ({ id: a.id, ad: a.name, durum: 'yok', yayimsiz: true, istek: true });

const bosSayi = (): Sayilar => ({ kritik: 0, uyari: 0, bilgi: 0, cozulemedi: 0, dinamik: 0, bilincli: 0, bekleyen: 0 });
export const onayli = (b: { bilincli?: Karar }) => b.bilincli?.durum === 'onayli';
export const bekliyor = (b: { bilincli?: Karar }) => !!b.bilincli && (b.bilincli.durum ?? 'bekliyor') === 'bekliyor';

function aramaNesneleri(s: Sonuc): AramaNesnesi[] {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const m = new Map<string, Map<string, AramaNesnesi['b'][number]>>();
  for (const b of s.bulgular) {
    if (onayli(b)) continue;
    const l = m.get(b.nesneId) ?? new Map<string, AramaNesnesi['b'][number]>();
    const anahtar = `${b.kural}|${b.onem}|${b.fayda}|${b.kolaylik}`;
    const x = l.get(anahtar) ?? (b.oncelik ? [b.kural, b.onem, 0, 0, b.oncelik, b.fayda, b.kolaylik] : [b.kural, b.onem, 0, 0]);
    x[2]++;
    if (bekliyor(b)) x[3]++;
    m.set(b.nesneId, l.set(anahtar, x));
  }
  return [...m].map(([id, l]) => ({ id, baslik: n.get(id)?.baslik ?? id, tip: n.get(id)?.tip ?? '', sayfa: n.get(id)?.sayfa, b: [...l.values()] }));
}

const tarih = (x?: string) => (x && !x.startsWith('1753') ? x : undefined);
const surumu = (a: AppKaydi) => `${a.imza}|${a.lastReloadTime ?? ''}`;

function gerekli(d: AppDurumu): boolean {
  // isteyerek eklenen app yalnız istenince okunur; önbelleği yoksa (sürüm geçişi) bir kez
  if (d.istek) return !d.imza && !d.hataAni;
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
  const sec = <T extends string>(x: Record<string, T> | undefined, l: T[]): Record<string, T> => Object.fromEntries(Object.entries(x ?? {}).filter(([k, v]) => KURAL.has(k) && !SINIF.has(k) && l.includes(v)));
  return { ...VARSAYILAN_AYAR, fayda: sec(g.fayda, ['yuksek', 'orta', 'dusuk']), kolaylik: sec(g.kolaylik, ['kolay', 'orta', 'zor']), kapali: kapali.filter((k) => KURAL.has(k) && !SINIF.has(k)), onem, limit };
}
