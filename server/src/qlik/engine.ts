import { Logger } from '@nestjs/common';
import WebSocket from 'ws';
import type { QlikConfig } from '../config';
import { ac } from '../ifade/ac';
import type { AppIcerik, HamDegisken, HamNesne, HamYerImi, Model, ModelAlani } from '../tipler';
import { bicimOku, gecenMetinler, nesneleriCikar, yerImiCevir, type Kutuphane, type NesneAgaci } from './cikar';
import { QlikReddi } from '../auth/qlik-gorus';
import { getirici, kisiBasligi, kullaniciBasligi, sertifikaOku, type Sertifika, type Yanit } from './istek';
import type { AppKaydi, Kaynak } from './kaynak';
import { QrsListesi } from './qrs';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const enigma = require('enigma.js');

export async function sinirli<T, R>(l: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(l.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, l.length) }, async () => {
    while (i < l.length) {
      const k = i++;
      out[k] = await f(l[k]);
    }
  }));
  return out;
}

const satirOku = (x: any) => (x === undefined || x === null || x === '' || !Number.isFinite(Number(x)) ? undefined : Number(x));
/** Alan etiketleri: günler hem $date hem $timestamp, saatli değerler yalnız $timestamp taşır */
const tarihOku = (t: any): ModelAlani['tarih'] => (!Array.isArray(t) || !t.length ? undefined : t.includes('$date') ? 'tarih' : t.includes('$timestamp') ? 'zaman' : 'degil');

/** total_count: alanın kayıt sayısı. Anahtarda ve yalnız farklı değeri bilinen alanda 0 gelir, o zaman bilinmiyor sayılır */
const doluOku = (f: any): number | undefined => (f.distinct_only || typeof f.total_count !== 'number' ? undefined : f.total_count > 0 ? f.total_count : f.cardinal === 0 ? 0 : undefined);

/** /data/metadata yanıtı → model. Sentetik ($Syn) ve sistem tabloları atılır. */
export function modelCevir(d: any): Model {
  if (!Array.isArray(d?.fields) || !Array.isArray(d?.tables)) throw new Error('beklenmeyen yanıt (fields/tables yok)');
  const sistem = (t: any) => !!t.is_system || /^\$/.test(t.name);
  const tablolar = d.tables.filter((t: any) => !sistem(t)).map((t: any) => ({ ad: String(t.name), satir: satirOku(t.no_of_rows) }));
  const var_ = new Set(tablolar.map((t: { ad: string }) => t.ad));
  const satir = new Map<string, number>(tablolar.map((t: { ad: string; satir: number }) => [t.ad, t.satir]));
  const alanlar: ModelAlani[] = d.fields.map((f: any) => ({ ad: String(f.name), tablolar: (f.src_tables ?? []).map(String).filter((t: string) => var_.has(t)), farkli: Number(f.cardinal) || 0, sistem: f.is_system || undefined, bayt: typeof f.byte_size === 'number' ? f.byte_size : undefined, sayisal: typeof f.is_numeric === 'boolean' ? f.is_numeric : undefined, tarih: tarihOku(f.tags), dolu: doluOku(f), tekSecim: f.always_one_selected || undefined }));
  // Hiçbir alanda sayı satır sayısının altına inmiyorsa Qlik boşları da saymış olabilir: "boş yok" denmez, bilinmiyor sayılır
  const eksik = (a: ModelAlani) => a.dolu !== undefined && a.tablolar.length === 1 && a.dolu < satir.get(a.tablolar[0])!;
  if (!alanlar.some(eksik)) for (const a of alanlar) a.dolu = undefined;
  return {
    tablolar,
    alanlar,
    sectionAccess: typeof d.has_section_access === 'boolean' ? d.has_section_access : undefined,
  };
}

