import { KURAL } from '../kural/katalog';
import type { Sonuc } from '../tipler';

const ONEM = { kritik: 'Kritik', uyari: 'Uyarı', bilgi: 'Bilgi' };

/** Excel'de formül sayılmasın diye = + - @ ile başlayan değerlerin önüne ' konur (Qlik ifadeleri = ile başlar) */
export function hucre(x: unknown): string {
  let s = String(x ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Excel (Türkçe) için noktalı virgülle ayrılmış, BOM'lu */
export function csv(s: Sonuc): string {
  const n = new Map(s.nesneler.map((x) => [x.id, x]));
  const satirlar = [['App', 'Sayfa', 'Nesne', 'Nesne id', 'Tip', 'Yer', 'Başlık', 'Önem', 'Kural', 'Bulgu', 'Açıklama', 'Sorunlu parça', 'Etki', 'Aksiyon', 'Öneri', 'İfade', 'Bilinçli', 'Not']];
  for (const b of s.bulgular) {
    const o = n.get(b.nesneId);
    const i = b.ifade === undefined ? undefined : s.ifadeler[b.ifade];
    const k = KURAL.get(b.kural)!;
    satirlar.push([s.app.ad, o?.sayfa ?? '', o?.baslik ?? '', b.nesneId, o?.tip ?? '', i?.yer ?? 'Nesne ayarı', i?.etiket ?? '', ONEM[b.onem], b.kural, k.ad, b.aciklama, b.parca, k.etki, k.aksiyon, b.oneri ?? '', i?.metin ?? '', b.bilincli ? 'Evet' : '', b.bilincli?.not ?? '']);
  }
  return `\uFEFF${satirlar.map((r) => r.map(hucre).join(';')).join('\r\n')}\r\n`;
}
