import { Fragment, useState } from 'react';
import { createPortal } from 'react-dom';
import { ALANLAR, alanSecimi, alanYaz, BOS_SECIM, degerler, degerSec, type AlanId, type Deger, type Kapsam, type Secim } from '../secim';
import { kucuk, secimYazisi, SINIF_ALANLARI, SINIF_BILGI, sinifAdi, sinifMi, type SinifAlani } from '../suz';
import type { Kural, Onem } from '../tipler';
import { kisaAd } from './AppGorunum';
import { DegerKutusu, Degerler, DegerListesi, useAcilir } from './DegerListesi';
import { SinifAciklamasi } from './SinifAciklamasi';

interface Props {
  secim: Secim;
  setSecim: (s: Secim) => void;
  kapsam: Kapsam;
  kural: Map<string, Kural>;
  /** secimSayilari: süzgeçsiz ve o anki süzgeçlerle; ikincisi veri gelmediyse yok */
  evren: Map<string, number>;
  sayilar?: Map<string, number>;
}
interface Alan {
  id: AlanId;
  ad: string;
  bolum: string;
  secili: string[];
  degerler: Deger[];
  /** tek değerin adı ya da "3 / 74" */
  yazi: string;
  sec: (v: string) => void;
  temizle: () => void;
}

const sinifAlani = (id: AlanId): id is SinifAlani => (SINIF_ALANLARI as string[]).includes(id);
/** Bütün alanlar değerleriyle; seçimler çubuğu ve Süzgeçler düğmesi bunları kullanır */
function alanlar({ secim, setSecim, kapsam, kural, evren, sayilar }: Props): Alan[] {
  const ad = (id: AlanId, v: string) => (sinifAlani(id) ? sinifAdi(id, v) : id === 'kural' && kural.has(v) ? `${v} ${kisaAd(kural.get(v))}` : v);
  return ALANLAR.map((a) => {
    const secili = alanSecimi(secim, a.id);
    const l = degerler(a.id, secim, evren, sayilar, ad);
    return { ...a, secili, degerler: l, yazi: secimYazisi(secili.map((v) => ad(a.id, v)), l.length), sec: (v) => setSecim(degerSec(kapsam, secim, a.id, v, kural)), temizle: () => setSecim(alanYaz(secim, a.id, [])) };
  });
}

/** Üst çubuğun altında, uygulanmış bütün seçimler; seçim yokken yer tutmaz */
export function SecimCubugu({ dugme, ...p }: Props & { /** tam ekranda üst çubuk yok: Süzgeçler düğmesi burada durur */ dugme?: React.ReactNode }) {
  const { secim, setSecim, kapsam } = p;
  const { suz, f } = secim;
  // son değer kaldırılınca açık liste kapanmasın, yerine başkası seçilebilsin
  const [acik, setAcik] = useState('');
  const gorunen = alanlar(p).filter((a) => a.secili.length || a.id === acik);
  // listesi olmayanlar: aramalar ve işaret kutuları
  const q = (x: string) => x.trim() && `"${x.trim()}"`;
  const yazili = [
    { ad: 'App araması', yazi: q(suz.q), kaldir: () => setSecim({ ...secim, suz: { ...suz, q: '' } }) },
    { ad: 'Arama', yazi: q(f.q), kaldir: () => setSecim({ ...secim, f: { ...f, q: '' } }) },
    { ad: 'Bilinçliler', yazi: f.bekleyen && 'yalnız onay bekleyenler', kaldir: () => setSecim({ ...secim, f: { ...f, bekleyen: false } }) },
    { ad: 'Bilinçliler', yazi: kapsam.sonuc && f.onayliHaric && 'onaylılar hariç', kaldir: () => setSecim({ ...secim, f: { ...f, onayliHaric: false } }) },
  ].filter((x) => x.yazi);
  const secimVar = !!gorunen.length || !!yazili.length;
  if (!secimVar && !dugme) return null;
  const carpi = (ad: string, kaldir: () => void) => <button className="secim-x" title={`${ad} seçimini kaldır`} aria-label={`${ad} seçimini kaldır`} onClick={kaldir}>×</button>;
  return (
    <div className="secimler" role="group" aria-label="Seçimler">
      {dugme}
      <div className="secim-liste">
        {gorunen.map((a) => (
          <span key={a.id} className="secim">
            <DegerKutusu ad={a.ad} l={a.degerler} sec={a.sec} temizle={a.temizle} genislik={a.id === 'kural' ? 440 : undefined} yazi={<><b>{a.ad}:</b> {a.yazi}</>} onAcik={(x) => setAcik((y) => (x ? a.id : y === a.id ? '' : y))} />
            {!!a.secili.length && carpi(a.ad, a.temizle)}
          </span>
        ))}
        {yazili.map((x) => (
          <span key={`${x.ad}|${x.yazi}`} className="secim">
            <span className="secim-yazi" title={`${x.ad}: ${x.yazi}`}><b>{x.ad}:</b> {x.yazi}</span>
            {carpi(x.ad, x.kaldir)}
          </span>
        ))}
      </div>
      {secimVar && <button className="link" onClick={() => setSecim({ ...BOS_SECIM, suz: { ...BOS_SECIM.suz, sira: suz.sira } })}>Tümünü temizle</button>}
    </div>
  );
}

