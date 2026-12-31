import type { Model } from '../tipler';

export interface Adim {
  a: string;
  b: string;
  /** iki tablonun ortak alanları */
  alanlar: string[];
}

/** Veri modeli: alan → tablo, tablolar arası bağlar */
export class ModelGrafi {
  private readonly alan = new Map<string, { tablolar: string[]; farkli: number }>();
  /** seçimden bağımsız toplam script'e ancak section access yoksa taşınır; bilinmiyorsa var sayılır */
  readonly yetkisiz: boolean;
  private readonly satir = new Map<string, number>();
  private readonly komsu = new Map<string, Map<string, string[]>>();
  private readonly kucuk = new Map<string, string>();

  constructor(m: Model) {
    this.yetkisiz = m.sectionAccess === false;
    for (const t of m.tablolar) this.satir.set(t.ad, t.satir);
    for (const f of m.alanlar) {
      this.alan.set(f.ad, { tablolar: f.tablolar, farkli: f.farkli });
      this.kucuk.set(f.ad.toLocaleLowerCase('tr'), f.ad);
      for (const a of f.tablolar)
        for (const b of f.tablolar) {
          if (a === b) continue;
          const k = this.komsu.get(a) ?? new Map<string, string[]>();
          k.set(b, [...(k.get(b) ?? []), f.ad]);
          this.komsu.set(a, k);
        }
    }
  }
  var(ad: string) {
    if (this.alan.has(ad) || ad.startsWith('$')) return true;
    // türetilmiş alan (Tarih.autoCalendar.Ay) alan listesinde olmayabilir; kök alanı aranır
    const t = /^(.+)\.[^.]+\.[^.]+$/.exec(ad);
    return !!t && this.alan.has(t[1]);
  }
  benzer(ad: string) {
    return this.kucuk.get(ad.toLocaleLowerCase('tr'));
  }
  tablolar(ad: string): string[] {
    return this.alan.get(ad)?.tablolar ?? [];
  }
  farkli(ad: string): number | undefined {
    return this.alan.get(ad)?.farkli;
  }
  satirSayisi(t: string): number {
    return this.satir.get(t) ?? 0;
  }
  /** en kısa bağ yolu; bağ yoksa undefined */
  yol(bas: string, hedef: Set<string>): Adim[] | undefined {
    if (hedef.has(bas)) return [];
    const once = new Map<string, Adim | null>([[bas, null]]);
    const q = [bas];
    while (q.length) {
      const a = q.shift()!;
      for (const [b, alanlar] of this.komsu.get(a) ?? []) {
        if (once.has(b)) continue;
        once.set(b, { a, b, alanlar });
        if (hedef.has(b)) {
          const out: Adim[] = [];
          for (let x = once.get(b); x; x = once.get(x.a)) out.unshift(x);
          return out;
        }
        q.push(b);
      }
    }
    return undefined;
  }
  /**
   * a'nın bir satırı b'de birden çok satıra bağlanıyor mu. Ortak alanın farklı değer sayısı b'nin satır sayısından
   * azsa b'de tekrar kesindir. Birden çok ortak alan (bileşik anahtar) bu sayılarla bilinemez: hayır sayılır.
   */
  cogaltir(x: Adim): boolean {
    if (x.alanlar.length !== 1) return false;
    return (this.farkli(x.alanlar[0]) ?? Infinity) < this.satirSayisi(x.b);
  }
}
