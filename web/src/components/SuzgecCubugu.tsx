import { ONEM_AD, ONEMLER, sayiYaz, suzgecVar, TUR_AD, BOS_SUZGEC, type OnemSayisi, type Suzgec } from '../suz';
import type { Kural } from '../tipler';
import { kisaAd } from './AppGorunum';
import { MultiSelect } from './MultiSelect';

interface Props {
  f: Suzgec;
  setF: (f: Suzgec) => void;
  /** önem düğmelerindeki sayılar */
  sayi: OnemSayisi;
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
  return (
    <div className="toolbar">
      <div className="onemler">
        {ONEMLER.map((o) => (
          <button key={o} aria-pressed={f.onem.includes(o)} className={`chip ${o} ${f.onem.includes(o) ? 'on' : ''}`} onClick={() => setF({ ...f, onem: f.onem.includes(o) ? f.onem.filter((x) => x !== o) : [...f.onem, o] })}>
            {ONEM_AD[o]} {sayiYaz(sayi[o])}
          </button>
        ))}
      </div>
      <MultiSelect genislik={440} all="Tüm hata türleri" title="Hata türü: birden çok seçilebilir, içinde aranabilir" groups={[...gruplar].map(([label, options]) => ({ label, options }))} value={f.kural} onChange={(v) => setF({ ...f, kural: v })} etiket={etiket} />
      <MultiSelect all="Tüm nesne tipleri" title="Nesne tipi" groups={[{ options: [...tipler].sort((a, b) => a[0].localeCompare(b[0], 'tr')).map(([t, n]) => ({ value: t, label: `${t} (${sayiYaz(n)})` })) }]} value={f.tip} onChange={(v) => setF({ ...f, tip: v })} etiket={(v) => v} />
      <MultiSelect all="Hız, doğruluk, bakım" groups={[{ options: (Object.keys(TUR_AD) as Kural['tur'][]).map((k) => ({ value: k, label: TUR_AD[k] })) }]} value={f.tur} onChange={(v) => setF({ ...f, tur: v as Kural['tur'][] })} />
      <input className="ara" type="search" placeholder={children ? 'Nesne, ifade ya da hata türü ara' : 'Nesne, sayfa ya da hata türü ara'} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
      <label className="chk"><input type="checkbox" checked={f.kisiselHaric} onChange={(e) => setF({ ...f, kisiselHaric: e.target.checked })} /> Kişisel sayfalar hariç</label>
      <label className="chk"><input type="checkbox" checked={f.toplulukHaric} onChange={(e) => setF({ ...f, toplulukHaric: e.target.checked })} /> Topluluk sayfaları hariç</label>
      <label className="chk"><input type="checkbox" checked={f.bekleyen} onChange={(e) => setF({ ...f, bekleyen: e.target.checked })} /> Yalnız onay bekleyenler</label>
      {children}
      {suzgecVar(f) && <button onClick={() => setF(BOS_SUZGEC)}>Süzgeci temizle</button>}
    </div>
  );
}
