import { createHash } from 'crypto';
import { Logger } from '@nestjs/common';
import type { QlikConfig } from '../config';
import type { Yanit } from './istek';
import type { AppKaydi } from './kaynak';
import type { QrsApp, QrsAppObject, ReadInfo } from './qrs-tipleri';
import { SyncedList, type QrsLister } from './synced-list';

/** Artımlı okumanın göremeyeceği değişiklikler için bu aralıkla her şey baştan okunur */
const TAM_MS = 6 * 3600_000;
/** İfade taşıyan kayıtlar; yer imi, hikâye ve script değişince ifadeler değişmez */
const IFADELI = new Set(['sheet', 'masterobject', 'dimension', 'measure', 'genericvariableentry', 'variable']);

const TUR_SUZGECLERI = ["objectType eq 'sheet'", "objectType eq 'masterobject'", "objectType eq 'dimension'", "objectType eq 'measure'", "objectType eq 'genericvariableentry' or objectType eq 'GenericVariableEntry' or objectType eq 'variable'"];
/** Nesne listesi hiç okunamıyorsa bu süre yeniden denenmez */
const BEKLE_MS = 3600_000;
const nesneListesi = (filter?: string) => new SyncedList<QrsAppObject>({ endpoint: 'app/object', filter, keys: ['objectType', 'modifiedDate', 'modifiedByUserName', 'approved', 'app'], dates: [['modifiedDate']] });

/** "SIRKET\ali" → "ali"; yükleme ve eşitleme yapan INTERNAL hesapları kişi sayılmaz */
export const kisi = (x?: string) => (!x || /^INTERNAL\\/i.test(x) ? undefined : x.replace(/^.*\\/, ''));

/** App listesi ve app nesnelerinin değişiklik zamanları (yalnız QRS'ten): ilk okumadan sonra yalnız değişen kayıtlar istenir (bkz. SyncedList) */
export class QrsListesi {
  private readonly log = new Logger('QRS');
  private readonly appler = new SyncedList<QrsApp>({
    endpoint: 'app',
    keys: ['name', 'modifiedDate', 'modifiedByUserName', 'lastReloadTime', 'fileSize', 'published', 'stream', 'owner'],
    dates: [['modifiedDate', 'lastReloadTime'], ['modifiedDate']],
  });
  private readonly nesneler = nesneListesi();
  /** tek istekte okunamayınca türlere bölünmüş liste */
  private parcali?: SyncedList<QrsAppObject>[];
  private nesneOkundu = false;
  private nesneBekle = 0;
  private nesneHata?: string;
  private sonTam = 0;
  private sonNesneTam = 0;
  private readonly lister: QrsLister;

  constructor(
    cfg: QlikConfig,
    private readonly get: (yol: string) => Promise<Yanit>,
  ) {
    void cfg;
    this.lister = {
      list: async <T>(endpoint: string, filter?: string) => {
        const r = await this.get(`/qrs/${endpoint}/full${filter ? `?filter=${encodeURIComponent(filter)}` : ''}`);
        if (r.status !== 200) throw new Error(`QRS /qrs/${endpoint}/full: HTTP ${r.status}${r.status === 403 ? ' (403: istemci sertifikası kabul edilmedi, X-Qlik-User kullanıcısının yetkisi yok ya da adres 4242 değil proxy)' : ''}: ${r.text.slice(0, 200)}`);
        const d = JSON.parse(r.text);
        if (!Array.isArray(d)) throw new Error(`QRS /qrs/${endpoint}/full dizi döndürmedi`);
        // app/object kaydındaki app özeti büyük olabilir; yalnız kimliği saklanır
        return (endpoint === 'app/object' ? d.map((x: QrsAppObject) => ({ ...x, app: { id: x.app?.id } })) : d) as T[];
      },
      count: async (endpoint, filter) => {
        const r = await this.get(`/qrs/${endpoint}/count${filter ? `?filter=${encodeURIComponent(filter)}` : ''}`);
        return r.status === 200 ? Number(JSON.parse(r.text).value) : -1;
      },
      warn: (m) => this.log.warn(m),
    };
  }

