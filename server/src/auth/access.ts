import { Logger } from '@nestjs/common';
import * as fs from 'fs';
import type { AuthConfig } from '../config';
import type { AppYetkisi } from '../tipler';

/** yetki.json'daki bir satır: bir AD grubuna ya da kullanıcıya verilen görünürlük */
export interface YetkiKurali {
  ortamlar?: string[];
  streamler?: string[];
  appler?: string[];
  haricStreamler?: string[];
  haricAppler?: string[];
  yonetici?: boolean;
  /** bu satırın gösterdiği app'lerde bulguyu bilinçli işaretler */
  gelistirici?: boolean;
  /** bu satırın gösterdiği app'lerde işaretleri onaylar ya da reddeder */
  onaylayan?: boolean;
}
/** Kullanıcı, Qlik'te kendi yetkisiyle gördüğü app'leri görür; yetki.json satırları bunun üstüne app ve rol ekler, app çıkarır */
export interface Access {
  /** Satırlardan herhangi biri görünürlük veriyorsa app görünür; satırlar birbirine karışmaz */
  kurallar: YetkiKurali[];
  /** ortam → Qlik'te gördüğü app id'leri (küçük harf); ortam yoksa bilinmiyor */
  qlik: Record<string, ReadonlySet<string> | undefined>;
  yonetici: boolean;
}
interface YetkiFile {
  /** okunamadı: hariç tutulanlar bilinmediği için kimse app göremez */
  bozuk?: boolean;
  gruplar: Record<string, YetkiKurali>;
  kullanicilar: Record<string, YetkiKurali>;
}

const HEPSI: Access = { kurallar: [{ ortamlar: ['*'], streamler: ['*'], yonetici: true }], qlik: {}, yonetici: true };
const kucuk = (x: string) => x.trim().toLowerCase();
const var_ = (l: string[] | undefined, ...x: (string | undefined)[]) => (l ?? []).some((y) => y === '*' || x.some((z) => z !== undefined && kucuk(y) === kucuk(z)));
const yalin = (u: string) => u.replace(/^.*\\/, '').replace(/@.*$/, '');

/** yetki.json: AD grubu / kullanıcı → ortam, stream, app. Dosya değişince yeniden okunur. */
export class AccessPolicy {
  private cache?: { mtime: number; data: YetkiFile };
  private readonly log = new Logger('Yetki');
  constructor(private readonly cfg: AuthConfig) {}

  private load(): YetkiFile {
    let mtime = -1;
    try {
      mtime = fs.statSync(this.cfg.yetkiFile).mtimeMs;
      if (this.cache?.mtime === mtime) return this.cache.data;
      const d = JSON.parse(fs.readFileSync(this.cfg.yetkiFile, 'utf8').replace(/^\uFEFF/, '')) as Partial<YetkiFile>;
      this.cache = { mtime, data: { gruplar: d.gruplar ?? {}, kullanicilar: d.kullanicilar ?? {} } };
    } catch (e) {
      // okunamayan dosyada kimse bir şey göremez
      if (this.cache?.mtime !== mtime || !this.cache) this.log.error(`${this.cfg.yetkiFile} okunamadı, kimse app göremez: ${(e as Error).message}`);
      this.cache = { mtime, data: { gruplar: {}, kullanicilar: {}, bozuk: true } };
    }
    return this.cache.data;
  }

  forUser(user: string, groups: string[], qlik: Access['qlik'] = {}): Access {
    if (this.cfg.mode === 'none') return HEPSI;
    const d = this.load();
    const g = new Set(groups.map(kucuk));
    const u = [kucuk(user), kucuk(yalin(user))];
    const kurallar = [
      ...Object.entries(d.gruplar).filter(([k]) => g.has(kucuk(k))),
      // "SIRKET\ali" yazıldıysa etki alanı da tutmalı; yalnız "ali" yazılabilir
      ...Object.entries(d.kullanicilar).filter(([k]) => u.includes(kucuk(k))),
    ].map(([, r]) => r);
    return { kurallar, qlik: d.bozuk ? {} : qlik, yonetici: kurallar.some((r) => r.yonetici === true) };
  }
}

const gorunurlukVerir = (r: YetkiKurali) => !!(r.streamler?.length || r.appler?.length);
export const ortamGorur = (a: Access, ortam: string) => !!a.qlik[ortam]?.size || a.kurallar.some((r) => var_(r.ortamlar, ortam) && gorunurlukVerir(r));

type App = { id: string; ad: string; stream?: string; istek?: boolean; yayimsiz?: boolean };
/** app'i kendisi gösteren satırlar */
const gosteren = (a: Access, ortam: string, app: App) =>
  a.kurallar.filter(
    (r) =>
      var_(r.ortamlar, ortam) &&
      !var_(r.haricAppler, app.id, app.ad) &&
      (var_(r.appler, app.id, app.ad) || (var_(r.streamler, app.stream) && !var_(r.haricStreamler, app.stream))),
  );
/** Qlik'te görüyor ve o ortama uyan hiçbir satır hariç tutmuyor */
const qlikteGorur = (a: Access, ortam: string, app: App) =>
  !!a.qlik[ortam]?.has(kucuk(app.id)) &&
  !a.kurallar.some((r) => var_(r.ortamlar, ortam) && (var_(r.haricAppler, app.id, app.ad) || (var_(r.haricStreamler, app.stream) && !var_(r.appler, app.id, app.ad))));

/**
 * İsteyerek okunan yayımlanmamış app'i stream'e göre verilen yetki ("*" dahil) ve aynı ad göstermez; Qlik'teki yetki, yönetici
 * satırı ve app id'sini açıkça yazan satır gösterir. Başkasının kopyası yayındaki app'le aynı adı taşıyabilir.
 */
export function appGorur(a: Access, ortam: string, app: App): boolean {
  if (qlikteGorur(a, ortam, app)) return true;
  const l = gosteren(a, ortam, app);
  return app.yayimsiz && app.istek ? l.some((r) => r.yonetici === true || (r.appler ?? []).some((x) => kucuk(x) === kucuk(app.id))) : l.length > 0;
}

/** Rol, onu veren satırın gösterdiği app'lerde geçer; stream ve app yazmayan satırın rolü, Qlik'te görülen bütün app'lerde. Yönetici gördüğü her app'te iki rolü de taşır */
export function appRolu(a: Access, ortam: string, app: App): AppYetkisi {
  if (!appGorur(a, ortam, app)) return { isaretler: false, onaylar: false };
  const l = [...gosteren(a, ortam, app), ...(qlikteGorur(a, ortam, app) ? a.kurallar.filter((r) => var_(r.ortamlar, ortam) && !gorunurlukVerir(r)) : [])];
  return { isaretler: a.yonetici || l.some((r) => r.gelistirici === true), onaylar: a.yonetici || l.some((r) => r.onaylayan === true) };
}
