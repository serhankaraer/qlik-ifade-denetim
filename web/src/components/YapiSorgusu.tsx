import { useEffect, useMemo, useRef, useState } from 'react';
import { sayiYaz } from '../suz';
import { kalipYaz, KALIP_TURLERI, KalipHatasi, oneriKoy, oneriYeri, ORNEKLER, sorguOku, sorguYaz, YARDIM, type OneriYeri, type Sorgu } from '../yapi';
import { YER_ALANLARI } from '../../../server/src/ifade/kalip';
import { useAcilir } from './DegerListesi';
import { Ikon } from './Ikon';
import { YapiKutulari, type Sor } from './YapiKutulari';

/** Kutularda kurulan ağaç, yazısıyla; yazı elle değişirse ağaç yeniden okunur */
export interface YapiAgaci {
  metin: string;
  sorgu: Sorgu;
}
interface Oneri {
  v: string;
  ad: string;
  ek?: string;
}
interface Props {
  yapi: string;
  yaz: (v: string) => void;
  /** o anki süzgeçlerle sunucuya sorar */
  sor: Sor;
  agac?: YapiAgaci;
  setAgac: (a?: YapiAgaci) => void;
  kutular: boolean;
  setKutular: (v: boolean) => void;
}
const oku = (x: string): { s?: Sorgu; hata?: KalipHatasi } => {
  if (!x.trim()) return {};
  try {
    return { s: sorguOku(x) };
  } catch (e) {
    if (!(e instanceof KalipHatasi)) throw e;
    return { hata: e };
  }
};

