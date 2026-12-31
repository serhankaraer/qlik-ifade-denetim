import type { Alan, Dugum, Fn, Kume } from '../ifade/ayristir';

/** Alanın değerini her zaman daha az ayrıntılı bir değere indiren fonksiyonlar */
const YUVARLAMA = new Set(['floor', 'ceil', 'round']);
/** Yalnız güne bakan tarih fonksiyonları: alanın saat kısmı kaybolsa da sonuç değişmez */
const GUNLUK = new Set(['year', 'month', 'day', 'week', 'weekday', 'weekyear', 'monthname', 'monthstart', 'quartername', 'quarterstart', 'yearname', 'yearstart', 'weekname', 'weekstart', 'dayname', 'daystart']);
const PARCA = new Set(['subfield', 'left', 'right', 'mid', 'upper', 'lower', 'capitalize', 'trim', 'ltrim', 'rtrim', 'replace', 'keepchar', 'purgechar', 'textbetween', 'extractregex', 'extractregexgroup', 'jsonget']);
const CEVIRME = new Set(['num#', 'date#', 'time#', 'timestamp#']);
/** Yalnız görüntüyü değiştirir */
const BICIM = new Set(['date', 'time', 'timestamp', 'num', 'money', 'interval']);
/** Floor(Max(X)) = Max(Floor(X)): sıralamayı bozmayan toplamlar aradan geçilir */
const GECIRGEN = new Set(['min', 'max', 'only', 'minstring', 'maxstring']);

type Sinif = 'yuvarlama' | 'gun' | 'gunluk' | 'parca' | 'cevirme';
interface Bicim {
  /** alan adının yerinde · olan yazım */
  yazi: string;
  sinif: Sinif;
  /** içinde metin parçalama ya da tür çevirme yok: script'te aynı adla yazılırsa ekrandaki ifade değişmeden çalışır */
  sade: boolean;
  tarih: boolean;
}
interface Kullanim {
  bicimler: Map<string, Bicim>;
  /** alanın ayrıntılı değeriyle kullanıldığı bir yer var */
  ham: boolean;
  /** değeri ekranda görünebilir ya da karşılaştırılır (Count ve Aggr boyutu dışında) */
  gorunur: boolean;
  nesneler: Set<string>;
}
interface Ctx {
  sar?: { anahtar: string; yazi: string; sinif: Sinif; sade: boolean };
  tarih?: boolean;
  sayim?: boolean;
}
export interface KabaSonuc {
  /** alan adının yerinde · olan yazımlar */
  bicimler: string[];
  tur: 'gun' | 'tek' | 'parca';
  /** ifadeler değişmeden alanın kendisi indirgenebilir */
  sade: boolean;
  tarih: boolean;
}

const sabit = (d: Dugum): boolean => d.k === 'sayi' || (d.k === 'metin' && !d.v.includes('\uE000')) || (d.k === 'tek' && sabit(d.x)) || (d.k === 'iki' && sabit(d.l) && sabit(d.r));

/** Metinde geçebilecek alan adları: [..], "..", '..' ve çıplak sözcükler. Bilerek geniş: kullanılmayan alan yanlışlıkla çıkmasın */
export function adlar(x: string, out: Set<string>) {
  for (const r of [/\[([^\]]+)\]/g, /"([^"]+)"/g, /'([^']+)'/g, /[\p{L}_%#@][\p{L}\p{N}_.%#@$]*/gu])
    for (const m of x.matchAll(r)) {
      const a = m[1] ?? m[0];
      out.add(a);
      // türetilmiş alan: Tarih.autoCalendar.Ay → Tarih
      for (let n = a.indexOf('.'); n > 0; n = a.indexOf('.', n + 1)) out.add(a.slice(0, n));
    }
}

/** Alanların bütün ifadelerdeki kullanılış biçimi */
export class AlanKullanimi {
  private readonly m = new Map<string, Kullanim>();

  /** var_: modelde olan alan mı */
  constructor(private readonly var_: (ad: string) => boolean) {}

  private al(ad: string): Kullanim {
    let k = this.m.get(ad);
    if (!k) this.m.set(ad, (k = { bicimler: new Map(), ham: false, gorunur: false, nesneler: new Set() }));
    return k;
  }
  ham(ad: string, nesneId?: string, sayim = false) {
    const k = this.al(ad);
    k.ham = true;
    if (!sayim) k.gorunur = true;
    if (nesneId) k.nesneler.add(nesneId);
  }
  nesneler(ad: string): string[] {
    return [...(this.m.get(ad)?.nesneler ?? [])];
  }
  gorunur(ad: string): boolean {
    return !!this.m.get(ad)?.gorunur;
  }

