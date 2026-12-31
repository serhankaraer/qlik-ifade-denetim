import { AyristirmaHatasi, sozcukler, type Sozcuk } from './sozcuk';

export interface Aralik {
  s: number;
  e: number;
}
export type Dugum = Aralik &
  (
    | { k: 'sayi'; v: number; ham: string }
    | { k: 'metin'; v: string }
    | { k: 'alan'; ad: string; q: 'ad' | 'koseli' | 'cift' }
    | { k: 'yt'; i: number }
    | { k: 'bos' }
    | { k: 'fn'; ad: string; ozgunAd: string; a: Dugum[]; kume?: Kume; distinct?: boolean; nodistinct?: boolean; all?: boolean; total?: true | string[] }
    | { k: 'iki'; op: string; l: Dugum; r: Dugum }
    | { k: 'tek'; op: string; x: Dugum }
    | { k: 'liste'; a: Dugum[] }
    | { k: 'kumeli'; kume: Kume; x: Dugum }
  );
export type Fn = Extract<Dugum, { k: 'fn' }>;
export type Alan = Extract<Dugum, { k: 'alan' }>;

export type KumeOge = Aralik &
  (
    | { t: 'deger'; v: string; q: 'metin' | 'cift' | 'koseli' | 'ciplak' }
    /** liste: süslü parantezin içinde, yani tek bir değer */
    | { t: 'yt'; i: number; liste?: boolean }
    | { t: 'alan'; ad: string; durum?: string }
    | { t: 'pe'; fn: 'p' | 'e'; kume?: Kume; alan?: string }
  );
export interface Degistirici extends Aralik {
  alan: string;
  /** alan adı değişkenden geliyor (değeri bilinmiyor) */
  alanYt?: number;
  /** '=', '+=', '-=', '*=', '/=' ya da '' (yalnız alan adı yazılmış) */
  op: string;
  ogeler: KumeOge[];
  /** değer tek bir liste değilse yapısı: Yil+{2025}, -{'a'}, ({1}-{2})*P(). Öğeler `ogeler` içinde sırayla durur */
  terim?: OgeTerim[];
}
/** Kümelerdeki parantez ve tekli eksi: on = terimden önce ("-(" gibi), son = kapanan parantezler */
interface Sarma {
  on?: string;
  son?: string;
}
export interface OgeTerim extends Sarma {
  op?: string;
  /** süslü parantezli değer listesi */
  liste: boolean;
  /** ogeler içindeki aralık */
  bas: number;
  bit: number;
}
/** {<A=-{'x'}>}: listedekiler dışındaki bütün değerler */
export const tersiMi = (d: Degistirici) => d.terim?.length === 1 && d.terim[0].liste && d.terim[0].on?.replace(/[()]/g, '') === '-';
export interface KumeTerim extends Aralik, Sarma {
  kimlik?: string;
  d: Degistirici[];
  op?: string;
}
export interface Kume extends Aralik {
  terimler: KumeTerim[];
}

const ONCELIK: Record<string, number> = {
  or: 1, xor: 1, bitor: 1, bitxor: 1,
  and: 2, bitand: 2,
  '=': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '<>': 4, like: 4, precedes: 4, follows: 4,
  '&': 5, '+': 6, '-': 6, '*': 7, '/': 7, '<<': 7, '>>': 7,
};
export const oncelik = (op: string) => ONCELIK[op] ?? 0;
const SOZLU = new Set(['or', 'xor', 'and', 'like', 'precedes', 'follows', 'bitor', 'bitxor', 'bitand']);
const NITELEYICI = new Set(['total', 'distinct', 'nodistinct', 'all']);
/** Parantezi TOTAL ile başlayıp hemen kapanabilen fonksiyonlar */
const TOTAL_YALNIZ = new Set(['rowno', 'noofrows', 'columnno', 'noofcolumns']);

/** Açılmış metni (ac.ts) ağaca çevirir; hata olursa AyristirmaHatasi atar. */
export function ayristir(x: string): Dugum {
  const a = new Ayristirici(x);
  return a.tamami();
}

