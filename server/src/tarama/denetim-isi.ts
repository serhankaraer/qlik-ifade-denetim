import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { denetle, type DenetimCiktisi } from '../kural/denetle';
import type { AppIcerik, DenetimAyari, HamNesne, Sonuc } from '../tipler';
import { appYolu, metinYaz, sonucYolu, type Kayit, KAYIT_SURUMU, jsonOku } from './depo';

export interface Deneme {
  ifade: string;
  yer: 'Ölçü' | 'Boyut';
  boyutlar: string[];
}
export interface Is {
  /** <dataDir>/<ortam> */
  dir: string;
  id: string;
  /** ekrandaki okumanın zamanı; diskteki sonuç bu okumaya ve bu ayara aitse yeniden hesaplanmaz */
  okundu: string;
  ayar: DenetimAyari;
  /** verilirse yalnız bu ifade denetlenir, sonuç saklanmaz */
  dene?: Deneme;
}
/** İşaretler ve app bilgisi dışında sonucun tamamı */
export type HamSonuc = DenetimCiktisi & Pick<Sonuc, 'modelHata' | 'modelOzet' | 'okunamayan'>;

const DENEME = '__deneme__';

/** Kural ya da ayrıştırıcı kodu değişince diskteki sonuçlar geçersiz olur */
const KOD = (() => {
  const h = createHash('sha1');
  for (const d of ['kural', 'ifade', 'tarama']) {
    const k = path.join(__dirname, '..', d);
    for (const f of fs.readdirSync(k).filter((x) => /\.[jt]s$/.test(x)).sort()) h.update(f).update(fs.readFileSync(path.join(k, f)));
  }
  return h.digest('base64url').slice(0, 12);
})();

/** Diskteki sonuç geçerliyse onu, değilse yeni hesaplananı JSON olarak verir. undefined: app'in kaydı yok */
export function calistir(is: Is): string | undefined {
  const anahtar = (okundu: string) => JSON.stringify([KOD, KAYIT_SURUMU, okundu, is.ayar]);
  const dosya = sonucYolu(is.dir, is.id);
  if (!is.dene) {
    try {
      const x = fs.readFileSync(dosya, 'utf8');
      const n = x.indexOf('\n');
      if (n > 0 && x.slice(0, n) === anahtar(is.okundu)) return x.slice(n + 1);
    } catch {
      /* henüz hesaplanmamış */
    }
  }
  let k: Kayit | undefined;
  try {
    k = jsonOku<Kayit>(appYolu(is.dir, is.id));
  } catch {
    return undefined;
  }
  if (k?.surum !== KAYIT_SURUMU) return undefined;
  const ic = k.icerik;
  const c = is.dene ? denemeSonucu(denetle(denemeIcerigi(ic, is.dene), is.ayar)) : denetle(ic, is.ayar);
  const s: HamSonuc = { ...c, modelHata: ic.model ? undefined : ic.modelHata, modelOzet: ic.model && { tablo: ic.model.tablolar.length, alan: ic.model.alanlar.length }, okunamayan: ic.okunamayan };
  const json = JSON.stringify(s);
  if (!is.dene) {
    try {
      metinYaz(dosya, `${anahtar(k.okundu)}\n${json}`);
    } catch {
      /* disk dolu ya da kilitli: sonuç yine döner, sonraki açılışta yeniden hesaplanır */
    }
  }
  return json;
}

/** App'in içeriğine, yalnız denenen ifadeyi taşıyan bir grafik eklenir */
function denemeIcerigi(ic: AppIcerik, x: Deneme): AppIcerik {
  const metin = x.yer === 'Boyut' && !x.ifade.trimStart().startsWith('=') ? `=${x.ifade}` : x.ifade;
  const boyutlar = [...(x.yer === 'Boyut' ? [metin] : []), ...x.boyutlar].map((a) => ({ alanlar: [a] }));
  const n: HamNesne = {
    id: DENEME, tip: boyutlar.length ? 'barchart' : 'kpi', baslik: 'Denenen ifade', hiperkup: true, hesaplamaKosulu: true, kolon: boyutlar.length + 1, boyutlar,
    ifadeler: [{ yer: x.yer, metin }, ...x.boyutlar.filter((a) => a.startsWith('=')).map((a) => ({ yer: 'Boyut' as const, metin: a }))],
  };
  return { ...ic, nesneler: [...ic.nesneler, n] };
}
/** Yalnız denenen ifadenin bulguları ve onların andığı nesneler */
function denemeSonucu(c: DenetimCiktisi): DenetimCiktisi {
  const bulgular = c.bulgular.filter((b) => b.nesneId === DENEME);
  const no = new Map<number, number>();
  const ifadeler = c.ifadeler.filter((y, i) => y.nesneId === DENEME && no.set(i, no.size));
  for (const b of bulgular) if (b.ifade !== undefined) b.ifade = no.get(b.ifade);
  const ilgili = new Set([DENEME, ...bulgular.flatMap((b) => b.ilgili ?? [])]);
  const bid = new Set(bulgular.map((b) => b.id));
  return {
    nesneler: c.nesneler.filter((n) => ilgili.has(n.id)), ifadeler, bulgular, modelIsleri: c.modelIsleri.filter((m) => m.bulgular.some((b) => bid.has(b))),
    cozulemeyen: ifadeler.filter((y) => y.cozulemedi).length, degiskenTanimlari: c.degiskenTanimlari,
  };
}
