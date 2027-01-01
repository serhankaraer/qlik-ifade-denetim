import { memo, useEffect, useMemo, useState } from 'react';
import { isaretle, renklendir, type RenkParcasi } from '../renk';
import { ONCELIK_AD, ONEM_AD, ONEMLER, oncelikNedeni, SINIF_AD, sayiYaz, sinifYazilari, toplam, type OnemSayisi } from '../suz';
import type { Bulgu, Kural, Onem } from '../tipler';
import { Ikon } from './Ikon';

export const Onemli = ({ o, kisa }: { o: Onem; kisa?: boolean }) => (kisa ? <span className="onem-tek" title={ONEM_AD[o]}><Ikon ad={o} sinif={`onem-ikon ${o}`} /></span> : <span className={`onem ${o}`}><Ikon ad={o} boy={13} />{ONEM_AD[o]}</span>);

/** Bulgunun bütün sınıfları tek satırda */
export const Siniflar = ({ b, k }: { b: Bulgu; k?: Kural }) => <dl className="siniflar">{sinifYazilari(b, k).map(([ad, v]) => <div key={ad}><dt>{ad}</dt><dd>{v}</dd></div>)}</dl>;
/** Öncelik numarası; adı ve nedeni üzerine gelince */
export const OncelikNo = ({ b, title }: { b: Pick<Bulgu, 'oncelik' | 'fayda' | 'kolaylik'>; title?: string }) => (b.oncelik ? <span className={`oncelik o${b.oncelik}`} title={title ?? `${SINIF_AD.oncelik} ${b.oncelik}, ${ONCELIK_AD[b.oncelik]}: ${oncelikNedeni(b)}`}>{b.oncelik}</span> : null);

/** İfadeyi Qlik'in ifade ekranındaki gibi renklendirir; bas-son arası bulgunun parçasıdır */
export const Renkli = memo(function Renkli({ metin, bas, son, degiskenler }: { metin: string; bas?: number; son?: number; degiskenler?: ReadonlySet<string> }) {
  const p = useMemo(() => isaretle(renklendir(metin, degiskenler), bas, son), [metin, bas, son, degiskenler]);
  const ciz = (l: RenkParcasi[]) => l.map((x) => (x.t ? <span key={x.s} className={`r-${x.t}`}>{metin.slice(x.s, x.e)}</span> : metin.slice(x.s, x.e)));
  return <>{ciz(p.once)}{!!p.ic.length && <mark>{ciz(p.ic)}</mark>}{ciz(p.sonra)}</>;
});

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
      <Ikon ad={ok ? 'tamam' : 'kopya'} boy={13} />{ok ? 'Kopyalandı' : 'Kopyala'}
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
          <Ikon ad="asagi" />{sayiYaz(l.length - n)} kayıt daha
        </button>
      )}
    </>
  );
}