/** GetTablesAndKeys → model (yalnız modelOkuma=veriyle) */
export function tablolardanModel(qtr: any[]): Model {
  const alan = new Map<string, ModelAlani>();
  const tablolar = qtr.filter((t) => !t.qIsSynthetic && !String(t.qName).startsWith('$')).map((t) => {
    for (const f of t.qFields ?? []) {
      const a = alan.get(f.qName) ?? { ad: String(f.qName), tablolar: [], farkli: 0, tarih: tarihOku(f.qTags) };
      a.tablolar.push(String(t.qName));
      a.dolu = a.tablolar.length === 1 && Number.isFinite(f.qnNonNulls) ? Number(f.qnNonNulls) : undefined;
      a.farkli = Math.max(a.farkli, Number(f.qnTotalDistinctValues) || 0);
      alan.set(f.qName, a);
    }
    return { ad: String(t.qName), satir: satirOku(t.qNoOfRows) };
  });
  return { tablolar, alanlar: [...alan.values()] };
}

/**
 * Kişisel ve topluluk sayfaları (ve yer imleri) denetlenmez. Yayımlanmamış app'te bütün sayfalar Qlik'e göre kişiseldir;
 * orada hepsi app'in kendi sayfası sayılır.
 */
const denetlenir = (x: any, app: AppKaydi) => !app.stream?.name || !!x.qMeta?.approved;

/** Kullanıcı girişte beklediği için kısa tutulur */
const KIMLIK_MS = 15_000;

export class QlikKaynagi implements Kaynak {
  readonly tur = 'qlik' as const;
  private readonly log = new Logger('Engine');
  private readonly sema: unknown;
  private readonly sertifika?: Sertifika;
  private readonly qrs: QrsListesi;
  private readonly rest: (yol: string) => Promise<Yanit>;
  /** çalıştığı görülen metadata yolu */
  private metadataYolu?: string;

  constructor(private readonly cfg: QlikConfig) {
    if (!cfg.qrsUrl || !cfg.engineUrl) throw new Error('Qlik adresi yok: config/local.json içinde qlik.qrsUrl (https://<sunucu>:4242) ve qlik.engineUrl (wss://<sunucu>:4747) değerlerini verin. Örnek veriyle denemek için: npm run start:demo');
    this.sema = require(`enigma.js/schemas/${cfg.schemaVersion}.json`);
    if (/^(https|wss):/.test(cfg.qrsUrl) || /^wss:/.test(cfg.engineUrl)) this.sertifika = sertifikaOku(cfg);
    this.qrs = new QrsListesi(cfg, getirici(cfg, cfg.qrsUrl, this.sertifika));
    this.rest = getirici(cfg, cfg.engineUrl.replace(/^ws/, 'http'), this.sertifika);
  }

  liste() {
    return this.qrs.oku();
  }

  /** Hub'daki gibi: Engine, kullanıcının kimliğiyle açılan oturumda yalnız onun görebildiği app'leri döndürür */
  async kullaniciAppleri(kim: { dizin: string; ad: string }): Promise<string[]> {
    const cfg = this.cfg;
    const ms = Math.min(cfg.timeoutMs, KIMLIK_MS);
    const s = enigma.create({
      schema: this.sema,
      url: `${cfg.engineUrl.replace(/\/+$/, '')}/app/engineData`,
      suspendOnClose: false,
      createSocket: (u: string) => new WebSocket(u, { ...this.sertifika, headers: kisiBasligi(cfg, kim), rejectUnauthorized: cfg.rejectUnauthorized, handshakeTimeout: ms }),
    });
    let t: NodeJS.Timeout | undefined;
    const kesinti = new Promise<never>((_, r) => {
      t = setTimeout(() => r(new Error(`Qlik ${ms / 1000} sn içinde yanıt vermedi`)), ms);
      s.on('closed', () => r(new Error('Engine bağlantısı kapandı')));
      s.on('notification:*', (ad: string) => /Denied$/.test(ad) && r(new QlikReddi(`Qlik bu kullanıcıyı kabul etmedi (${ad}): QMC'de kaydı ya da lisansı olmayabilir`)));
    });
    try {
      const l = await Promise.race([s.open().then((g: any) => g.getDocList()), kesinti]);
      if (!Array.isArray(l)) throw new Error('Qlik app listesi döndürmedi');
      return l.map((x: any) => String(x.qDocId));
    } catch (e) {
      // 5: LOCERR_GENERIC_ACCESS_DENIED
      if ((e as { code?: number }).code === 5) throw new QlikReddi(`Qlik bu kullanıcıyı kabul etmedi: ${(e as Error).message}`);
      throw e;
    } finally {
      clearTimeout(t);
      kesinti.catch(() => undefined);
      await s.close().catch(() => undefined);
    }
  }

