import { useState } from 'react';
import { appSecenek, APP_ALANLARI, BOS_APP_SUZGECI, BOS_SUZGEC, ALAN_AD, secimYazisi, SINIF_AD, SINIF_ALANLARI, sinifAdi, sinifDegerleri, type AppSuzgeci, type Suzgec } from '../suz';
import type { AppOzet, Kural } from '../tipler';
import { kisaAd } from './AppGorunum';
import { asOptions, MultiSelect, type MultiGroup } from './MultiSelect';

interface Kutu {
  id: string;
  ad: string;
  /** listesi olmayan seçimde (arama, işaret kutusu) yazı */
  yazi?: string;
  secili?: string[];
  gruplar?: MultiGroup[];
  etiket?: (v: string) => string;
  genislik?: number;
  degis?: (v: string[]) => void;
  kaldir: () => void;
}
interface Props {
  appler: AppOzet[];
  suz: AppSuzgeci;
  setSuz: (s: AppSuzgeci) => void;
  f: Suzgec;
  setF: (f: Suzgec) => void;
  kural: Map<string, Kural>;
  /** seçilebilecek nesne tipleri */
  tipler: string[];
  appAcik: boolean;
}

/** Üst çubuğun altında, panellerdeki bütün süzgeçlerin seçili olanları; seçim yokken yer tutmaz */
export function SecimCubugu({ appler, suz, setSuz, f, setF, kural, tipler, appAcik }: Props) {
  // son değer kaldırılınca açık liste kapanmasın, yerine başkası seçilebilsin
  const [acik, setAcik] = useState('');
  const kuralGrup = new Map<string, MultiGroup['options']>();
  for (const k of kural.values()) kuralGrup.set(k.grup, [...(kuralGrup.get(k.grup) ?? []), { value: k.id, label: `${k.id} ${kisaAd(k)}` }]);
  const liste = (id: string, ad: string, secili: string[], gruplar: MultiGroup[], degis: (v: string[]) => void, ek: Partial<Kutu> = {}): Kutu => ({ id, ad, secili, gruplar, degis, kaldir: () => degis([]), ...ek });
  const q = (x: string) => (x.trim() ? `"${x.trim()}"` : undefined);
  const kutular: Kutu[] = [
    { id: 'suzq', ad: 'App araması', yazi: q(suz.q), kaldir: () => setSuz({ ...suz, q: '' }) },
    ...APP_ALANLARI.map((k) => liste(k, ALAN_AD[k], suz[k], asOptions(appSecenek(appler, suz, k)), (v) => setSuz({ ...suz, [k]: v }))),
    ...SINIF_ALANLARI.map((a) =>
      liste(a, SINIF_AD[a], f[a].map(String), [{ options: sinifDegerleri(a).map((v) => ({ value: v, label: sinifAdi(a, v) })) }], (v) => setF({ ...f, [a]: a === 'oncelik' ? v.map(Number) : v })),
    ),
    liste('kural', 'Hata türü', f.kural, [...kuralGrup].map(([label, options]) => ({ label, options })), (v) => setF({ ...f, kural: v }), { genislik: 440 }),
    liste('tip', 'Nesne tipi', f.tip, asOptions(tipler), (v) => setF({ ...f, tip: v })),
    { id: 'q', ad: 'Arama', yazi: q(f.q), kaldir: () => setF({ ...f, q: '' }) },
    { id: 'bekleyen', ad: 'Bilinçliler', yazi: f.bekleyen ? 'yalnız onay bekleyenler' : undefined, kaldir: () => setF({ ...f, bekleyen: false }) },
    { id: 'haric', ad: 'Bilinçliler', yazi: appAcik && f.onayliHaric ? 'onaylılar hariç' : undefined, kaldir: () => setF({ ...f, onayliHaric: false }) },
  ];
  const gorunen = kutular.filter((k) => k.yazi || k.secili?.length || k.id === acik);
  if (!gorunen.length) return null;
  return (
    <div className="secimler" role="group" aria-label="Seçimler">
      <div className="secim-liste">
        {gorunen.map((k) => {
          const toplam = k.gruplar?.reduce((t, g) => t + g.options.length, 0) ?? 0;
          const adlar = k.secili?.map((v) => k.gruplar!.flatMap((g) => g.options).find((o) => o.value === v)?.label ?? v) ?? [];
          return (
            <span key={k.id} className="secim">
              {k.gruplar ? (
                <MultiSelect all={k.ad} groups={k.gruplar} value={k.secili!} onChange={k.degis!} genislik={k.genislik} etiket={(v) => adlar[k.secili!.indexOf(v)] ?? v} yazi={<><b>{k.ad}:</b> {secimYazisi(adlar, toplam)}</>} onAcik={(a) => setAcik((x) => (a ? k.id : x === k.id ? '' : x))} />
              ) : (
                <span className="secim-yazi" title={`${k.ad}: ${k.yazi}`}><b>{k.ad}:</b> {k.yazi}</span>
              )}
              <button className="secim-x" title={`${k.ad} seçimini kaldır`} aria-label={`${k.ad} seçimini kaldır`} onClick={k.kaldir}>×</button>
            </span>
          );
        })}
      </div>
      <button className="link" onClick={() => (setSuz({ ...BOS_APP_SUZGECI, sira: suz.sira }), setF(BOS_SUZGEC))}>Tümünü temizle</button>
    </div>
  );
}
