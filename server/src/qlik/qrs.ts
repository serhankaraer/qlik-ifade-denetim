import { createHash } from 'crypto';
import { Logger } from '@nestjs/common';
import type { QlikConfig } from '../config';
import type { Yanit } from './istek';
import type { AppKaydi } from './kaynak';
import type { QrsApp, QrsAppObject } from './qrs-tipleri';
import { SyncedList, type QrsLister } from './synced-list';

/** Artımlı okumanın göremeyeceği değişiklikler için bu aralıkla her şey baştan okunur */
const TAM_MS = 6 * 3600_000;
/** İfade taşıyan kayıtlar; yer imi, hikâye ve script değişince ifadeler değişmez */
const IFADELI = new Set(['sheet', 'masterobject', 'dimension', 'measure', 'genericvariableentry', 'variable']);

/** "SIRKET\ali" → "ali"; yükleme ve eşitleme yapan INTERNAL hesapları kişi sayılmaz */
export const kisi = (x?: string) => (!x || /^INTERNAL\\/i.test(x) ? undefined : x.replace(/^.*\\/, ''));

/** App listesi ve app nesnelerinin sürümleri: ilk okumadan sonra yalnız değişen kayıtlar istenir (bkz. SyncedList) */
export class QrsListesi {
  private readonly log = new Logger('QRS');
  private readonly appler = new SyncedList<QrsApp>({
    endpoint: 'app',
    keys: ['name', 'modifiedDate', 'modifiedByUserName', 'lastReloadTime', 'fileSize', 'published', 'stream', 'owner'],
    dates: [['modifiedDate', 'lastReloadTime'], ['modifiedDate']],
  });
  private readonly nesneler = new SyncedList<QrsAppObject>({ endpoint: 'app/object', keys: ['objectType', 'modifiedDate', 'modifiedByUserName', 'app'], dates: [['modifiedDate']] });
  private sonTam = 0;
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
      count: async (endpoint) => {
        const r = await this.get(`/qrs/${endpoint}/count`);
        return r.status === 200 ? Number(JSON.parse(r.text).value) : -1;
      },
      warn: (m) => this.log.warn(m),
    };
  }

  async oku(): Promise<{ appler: AppKaydi[]; uyari?: string }> {
    const t0 = Date.now();
    const tam = t0 - this.sonTam >= TAM_MS;
    const a = await this.appler.read(this.lister, tam);
    let uyari: string | undefined;
    let n: typeof a | undefined;
    try {
      n = await this.nesneler.read(this.lister, tam);
    } catch (e) {
      uyari = `App nesnelerinin sürümü okunamadı, app'in değişiklik tarihine bakılıyor: ${(e as Error).message}`;
      this.log.warn(uyari);
    }
    if (tam && n) this.sonTam = t0;
    const parca = new Map<string, string[]>();
    const son = new Map<string, { t: string; kim: string }>();
    if (n)
      for (const x of this.nesneler.values) {
        if (!x.app?.id || !IFADELI.has(String(x.objectType ?? '').toLowerCase())) continue;
        const l = parca.get(x.app.id);
        const s = `${x.id}@${x.modifiedDate ?? ''}`;
        if (l) l.push(s);
        else parca.set(x.app.id, [s]);
        const kim = kisi(x.modifiedByUserName);
        if (kim && (x.modifiedDate ?? '') >= (son.get(x.app.id)?.t ?? '')) son.set(x.app.id, { t: x.modifiedDate ?? '', kim });
      }
    const say = (x: typeof a) => `${x.endpoint} ${x.ms} ms ${x.full ? 'tümü' : 'değişen'} ${x.rows}`;
    this.log.log(`Liste okundu: ${[a, n].filter(Boolean).map((x) => say(x!)).join(', ')}`);
    return { uyari, appler: this.appler.values.map((x) => ({ ...x, degistiren: son.get(x.id)?.kim ?? kisi(x.modifiedByUserName), imza: n ? createHash('sha1').update((parca.get(x.id) ?? []).sort().join()).digest('base64url') : `m${x.modifiedDate}` })) };
  }
}