/** Üst çubukta hep duran düğme: süzülebilen bütün alanlar tek listede, alana tıklanınca değerleri */
export function Suzgecler({ onRehber, ...p }: Props & { /** kural rehberinin sınıflandırma bölümü */ onRehber: () => void }) {
  const { secim, setSecim, kapsam } = p;
  const { f } = secim;
  const { open, setOpen, pos, btn, pop } = useAcilir(470);
  const [secili, setSecili] = useState('');
  const [q, setQ] = useState('');
  /** açıklaması görünen sınıflandırma */
  const [bilgi, setBilgi] = useState('');
  const l = open ? alanlar(p) : [];
  const alan = l.find((a) => a.id === secili);
  const ara = (x: string) => kucuk(x).includes(kucuk(q.trim()));
  const uyan = l.filter((a) => [a.ad, a.bolum, ...(sinifAlani(a.id) ? a.degerler.map((d) => d.ad) : [])].some(ara));
  const isaretler = [
    { ad: 'Yalnız onay bekleyenler', deger: f.bekleyen, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, bekleyen: v } }) },
    ...(kapsam.sonuc ? [{ ad: 'Onaylı bilinçliler hariç', deger: f.onayliHaric, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, onayliHaric: v } }) }] : []),
  ].filter((x) => ara(x.ad));
  /** sınıflandırma değerleri tek satırda; ayrıştırılamadı ve dinamik ifade önem değildir, ayrı satırdadır */
  const satirlar = (a: Alan) => {
    const sinif = (d: Deger) => a.id === 'onem' && sinifMi(d.deger as Onem);
    return [{ ad: a.ad, l: a.degerler.filter((d) => !sinif(d)) }, { ad: 'İfade sınıfı', l: a.degerler.filter(sinif) }].filter((x) => x.l.length);
  };
  return (
    <>
      <button ref={btn} aria-haspopup="true" aria-expanded={open} title="Süzülebilen bütün alanlar" onClick={() => (setSecili(''), setQ(''), setBilgi(''), setOpen(!open))}>Süzgeçler ▾</button>
      {open &&
        createPortal(
          <div ref={pop} className="msel-pop suzgecler" style={pos} role="group" aria-label="Süzgeçler">
            {alan ? (
              <>
                <button className="geri" onClick={() => setSecili('')}>‹ Alanlar <b>{alan.ad}</b></button>
                <DegerListesi key={alan.id} l={alan.degerler} sec={alan.sec} temizle={alan.temizle} />
              </>
            ) : (
              <>
                <div className="msel-head"><input type="search" autoFocus placeholder="Alan ara…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <div className="msel-list">
                  {[...new Set(uyan.map((a) => a.bolum))].map((b) => (
                    <div key={b}>
                      <div className="msel-group">{b}</div>
                      {uyan.filter((a) => a.bolum === b).map((a) => sinifAlani(a.id) ? satirlar(a).map((x) => (
                        <Fragment key={x.ad}>
                          <div className="satir">
                            <span>{x.ad}{x.ad === a.ad && <button className="bilgi" aria-expanded={bilgi === a.id} aria-label={`${a.ad} ne demek?`} title={SINIF_BILGI[a.id as SinifAlani].soru} onClick={() => setBilgi(bilgi === a.id ? '' : a.id)}>ⓘ</button>}</span>
                            <Degerler l={x.l} sec={a.sec} />
                          </div>
                          {bilgi === a.id && x.ad === a.ad && <div className="sinif-aciklama small"><SinifAciklamasi a={a.id as SinifAlani} /><button className="link" onClick={() => (setOpen(false), onRehber())}>Hepsi kural rehberinde</button></div>}
                        </Fragment>
                      )) : (
                        <button key={a.id} className={`alan ${a.secili.length ? 'on' : ''}`} onClick={() => setSecili(a.id)}>
                          <span>{a.ad}</span>
                          <i>{a.secili.length ? a.yazi : a.degerler.length}</i>›
                        </button>
                      ))}
                    </div>
                  ))}
                  {!!isaretler.length && (
                    <div>
                      <div className="msel-group">Bilinçliler</div>
                      {isaretler.map((x) => <label key={x.ad}><input type="checkbox" checked={x.deger} onChange={(e) => x.degis(e.target.checked)} /><span>{x.ad}</span></label>)}
                    </div>
                  )}
                  {!uyan.length && !isaretler.length && <div className="muted small pad">Alan yok</div>}
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