  ifade(kok: Dugum, nesneId: string, boyutta: boolean, degisken: (x: Alan) => boolean, yaz: (d: Dugum) => string) {
    const kume = (k?: Kume) => {
      for (const t of k?.terimler ?? [])
        for (const d of t.d) {
          this.ham(d.alan, nesneId);
          for (const o of d.ogeler) {
            if (o.t === 'alan') this.ham(o.ad, nesneId);
            if (o.t === 'pe') {
              if (o.alan) this.ham(o.alan, nesneId);
              kume(o.kume);
            }
          }
        }
    };
    const gez = (d: Dugum, c: Ctx): void => {
      if (d.k === 'alan') {
        if (degisken(d)) return;
        if (!c.sar) return this.ham(d.ad, nesneId, c.sayim);
        const k = this.al(d.ad);
        k.gorunur = true;
        k.nesneler.add(nesneId);
        const eski = k.bicimler.get(c.sar.anahtar);
        k.bicimler.set(c.sar.anahtar, { yazi: eski?.yazi ?? c.sar.yazi, sinif: c.sar.sinif, sade: c.sar.sade, tarih: !!c.tarih || !!eski?.tarih });
        return;
      }
      // metin olarak yazılmış alan adı $(=…) ile alana dönebilir
      if (d.k === 'metin') return void (this.var_(d.v) && this.ham(d.v, nesneId));
      if (d.k === 'kumeli') {
        kume(d.kume);
        return gez(d.x, {});
      }
      if (d.k === 'fn') return this.fonksiyon(d, c, gez, kume, nesneId, boyutta, yaz);
      if (d.k === 'iki') [d.l, d.r].forEach((x) => gez(x, {}));
      if (d.k === 'tek') gez(d.x, {});
      if (d.k === 'liste') d.a.forEach((x) => gez(x, { sayim: c.sayim }));
    };
    gez(kok, {});
  }

  private fonksiyon(d: Fn, c: Ctx, gez: (d: Dugum, c: Ctx) => void, kume: (k?: Kume) => void, nesneId: string, boyutta: boolean, yaz: (d: Dugum) => string) {
    kume(d.kume);
    if (Array.isArray(d.total)) d.total.forEach((a) => this.ham(a, nesneId));
    if (d.ad === 'aggr') {
      if (d.a[0]) gez(d.a[0], {});
      return d.a.slice(1).forEach((x) => gez(x, { sayim: !boyutta }));
    }
    const degisen = d.a.filter((x) => !sabit(x));
    if (degisen.length === 1 && !d.kume && (BICIM.has(d.ad) || GECIRGEN.has(d.ad))) {
      d.a.forEach((x) => x !== degisen[0] && gez(x, {}));
      return gez(degisen[0], { ...c, sayim: false, tarih: c.tarih || d.ad === 'date' || d.ad === 'timestamp' });
    }
    if (degisen.length === 1 && GECIRGEN.has(d.ad)) return gez(degisen[0], c);
    const sinif = degisen.length === 1 && d.a[0] === degisen[0] ? sinifi(d) : undefined;
    if (sinif) {
      const yer = (ad: string) => `${ad}(${['·', ...d.a.slice(1).map(yaz)].join(', ')})`;
      const sade = sinif !== 'parca' && sinif !== 'cevirme';
      const [a, y] = [yer(d.ad), yer(d.ozgunAd)];
      // en dıştaki fonksiyon alanın görünen ayrıntısını belirler, içtekiler yazıma eklenir
      const sar = c.sar ? { anahtar: c.sar.anahtar.replace('·', () => a), yazi: c.sar.yazi.replace('·', () => y), sinif: sinif === 'gun' && c.sar.sinif === 'gunluk' ? ('gun' as const) : c.sar.sinif, sade: c.sar.sade && sade } : { anahtar: a, yazi: y, sinif, sade };
      return gez(degisen[0], { sar, tarih: c.tarih || sinif === 'gunluk' || GUNLUK.has(d.ad) });
    }
    if (d.ad === 'if') return d.a.forEach((x, n) => gez(x, { sayim: n > 0 && c.sayim }));
    const sayim = d.ad === 'count' || d.ad === 'numericcount' || d.ad === 'textcount' || d.ad === 'nullcount';
    d.a.forEach((x) => gez(x, { sayim: sayim && (x.k === 'alan' || (x.k === 'fn' && x.ad === 'if')) }));
  }

  /** Alan her yerde aynı ya da yalnız güne bakan bir çevirmeyle kullanılıyorsa */
  kaba(ad: string): KabaSonuc | undefined {
    const k = this.m.get(ad);
    if (!k || k.ham || !k.bicimler.size) return undefined;
    const l = [...k.bicimler.values()];
    const tarih = l.some((b) => b.tarih);
    if (l.every((b) => b.sade) && l.every((b) => b.sinif === 'gun' || b.sinif === 'gunluk') && l.some((b) => b.sinif === 'gun')) return { bicimler: l.map((b) => b.yazi), tur: 'gun', sade: true, tarih };
    if (l.length === 1) return { bicimler: [l[0].yazi], tur: 'tek', sade: l[0].sade && l[0].sinif === 'yuvarlama', tarih };
    if (l.length <= 4 && l.every((b) => b.sinif === 'parca')) return { bicimler: l.map((b) => b.yazi), tur: 'parca', sade: false, tarih };
    return undefined;
  }
}

function sinifi(d: Fn): Sinif | undefined {
  if (d.ad === 'floor' && (d.a.length === 1 || (d.a.length === 2 && d.a[1].k === 'sayi' && d.a[1].v === 1))) return 'gun';
  if (d.ad === 'daystart' || d.ad === 'dayname') return d.a.length === 1 ? 'gun' : undefined;
  if (YUVARLAMA.has(d.ad)) return 'yuvarlama';
  if (GUNLUK.has(d.ad)) return 'gunluk';
  if (PARCA.has(d.ad)) return 'parca';
  if (CEVIRME.has(d.ad)) return 'cevirme';
  return undefined;
}
