import * as fs from 'fs';
import * as path from 'path';
import type { KanitDosyasi } from '../tipler';

const DOSYA = path.resolve(__dirname, '../../../kural-kanit.json');

/** Kanıt dosyası olmadan da kural açıklamaları gösterilir */
export function kanitOku(dosya = DOSYA): KanitDosyasi {
  try {
    const d = JSON.parse(fs.readFileSync(dosya, 'utf8')) as KanitDosyasi;
    if (!Array.isArray(d.kosular) || typeof d.kurallar !== 'object' || !d.kurallar) throw new Error('kosular ya da kurallar yok');
    return { kosular: d.kosular, kurallar: d.kurallar };
  } catch (e) {
    return { kosular: [], kurallar: {}, hata: (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'kural-kanit.json bulunamadı' : `kural-kanit.json okunamadı: ${(e as Error).message}` };
  }
}
