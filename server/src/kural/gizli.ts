/** Açılmış metne bakan yardımcılar: değişken metin olarak açıldığı için parantez ve virgül hataları ağaçta görünmez */

export interface Baglam {
  /** tırnak ya da köşeli parantez içinde */
  tirnak: boolean;
  /** set analysis süslü parantezi içinde */
  kume: boolean;
  /** kapsayan fonksiyon (küçük harf) */
  fn?: string;
}
export function baglam(x: string, konum: number): Baglam {
  const yigin: string[] = [];
  for (let i = 0; i < konum; i++) {
    const c = x[i];
    if (c === "'" || c === '"' || c === '[') {
      const k = x.indexOf(c === '[' ? ']' : c, i + 1);
      if (k < 0 || k >= konum) return { tirnak: true, kume: yigin.includes('{') };
      i = k;
    } else if (c === '(') yigin.push(/([\p{L}_][\p{L}\p{N}_#]*)\s*$/u.exec(x.slice(0, i))?.[1].toLowerCase() ?? '(');
    else if (c === '{') yigin.push('{');
    else if (c === ')' || c === '}') yigin.pop();
  }
  return { tirnak: false, kume: yigin.includes('{'), fn: yigin.at(-1) };
}

/** Metnin en dış düzeyindeki iki taraflı + - * / işleçleri (baştaki eksi ve 1e-5 sayılmaz) */
export function disIslecler(x: string): Set<string> {
  const out = new Set<string>();
  let d = 0;
  for (let i = 0; i < x.length; i++) {
    const c = x[i];
    if (c === "'" || c === '"' || c === '[') {
      const k = x.indexOf(c === '[' ? ']' : c, i + 1);
      if (k > 0) i = k;
    } else if ('({'.includes(c)) d++;
    else if (')}'.includes(c)) d--;
    else if (d === 0 && '+-*/'.includes(c)) {
      const once = x.slice(0, i).trimEnd();
      if (!once || /[(,+\-*/<>=&]$/.test(once) || /(^|[^\p{L}\p{N}_])\d+(\.\d+)?e$/iu.test(once)) continue;
      out.add(c);
    }
  }
  return out;
}

/** Sayı biçiminde yüzde işareti çarpma anlamında mı (tırnaklı ya da ters bölülü % yalnız yazıdır) */
export const yuzdeBicimi = (x: string) => x.replace(/'[^']*'|"[^"]*"|\\./g, '').includes('%');
export const ondalikVirgul = (x: string) => /^\s*-?\d+,\d+\s*$/.test(x);
