/** İfadeyi Qlik'in ifade ekranındaki gibi parçalara ayırır. Eksik ya da bozuk yazımda da çalışır, hata atmaz. */
export type RenkTuru = 'fn' | 'alan' | 'metin' | 'sayi' | 'degisken' | 'anahtar' | 'aciklama' | '';
export interface RenkParcasi {
  t: RenkTuru;
  s: number;
  e: number;
}
const ANAHTAR = new Set(['and', 'or', 'not', 'xor', 'like', 'precedes', 'follows', 'bitand', 'bitor', 'bitnot', 'bitxor', 'total', 'distinct', 'nodistinct', 'all']);
const SOZCUK = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|'(?:[^']|'')*(?:'|$)|"(?:[^"]|"")*(?:"|$)|\[(?:[^\]]|\]\])*(?:\]|$)|\$\(|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?(?![\p{L}_])|[\p{L}_@#%][\p{L}\p{M}\p{N}_@#%.]*|\s+|[\s\S]/gu;

export function renklendir(x: string, degiskenler?: ReadonlySet<string>): RenkParcasi[] {
  const l = [...x.matchAll(SOZCUK)].map((m) => ({ v: m[0], s: m.index!, e: m.index! + m[0].length, t: '' as RenkTuru }));
  const dolu = l.filter((p) => p.v.trim() && !/^\/[/*]/.test(p.v));
  const kelime = (p?: { v: string }) => !!p && /^[\p{L}_@#%]/u.test(p.v) && !ANAHTAR.has(p.v.toLowerCase());
  let kume = 0;
  /** açık parantezler: true ise `$(` ile açılmış değişken çağrısı, kapanışı da değişken renginde */
  const acik: boolean[] = [];
  dolu.forEach((p, i) => {
    const once = dolu[i - 1];
    const sonra = dolu[i + 1];
    const c = p.v[0];
    if (p.v === '$(' || c === '(') acik.push(p.v === '$(' && sonra?.v !== '=');
    if (c === ')') {
      if (acik.pop()) p.t = 'degisken';
    } else if (c === '{') kume++;
    else if (c === '}') kume = Math.max(0, kume - 1);
    else if (p.v === '$(') {
      if (sonra?.v !== '=') p.t = 'degisken';
    } else if (c === "'") p.t = 'metin';
    else if (c === '"') p.t = kume ? 'metin' : 'alan';
    else if (once?.v === '$(' && c !== '=') p.t = 'degisken';
    else if (c === '[') p.t = 'alan';
    else if (/^[\d.]/.test(p.v) && p.v !== '.') p.t = 'sayi';
    else if (/^[\p{L}_@#%]/u.test(c)) {
      if (ANAHTAR.has(p.v.toLowerCase())) p.t = 'anahtar';
      else if (sonra?.v === '(') p.t = 'fn';
      else if (degiskenler?.has(p.v)) p.t = 'degisken';
      // yan yana iki kelime düz yazıdır (kural örneklerindeki açıklamalar)
      else if (!kelime(once) && !kelime(sonra)) p.t = 'alan';
    }
  });
  for (const p of l) if (/^\/[/*]/.test(p.v)) p.t = 'aciklama';
  const out: RenkParcasi[] = [];
  for (const p of l) {
    const z = out[out.length - 1];
    if (z && z.t === p.t) z.e = p.e;
    else out.push({ t: p.t, s: p.s, e: p.e });
  }
  return out;
}

/** İşaretli aralık (bulgunun parçası) renk parçalarını sınırlarından böler */
export function isaretle(l: RenkParcasi[], bas?: number, son?: number): { once: RenkParcasi[]; ic: RenkParcasi[]; sonra: RenkParcasi[] } {
  if (bas === undefined || son === undefined || son <= bas) return { once: l, ic: [], sonra: [] };
  const kes = (a: number, b: number) => l.flatMap((p) => (p.e <= a || p.s >= b ? [] : [{ t: p.t, s: Math.max(p.s, a), e: Math.min(p.e, b) }]));
  return { once: kes(0, bas), ic: kes(bas, son), sonra: kes(son, Infinity) };
}
