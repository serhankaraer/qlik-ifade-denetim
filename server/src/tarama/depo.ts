import * as fs from 'fs';
import * as path from 'path';
import type { AppIcerik, DenetimAyari, Karar } from '../tipler';

/** Önce geçici dosyaya yazar: yarıda kesilen yazma eski dosyayı bozmaz */
export function jsonYaz(dosya: string, x: unknown) {
  fs.mkdirSync(path.dirname(dosya), { recursive: true });
  const g = `${dosya}.${process.pid}.tmp`;
  fs.writeFileSync(g, JSON.stringify(x));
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
export const KAYIT_SURUMU = 6;
export type Kararlar = Record<string, Record<string, Karar>>;

/** <dataDir>/<ortam>/app/<id>.json ve kararlar.json */
export class Depo {
  constructor(private readonly dir: string) {}
  private yol(id: string) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Geçersiz app id');
    return path.join(this.dir, 'app', `${id}.json`);
  }
  idler(): string[] {
    const d = path.join(this.dir, 'app');
    return fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, -5)) : [];
  }
  oku(id: string): Kayit | undefined {
    try {
      const k = jsonOku<Kayit>(this.yol(id));
      return k?.surum === KAYIT_SURUMU ? k : undefined;
    } catch {
      return undefined; // bozuk önbellek: Qlik'ten yeniden okunur
    }
  }
  yaz(id: string, k: Kayit) {
    jsonYaz(this.yol(id), k);
  }
  sil(id: string) {
    fs.rmSync(this.yol(id), { force: true });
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
