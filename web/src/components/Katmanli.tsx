import { useMemo, useState } from 'react';
import { katmanlar } from '../../../server/src/ifade/ac';
import { Renkli } from './Parcalar';

/** Değişken katmanını seçen düğmeler: yazıldığı gibi, ara katmanlar, tamamı açık. ad: her katmanda açılan değişkenler */
export function KatmanDugmeleri({ ad, n, setN }: { ad: string[][]; n: number; setN: (n: number) => void }) {
  return (
    <div className="seg small katman" role="group" aria-label="Değişken katmanı">
      {[[], ...ad].map((_, x) => (
        <button key={x} className={x === n ? 'on' : ''} aria-pressed={x === n} title={x ? `Açılan: ${ad.slice(0, x).flat().join(', ')}` : 'Değişkenler açılmadan'} onClick={() => setN(x)}>
          {x === 0 ? 'Yazıldığı gibi' : x === ad.length ? 'Tamamı açık' : `${x}. katman`}
        </button>
      ))}
    </div>
  );
}
export const AcilanYazi = ({ ad, n }: { ad: string[][]; n: number }) => (n > 0 ? <p className="muted small">{ad.length === 1 ? 'Açılan' : `${n}. katmanda açılan`}: {ad[n - 1].join(', ')}</p> : null);

/** Bulgusu olmayan tanım (boyut, ana öğe, değişken): içinde değişken varsa ölçülerdeki gibi katman katman açılır */
export function Katmanli({ metin, tanim }: { metin: string; tanim: Record<string, string> }) {
  const k = useMemo(() => ({ ...katmanlar(metin, new Map(Object.entries(tanim))), adlar: new Set(Object.keys(tanim)) }), [metin, tanim]);
  const [n, setN] = useState<number>();
  const x = Math.min(n ?? k.ad.length, k.ad.length);
  if (!k.ad.length) return <code className="tanim"><Renkli metin={metin} /></code>;
  return (
    <>
      <KatmanDugmeleri ad={k.ad} n={x} setN={setN} />
      <pre className="ifade"><Renkli metin={k.metin[x]} degiskenler={k.adlar} /></pre>
      <AcilanYazi ad={k.ad} n={x} />
    </>
  );
}
