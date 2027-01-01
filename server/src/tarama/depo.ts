import * as fs from 'fs';
import * as path from 'path';
import { threadId } from 'worker_threads';
import type { AppIcerik, DenetimAyari, Karar } from '../tipler';

/** Önce geçici dosyaya yazar: yarıda kesilen yazma eski dosyayı bozmaz */
export const jsonYaz = (dosya: string, x: unknown) => metinYaz(dosya, JSON.stringify(x));
export function metinYaz(dosya: string, x: string) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  const g = `${dosya}.${process.pid}-${threadId}.tmp`;
  fs.writeFileSync(g, x);
  fs.renameSync(g, dosya);
}
/** Dosya yoksa undefined; bozuksa hata atar */
export function jsonOku<T>(dosya: string): T | undefined {
  if (!fs.existsSync(dosya)) return undefined;
  return JSON.parse(fs.readFileSync(dosya, 'utf8')) as T;
}

export interface Kayit {
  surum: number;
  imza: string;
  yukleme?: string;
  okundu: string;
  icerik: AppIcerik;
}
/** Okuma biçimi değişince artırılır: eski kayıtlar yeniden okunur */
export const KAYIT_SURUMU = 7;
export type Kararlar = Record<string, Record<string, Karar>>;

function yol(dir: string, klasor: string, id: string) {
  if (!/^[\w-]+$/.test(id)) throw new Error('Geçersiz app id');
  return path.join(dir, klasor, `${id}.json`);
}
export const appYolu = (dir: string, id: string) => yol(dir, 'app', id);
/** hesaplanmış denetim sonucu; silinirse yeniden hesaplanır */
export const sonucYolu = (dir: string, id: string) => yol(dir, 'sonuc', id);
/** ifade arama ekranının kaynağı, sonuçla birlikte yazılır */
export const kullanimYolu = (dir: string, id: string) => yol(dir, 'kullanim', id);

/** <dataDir>/<ortam>/app/<id>.json, kullanim/<id>.json, sonuc/<id>.json ve kararlar.json */
export class Depo {
  constructor(readonly dir: string) {}
  idler(): string[] {
    const d = path.join(this.dir, 'app');
    return fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, -5)) : [];
  }
  oku(id: string): Kayit | undefined {
    try {
      const k = jsonOku<Kayit>(appYolu(this.dir, id));
      return k?.surum === KAYIT_SURUMU ? k : undefined;
    } catch {
      return undefined; // bozuk önbellek: Qlik'ten yeniden okunur
    }
  }
  yaz(id: string, k: Kayit) {
    jsonYaz(appYolu(this.dir, id), k);
  }
  sil(id: string) {
    for (const f of [appYolu, sonucYolu, kullanimYolu]) fs.rmSync(f(this.dir, id), { force: true });
  }
  kararlar(): Kararlar {
    return jsonOku<Kararlar>(path.join(this.dir, 'kararlar.json')) ?? {};
  }
  /** isteyerek denetlenen yayımlanmamış app'ler: id → son istek zamanı */
  istekler(): Record<string, string> {
    return jsonOku<Record<string, string>>(path.join(this.dir, 'istekler.json')) ?? {};
  }
  istekYaz(x: Record<string, string>) {
    jsonYaz(path.join(this.dir, 'istekler.json'), x);
  }
  kararYaz(k: Kararlar) {
    jsonYaz(path.join(this.dir, 'kararlar.json'), k);
  }
}

export const ayarOku = (dataDir: string) => jsonOku<Partial<DenetimAyari>>(path.join(dataDir, 'ayarlar.json'));
export const ayarYaz = (dataDir: string, a: DenetimAyari) => jsonYaz(path.join(dataDir, 'ayarlar.json'), a);
