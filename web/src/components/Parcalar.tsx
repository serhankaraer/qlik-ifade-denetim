import { useEffect, useState } from 'react';
import { ONEM_AD, ONEMLER, sayiYaz, toplam, type OnemSayisi } from '../suz';
import type { Onem } from '../tipler';

export const Onemli = ({ o, kisa }: { o: Onem; kisa?: boolean }) => <span className={`onem ${o}`}>{kisa ? '' : ONEM_AD[o]}</span>;

/** top: birden çok önem varsa toplam da yazılır */
export function Sayilar({ s, top }: { s?: OnemSayisi; top?: boolean }) {
  if (!s) return null;
  const v = ONEMLER.filter((o) => s[o]);
  if (!v.length) return <span className="muted small">hata yok</span>;
  return (
    <span className="sayilar">
      {top && <span className="toplam" title="Toplam hata">{sayiYaz(toplam(s))} hata</span>}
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

/** Uzun listeler parça parça çizilir. gor: bu sıradaki kayıt mutlaka çizilir */
export function Liste<T>({ l, cizim, adim = 200, gor = -1 }: { l: T[]; cizim: (x: T) => React.ReactNode; adim?: number; gor?: number }) {
  const [n, setN] = useState(adim);
  useEffect(() => setN((x) => Math.max(x, gor + 1)), [gor]);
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