  /** App'i ayrı bir oturumda açar, iş bitince kapatır. veriyle=false: OpenDoc qNoData=true */
  private async app<T>(id: string, veriyle: boolean, f: (doc: any) => Promise<T>): Promise<T> {
    const cfg = this.cfg;
    const url = `${cfg.engineUrl.replace(/\/+$/, '')}/app/${encodeURIComponent(id)}/identity/ifade-denetim${veriyle ? '-veri' : ''}`;
    const s = enigma.create({
      schema: this.sema,
      url,
      suspendOnClose: false,
      createSocket: (u: string) => new WebSocket(u, { ...this.sertifika, headers: kullaniciBasligi(cfg), rejectUnauthorized: cfg.rejectUnauthorized, handshakeTimeout: cfg.timeoutMs }),
    });
    let t: NodeJS.Timeout | undefined;
    let bitti = false;
    const sure = <R>(p: Promise<R>, ad: string, ms: number): Promise<R> =>
      Promise.race([p, new Promise<R>((_, r) => (t = setTimeout(() => r(new Error(`${ad} ${ms / 1000} sn içinde bitmedi`)), ms)))]).finally(() => clearTimeout(t));
    s.on('closed', () => !bitti && this.log.warn(`${id}: Engine bağlantısı kapandı`));
    try {
      const g: any = await sure(s.open(), 'Engine bağlantısı', cfg.timeoutMs);
      const doc: any = await sure(g.openDoc(id, '', '', '', !veriyle), "App'i açma", cfg.timeoutMs);
      return await sure(f(doc), "App'i okuma", cfg.timeoutMs * 10);
    } catch (e) {
      const m = (e as Error).message ?? String(e);
      throw new Error(/access denied|section access/i.test(m) ? `App'e erişim yok (${cfg.userDirectory}\\${cfg.userId}): ${m}` : m);
    } finally {
      bitti = true;
      await s.close().catch(() => undefined);
    }
  }

  private async listele(doc: any, tanim: Record<string, unknown>, sonuc: string): Promise<any[]> {
    const o = await doc.createSessionObject({ qInfo: { qType: 'ifade-denetim-liste' }, ...tanim });
    try {
      return (await o.getLayout())?.[sonuc]?.qItems ?? [];
    } finally {
      await doc.destroySessionObject(o.id).catch(() => undefined);
    }
  }

  private async degiskenler(doc: any): Promise<HamDegisken[]> {
    const l = await this.listele(doc, { qVariableListDef: { qType: 'variable', qShowReserved: true, qShowConfig: true, qData: {} } }, 'qVariableList');
    return l.map((v) => ({ ad: String(v.qName ?? ''), tanim: String(v.qDefinition ?? ''), sistem: v.qIsReserved || v.qIsConfig || undefined }));
  }

