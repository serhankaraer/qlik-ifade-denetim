import * as fs from 'fs';
import type { AuthConfig } from '../config';

export interface Access {
  ortamlar: Set<string> | '*';
  streamler: Set<string> | '*';
  appler: Set<string>;
  yonetici: boolean;
}
interface YetkiFile {
  gruplar: Record<string, { ortamlar?: string[]; streamler?: string[]; appler?: string[]; yonetici?: boolean }>;
}

/** yetki.json: AD grubu → ortam/stream/app. Dosya değişince yeniden okunur. */
export class AccessPolicy {
  private cache?: { mtime: number; data: YetkiFile };
  constructor(private readonly cfg: AuthConfig) {}

  private load(): YetkiFile {
    try {
      const st = fs.statSync(this.cfg.yetkiFile);
      if (this.cache?.mtime === st.mtimeMs) return this.cache.data;
      const data = JSON.parse(fs.readFileSync(this.cfg.yetkiFile, 'utf8').replace(/^\uFEFF/, '')) as YetkiFile;
      this.cache = { mtime: st.mtimeMs, data: { gruplar: data.gruplar ?? {} } };
      return this.cache.data;
    } catch {
      return { gruplar: {} };
    }
  }

  forGroups(groups: string[]): Access {
    if (this.cfg.mode === 'none') return { ortamlar: '*', streamler: '*', appler: new Set(), yonetici: true };
    const lower = new Map(Object.entries(this.load().gruplar).map(([k, v]) => [k.toLowerCase(), v]));
    const acc: Access = { ortamlar: new Set(), streamler: new Set(), appler: new Set(), yonetici: false };
    for (const name of groups) {
      const r = lower.get(name.toLowerCase());
      if (!r) continue;
      for (const o of r.ortamlar ?? []) o === '*' ? (acc.ortamlar = '*') : acc.ortamlar !== '*' && acc.ortamlar.add(o);
      for (const s of r.streamler ?? []) s === '*' ? (acc.streamler = '*') : acc.streamler !== '*' && acc.streamler.add(s.toLowerCase());
      for (const a of r.appler ?? []) acc.appler.add(a.toLowerCase());
      if (r.yonetici) acc.yonetici = true;
    }
    return acc;
  }
}

export const ortamGorur = (a: Access, ortam: string) => a.ortamlar === '*' || a.ortamlar.has(ortam);
export function appGorur(a: Access, app: { id: string; ad: string; stream?: string }): boolean {
  if (a.streamler === '*' || a.appler.has(app.id.toLowerCase()) || a.appler.has(app.ad.toLowerCase())) return true;
  return !!app.stream && a.streamler.has(app.stream.toLowerCase());
}