  /** Tek istekte okunamıyorsa (zaman aşımı, büyük yanıt) türler ayrı ayrı istenir; ikisi de olmazsa hata atar */
  private async nesneOku(tam: boolean): Promise<ReadInfo[]> {
    if (!this.parcali) {
      try {
        return [await this.nesneler.read(this.lister, tam)];
      } catch (e) {
        if (this.nesneler.values.length) throw e; // daha önce okunabiliyordu: geçici hata
        this.log.warn(`App nesneleri tek istekte okunamadı (${(e as Error).message}), türlere bölünüyor`);
      }
    }
    const l = this.parcali ?? TUR_SUZGECLERI.map((filter) => nesneListesi(filter));
    const r: ReadInfo[] = [];
    for (const x of l) r.push(await x.read(this.lister, tam));
    this.parcali = l;
    return r;
  }

  async oku(): Promise<{ appler: AppKaydi[]; uyari?: string }> {
    const t0 = Date.now();
    const a = await this.appler.read(this.lister, t0 - this.sonTam >= TAM_MS);
    if (a.full) this.sonTam = t0;
    let uyari: string | undefined;
    let n: ReadInfo[] = [];
    if (t0 >= this.nesneBekle) {
      const tam = t0 - this.sonNesneTam >= TAM_MS;
      try {
        n = await this.nesneOku(tam);
        if (tam) this.sonNesneTam = t0;
        this.nesneHata = undefined;
        this.nesneBekle = 0;
      } catch (e) {
        this.nesneHata = (e as Error).message;
        this.log.warn(`App nesnelerinin değişiklik zamanı okunamadı: ${this.nesneHata}`);
        // hiç okunamayan liste her turda yeniden istenmez
        if (!this.nesneOkundu) this.nesneBekle = Date.now() + BEKLE_MS;
      }
    }
    if (n.length) this.nesneOkundu = true;
    // geçici hatada son bilinen liste kullanılır: app'lerin imzası değişmez, boşuna yeniden okunmazlar
    const nesneli = this.nesneOkundu;
    if (!nesneli) uyari = `Sayfa, ana öğe ve değişkenlerin değişiklik zamanı QRS'ten okunamadı; app kaydının değişiklik zamanı kullanılıyor. Neden: ${this.nesneHata}`;
    const parca = new Map<string, string[]>();
    const son = new Map<string, { t: string; kim: string }>();
    const yayinda = new Set(this.appler.values.filter((x) => x.stream?.name).map((x) => x.id));
    if (nesneli)
      for (const x of this.parcali ? this.parcali.flatMap((y) => y.values) : this.nesneler.values) {
        if (!x.app?.id || !IFADELI.has(String(x.objectType ?? '').toLowerCase())) continue;
        // denetlenmeyen sayfadaki değişiklik app'i yeniden okutmaz
        if (x.approved === false && String(x.objectType).toLowerCase() === 'sheet' && yayinda.has(x.app.id)) continue;
        const l = parca.get(x.app.id);
        const s = `${x.id}@${x.modifiedDate ?? ''}`;
        if (l) l.push(s);
        else parca.set(x.app.id, [s]);
        const kim = kisi(x.modifiedByUserName);
        if (kim && (x.modifiedDate ?? '') >= (son.get(x.app.id)?.t ?? '')) son.set(x.app.id, { t: x.modifiedDate ?? '', kim });
      }
    this.log.log(`Liste okundu: ${[a, ...n].map((x) => `${x.endpoint} ${x.ms} ms ${x.full ? 'tümü' : 'değişen'} ${x.rows}`).join(', ')}`);
    return { uyari, appler: this.appler.values.map((x) => ({ ...x, degistiren: son.get(x.id)?.kim ?? kisi(x.modifiedByUserName), imza: nesneli ? createHash('sha1').update((parca.get(x.id) ?? []).sort().join() + (yayinda.has(x.id) ? '' : '|yayimsiz')).digest('base64url') : `m${x.modifiedDate}` })) };
  }
}
