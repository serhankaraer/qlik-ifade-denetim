/**
 * Yapı sorgusu: Qlik ifadesi gibi yazılan, jokerli kalıplar. Burada yalnız yazım vardır (ayrıştırma ve geri yazma), arayüz de kullanır;
 * ağaçla karşılaştırma kalip-esle.ts'tedir.
 *
 * Qlik yazımıyla karışmaması için: * değer beklenen yerde joker, işleç yerinde çarpmadır · ?x = 0 Qlik karşılaştırmasıdır, adı
 * verilen parça ?x:kalıp ile tanımlanır · koşullar süslü parantezle bitişik yazılır: #sayı{>5}, Match(...){parametre>4}
 */
export type Karsilastirma = '=' | '<>' | '<' | '>' | '<=' | '>=';
/** ad boş: değerin kendisi (#sayı{>5}) · parametre: parametre sayısı · kat: aynı fonksiyonun iç içe kaç kez geçtiği */
export interface Kosul {
  ad: '' | 'parametre' | 'kat';
  op: Karsilastirma;
  v: number;
}
export interface FnKalip {
  k: 'fn';
  /** ad kalıbı ya da "#toplam" gibi tür; biri yeter */
  ad: string[];
  a: Kalip[];
  /** true: bulunmalı, false: bulunmamalı */
  nit?: Partial<Record<'distinct' | 'nodistinct' | 'total' | 'all', boolean>>;
  /** TOTAL <…> içinde bulunması gereken alanlar */
  totalAlan?: string[];
  set?: SetKalip;
  kosul?: Kosul[];
}
export type Kalip =
  | FnKalip
  /** *: herhangi bir değer · kalan: ... · delik: ?? sorgu kurulurken buraya ne gelebileceği sorulur · bos: boş parametre */
  | { k: 'her' | 'kalan' | 'delik' | 'bos' }
  /** en, son: kaçıncı fonksiyon düzeyinde; 1 hemen burada, 2 arada bir fonksiyon var */
  | { k: 'derin'; x: Kalip; en?: number; son?: number }
  | { k: 'secenek'; l: Kalip[] }
  | { k: 'degil'; x: Kalip }
  | { k: 'tur'; ad: string; kosul?: Kosul[] }
  | { k: 'ayni'; ad: string; x?: Kalip }
  | { k: 'alan'; ad: string }
  | { k: 'metin'; v: string }
  | { k: 'sayi'; ham: string }
  | { k: 'degisken'; ad: string }
  | { k: 'dse'; x: Kalip }
  | { k: 'iki'; op: string; l: Kalip; r: Kalip }
  | { k: 'tek'; op: string; x: Kalip }
  | { k: 'set'; set: SetKalip }
  | { k: 'kumeli'; set: SetKalip; x: Kalip };
/** t boşsa herhangi bir set */
export interface SetKalip {
  degil?: true;
  /** {>> Max(...)}: set'in içinde herhangi bir yerde */
  derin?: Kalip;
  t: SetTerimKalip[];
}
export interface SetTerimKalip {
  op?: string;
  kimlik?: string;
  /** yoksa <…> aranmaz */
  d?: SetKosulKalip[];
}
export interface SetKosulKalip {
  /** alan adı kalıbı, "#dse" ya da "??" */
  alan: string;
  op?: string;
  /** yoksa değere bakılmaz */
  deger?: OgeKalip[];
  /** Alan=: seçimi kaldırır */
  kaldir?: true;
}
export type OgeKalip =
  | { t: 'her' | 'delik' }
  | { t: 'tur'; ad: string; kosul?: Kosul[] }
  /** x: metindeki $(=…) kalıpları; v içinde yerleri \uE000 */
  | { t: 'metin'; q: 'tek' | 'cift' | 'yok'; v: string; x: Kalip[] }
  | { t: 'arama'; x: Kalip }
  | { t: 'dse'; x: Kalip }
  | { t: 'degisken'; ad: string }
  | { t: 'pe'; fn: 'p' | 'e'; set?: SetKalip; alan?: string };
export type Sorgu = { k: 've' | 'veya'; l: Sorgu[] } | { k: 'degil'; x: Sorgu } | { k: 'yer'; alan: string; v: string } | { k: 'kalip'; x: Kalip };

export class KalipHatasi extends Error {
  constructor(
    message: string,
    readonly konum: number,
  ) {
    super(message);
  }
}

