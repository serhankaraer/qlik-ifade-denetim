import { BOS_SUZGEC, FAYDA_AD, SINIF_AD, SINIF_ALANLARI, sayiYaz, sinifAdi, sinifDegerleri, sinifMi, suzgecVar, type SinifAlani, type SinifSayisi, type Suzgec } from '../suz';
import type { Fayda, Kural, Onem } from '../tipler';
import { kisaAd } from './AppGorunum';
import { MultiSelect } from './MultiSelect';

interface Props {
  f: Suzgec;
  setF: (f: Suzgec) => void;
  /** Sınıflandırma menüsündeki sayılar */
  sayi: SinifSayisi;
  /** kural kodu → bulgu sayısı (hata türü süzgeci dışındaki süzgeçlere göre) */
  kurallar: Map<string, number>;
  /** nesne tipi → nesne sayısı */
  tipler: Map<string, number>;
  kural: Map<string, Kural>;
  children?: React.ReactNode;
}

/** App içinde ve bütün app'lerde aynı süzgeç: seçimler birinden öbürüne taşınır */
export function SuzgecCubugu({ f, setF, sayi, kurallar, tipler, kural, children }: Props) {
  const gruplar = new Map<string, { value: string; label: string }[]>();
  for (const [k, n] of [...kurallar].sort((a, b) => a[0].localeCompare(b[0], 'tr', { numeric: true }))) {
    const x = kural.get(k);
    if (x) gruplar.set(x.grup, [...(gruplar.get(x.grup) ?? []), { value: k, label: `${k} ${kisaAd(x)} (${sayiYaz(n)})` }]);
  }
  const etiket = (v: string) => (kural.get(v) ? `${v} ${kisaAd(kural.get(v))}` : v);
  const secenek = (a: SinifAlani, l: string[]) => l.map((v) => ({ value: `${a}:${v}`, label: sinifAdi(a, v), sayi: sayiYaz(sayi.get(`${a}:${v}`) ?? 0) }));
  const onemSinifi = (v: string) => sinifMi(v as Onem);
  const siniflar = SINIF_ALANLARI.map((a) => ({ label: SINIF_AD[a], options: secenek(a, sinifDegerleri(a).filter((v) => a !== 'onem' || !onemSinifi(v))) }));
  // önem değil ama aynı yerde süzülür
  siniflar.push({ label: 'İfade sınıfı', options: secenek('onem', sinifDegerleri('onem').filter(onemSinifi)) });
  const secili = SINIF_ALANLARI.flatMap((a) => f[a].map((v) => `${a}:${v}`));
  const sinifSec = (l: string[]) => setF({ ...f, ...Object.fromEntries(SINIF_ALANLARI.map((a) => [a, l.filter((x) => x.startsWith(`${a}:`)).map((x) => (a === 'oncelik' ? Number(x.slice(a.length + 1)) : x.slice(a.length + 1)))])) });
  const sinifEtiketi = (x: string) => {
    const [a, v] = x.split(':') as [SinifAlani, string];
    return a === 'fayda' ? `${FAYDA_AD[v as Fayda]} fayda` : a === 'kolaylik' && v === 'orta' ? 'Orta kolaylık' : sinifAdi(a, v);
  };
  return (
    <div className="toolbar">
      <MultiSelect satirli genislik={470} all="Sınıflandırma" title="Önem, etki, fayda, kolaylık ve önceliğe göre süzer" groups={siniflar} value={secili} onChange={sinifSec} etiket={sinifEtiketi} />
      <MultiSelect genislik={440} all="Tüm hata türleri" title="Hata türü: birden çok seçilebilir, içinde aranabilir" groups={[...gruplar].map(([label, options]) => ({ label, options }))} value={f.kural} onChange={(v) => setF({ ...f, kural: v })} etiket={etiket} />
      <MultiSelect all="Tüm nesne tipleri" title="Nesne tipi" groups={[{ options: [...tipler].sort((a, b) => a[0].localeCompare(b[0], 'tr')).map(([t, n]) => ({ value: t, label: `${t} (${sayiYaz(n)})` })) }]} value={f.tip} onChange={(v) => setF({ ...f, tip: v })} etiket={(v) => v} />
      <input className="ara" type="search" placeholder={children ? 'Nesne, ifade ya da hata türü ara' : 'Nesne, sayfa ya da hata türü ara'} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
      <label className="chk"><input type="checkbox" checked={f.bekleyen} onChange={(e) => setF({ ...f, bekleyen: e.target.checked })} /> Yalnız onay bekleyenler</label>
      {children}
      {suzgecVar(f) && <button onClick={() => setF(BOS_SUZGEC)}>Süzgeci temizle</button>}
    </div>
  );
}