class Ayristirici {
  private readonly w: Sozcuk[];
  private i = 0;
  constructor(private readonly x: string) {
    this.w = sozcukler(x);
  }
  private get o() {
    return this.w[this.i];
  }
  private im(v: string, n = 0) {
    const t = this.w[this.i + n];
    return t?.t === 'im' && t.v === v;
  }
  private bekle(v: string): Sozcuk {
    if (!this.im(v)) this.hata(`"${v}" bekleniyordu`);
    return this.w[this.i++];
  }
  private hata(m: string): never {
    const o = this.o;
    throw new AyristirmaHatasi(`${m}, ${o.t === 'son' ? 'ifade bitti' : `"${this.x.slice(o.s, o.e).slice(0, 30)}" geldi`}`, o.s);
  }
  private onceki() {
    return this.w[this.i - 1]?.e ?? 0;
  }

  tamami(): Dugum {
    if (this.im('=')) this.i++;
    if (this.o.t === 'son') return { k: 'bos', s: 0, e: 0 };
    const d = this.ifade(0);
    if ((this.o as Sozcuk).t !== 'son') this.hata('İfadenin sonu bekleniyordu');
    return d;
  }

  private ikiliOp(): string | undefined {
    const o = this.o;
    if (o.t === 'im') return ONCELIK[o.v] ? o.v : undefined;
    if (o.t === 'ad') {
      const v = o.v.toLowerCase();
      return SOZLU.has(v) ? v : undefined;
    }
    return undefined;
  }

  private ifade(en: number): Dugum {
    let l = this.tekli();
    for (;;) {
      const op = this.ikiliOp();
      if (!op || ONCELIK[op] <= en) return l;
      this.i++;
      const r = this.ifade(ONCELIK[op]);
      l = { k: 'iki', op, l, r, s: l.s, e: r.e };
    }
  }

  private tekli(): Dugum {
    const o = this.o;
    if (o.t === 'im' && (o.v === '-' || o.v === '+')) {
      this.i++;
      const x = this.ifade(8);
      return { k: 'tek', op: o.v, x, s: o.s, e: x.e };
    }
    const v = o.v.toLowerCase();
    if (o.t === 'ad' && (v === 'not' || v === 'bitnot') && !this.sonuMu(1)) {
      this.i++;
      const x = this.ifade(3);
      return { k: 'tek', op: v, x, s: o.s, e: x.e };
    }
    return this.atom();
  }

  /** n sonraki sözcük bir ifadeyi başlatamıyor mu */
  private sonuMu(n: number): boolean {
    const t = this.w[this.i + n];
    if (!t || t.t === 'son') return true;
    if (t.t === 'im') return !['(', '{', '-', '+'].includes(t.v) || ((t.v === '-' || t.v === '+') && this.w[this.i].v.toLowerCase() !== 'not');
    return t.t === 'ad' && SOZLU.has(t.v.toLowerCase());
  }

  private atom(): Dugum {
    const o = this.o;
    const { s, e } = o;
    switch (o.t) {
      case 'sayi':
        this.i++;
        return { k: 'sayi', v: Number(o.v), ham: o.v, s, e };
      case 'metin':
        this.i++;
        return { k: 'metin', v: o.v, s, e };
      case 'yt':
        this.i++;
        return { k: 'yt', i: Number(o.v), s, e };
      case 'koseli':
      case 'cift':
        this.i++;
        return { k: 'alan', ad: o.v, q: o.t, s, e };
      case 'ad':
        this.i++;
        if (this.im('(')) return this.fonksiyon(o);
        return { k: 'alan', ad: o.v, q: 'ad', s, e };
      case 'im':
        if (o.v === '(') {
          this.i++;
          const a = [this.ifade(0)];
          while (this.im(',')) {
            this.i++;
            a.push(this.ifade(0));
          }
          const son = this.bekle(')');
          return a.length === 1 ? { ...a[0], s, e: son.e } : { k: 'liste', a, s, e: son.e };
        }
        if (o.v === '{') {
          const kume = this.kume();
          const x = this.ifade(0);
          return { k: 'kumeli', kume, x, s, e: x.e };
        }
    }
    return this.hata('Alan, sayı ya da fonksiyon bekleniyordu');
  }

