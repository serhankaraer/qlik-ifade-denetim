import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ALANLAR, alanSecimi, alanYaz, BOS_SECIM, degerler, degerSec, type AlanId, type Deger, type Kapsam, type Secim } from '../secim';
import { kucuk, secimYazisi, SINIF_ALANLARI, SINIF_BILGI, sinifAdi, type SinifAlani } from '../suz';
import type { Kural } from '../tipler';
import { kisaAd } from './AppGorunum';
import { DegerKutusu, DegerListesi } from './DegerListesi';
import { Mozaik } from './Mozaik';
import { SinifAciklamasi } from './SinifAciklamasi';
import { SuzgecPenceresi } from './SuzgecPenceresi';
import { Ikon } from './Ikon';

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
/** Bütün alanlar değerleriyle; seçimler çubuğu ve Süzgeçler penceresi bunları kullanır */
function alanlar({ secim, setSecim, kapsam, kural, evren, sayilar }: Props): Alan[] {
  const ad = (id: AlanId, v: string) => (sinifAlani(id) ? sinifAdi(id, v) : id === 'kural' && kural.has(v) ? `${v} ${kisaAd(kural.get(v))}` : v);
  return ALANLAR.map((a) => {
    const secili = alanSecimi(secim, a.id);
    const l = degerler(a.id, secim, evren, sayilar, ad);
    return { ...a, secili, degerler: l, yazi: secimYazisi(secili.map((v) => ad(a.id, v)), l.length), sec: (v) => setSecim(degerSec(kapsam, secim, a.id, v, kural)), temizle: () => setSecim(alanYaz(secim, a.id, [])) };
  });
}

