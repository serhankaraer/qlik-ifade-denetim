import { useState } from 'react';
import { ONEM_AD, ONEMLER, sayiYaz } from '../suz';
import type { Onem } from '../tipler';

export const Onemli = ({ o, kisa }: { o: Onem; kisa?: boolean }) => <span className={`onem ${o}`}>{kisa ? '' : ONEM_AD[o]}</span>;

export function Sayilar({ s }: { s?: Record<Onem, number> }) {
  if (!s) return null;
  const v = ONEMLER.filter((o) => s[o]);
  if (!v.length) return <span className="muted small">bulgu yok</span>;
  return (
    <span className="sayilar">
      {v.map((o) => (
        <span key={o} className={`say ${o}`} title={`${s[o]} ${ONEM_AD[o]}`}>
          {sayiYaz(s[o])}
        </span>
      ))}
    </span>
  );
}

export function Kopyala({ metin }: { metin: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      className="kopya"
      title="Panoya kopyala"
      onClick={async (e) => {
        e.stopPropagation();
        try {
          if (navigator.clipboard) await navigator.clipboard.writeText(metin);
          else {
            // http üzerinden açılan sayfada navigator.clipboard yoktur
            const t = document.createElement('textarea');
            t.value = metin;
            document.body.appendChild(t);
            t.select();
            document.execCommand('copy');
            t.remove();
          }
          setOk(true);
          setTimeout(() => setOk(false), 1200);
        } catch {
          /* izin verilmedi */
        }
      }}
    >
      {ok ? 'Kopyalandı' : 'Kopyala'}
    </button>
  );
}

/** Uzun listeler parça parça çizilir */
export function Liste<T>({ l, cizim, adim = 200 }: { l: T[]; cizim: (x: T) => React.ReactNode; adim?: number }) {
  const [n, setN] = useState(adim);
  return (
    <>
      {l.slice(0, n).map(cizim)}
      {l.length > n && (
        <button className="daha" onClick={() => setN(n + adim)}>
          {sayiYaz(l.length - n)} kayıt daha
        </button>
      )}
    </>
  );
}