  private fonksiyon(ad: Sozcuk): Fn {
    this.bekle('(');
    const f: Fn = { k: 'fn', ad: ad.v.toLowerCase(), ozgunAd: ad.v, a: [], s: ad.s, e: 0 };
    for (;;) {
      if (this.im('{')) {
        f.kume = this.kume();
        continue;
      }
      const v = this.o.t === 'ad' ? this.o.v.toLowerCase() : '';
      if (!NITELEYICI.has(v)) break;
      const yalniz = v === 'total' && this.im(')', 1) && TOTAL_YALNIZ.has(f.ad);
      if (!yalniz && !(v === 'total' && this.im('<', 1)) && this.sonuMu(1)) break;
      this.i++;
      if (v === 'total') {
        f.total = true;
        if (this.im('<')) {
          this.i++;
          f.total = [];
          while (!this.im('>')) {
            const t = this.o;
            if (!['ad', 'koseli', 'cift', 'yt'].includes(t.t)) this.hata('TOTAL içinde alan adı bekleniyordu');
            f.total.push(t.v);
            this.i++;
            if (this.im(',')) this.i++;
          }
          this.i++;
        }
      } else if (v === 'distinct') f.distinct = true;
      else if (v === 'nodistinct') f.nodistinct = true;
      else f.all = true;
    }
    if (!this.im(')')) {
      for (;;) {
        if (this.im(',') || this.im(')')) f.a.push({ k: 'bos', s: this.o.s, e: this.o.s });
        else f.a.push(this.ifade(0));
        if (this.im(',')) {
          this.i++;
          continue;
        }
        break;
      }
    }
    f.e = this.bekle(')').e;
    return f;
  }

  // ---------- set analysis ----------
  private kume(): Kume {
    const s = this.bekle('{').s;
    const terimler: KumeTerim[] = [];
    if (!this.im('}')) this.kumeIfadesi(terimler);
    const e = this.bekle('}').e;
    return { terimler, s, e };
  }

  private kumeIfadesi(out: KumeTerim[], op?: string) {
    for (;;) {
      this.sarili(out, () => this.kumeIfadesi(out, op), () => out.push(this.kumeTerimi(op)));
      const o = this.o;
      if (o.t === 'im' && ['+', '-', '*', '/'].includes(o.v)) {
        op = o.v;
        this.i++;
        continue;
      }
      return;
    }
  }

  /** Tekli eksi (tümleyen küme) ve parantez */
  private sarili(out: Sarma[], ic: () => void, tek: () => void) {
    const bas = out.length;
    let on = '';
    if (this.im('-')) {
      this.i++;
      on = '-';
    }
    if (!this.im('(')) tek();
    else {
      on += '(';
      this.i++;
      ic();
      this.bekle(')');
      const z = out[out.length - 1];
      z.son = `${z.son ?? ''})`;
    }
    if (on) out[bas].on = on + (out[bas].on ?? '');
  }

  private kumeTerimi(op?: string): KumeTerim {
    const o = this.o;
    const t: KumeTerim = { d: [], op, s: o.s, e: o.e };
    if (['ad', 'sayi', 'koseli', 'cift', 'yt', 'metin'].includes(o.t)) {
      t.kimlik = o.t === 'yt' ? `\uE000${o.v}\uE001` : o.v;
      this.i++;
    }
    if (this.im('<>')) {
      this.i++;
    } else if (this.im('<')) {
      this.i++;
      while (!this.im('>')) {
        t.d.push(this.degistirici());
        if (this.im(',')) this.i++;
        else if (!this.im('>')) this.hata('Set analysis içinde "," ya da ">" bekleniyordu');
      }
      this.i++;
    } else if (t.kimlik === undefined) this.hata('Set analysis ifadesi bekleniyordu');
    t.e = this.onceki();
    return t;
  }