/** Üst çubuğun altında hep durur: başta Süzgeçler düğmesi, yanında uygulanmış bütün seçimler */
export function SecimCubugu({ onRehber, geri, ileri, ...p }: Props & { /** yapılacak adım yoksa boş */ geri?: () => void; ileri?: () => void; /** kural rehberinin sınıflandırma bölümü */ onRehber: () => void }) {
  const { secim, setSecim, kapsam } = p;
  const { suz, f } = secim;
  const [pencere, setPencere] = useState(false);
  // son değer kaldırılınca açık liste kapanmasın, yerine başkası seçilebilsin
  const [acik, setAcik] = useState('');
  const l = alanlar(p);
  const gorunen = l.filter((a) => a.secili.length || a.id === acik);
  // listesi olmayanlar: aramalar ve işaret kutuları
  const q = (x: string) => x.trim() && `"${x.trim()}"`;
  const yazili = [
    { ad: 'App araması', yazi: q(suz.q), kaldir: () => setSecim({ ...secim, suz: { ...suz, q: '' } }) },
    { ad: 'Arama', yazi: q(f.q), kaldir: () => setSecim({ ...secim, f: { ...f, q: '' } }) },
    { ad: 'Bilinçliler', yazi: f.bekleyen && 'yalnız onay bekleyenler', kaldir: () => setSecim({ ...secim, f: { ...f, bekleyen: false } }) },
    { ad: 'Bilinçliler', yazi: kapsam.sonuc && f.onayliHaric && 'onaylılar hariç', kaldir: () => setSecim({ ...secim, f: { ...f, onayliHaric: false } }) },
  ].filter((x) => x.yazi);
  const secimVar = !!gorunen.length || !!yazili.length;
  const carpi = (ad: string, kaldir: () => void) => <button className="secim-x" title={`${ad} seçimini kaldır`} aria-label={`${ad} seçimini kaldır`} onClick={kaldir}><Ikon ad="kapat" boy={13} /></button>;
  const temizle = secimVar && <button className="temizle" title="Bütün seçimleri ve aramaları kaldırır; geri alınabilir" onClick={() => setSecim({ ...BOS_SECIM, suz: { ...BOS_SECIM.suz, sira: suz.sira } })}><Ikon ad="temizle" />Tümünü temizle</button>;
  return (
    <div className="secimler" role="group" aria-label="Seçimler">
      <button className={`suzgec-dugme ${pencere ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={pencere} title="Süzülebilen bütün alanlar" onClick={() => setPencere(!pencere)}><Ikon ad="suzgec" />Süzgeçler</button>
      <span className="adimlar">
        <button disabled={!geri} title="Son seçimi geri al" aria-label="Seçimi geri al" onClick={geri}><Ikon ad="geri" /></button>
        <button disabled={!ileri} title="Geri alınan seçimi yeniden uygula" aria-label="Seçimi ileri al" onClick={ileri}><Ikon ad="ileri" /></button>
      </span>
      <div className="secim-liste">
        {!secimVar && <span className="muted">Seçim yok</span>}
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
      {temizle}
      {pencere && createPortal(<SuzgecPenceresi baslik={temizle} onKapat={() => setPencere(false)}><Alanlar {...p} l={l} onRehber={onRehber} /></SuzgecPenceresi>, document.body)}
    </div>
  );
}

const DAR = 'qid.suzgecDar';
const darOku = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(DAR) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const BOLUMLER = ['Sınıflandırma', 'Bulgular', "App'ler"];

/** Pencerenin içi: süzülebilen bütün alanlar boşluksuz döşenmiş liste kutularında; her biri başlığına daraltılabilir */
function Alanlar({ l, secim, setSecim, kapsam, onRehber }: Props & { l: Alan[]; onRehber: () => void }) {
  const { f } = secim;
  const [q, setQ] = useState('');
  /** açıklaması görünen sınıflandırma */
  const [bilgi, setBilgi] = useState('');
  const [dar, setDar] = useState(darOku);
  const darYaz = (v: string[]) => (setDar(v), localStorage.setItem(DAR, JSON.stringify(v)));
  const cevir = (id: string) => darYaz(dar.includes(id) ? dar.filter((x) => x !== id) : [...dar, id]);
  const ara = (x: string) => kucuk(x).includes(kucuk(q.trim()));
  const uyan = BOLUMLER.flatMap((b) => l.filter((a) => a.bolum === b && (ara(a.ad) || ara(b))));
  const isaretler = [
    { ad: 'Yalnız onay bekleyenler', deger: f.bekleyen, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, bekleyen: v } }) },
    ...(kapsam.sonuc ? [{ ad: 'Onaylı bilinçliler hariç', deger: f.onayliHaric, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, onayliHaric: v } }) }] : []),
  ].filter((x) => ara(x.ad) || ara('Bilinçliler'));
  const gorunen = [...uyan.map((a) => a.id as string), ...(isaretler.length ? ['bilincli'] : [])];
  const hepsiDar = gorunen.every((x) => dar.includes(x));
  /** secili: daraltılmışken başlıkta görünen seçim */
  const baslik = (id: string, ad: string, secili: string, ek?: React.ReactNode) => {
    const kapali = dar.includes(id);
    return (
      <span className="kutu-ad">
        <button className="daralt" aria-expanded={!kapali} title={kapali ? `${ad} değerlerini aç` : `${ad} değerlerini daralt`} onClick={() => cevir(id)}><span className="caret"><Ikon ad={kapali ? 'yana' : 'asagi'} boy={13} /></span><b>{ad}</b></button>
        {!kapali && ek}
        {kapali && secili && <span className="dar-secim" title={secili}>{secili}</span>}
      </span>
    );
  };
  return (
    <>
      <div className="alan-bas">
        <input type="search" className="alan-ara" placeholder="Alan ara…" aria-label="Alan ara" value={q} onChange={(e) => setQ(e.target.value)} />
        {!!gorunen.length && <button onClick={() => darYaz(hepsiDar ? dar.filter((x) => !gorunen.includes(x)) : [...new Set([...dar, ...gorunen])])}><Ikon ad={hepsiDar ? 'hepsiAc' : 'hepsiDar'} />{hepsiDar ? 'Hepsini aç' : 'Hepsini daralt'}</button>}
      </div>
      <Mozaik enAz={210}>
        {uyan.map((a) => (
          <div key={a.id} className={`liste-kutusu alan-${a.id}`} role="group" aria-label={a.ad}>
            <DegerListesi
              l={a.degerler} sec={a.sec} temizle={a.temizle} dar={dar.includes(a.id)}
              baslik={baslik(a.id, a.ad, a.secili.length ? a.yazi : '', <>{sinifAlani(a.id) && <button className="bilgi" aria-expanded={bilgi === a.id} aria-label={`${a.ad} ne demek?`} title={SINIF_BILGI[a.id].soru} onClick={() => setBilgi(bilgi === a.id ? '' : a.id)}><Ikon ad="bilgi" boy={14} /></button>} <span className="muted small">{a.secili.length > 1 ? a.yazi : a.degerler.length}</span></>)}
            />
            {bilgi === a.id && !dar.includes(a.id) && <div className="sinif-aciklama small"><SinifAciklamasi a={a.id as SinifAlani} /><button className="kucuk" onClick={(e) => (e.currentTarget.blur(), onRehber())}><Ikon ad="kitap" boy={13} />Hepsi kural rehberinde</button></div>}
          </div>
        ))}
        {!!isaretler.length && (
          <div key="bilincli" className="liste-kutusu" role="group" aria-label="Bilinçliler">
            <div className="msel-head">{baslik('bilincli', 'Bilinçliler', isaretler.filter((x) => x.deger).map((x) => x.ad).join(', '))}</div>
            {!dar.includes('bilincli') && <div className="isaretler">{isaretler.map((x) => <label key={x.ad} className="chk"><input type="checkbox" checked={x.deger} onChange={(e) => x.degis(e.target.checked)} /> {x.ad}</label>)}</div>}
          </div>
        )}
      </Mozaik>
      {!gorunen.length && <div className="muted small pad">Alan yok</div>}
    </>
  );
}