  /** Okunamayan yer imi adıyla, seçimsiz listelenir */
  private async yerImleri(doc: any, app: AppKaydi): Promise<HamYerImi[]> {
    try {
      const l = await this.listele(doc, { qBookmarkListDef: { qType: 'bookmark', qData: { title: '/qMetaDef/title', description: '/qMetaDef/description' } } }, 'qBookmarkList');
      return await sinirli(l.filter((x) => denetlenir(x, app)), 8, async (x) => {
        const meta = { ...x.qData, ...x.qMeta };
        const y = await doc.getBookmark(x.qInfo.qId).then((b: any) => b.getLayout()).catch(() => undefined);
        return yerImiCevir(String(x.qInfo.qId), meta, y?.qBookmark);
      });
    } catch (e) {
      this.log.warn(`Yer imleri okunamadı: ${(e as Error).message}`);
      return [];
    }
  }

  async tam(app: AppKaydi): Promise<AppIcerik> {
    const [ic, m] = await Promise.all([
      this.app(app.id, false, (doc) => this.icerik(doc, app)),
      this.model(app.id),
    ]);
    return { ...ic, ...m };
  }

  async hafif(app: AppKaydi, eski: AppIcerik): Promise<AppIcerik> {
    const [d, m] = await Promise.all([this.app(app.id, false, async (doc) => ({ degiskenler: await this.degiskenler(doc), yerImleri: await this.yerImleri(doc, app) })), this.model(app.id)]);
    const { model: _m, modelHata: _h, ...kalan } = eski;
    return { ...kalan, ...d, ...m };
  }

  private async icerik(doc: any, app: AppKaydi): Promise<AppIcerik> {
    const [butunSayfalar, anaNesneler, olculer, boyutlar, degiskenler] = await Promise.all([
      this.listele(doc, { qAppObjectListDef: { qType: 'sheet', qData: { title: '/qMetaDef/title' } } }, 'qAppObjectList'),
      this.listele(doc, { qAppObjectListDef: { qType: 'masterobject', qData: { title: '/qMetaDef/title' } } }, 'qAppObjectList'),
      this.listele(doc, { qMeasureListDef: { qType: 'measure', qData: { title: '/qMetaDef/title' } } }, 'qMeasureList'),
      this.listele(doc, { qDimensionListDef: { qType: 'dimension', qData: { title: '/qMetaDef/title' } } }, 'qDimensionList'),
      this.degiskenler(doc),
    ]);
    const sayfalar = butunSayfalar.filter((x) => denetlenir(x, app));
    const kut: Kutuphane = { olcu: new Map(), boyut: new Map() };
    let okunamayan: AppIcerik['okunamayan'];
    const dene = async (ad: string, f: () => Promise<void>) => {
      try {
        await f();
      } catch (e) {
        okunamayan = { sayi: (okunamayan?.sayi ?? 0) + 1, ilk: okunamayan?.ilk ?? `${ad}: ${(e as Error).message}` };
      }
    };
    await sinirli(olculer, 8, (x) =>
      dene(x.qMeta?.title, async () => {
        const p = await (await doc.getMeasure(x.qInfo.qId)).getProperties();
        kut.olcu.set(x.qInfo.qId, { ad: String(p.qMetaDef?.title ?? p.qMeasure?.qLabel ?? ''), ifade: String(p.qMeasure?.qDef ?? ''), bicim: bicimOku(p.qMeasure?.qNumFormat) });
      }),
    );
    await sinirli(boyutlar, 8, (x) =>
      dene(x.qMeta?.title, async () => {
        const p = await (await doc.getDimension(x.qInfo.qId)).getProperties();
        kut.boyut.set(x.qInfo.qId, { ad: String(p.qMetaDef?.title ?? ''), alanlar: (p.qDim?.qFieldDefs ?? []).map(String) });
      }),
    );
    const nesneler: HamNesne[] = [];
    const gecen = new Set<string>();
    const agaclar = [
      ...sayfalar.map((x) => ({ x, sayfaId: x.qInfo.qId as string, sayfa: String(x.qMeta?.title ?? x.qData?.title ?? ''), grup: undefined })),
      ...anaNesneler.map((x) => ({ x, sayfaId: undefined, sayfa: 'Ana görselleştirmeler', grup: 'anaNesne' as const })),
    ];
    const cikan = await sinirli(agaclar, 4, async ({ x, ...s }) => {
      let l: HamNesne[] = [];
      await dene(s.sayfa, async () => {
        const agac: NesneAgaci = await (await doc.getObject(x.qInfo.qId)).getFullPropertyTree();
        l = nesneleriCikar(agac, s, kut);
        gecenMetinler(agac, kut, gecen);
      });
      return l;
    });
    for (const l of cikan) nesneler.push(...l);
    const ic: AppIcerik = {
      nesneler,
      gecenAlanlar: [...gecen],
      degiskenler,
      anaOlculer: [...kut.olcu].map(([id, v]) => ({ id, ad: v.ad, ifade: v.ifade })),
      anaBoyutlar: [...kut.boyut].map(([id, v]) => ({ id, ...v })),
      yerImleri: await this.yerImleri(doc, app),
      disSayfa: butunSayfalar.length - sayfalar.length || undefined,
      okunamayan,
    };
    if (this.cfg.sozdizimiKontrol) ic.sozdizimi = await this.sozdizimi(doc, ic);
    return ic;
  }