  private degistirici(): Degistirici {
    const o = this.o;
    if (!['ad', 'koseli', 'cift', 'yt'].includes(o.t)) this.hata('Set analysis içinde alan adı bekleniyordu');
    const d: Degistirici = { alan: o.t === 'yt' ? '' : o.v, op: '', ogeler: [], s: o.s, e: o.e };
    if (o.t === 'yt') d.alanYt = Number(o.v);
    this.i++;
    if (o.t === 'ad' && this.im('::')) {
      this.i++;
      d.alan = this.o.v;
      this.i++;
    }
    if (this.o.t === 'im' && ['+', '-', '*', '/'].includes(this.o.v) && this.im('=', 1)) {
      d.op = `${this.o.v}=`;
      this.i += 2;
    } else if (this.im('=')) {
      d.op = '=';
      this.i++;
    }
    // BNF'te işleç isteğe bağlıdır: <Yil {2026}>
    if (!d.op && this.im('{')) d.op = '=';
    if (d.op && !this.im(',') && !this.im('>')) {
      const l: OgeTerim[] = [];
      this.ogeIfadesi(d.ogeler, l);
      // {'a'}+{'b'} ile {'a','b'} aynı listedir
      if (l.some((t) => t.on || (t.op && t.op !== '+')) || (l.length > 1 && !l.every((t) => t.liste))) d.terim = l;
    }
    d.e = this.onceki();
    return d;
  }

  private ogeIfadesi(out: KumeOge[], l: OgeTerim[], op?: string) {
    for (;;) {
      this.sarili(l, () => this.ogeIfadesi(out, l, op), () => {
        const bas = out.length;
        const liste = this.im('{');
        this.ogeTerimi(out);
        l.push({ op, liste, bas, bit: out.length });
      });
      const o = this.o;
      if (o.t === 'im' && ['+', '-', '*', '/'].includes(o.v)) {
        op = o.v;
        this.i++;
        continue;
      }
      return;
    }
  }

  private ogeTerimi(out: KumeOge[]) {
    const o = this.o;
    if (this.im('{')) return this.ogeKumesi(out);
    if (o.t === 'yt') {
      this.i++;
      out.push({ t: 'yt', i: Number(o.v), s: o.s, e: o.e });
      return;
    }
    if (o.t === 'ad' && this.im('(', 1) && /^[pe]$/i.test(o.v)) {
      this.i += 2;
      const p: KumeOge = { t: 'pe', fn: o.v.toLowerCase() as 'p' | 'e', s: o.s, e: 0 };
      if (this.im('{')) p.kume = this.kume();
      if (!this.im(')')) {
        p.alan = this.o.v;
        this.i++;
      }
      p.e = this.bekle(')').e;
      out.push(p);
      return;
    }
    if (o.t === 'ad' || o.t === 'koseli' || o.t === 'cift') {
      this.i++;
      if (this.im('::')) {
        this.i++;
        const f = this.o;
        this.i++;
        out.push({ t: 'alan', ad: f.v, durum: o.v, s: o.s, e: f.e });
      } else out.push({ t: 'alan', ad: o.v, s: o.s, e: o.e });
      return;
    }
    this.hata('Set analysis içinde değer bekleniyordu');
  }

  /** { 'a', "b*", 2026, $(v) } : virgüller arasındaki sözcükler tek öğedir */
  private ogeKumesi(out: KumeOge[]) {
    this.bekle('{');
    while (!this.im('}')) {
      const bas = this.i;
      while (!this.im(',') && !this.im('}')) {
        if (this.o.t === 'son') this.hata('"}" bekleniyordu');
        this.i++;
      }
      const g = this.w.slice(bas, this.i);
      if (g.length === 1) {
        const o = g[0];
        const r = { s: o.s, e: o.e };
        if (o.t === 'yt') out.push({ t: 'yt', i: Number(o.v), liste: true, ...r });
        else out.push({ t: 'deger', v: o.v, q: o.t === 'metin' || o.t === 'cift' || o.t === 'koseli' ? o.t : 'ciplak', ...r });
      } else if (g.length) {
        const s = g[0].s;
        const e = g[g.length - 1].e;
        out.push({ t: 'deger', v: this.x.slice(s, e), q: 'ciplak', s, e });
      }
      if (this.im(',')) this.i++;
    }
    this.i++;
  }
}