/** Büyük küçük harf ve ı/i farkı aranmaz */
export const sadeAd = (x: string) => x.toLocaleLowerCase('tr').replace(/ı/g, 'i');
const TURKCESIZ: Record<string, string> = { ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c' };
const yalin = (x: string) => sadeAd(x).replace(/[şğüöç]/g, (c) => TURKCESIZ[c]);

export interface KalipTuru {
  ad: string;
  aciklama: string;
  /** deger: parametrede · fn: fonksiyon türü, parantez alabilir · set: set koşulunun değeri */
  yer: ('deger' | 'fn' | 'set')[];
}
export const KALIP_TURLERI: KalipTuru[] = [
  { ad: 'sayı', aciklama: 'sabit sayı', yer: ['deger', 'set'] },
  { ad: 'metin', aciklama: 'tırnaklı sabit metin', yer: ['deger', 'set'] },
  { ad: 'alan', aciklama: 'alan adı', yer: ['deger'] },
  { ad: 'değişken', aciklama: 'değişkenden gelen değer', yer: ['deger', 'set'] },
  { ad: 'dse', aciklama: '$(=…) açılımı', yer: ['deger', 'set'] },
  { ad: 'koşul', aciklama: 'karşılaştırma, and, or, not', yer: ['deger'] },
  { ad: 'işlem', aciklama: 'dört işlem ya da & birleştirme', yer: ['deger'] },
  { ad: 'fonksiyon', aciklama: 'herhangi bir fonksiyon', yer: ['deger', 'fn'] },
  { ad: 'toplam', aciklama: 'toplama fonksiyonu: Sum, Count, Avg…', yer: ['fn'] },
  { ad: 'seçme', aciklama: 'If, Pick, Match, Alt…', yer: ['fn'] },
  { ad: 'range', aciklama: 'Range fonksiyonları', yer: ['fn'] },
  { ad: 'satır', aciklama: 'satırlar arası: Above, RowNo, Rank…', yer: ['fn'] },
  { ad: 'tarih', aciklama: 'tarih ve zaman fonksiyonu', yer: ['fn'] },
  { ad: 'biçim', aciklama: 'Num, Date, Text, Dual…', yer: ['fn'] },
  { ad: 'yazı', aciklama: 'metin fonksiyonu: Left, SubField…', yer: ['fn'] },
  { ad: 'renk', aciklama: 'renk fonksiyonu', yer: ['fn'] },
  { ad: 'arama', aciklama: 'set içinde arama: joker, aralık ya da hesaplama', yer: ['set'] },
  { ad: 'joker', aciklama: 'yıldızlı ya da soru işaretli arama', yer: ['set'] },
  { ad: 'aralık', aciklama: '">=…" gibi aralık araması', yer: ['set'] },
  { ad: 'hesaplama', aciklama: '"=Sum(…)>0" gibi hesaplamalı arama', yer: ['set'] },
  { ad: 'seçim', aciklama: 'başka alanın seçimi: Alan=BaskaAlan', yer: ['set'] },
];
const TUR = new Map(KALIP_TURLERI.map((t) => [yalin(t.ad), t]));
/** Sorgudaki "app:Satış*" gibi koşulların arama alanındaki karşılığı */
export const YER_ALANLARI: Record<string, string> = { app: 'app', stream: 'stream', sahip: 'sahip', değiştiren: 'degistiren', sayfa: 'sayfa', tip: 'tip', yer: 'yer', kural: 'kural', değişken: 'edegisken' };
const YER = new Map(Object.keys(YER_ALANLARI).map((x) => [yalin(x), x]));

const ONCELIK: Record<string, number> = { or: 1, xor: 1, bitor: 1, bitxor: 1, and: 2, bitand: 2, '=': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '<>': 4, '~': 4, like: 4, precedes: 4, follows: 4, '&': 5, '+': 6, '-': 6, '*': 7, '/': 7 };
const AD_ILK = /[\p{L}_@%]/u;
const AD_DEVAM = /[\p{L}\p{M}\p{N}_@#$%.]/u;
const NITELEYICI = ['distinct', 'nodistinct', 'total', 'all'] as const;
const BAGLAC = new Map([['VE', 've'], ['VEYA', 'veya'], ['DEĞİL', 'degil'], ['DEGIL', 'degil']]);

export function sorguOku(x: string): Sorgu {
  return new Okuyucu(x).tamami();
}

class Okuyucu {
  private i = 0;
  constructor(private readonly x: string) {}

  tamami(): Sorgu {
    this.bosluk();
    if (this.bitti()) this.hata('Sorgu boş');
    const s = this.veya();
    if (!this.bitti()) this.hata(this.x[this.i] === ')' ? 'Fazladan ")"' : 'Burada VE, VEYA ya da bir işleç bekleniyordu');
    return s;
  }

  // ---------- karakterler ----------
  private bosluk() {
    while (/\s/.test(this.x[this.i] ?? '')) this.i++;
  }
  private bitti() {
    return this.i >= this.x.length;
  }
  private bu(v: string) {
    return this.x.startsWith(v, this.i);
  }
  private al(v: string): boolean {
    if (!this.bu(v)) return false;
    this.i += v.length;
    this.bosluk();
    return true;
  }
  private bekle(v: string, ne = '') {
    if (!this.al(v)) this.hata(`${ne || `"${v}"`} bekleniyordu`);
  }
  private hata(m: string, konum = this.i): never {
    throw new KalipHatasi(m, Math.min(konum, this.x.length));
  }
  /** imleci oynatmadan sıradaki ad */
  private adBak(): string {
    if (!AD_ILK.test(this.x[this.i] ?? '')) return '';
    let j = this.i + 1;
    while (j < this.x.length && AD_DEVAM.test(this.x[j])) j++;
    return this.x.slice(this.i, j);
  }
  private tirnakli(ac: string): string {
    const kapat = ac === '[' ? ']' : ac;
    const bas = this.i++;
    let v = '';
    for (; ; this.i++) {
      if (this.bitti()) this.hata(ac === '[' ? 'Köşeli parantez kapanmamış' : 'Tırnak kapanmamış', bas);
      if (this.x[this.i] === kapat) {
        if (this.x[this.i + 1] !== kapat) break;
        this.i++;
      }
      v += this.x[this.i];
    }
    this.i++;
    return v;
  }
  private sayi(): string {
    return /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(this.x.slice(this.i, this.i + 60))?.[0] ?? '';
  }

  // ---------- VE, VEYA, DEĞİL ----------
  private baglac(): string | undefined {
    return BAGLAC.get(this.adBak());
  }
  private zincir(k: 've' | 'veya', alt: () => Sorgu): Sorgu {
    const l = [alt()];
    for (;;) {
      if (this.baglac() === k) this.al(this.adBak());
      // app:Satış* yer:Ölçü Sum(...): yer koşulları bağlaçsız da yazılabilir
      else if (k === 'veya' || this.bitti() || this.bu(')') || this.baglac() || !(this.yerAdi() || l[l.length - 1].k === 'yer')) break;
      l.push(alt());
    }
    return l.length > 1 ? { k, l } : l[0];
  }
  private yerAdi(): string {
    const ad = this.adBak();
    return ad && this.x[this.i + ad.length] === ':' ? ad : '';
  }
  private veya(): Sorgu {
    return this.zincir('veya', () => this.zincir('ve', () => this.tekSorgu()));
  }
  private tekSorgu(): Sorgu {
    const b = this.baglac();
    if (b === 'degil') {
      this.al(this.adBak());
      return { k: 'degil', x: this.tekSorgu() };
    }
    if (b) this.hata(`${this.adBak()} öncesinde bir kalıp bekleniyordu`);
    const ad = this.yerAdi();
    if (ad) {
      const alan = YER.get(yalin(ad));
      if (!alan) this.hata(`"${ad}:" bilinmiyor. Kullanılabilenler: ${Object.keys(YER_ALANLARI).join(', ')}`);
      this.al(`${ad}:`);
      let v: string;
      if (this.bu('"') || this.bu("'")) v = this.tirnakli(this.x[this.i]);
      else {
        v = /^[^\s()|]*/.exec(this.x.slice(this.i))![0];
        this.i += v.length;
      }
      if (!v) this.hata(`"${ad}:" sonrasında değer bekleniyordu`);
      this.bosluk();
      return { k: 'yer', alan, v };
    }
    const bas = this.i;
    try {
      return { k: 'kalip', x: this.ifade(0) };
    } catch (e) {
      if (!(e instanceof KalipHatasi) || this.x[bas] !== '(') throw e;
      // (A(...) VEYA B(...)) VE C(...): parantez kalıbın değil bağlaçların
      this.i = bas;
      try {
        this.al('(');
        const s = this.veya();
        this.bekle(')');
        return s;
      } catch (e2) {
        throw e2 instanceof KalipHatasi && e2.konum < e.konum ? e : e2;
      }
    }
  }

  // ---------- kalıp ----------
  private ikiliOp(): string | undefined {
    const ad = this.adBak().toLowerCase();
    if (ad) return ONCELIK[ad] ? ad : undefined;
    if (this.bu('>>')) return undefined;
    for (const op of ['<=', '>=', '<>', '=', '<', '>', '~', '&', '+', '-', '*', '/']) if (this.bu(op)) return op;
    return undefined;
  }
  private ifade(en: number): Kalip {
    let l = this.tekli();
    for (;;) {
      const op = this.ikiliOp();
      if (!op || ONCELIK[op] <= en) return l;
      if (l.k === 'kalan') this.hata('"..." bir işlemin parçası olamaz, * kullanın');
      this.i += op.length;
      this.bosluk();
      l = { k: 'iki', op, l, r: this.tekDeger(this.ifade(ONCELIK[op])) };
    }
  }
  private tekDeger(x: Kalip): Kalip {
    if (x.k === 'kalan') this.hata('"..." yalnız parametre listesinde kullanılır, tek değer için * yazın');
    return x;
  }
  private tekli(): Kalip {
    for (const op of ['-', '+']) if (this.al(op)) return { k: 'tek', op, x: this.tekDeger(this.ifade(8)) };
    const ad = this.adBak();
    if (ad.toLowerCase() === 'not' && !/^\s*[,()]|^\s*$/.test(this.x.slice(this.i + 3))) {
      this.al(ad);
      return { k: 'tek', op: 'not', x: this.tekDeger(this.ifade(3)) };
    }
    return this.atom();
  }

  private atom(): Kalip {
    const c = this.x[this.i] ?? '';
    if (this.al('...') || this.al('…')) return { k: 'kalan' };
    if (this.bu('??')) return this.al('??'), { k: 'delik' };
    if (this.bu('>>')) {
      this.i += 2;
      let [en, son]: (number | undefined)[] = [];
      if (this.al('{')) {
        en = this.tamSayi();
        son = this.al(',') ? (this.bu('}') ? undefined : this.tamSayi()) : en;
        this.bekle('}');
      }
      this.bosluk();
      return { k: 'derin', x: this.tekDeger(this.atom()), ...(en !== undefined && { en }), ...(son !== undefined && { son }) };
    }
    if (c === '*') {
      this.i++;
      if (this.bu('(')) return this.fonksiyon(['*']);
      this.bosluk();
      return { k: 'her' };
    }
    if (c === '!') {
      this.al('!');
      if (this.bu('{')) return this.setli({ ...this.set(), degil: true });
      return { k: 'degil', x: this.tekDeger(this.atom()) };
    }
    if (c === '?') {
      this.i++;
      const ad = this.adBak();
      if (!ad) this.hata('"?" sonrasında bir ad bekleniyordu, örneğin ?x');
      this.i += ad.length;
      if (this.x[this.i] === ':') {
        this.al(':');
        return { k: 'ayni', ad, x: this.tekDeger(this.atom()) };
      }
      this.bosluk();
      return { k: 'ayni', ad };
    }
    if (c === '#') {
      const ad = this.tur();
      if (this.bu('(')) return this.fnTuru(ad), this.fonksiyon([`#${ad}`]);
      const kosul = this.kosullar(['']);
      this.bosluk();
      return { k: 'tur', ad, ...(kosul && { kosul }) };
    }
    if (c === '(') return this.parantez();
    if (c === '{') return this.setli(this.set());
    if (c === "'") {
      const v = this.tirnakli(c);
      this.bosluk();
      return { k: 'metin', v };
    }
    if (c === '"' || c === '[') {
      const ad = this.tirnakli(c);
      if (c === '[' && this.bu('(')) return this.fonksiyon([ad]);
      this.bosluk();
      return { k: 'alan', ad };
    }
    if (c === '$') return this.dolar();
    const ham = this.sayi();
    if (ham) return this.al(ham), { k: 'sayi', ham };
    const ad = this.adBak();
    if (!ad) this.hata(this.bitti() ? 'Sorgu yarım kaldı, burada bir değer ya da fonksiyon bekleniyordu' : 'Burada bir değer ya da fonksiyon bekleniyordu');
    if (BAGLAC.has(ad)) this.hata(`${ad} yalnız kalıpların arasında kullanılır`);
    this.i += ad.length;
    const s = this.i;
    this.bosluk();
    if (this.bu('(')) return this.fonksiyon([ad]);
    this.i = s;
    this.bosluk();
    return { k: 'alan', ad };
  }

  private tamSayi(): number {
    const m = /^\d+/.exec(this.x.slice(this.i));
    if (!m) this.hata('Sayı bekleniyordu');
    this.al(m![0]);
    return Number(m![0]);
  }
  /** #ad; boşluk atlanmaz */
  private tur(): string {
    const bas = this.i++;
    const ad = this.adBak();
    const t = TUR.get(yalin(ad));
    if (!t) this.hata(`"#${ad}" bilinmiyor. Kullanılabilenler: ${KALIP_TURLERI.map((y) => `#${y.ad}`).join(', ')}`, bas);
    this.i += ad.length;
    return t!.ad;
  }
  private fnTuru(ad: string) {
    if (!TUR.get(yalin(ad))!.yer.includes('fn')) this.hata(`#${ad} bir fonksiyon türü değil, parantez alamaz`);
  }
  /** (A|B) ya da (Sum|Avg)(...) */
  private parantez(): Kalip {
    this.al('(');
    const l = [this.tekDeger(this.ifade(0))];
    while (this.al('|')) l.push(this.tekDeger(this.ifade(0)));
    if (!this.bu(')')) this.hata('")" ya da "|" bekleniyordu');
    this.i++;
    if (this.bu('(') && l.every((y) => y.k === 'alan' || (y.k === 'tur' && !y.kosul))) {
      return this.fonksiyon(l.map((y) => (y.k === 'tur' ? (this.fnTuru(y.ad), `#${y.ad}`) : (y as { ad: string }).ad)));
    }
    this.bosluk();
    return l.length > 1 ? { k: 'secenek', l } : l[0];
  }
  private dolar(): Kalip {
    const bas = this.i;
    this.i++;
    if (!this.al('(')) this.hata('"$(" bekleniyordu', bas);
    if (this.al('=')) {
      const x = this.ifade(0);
      this.bekle(')');
      return { k: 'dse', x: x.k === 'kalan' ? { k: 'her' } : x };
    }
    const ad = this.degiskenAdi();
    return { k: 'degisken', ad };
  }
  /** $( sonrası: ad ve varsa parametreler; parametrelere bakılmaz */
  private degiskenAdi(): string {
    let d = 1;
    const bas = this.i;
    for (; !this.bitti(); this.i++) {
      if (this.x[this.i] === '(') d++;
      else if (this.x[this.i] === ')' && --d === 0) break;
    }
    if (this.bitti()) this.hata('"$(" kapanmamış', bas - 2);
    const ad = this.x.slice(bas, this.i).split('(')[0].trim();
    if (!ad) this.hata('Değişken adı bekleniyordu', bas);
    this.al(')');
    return ad;
  }

  private kosullar(adlar: Kosul['ad'][]): Kosul[] | undefined {
    if (!this.bu('{')) return undefined;
    this.al('{');
    const l: Kosul[] = [];
    do {
      const y = this.adBak();
      const ad = y && ({ parametre: 'parametre', params: 'parametre', param: 'parametre', kat: 'kat' } as const)[yalin(y)];
      if (!adlar.includes(ad || '') || (y && !ad)) this.hata(adlar[0] === '' ? 'Koşul böyle yazılır: #sayı{>5}' : 'Koşul böyle yazılır: {parametre>4} ya da {kat>=3}');
      this.al(y);
      const op = (['<=', '>=', '<>', '=', '<', '>'] as const).find((o) => this.al(o));
      if (!op) this.hata('Karşılaştırma işareti bekleniyordu');
      const eksi = this.al('-');
      const s = this.sayi();
      if (!s) this.hata('Sayı bekleniyordu');
      this.al(s);
      l.push({ ad: ad || '', op: op!, v: Number(s) * (eksi ? -1 : 1) });
    } while (this.al(','));
    this.bekle('}');
    return l;
  }

  private fonksiyon(ad: string[]): FnKalip {
    this.al('(');
    const f: FnKalip = { k: 'fn', ad, a: [] };
    for (;;) {
      const degil = this.bu('!');
      const s = this.i;
      if (degil) this.al('!');
      if (this.bu('{')) {
        if (f.set) this.hata('İkinci bir set yazılamaz');
        f.set = { ...this.set(), ...(degil && { degil }) };
        if (this.bu(',')) this.hata('Set ile parametre arasında virgül olmaz');
        continue;
      }
      const y = this.adBak();
      const n = NITELEYICI.find((z) => z === y.toLowerCase());
      if (!n || (!degil && /^\s*[,)=<>+\-*/&(]/.test(this.x.slice(this.i + y.length)) && !(n === 'total' && /^\s*<|^\s*\*\s*[,)]/.test(this.x.slice(this.i + y.length))) && !/^\s*\*\s*[,)]/.test(this.x.slice(this.i + y.length)))) {
        this.i = s;
        break;
      }
      this.al(y);
      f.nit = { ...f.nit, [n]: !degil };
      if (n === 'total' && !degil && this.al('<')) {
        f.totalAlan = [];
        do f.totalAlan.push(this.alanAdi());
        while (this.al(','));
        this.bekle('>');
      }
    }
    // {...} ya da niteleyiciden sonra parametre yazılmadıysa hepsi uyar
    if (this.bu(')') && (f.set || f.nit)) f.a.push({ k: 'kalan' });
    else if (!this.bu(')')) {
      do f.a.push(this.bu(',') || this.bu(')') ? { k: 'bos' } : this.ifade(0));
      while (this.al(','));
    }
    if (!this.bu(')')) this.hata(this.bitti() ? `${ad[0]}( kapanmamış, ")" bekleniyordu` : '"," ya da ")" bekleniyordu');
    this.i++;
    const kosul = this.kosullar(['parametre', 'kat']);
    if (kosul) f.kosul = kosul;
    this.bosluk();
    return f;
  }

  // ---------- set ----------
  /** {…} tek başına ya da {<…>} Sum(X) */
  private setli(set: SetKalip): Kalip {
    if (this.bitti() || /^[),|}]/.test(this.x.slice(this.i)) || this.baglac() || this.ikiliOp()) return { k: 'set', set };
    return { k: 'kumeli', set, x: this.tekDeger(this.atom()) };
  }
  private set(): SetKalip {
    this.al('{');
    const s: SetKalip = { t: [] };
    if (this.bu('>>')) {
      this.al('>>');
      s.derin = this.tekDeger(this.atom());
    } else if (!this.al('...') && !this.al('…')) {
      let op: string | undefined;
      for (;;) {
        s.t.push(this.setTerimi(op));
        op = ['+', '-', '*', '/'].find((o) => this.al(o));
        if (!op) break;
      }
    }
    this.bekle('}', 'Set kalıbında "}"');
    return s;
  }
  private setTerimi(op?: string): SetTerimKalip {
    const t: SetTerimKalip = op ? { op } : {};
    if (!this.bu('<')) {
      const c = this.x[this.i] ?? '';
      if (c === '[' || c === '"') t.kimlik = this.tirnakli(c);
      else {
        t.kimlik = c === '$' ? '$' : this.sayi() || this.adBak();
        if (!t.kimlik) this.hata('Set kalıbı bekleniyordu, örneğin {<Alan=...>} ya da herhangi bir set için {...}');
        this.i += t.kimlik.length;
      }
      this.bosluk();
    }
    if (this.al('<')) {
      t.d = [];
      while (!this.bu('>')) {
        if (!this.al('...') && !this.al('…')) t.d.push(this.setKosulu());
        if (!this.al(',') && !this.bu('>')) this.hata('Set kalıbında "," ya da ">" bekleniyordu');
      }
      this.al('>');
    }
    return t;
  }
  private alanAdi(): string {
    const c = this.x[this.i] ?? '';
    let ad = '';
    if (this.bu('??')) ad = '??';
    else if (c === '*') ad = '*';
    if (ad) return this.al(ad), ad;
    if (c === '[' || c === '"') {
      ad = this.tirnakli(c);
      this.bosluk();
      return ad;
    }
    if (c === '#') {
      const bas = this.i;
      const t = this.tur();
      if (t !== 'dse') this.hata('Alan yerinde yalnız #dse kullanılır', bas);
      this.bosluk();
      return '#dse';
    }
    ad = this.adBak();
    if (!ad) this.hata('Alan adı bekleniyordu');
    this.al(ad);
    return ad;
  }
  private setKosulu(): SetKosulKalip {
    const k: SetKosulKalip = { alan: this.alanAdi() };
    k.op = ['+=', '-=', '*=', '/=', '='].find((o) => this.al(o));
    if (!k.op) {
      delete k.op;
      return k;
    }
    if (this.bu(',') || this.bu('>')) {
      k.kaldir = true;
      return k;
    }
    if (this.bu('#') && /^#kald[iıİI]r/i.test(this.x.slice(this.i))) {
      this.i += 1;
      this.al(this.adBak());
      k.kaldir = true;
    } else if (!this.al('...') && !this.al('…')) k.deger = this.bu('{') ? this.ogeler() : [this.oge()];
    return k;
  }
  private ogeler(): OgeKalip[] {
    this.al('{');
    const l: OgeKalip[] = [];
    while (!this.bu('}')) {
      if (!this.al('...') && !this.al('…')) l.push(this.oge());
      if (!this.al(',') && !this.bu('}')) this.hata('Değer listesinde "," ya da "}" bekleniyordu');
    }
    this.al('}');
    return l.length ? l : [{ t: 'her' }];
  }
  private oge(): OgeKalip {
    const c = this.x[this.i] ?? '';
    if (this.al('??')) return { t: 'delik' };
    if (this.al('*')) return { t: 'her' };
    if (c === '#') {
      const bas = this.i;
      const ad = this.tur();
      if (!TUR.get(yalin(ad))!.yer.includes('set')) this.hata(`#${ad} set değeri olarak kullanılamaz`, bas);
      const kosul = this.kosullar(['']);
      this.bosluk();
      return { t: 'tur', ad, ...(kosul && { kosul }) };
    }
    if (c === "'" || c === '"' || c === '[') return this.tirnakliOge(c);
    if (c === '$') {
      const x = this.dolar();
      return x.k === 'dse' ? { t: 'dse', x: x.x } : { t: 'degisken', ad: (x as { ad: string }).ad };
    }
    const m = /^([pe])\s*\(/i.exec(this.x.slice(this.i));
    if (m) {
      this.al(m[0]);
      const p: OgeKalip = { t: 'pe', fn: m[1].toLowerCase() as 'p' | 'e' };
      if (this.bu('{')) p.set = this.set();
      if (!this.al('...') && !this.al('…') && !this.bu(')')) p.alan = this.alanAdi();
      this.bekle(')');
      return p;
    }
    const v = /^-?[\d.]+/.exec(this.x.slice(this.i))?.[0] || this.adBak();
    if (!v) this.hata('Set değerinin kalıbı bekleniyordu');
    this.al(v);
    return { t: 'metin', q: 'yok', v, x: [] };
  }
  /** "=Sum(...)>0" hesaplamalı arama; ">=$(=Max(*))" gibi metinde $(=…) ayrı kalıptır */
  private tirnakliOge(c: string): OgeKalip {
    const bas = this.i + 1;
    const v = this.tirnakli(c);
    this.bosluk();
    const ic = (x: string, kay: number): Kalip => {
      const o = new Okuyucu(x);
      try {
        o.bosluk();
        const y = o.ifade(0);
        if (!o.bitti()) o.hata('Fazladan yazı');
        return y.k === 'kalan' ? { k: 'her' } : y;
      } catch (e) {
        throw e instanceof KalipHatasi ? new KalipHatasi(e.message, Math.min(kay + e.konum, this.x.length)) : e;
      }
    };
    if (c !== "'" && /^\s*=/.test(v)) {
      const es = v.indexOf('=') + 1;
      return { t: 'arama', x: ic(v.slice(es), bas + es) };
    }
    const x: Kalip[] = [];
    let y = '';
    for (let i = 0; i < v.length; i++) {
      if (!v.startsWith('$(=', i)) {
        y += v[i];
        continue;
      }
      let d = 0;
      let j = i + 1;
      for (; j < v.length; j++) if (v[j] === '(') d++;
      else if (v[j] === ')' && --d === 0) break;
      x.push(ic(v.slice(i + 3, j), bas + i + 3));
      y += '\uE000';
      i = j;
    }
    return { t: 'metin', q: c === "'" ? 'tek' : 'cift', v: y, x };
  }
}

