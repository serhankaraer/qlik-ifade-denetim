import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DURUM_AD, type Deger } from '../secim';
import { kucuk, sayiYaz } from '../suz';
import { Ikon } from './Ikon';

/** Bundan çok değeri olan listenin üstünde arama kutusu çıkar */
const ARAMA_ESIGI = 10;
const EN_AZ = 240;
const EN_COK = 400;

/** Düğmenin altında (yer yoksa üstünde) açılan kutu; dışına tıklanınca ve Esc ile kapanır. dep değişince yeri yeniden hesaplanır */
export function useAcilir(genislik: number, dep?: unknown) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<React.CSSProperties>();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  // panellerin taşma sınırına takılmasın diye body'ye çizilir; altta yer yoksa yukarı açılır
  useLayoutEffect(() => {
    if (!open) return;
    const r = btn.current!.getBoundingClientRect();
    const alt = window.innerHeight - r.bottom - 8;
    const ust = r.top - 8;
    const yukari = alt < 260 && ust > alt;
    const width = Math.min(Math.max(genislik, r.width), window.innerWidth - 8);
    setPos({ width, left: Math.max(4, Math.min(r.left, window.innerWidth - width - 8)), maxHeight: Math.min(EN_COK, yukari ? ust : alt), ...(yukari ? { bottom: window.innerHeight - r.top + 2 } : { top: r.bottom + 2 }) });
  }, [open, genislik, dep]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // tam ekran paneli kapatmasın
      close();
      btn.current?.focus();
    };
    document.addEventListener('mousedown', down, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', down, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return { open, setOpen, pos, btn, pop };
}

/** Değerler Qlik Sense renkleriyle: seçili yeşil, mümkün beyaz, alternatif açık gri, dışlanmış koyu gri */
export const Degerler = ({ l, sec }: { l: Deger[]; sec: (v: string) => void }) =>
  l.map((d) => (
    <button key={d.deger} type="button" role="checkbox" aria-checked={d.durum === 'secili'} className={`deger ${d.durum} ${d.uymuyor ? 'uymuyor' : ''}`} title={`${d.ad} (${DURUM_AD[d.durum]}${d.durum === 'secili' && d.uymuyor ? ', öbür süzgeçlere uymuyor' : ''})`} onClick={() => sec(d.deger)}>
      <span>{d.ad}</span>
      {d.durum === 'secili' && <Ikon ad="tamam" boy={14} />}
      {d.sayi !== undefined && <i>{sayiYaz(d.sayi)}</i>}
    </button>
  ));

/** Alanın bütün değerleri: arama, temizle, liste */
export function DegerListesi({ l, sec, temizle, baslik, dar, ara: sunucu }: { /** listede yalnız bir kısmı olan değerler sunucuda aranır */ ara?: { toplam: number; yap: (q: string) => void }; /** yalnız başlık görünür */ dar?: boolean; l: Deger[]; sec: (v: string) => void; temizle: () => void; /** pencerede alanın adı */ baslik?: React.ReactNode }) {
  const [q, setQ] = useState('');
  // kutu kapanınca sunucudaki arama da biter
  useEffect(() => () => sunucu?.yap(''), []); // eslint-disable-line react-hooks/exhaustive-deps
  // imleç listedeyken sıra değişmez: tıklanan değer altından kaçmasın. Renkler hemen, sıra imleç çıkınca değişir
  const icinde = useRef(false);
  const sira = useRef(new Map<string, number>());
  const [, yenile] = useState(0);
  if (!icinde.current || !sira.current.size) sira.current = new Map(l.map((d, i) => [d.deger, i]));
  const yer = (d: Deger) => sira.current.get(d.deger) ?? sira.current.size;
  const secili = l.filter((d) => d.durum === 'secili').length;
  const uyan = l.filter((d) => kucuk(d.ad).includes(kucuk(q.trim()))).sort((a, b) => yer(a) - yer(b));
  const ara = (l.length > ARAMA_ESIGI || !!q || (sunucu?.toplam ?? 0) > ARAMA_ESIGI) && <input type="search" autoFocus={!baslik} placeholder="Ara…" aria-label="Değer ara" value={q} onChange={(e) => (setQ(e.target.value), sunucu?.yap(e.target.value))} />;
  return (
    <>
      <div className="msel-head">
        {baslik ?? (ara || <span className="muted small">{secili ? `${secili} seçili` : `${l.length} değer`}</span>)}
        <button type="button" className="kucuk" disabled={!secili} title="Bu alanın seçimini temizle" onClick={temizle}><Ikon ad="temizle" boy={13} />Temizle</button>
      </div>
      {!dar && baslik && ara && <div className="msel-head">{ara}</div>}
      {!dar && <div className={`msel-list ${baslik && ara ? 'sabit' : ''}`} onPointerEnter={() => (icinde.current = true)} onPointerLeave={() => ((icinde.current = false), yenile((x) => x + 1))}>
        <Degerler l={uyan} sec={sec} />
        {sunucu && sunucu.toplam > l.length && !!uyan.length && <div className="muted small pad">{sayiYaz(sunucu.toplam)} değerin ilk {sayiYaz(l.length)} tanesi. Kalanını bulmak için arayın.</div>}
        {!uyan.length && <div className="muted small pad">Değer yok</div>}
      </div>}
    </>
  );
}

/** Seçimler çubuğundaki kutucuk: tıklanınca alanın değerleri açılır */
export function DegerKutusu({ ad, yazi, genislik = EN_AZ, onAcik, dolu, ...liste }: { /** seçim var, kutu vurgulanır */ dolu?: boolean; ad: string; /** düğmedeki özet */ yazi: React.ReactNode; genislik?: number; onAcik: (acik: boolean) => void } & Parameters<typeof DegerListesi>[0]) {
  const { open, setOpen, pos, btn, pop } = useAcilir(genislik, liste.l);
  useEffect(() => onAcik(open), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <button ref={btn} type="button" className={`msel ${dolu ? 'dolu' : ''}`} aria-haspopup="true" aria-expanded={open} title={liste.l.filter((d) => d.durum === 'secili').map((d) => d.ad).join('\n')} onClick={() => setOpen(!open)}>
        <span>{yazi}</span>
        <i><Ikon ad="asagi" boy={13} /></i>
      </button>
      {open && createPortal(<div ref={pop} className="msel-pop" style={pos} role="group" aria-label={ad}><DegerListesi {...liste} /></div>, document.body)}
    </>
  );
}