/** Yapı sorgusu: yazarak, kutularla ya da örnekten kurulur; üçü de aynı metindir */
export function YapiSorgusu({ yapi, yaz, sor, agac, setAgac, kutular, setKutular }: Props) {
  const [taslak, setTaslak] = useState(yapi);
  const [yardim, setYardim] = useState(false);
  const alan = useRef<HTMLTextAreaElement>(null);
  const bekle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // geri alma, temizleme ve örnekten gelen sorgu
    clearTimeout(bekle.current);
    setTaslak((x) => (x.trim() === yapi ? x : yapi));
  }, [yapi]);
  useEffect(() => () => clearTimeout(bekle.current), []);
  const { s, hata } = useMemo(() => oku(taslak), [taslak]);
  const sorgu = agac && agac.metin === taslak.trim() ? agac.sorgu : s;
  const uygula = (x: string) => {
    clearTimeout(bekle.current);
    if (!oku(x).hata) yaz(x.trim());
  };
  const degis = (x: string) => {
    setTaslak(x);
    clearTimeout(bekle.current);
    bekle.current = setTimeout(() => uygula(x), 700);
  };
  const kutudan = (x: Sorgu) => {
    const metin = sorguYaz(x);
    setAgac({ metin, sorgu: x });
    setTaslak(metin);
    yaz(metin);
  };

  // ---------- öneriler ----------
  const [yer, setYer] = useState<OneriYeri>();
  const [l, setL] = useState<Oneri[]>([]);
  const [no, setNo] = useState(-1);
  const bak = () => {
    const t = alan.current!;
    setYer(t.selectionStart === t.selectionEnd ? oneriYeri(t.value, t.selectionStart) : undefined);
  };
  const yerAnahtari = yer && JSON.stringify(yer);
  useEffect(() => {
    setNo(-1);
    if (!yer) return setL([]);
    const kucuk = (x: string) => x.toLocaleLowerCase('tr').replace(/ı/g, 'i');
    if (yer.tur === 'tur') return setL(KALIP_TURLERI.filter((t) => kucuk(t.ad).startsWith(kucuk(yer.q))).map((t) => ({ v: `#${t.ad}${t.yer.length === 1 && t.yer[0] === 'fn' ? '()' : ''}`, ad: `#${t.ad}`, ek: t.aciklama })));
    if (['VE', 'VEYA', 'DEĞİL'].includes(yer.q)) return setL([]);
    let iptal = false;
    const t = setTimeout(async () => {
      const alanlar = yer.tur === 'yer' ? [YER_ALANLARI[yer.yer!]] : yer.tur === 'alan' ? ['ealan'] : yer.tur === 'degisken' ? ['edegisken'] : ['fn', 'ealan'];
      try {
        const r = await sor({ yapi: undefined, alanlar, ara: Object.fromEntries(alanlar.map((a) => [a, yer.q])), enCok: 0 });
        if (iptal) return;
        const parantezli = alan.current?.value[yer.son] === '(';
        const al = (id: string) => (r.alanlar[id]?.l ?? []).filter((x) => x.sayi && x.deger[0] !== '(').sort((a, b) => Number(kucuk(b.ad ?? b.deger).startsWith(kucuk(yer.q))) - Number(kucuk(a.ad ?? a.deger).startsWith(kucuk(yer.q))));
        const tirnak = (x: string) => (/^[^\s()|'"]+$/.test(x) ? x : `"${x}"`);
        setL(
          alanlar.flatMap((a) => al(a).slice(0, alanlar.length > 1 ? 7 : 12).map((x): Oneri => ({
            ad: x.ad ?? x.deger, ek: `${a === 'fn' ? 'fonksiyon, ' : a === 'ealan' ? 'alan, ' : ''}${sayiYaz(x.sayi)}`,
            v: a === 'fn' ? `${x.deger}${parantezli ? '' : '()'}` : a === 'ealan' ? (yer.tur === 'alan' ? `[${x.deger.replace(/\]/g, ']]')}]` : kalipYaz({ k: 'alan', ad: x.deger })) : a === 'edegisken' && yer.tur === 'degisken' ? `${x.deger})` : tirnak(a === 'app' ? x.ad ?? x.deger : x.deger),
          }))),
        );
      } catch {
        if (!iptal) setL([]);
      }
    }, 150);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yerAnahtari]);
  const koy = (o: Oneri) => {
    const x = oneriKoy(alan.current!.value, yer!, o.v);
    degis(x.metin);
    setYer(undefined);
    requestAnimationFrame(() => (alan.current?.focus(), alan.current?.setSelectionRange(x.imlec, x.imlec)));
  };
  const tus = (e: React.KeyboardEvent) => {
    const acik = !!yer && !!l.length;
    if (acik && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setNo((x) => (x + (e.key === 'ArrowDown' ? 1 : -1) + l.length + (x < 0 && e.key === 'ArrowUp' ? 1 : 0)) % l.length);
    } else if (acik && (e.key === 'Tab' || (e.key === 'Enter' && no >= 0))) {
      e.preventDefault();
      koy(l[Math.max(0, no)]);
    } else if (e.key === 'Escape' && yer) {
      e.stopPropagation();
      setYer(undefined);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      setYer(undefined);
      uygula(taslak);
    }
  };
  const ornekler = useAcilir(420);
  return (
    <div className="yapi">
      <div className="yapi-ust">
        <label htmlFor="yapi-q"><Ikon ad="model" />Yapı sorgusu</label>
        <div className="yapi-yaz">
          <textarea
            id="yapi-q" ref={alan} rows={Math.min(6, Math.max(1, Math.ceil(taslak.length / 110), taslak.split('\n').length))} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Qlik ifadesi gibi yazın; * herhangi bir değer. Örneğin: Sum(>> If(...))" value={taslak} aria-invalid={!!hata}
            aria-describedby="yapi-hata" aria-autocomplete="list" aria-controls="yapi-oneri" onChange={(e) => (degis(e.target.value), bak())} onKeyDown={tus} onClick={bak} onBlur={() => setTimeout(() => setYer(undefined), 150)}
          />
          {yer && !!l.length && (
            <div id="yapi-oneri" className="yapi-oneri" role="listbox" aria-label="Öneriler">
              {l.map((o, i) => <button key={`${o.v}${o.ek}`} type="button" role="option" aria-selected={i === no} tabIndex={-1} className={i === no ? 'on' : ''} onMouseDown={(e) => (e.preventDefault(), koy(o))}><span>{o.ad}</span><i>{o.ek}</i></button>)}
            </div>
          )}
        </div>
        <button className={kutular ? 'on' : ''} aria-pressed={kutular} title="Sorguyu yazmadan, kutulara tıklayarak kurun" onClick={() => setKutular(!kutular)}><Ikon ad="app" />Kutularla kur</button>
        <button ref={ornekler.btn} aria-haspopup="true" aria-expanded={ornekler.open} onClick={() => ornekler.setOpen(!ornekler.open)}><Ikon ad="oneri" />Örnekler</button>
        <button className={yardim ? 'on' : ''} aria-expanded={yardim} onClick={() => setYardim(!yardim)}><Ikon ad="kitap" />Nasıl yazılır</button>
      </div>
      {ornekler.open && (
        <div ref={ornekler.pop} className="msel-pop yapi-ornek" style={ornekler.pos} role="group" aria-label="Hazır örnekler"><div className="msel-list">
          {ORNEKLER.map((o) => <button key={o.q} type="button" className="deger mumkun" onClick={() => (degis(o.q), uygula(o.q), ornekler.setOpen(false))}><span>{o.ad}<code>{o.q}</code></span></button>)}
        </div></div>
      )}
      <div id="yapi-hata" aria-live="polite">{hata && <div className={`yapi-hata ${hata.konum >= taslak.trimEnd().length ? 'yarim' : ''}`}><span>{hata.message}</span><code>{taslak.slice(Math.max(0, hata.konum - 40), hata.konum)}<mark>{taslak[hata.konum] ?? ' '}</mark>{taslak.slice(hata.konum + 1, hata.konum + 25)}</code></div>}</div>
      {yardim && (
        <div className="yapi-yardim">
          {YARDIM.map((b) => <section key={b.ad}><h4>{b.ad}</h4><dl>{b.l.map(([x, y]) => <div key={x}><dt><code>{x}</code></dt><dd>{y}</dd></div>)}</dl></section>)}
        </div>
      )}
      {kutular && !hata && <YapiKutulari sorgu={sorgu} yaz={kutudan} sor={sor} />}
    </div>
  );
}
