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
export interface Access {
  /** Kurallardan herhangi biri görünürlük veriyorsa app görünür; kurallar birbirine karışmaz */
  kurallar: YetkiKurali[];
  yonetici: boolean;
}
interface YetkiFile {
  gruplar: Record<string, YetkiKurali>;
  kullanicilar: Record<string, YetkiKurali>;
}

const HEPSI: Access = { kurallar: [{ ortamlar: ['*'], streamler: ['*'], yonetici: true }], yonetici: true };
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
      this.cache = { mtime, data: { gruplar: {}, kullanicilar: {} } };
    }
    return this.cache.data;
  }

  forUser(user: string, groups: string[]): Access {
    if (this.cfg.mode === 'none') return HEPSI;
    const d = this.load();
    const g = new Set(groups.map(kucuk));
    const u = [kucuk(user), kucuk(yalin(user))];
    const kurallar = [
      ...Object.entries(d.gruplar).filter(([k]) => g.has(kucuk(k))),
      // "SIRKET\ali" yazıldıysa etki alanı da tutmalı; yalnız "ali" yazılabilir
      ...Object.entries(d.kullanicilar).filter(([k]) => u.includes(kucuk(k))),
    ].map(([, r]) => r);
    return { kurallar, yonetici: kurallar.some((r) => r.yonetici === true) };
  }
}

export const ortamGorur = (a: Access, ortam: string) => a.kurallar.some((r) => var_(r.ortamlar, ortam));

type App = { id: string; ad: string; stream?: string; istek?: boolean };
/** app'i gösteren satırlar */
const gosteren = (a: Access, ortam: string, app: App) =>
  a.kurallar.filter(
    (r) =>
      var_(r.ortamlar, ortam) &&
      !var_(r.haricAppler, app.id, app.ad) &&
      (var_(r.appler, app.id, app.ad) || (var_(r.streamler, app.stream) && !var_(r.haricStreamler, app.stream))),
  );
export const appGorur = (a: Access, ortam: string, app: App) => gosteren(a, ortam, app).length > 0;

/**
 * Yayımlanmamış app'in stream'i yoktur; stream'e göre verilen yetki onu göstermez. Sahibi, yönetici satırı ve app id'sini
 * açıkça yazan satır gösterir. Ad yetmez: başkasının kopyası yayındaki app'le aynı adı taşıyabilir.
 */
export function yayimsizGorur(a: Access, ortam: string, app: App, sahibi: boolean): boolean {
  if (!ortamGorur(a, ortam)) return false;
  return sahibi || gosteren(a, ortam, app).some((r) => r.yonetici === true || (r.appler ?? []).some((x) => kucuk(x) === kucuk(app.id)));
}

/** Oturumdaki "ETKIALANI\\ali" ile Qlik'teki sahip aynı kişi mi; etki alanı da tutmalı */
export function sahibiMi(user: string, sahip: { userDirectory?: string; userId?: string } | null | undefined, qlikDizini = ''): boolean {
  const i = user.indexOf('\\');
  if (i < 1 || !sahip?.userId || !sahip.userDirectory) return false;
  return kucuk(sahip.userId) === kucuk(user.slice(i + 1)) && kucuk(sahip.userDirectory) === kucuk(qlikDizini || user.slice(0, i));
}

/** Rol, onu veren satırın gösterdiği app'lerde geçer; yönetici gördüğü her app'te iki rolü de taşır */
export function appRolu(a: Access, ortam: string, app: App): AppYetkisi {
  const l = gosteren(a, ortam, app);
  return { isaretler: l.length > 0 && (a.yonetici || l.some((r) => r.gelistirici === true)), onaylar: l.length > 0 && (a.yonetici || l.some((r) => r.onaylayan === true)) };
}