// ---------- geri yazma ----------
const DUZ_AD = /^[\p{L}_@%][\p{L}\p{M}\p{N}_@#$%.]*$/u;
const SOZCUKLER = new Set(['or', 'xor', 'and', 'like', 'precedes', 'follows', 'bitor', 'bitxor', 'bitand', 'not', 'distinct', 'nodistinct', 'total', 'all']);
const adYaz = (x: string) => (DUZ_AD.test(x) && !BAGLAC.has(x) && !SOZCUKLER.has(x.toLowerCase()) ? x : `[${x.replace(/\]/g, ']]')}]`);
const setAlani = (x: string) => (['*', '??', '#dse'].includes(x) ? x : adYaz(x));
const kosulYaz = (l?: Kosul[]) => (l?.length ? `{${l.map((k) => `${k.ad}${k.op}${k.v}`).join(', ')}}` : '');
const fnAdi = (x: string) => (x === '*' || x[0] === '#' ? x : adYaz(x));

export function kalipYaz(p: Kalip, en = 0): string {
  switch (p.k) {
    case 'her': return '*';
    case 'kalan': return '...';
    case 'delik': return '??';
    case 'bos': return '';
    case 'derin': {
      const d = p.en === undefined && p.son === undefined ? '' : `{${p.en ?? 1}${p.son === p.en ? '' : `,${p.son ?? ''}`}}`;
      return `>>${d} ${kalipYaz(p.x, 9)}`;
    }
    case 'secenek': return `(${p.l.map((x) => kalipYaz(x)).join(' | ')})`;
    case 'degil': return `!${kalipYaz(p.x, 9)}`;
    case 'tur': return `#${p.ad}${kosulYaz(p.kosul)}`;
    case 'ayni': return `?${p.ad}${p.x ? `:${kalipYaz(p.x, 9)}` : ''}`;
    case 'alan': return adYaz(p.ad);
    case 'metin': return `'${p.v.replace(/'/g, "''")}'`;
    case 'sayi': return p.ham;
    case 'degisken': return `$(${p.ad})`;
    case 'dse': return `$(=${kalipYaz(p.x)})`;
    case 'set': return setYaz(p.set);
    case 'kumeli': return `${setYaz(p.set)} ${kalipYaz(p.x, 9)}`;
    case 'tek': return sar(`${p.op}${p.op === 'not' ? ' ' : ''}${kalipYaz(p.x, p.op === 'not' ? 3 : 8)}`, en > (p.op === 'not' ? 3 : 8));
    case 'iki': {
      const [l, r] = [kalipYaz(p.l, ONCELIK[p.op] - 1), kalipYaz(p.r, ONCELIK[p.op])];
      // * hem joker hem çarpma: yan yana gelirse okunmaz
      const bitisik = (p.op === '*' || p.op === '/') && !l.endsWith('*') && !r.startsWith('*');
      return sar(l + (bitisik ? p.op : ` ${p.op} `) + r, ONCELIK[p.op] <= en);
    }
    case 'fn': {
      const bas = [
        ...(p.set ? [setYaz(p.set)] : []),
        ...Object.entries(p.nit ?? {}).map(([n, v]) => `${v ? '' : '!'}${n}${n === 'total' && p.totalAlan?.length ? ` <${p.totalAlan.map(setAlani).join(', ')}>` : ''}`),
      ];
      const ad = p.ad.length > 1 ? `(${p.ad.map(fnAdi).join('|')})` : fnAdi(p.ad[0]);
      const a = p.a.map((x) => kalipYaz(x)).join(', ');
      return `${ad}(${[...bas, ...(a ? [a] : [])].join(' ')})${kosulYaz(p.kosul)}`;
    }
  }
}
const sar = (x: string, gerek: boolean) => (gerek ? `(${x})` : x);
export function setYaz(s: SetKalip): string {
  const ic = s.derin ? `>> ${kalipYaz(s.derin, 9)}` : s.t.length ? s.t.map((t, i) => `${i ? ` ${t.op} ` : ''}${t.kimlik === undefined ? '' : /^(\$|\d+)$/.test(t.kimlik) ? t.kimlik : adYaz(t.kimlik)}${t.d ? `<${t.d.length ? t.d.map(kosulKalibi).join(', ') : '...'}>` : ''}`).join('') : '...';
  return `${s.degil ? '!' : ''}{${ic}}`;
}
function kosulKalibi(k: SetKosulKalip): string {
  const a = setAlani(k.alan);
  if (!k.op) return a;
  if (k.kaldir) return `${a}${k.op}#kaldır`;
  if (!k.deger) return `${a}${k.op}...`;
  const l = k.deger.map(ogeYaz);
  return `${a}${k.op}${k.deger.length === 1 && ['her', 'pe', 'delik'].includes(k.deger[0].t) ? l[0] : `{${l.join(', ')}}`}`;
}
export function ogeYaz(o: OgeKalip): string {
  switch (o.t) {
    case 'her': return '*';
    case 'delik': return '??';
    case 'tur': return `#${o.ad}${kosulYaz(o.kosul)}`;
    case 'dse': return `$(=${kalipYaz(o.x)})`;
    case 'degisken': return `$(${o.ad})`;
    case 'arama': return `"=${kalipYaz(o.x).replace(/"/g, '""')}"`;
    case 'pe': return `${o.fn.toUpperCase()}(${[...(o.set ? [setYaz(o.set)] : []), o.alan === undefined ? '...' : setAlani(o.alan)].join(' ')})`;
    case 'metin': {
      let n = 0;
      const v = o.v.replace(/\uE000/g, () => `$(=${kalipYaz(o.x[n++])})`);
      return o.q === 'yok' ? v : o.q === 'tek' ? `'${v.replace(/'/g, "''")}'` : `"${v.replace(/"/g, '""')}"`;
    }
  }
}
export function sorguYaz(s: Sorgu, ic = false): string {
  switch (s.k) {
    case 'kalip': return kalipYaz(s.x);
    case 'yer': return `${s.alan}:${/^[^\s()|'"]+$/.test(s.v) ? s.v : s.v.includes('"') ? `'${s.v.replace(/'/g, "''")}'` : `"${s.v}"`}`;
    case 'degil': return `DEĞİL ${sorguYaz(s.x, true)}`;
    case 've': case 'veya': return sar(s.l.map((x) => sorguYaz(x, s.k === 've' || x.k === 'veya')).join(s.k === 've' ? ' VE ' : ' VEYA '), ic);
  }
}