  /**
   * Engine'in sözdizimi kontrolü. Alanlar veri yüklenmediği için burada bilinmez, yalnız qErrorMsg'e bakılır.
   * Değeri çalışma anında belli olan $-genişletmesi içerenler atlanır: veri yokken açılımları boş gelir, sahte hata üretir.
   */
  private async sozdizimi(doc: any, ic: AppIcerik): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const kontrol = async (x: string): Promise<string> => {
      const r = await doc.checkExpression(x, []);
      return String(r?.qErrorMsg ?? '');
    };
    try {
      if (await kontrol('Sum([__ifade_denetim_yok__])')) {
        this.log.warn('CheckExpression veri yüklenmeden güvenilir değil; sözdizimi kontrolü atlandı');
        return out;
      }
      const tanim = new Map(ic.degiskenler.map((d) => [d.ad, d.tanim]));
      const metinler = [...new Set(ic.nesneler.flatMap((n) => n.ifadeler.map((i) => i.metin)))].filter((x) => !ac(x, tanim).yt.length);
      await sinirli(metinler, 8, async (x) => {
        const h = await kontrol(x);
        if (h) out[x] = h;
      });
    } catch (e) {
      this.log.warn(`Sözdizimi kontrolü yapılamadı: ${(e as Error).message}`);
    }
    return out;
  }

  private async model(id: string): Promise<Pick<AppIcerik, 'model' | 'modelHata'>> {
    if (this.cfg.modelOkuma === 'kapali') return { modelHata: 'Model okuma ayardan kapalı (qlik.modelOkuma).' };
    const hatalar: string[] = [];
    for (const taban of this.metadataYolu ? [this.metadataYolu] : ['/v1/apps/', '/api/v1/apps/']) {
      try {
        const r = await this.rest(`${taban}${encodeURIComponent(id)}/data/metadata`);
        if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
        const model = modelCevir(JSON.parse(r.text));
        this.metadataYolu = taban;
        if (model.alanlar.length) return { model };
        hatalar.push("app'in kayıtlı metadata'sı boş (yükleme yapılmamış olabilir)");
      } catch (e) {
        hatalar.push(`${taban}…/data/metadata: ${(e as Error).message}`);
      }
    }
    if (this.cfg.modelOkuma === 'veriyle') {
      try {
        const qtr = await this.app(id, true, async (doc) => {
          const r = await doc.getTablesAndKeys({ qcx: 1000, qcy: 1000 }, { qcx: 0, qcy: 0 }, 0, true, false);
          return r?.qtr ?? r ?? [];
        });
        return { model: tablolardanModel(qtr) };
      } catch (e) {
        hatalar.push(`veriyle açma: ${(e as Error).message}`);
      }
    }
    return { modelHata: hatalar.join(' · ') };
  }
}
