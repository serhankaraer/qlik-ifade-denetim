import type { ReadInfo } from './qrs-tipleri';

/** QrsSource'un listelere verdiği istekler; tam okuma ile artımlı okuma arasındaki istekler (testte sahtesi verilir) */
export interface QrsLister {
  /** GET /qrs/<uç>/full[?filter=…] */
  list<T>(endpoint: string, filter?: string): Promise<T[]>;
  /** GET /qrs/<uç>/count[?filter=…] */
  count(endpoint: string, filter?: string): Promise<number>;
  warn(message: string): void;
}

export interface SyncedOptions<T> {
  endpoint: string;
  /** listenin tamamını daraltan sabit süzgeç */
  filter?: string;
  /** saklanan alanlar */
  keys: (keyof T)[];
  /** filtrede kullanılan tarih alanları; ilk küme QRS'te çalışmazsa sıradaki denenir */
  dates: (keyof T & string)[][];
}

/** Son görülen tarihten ne kadar geriye bakılır: düğümler arası saat farkı ve o sırada süren kayıtlar */
const OVERLAP_MS = 10 * 60_000;

const GONE_LIMIT = 20;

/**
 * Yanıtta beklenip gelmeyen kayıtlar QRS'ten silinmiş mi. exists: duruyorlar, yani filtre onları kaçırdı;
 * unknown: tek tek sorulamayacak kadar çok ya da sorgu hata aldı.
 */
export async function confirmGone(q: QrsLister, endpoint: string, ids: string[]): Promise<'gone' | 'exists' | 'unknown'> {
  if (!ids.length) return 'gone';
  if (ids.length > GONE_LIMIT) return 'unknown';
  try {
    return (await q.list<{ id: string }>(endpoint, ids.map((x) => `id eq ${x}`).join(' or '))).length ? 'exists' : 'gone';
  } catch {
    return 'unknown';
  }
}

const time = (v: unknown) => (typeof v === 'string' && !v.startsWith('1753') ? Date.parse(v) || 0 : 0);
export const after = (field: string, ms: number) => `${field} gt '${new Date(ms).toISOString()}'`;

/**
 * QRS'teki bir kayıt türünün bellekteki kopyası. İlk okuma tümünü alır; sonrakiler yalnız değişenleri ister ve
 * kopyanın eksiksiz kaldığını her seferinde sınar:
 *  - Aralık, elimizdeki en yeni kaydın tarihinden biraz geriden başlar. O kayıtların yanıtta yeniden gelmesi gerekir;
 *    gelmezse filtre bu sunucuda beklendiği gibi çalışmıyordur (ör. saat dilimi) ve tümü okunur.
 *  - Kayıt sayısı QRS'teki sayıyla tutmalıdır; tutmazsa kayıt silinmiş ya da eski tarihle eklenmiştir, tümü okunur.
 */
export class SyncedList<T extends { id: string }> {
  private items?: Map<string, T>;
  /** denenen tarih kümesi; hiçbiri çalışmıyorsa artımlı okuma kapalı */
  private variant = 0;

  constructor(private readonly opt: SyncedOptions<T>) {}

  get values(): T[] {
    return [...(this.items?.values() ?? [])];
  }

  private daralt(f: string) {
    return this.opt.filter ? `(${this.opt.filter}) and (${f})` : f;
  }

  private pick(x: T): T {
    const o = {} as T;
    for (const k of ['id' as keyof T, ...this.opt.keys]) if (x[k] !== undefined) o[k] = x[k];
    return o;
  }

  private newest(x: T): number {
    return Math.max(0, ...(this.opt.dates[this.variant] ?? []).map((k) => time(x[k])));
  }

  async read(q: QrsLister, full: boolean): Promise<ReadInfo> {
    const t0 = Date.now();
    const { endpoint } = this.opt;
    const part = full ? undefined : await this.readChanged(q, t0);
    if (part) return { endpoint, ms: Date.now() - t0, full: false, ...part };
    const rows = await q.list<T>(endpoint, this.opt.filter);
    const next = new Map(rows.map((x) => [x.id, this.pick(x)]));
    const old = this.items;
    this.items = next;
    return { endpoint, ms: Date.now() - t0, full: true, rows: rows.length, changed: !old || old.size !== next.size || [...next].some(([id, x]) => !same(old.get(id), x)) };
  }

  /** undefined: kopyanın eksiksiz olduğu doğrulanamadı, tümü okunmalı */
  private async readChanged(q: QrsLister, now: number): Promise<{ rows: number; changed: boolean } | undefined> {
    const dates = this.opt.dates[this.variant];
    if (!this.items?.size || !dates) return undefined;
    const last = Math.max(...[...this.items.values()].map((x) => this.newest(x)));
    if (!last) return undefined;
    const from = Math.min(last, now) - OVERLAP_MS;
    let rows: T[];
    try {
      rows = await q.list<T>(this.opt.endpoint, this.daralt(dates.map((d) => after(d, from)).join(' or ')));
    } catch (e) {
      return this.reject(q, (e as Error).message);
    }
    const got = new Set(rows.map((x) => x.id));
    const lost = [...this.items.values()].filter((x) => this.newest(x) > from && !got.has(x.id));
    const gone = await confirmGone(q, this.opt.endpoint, lost.map((x) => x.id));
    if (gone === 'unknown') return undefined;
    if (gone === 'exists') return this.reject(q, 'filtre bilinen kayıtları getirmedi');
    const next = new Map(this.items);
    for (const x of lost) next.delete(x.id);
    let changed = lost.length > 0;
    for (const x of rows) {
      const p = this.pick(x);
      if (!same(next.get(x.id), p)) changed = true;
      next.set(x.id, p);
    }
    if ((await q.count(this.opt.endpoint, this.opt.filter).catch(() => -1)) !== next.size) return undefined;
    this.items = next;
    return { rows: rows.length, changed };
  }

  private reject(q: QrsLister, why: string): undefined {
    this.variant++;
    q.warn(`/qrs/${this.opt.endpoint}: yalnız değişenler okunamadı (${why}); ${this.opt.dates[this.variant] ? 'başka filtre denenecek' : 'bundan sonra her seferinde tümü okunacak'}`);
    return undefined;
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
