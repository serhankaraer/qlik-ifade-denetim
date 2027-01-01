import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ALANLAR, alanSecimi, alanYaz, BOS_SECIM, degerler, degerSec, type AlanId, type Deger, type Kapsam, type Secim } from '../secim';
import { kucuk, sayiYaz, secimYazisi, SINIF_ALANLARI, SINIF_BILGI, sinifAdi, type SinifAlani } from '../suz';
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
export interface Alan {
  id: string;
  ad: string;
  bolum: string;
  secili: string[];
  degerler: Deger[];
  /** tek değerin adı ya da "3 / 74" */
  yazi: string;
  sec: (v: string) => void;
  temizle: () => void;
  aciklama?: string;
  /** değerlerin yalnız bir kısmı geldi: kalanı sunucuda aranır */
  ara?: { toplam: number; yap: (q: string) => void };
}

const sinifAlani = (id: string): id is SinifAlani => (SINIF_ALANLARI as string[]).includes(id);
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
  const l = alanlar(p);
  // listesi olmayanlar: aramalar ve işaret kutuları
  const yazili = [
    { ad: 'App araması', yazi: tirnakli(suz.q), kaldir: () => setSecim({ ...secim, suz: { ...suz, q: '' } }) },
    { ad: 'Arama', yazi: tirnakli(f.q), kaldir: () => setSecim({ ...secim, f: { ...f, q: '' } }) },
    { ad: 'Bilinçliler', yazi: f.bekleyen ? 'yalnız onay bekleyenler' : '', kaldir: () => setSecim({ ...secim, f: { ...f, bekleyen: false } }) },
    { ad: 'Bilinçliler', yazi: kapsam.sonuc && f.onayliHaric ? 'onaylılar hariç' : '', kaldir: () => setSecim({ ...secim, f: { ...f, onayliHaric: false } }) },
  ];
  return <Cubuk l={l} yazili={yazili} geri={geri} ileri={ileri} temizle={() => setSecim({ ...BOS_SECIM, suz: { ...BOS_SECIM.suz, sira: suz.sira } })} pencere={<Alanlar {...p} l={l} onRehber={onRehber} />} />;
}

export const tirnakli = (x: string) => x.trim() && `"${x.trim()}"`;
/** Bulguların ve ifade aramasının ortak çubuğu. pencere: Süzgeçler penceresinin içi */
export function Cubuk({ l, yazili, geri, ileri, temizle: bosalt, pencere: ic, onPencere, onAlan }: {
  l: Alan[]; yazili: { ad: string; yazi: string; kaldir: () => void }[]; geri?: () => void; ileri?: () => void; temizle: () => void; pencere: React.ReactNode; onPencere?: (acik: boolean) => void; /** değerleri açılan alan */ onAlan?: (id: string) => void;
}) {
  const [pencere, setPencere] = useState(false);
  // son değer kaldırılınca açık liste kapanmasın, yerine başkası seçilebilsin
  const [acik, setAcik] = useState('');
  const gorunen = l.filter((a) => a.secili.length || a.id === acik);
  const yazilar = yazili.filter((x) => x.yazi);
  const secimVar = !!gorunen.length || !!yazilar.length;
  const pencereAc = (x: boolean) => (setPencere(x), onPencere?.(x));
  const carpi = (ad: string, kaldir: () => void) => <button className="secim-x" title={`${ad} seçimini kaldır`} aria-label={`${ad} seçimini kaldır`} onClick={kaldir}><Ikon ad="kapat" boy={13} /></button>;
  const temizle = secimVar && <button className="temizle" title="Bütün seçimleri ve aramaları kaldırır; geri alınabilir" onClick={bosalt}><Ikon ad="temizle" />Tümünü temizle</button>;
  return (
    <div className="secimler" role="group" aria-label="Seçimler">
      <button className={`suzgec-dugme ${pencere ? 'on' : ''}`} aria-haspopup="dialog" aria-expanded={pencere} title="Süzülebilen bütün alanlar" onClick={() => pencereAc(!pencere)}><Ikon ad="suzgec" />Süzgeçler</button>
      <span className="adimlar">
        <button disabled={!geri} title="Son seçimi geri al" aria-label="Seçimi geri al" onClick={geri}><Ikon ad="geri" /></button>
        <button disabled={!ileri} title="Geri alınan seçimi yeniden uygula" aria-label="Seçimi ileri al" onClick={ileri}><Ikon ad="ileri" /></button>
      </span>
      <div className="secim-liste">
        {!secimVar && <span className="muted">Seçim yok</span>}
        {gorunen.map((a) => (
          <span key={a.id} className="secim">
            <DegerKutusu ad={a.ad} l={a.degerler} sec={a.sec} temizle={a.temizle} ara={a.ara} genislik={a.id === 'kural' ? 440 : undefined} yazi={<><b>{a.ad}:</b> {a.yazi}</>} onAcik={(x) => (x && onAlan?.(a.id), setAcik((y) => (x ? a.id : y === a.id ? '' : y)))} />
            {!!a.secili.length && carpi(a.ad, a.temizle)}
          </span>
        ))}
        {yazilar.map((x) => (
          <span key={`${x.ad}|${x.yazi}`} className="secim">
            <span className="secim-yazi" title={`${x.ad}: ${x.yazi}`}><b>{x.ad}:</b> {x.yazi}</span>
            {carpi(x.ad, x.kaldir)}
          </span>
        ))}
      </div>
      {temizle}
      {pencere && createPortal(<SuzgecPenceresi baslik={temizle} onKapat={() => pencereAc(false)}>{ic}</SuzgecPenceresi>, document.body)}
    </div>
  );
}

const DAR = 'qid.suzgecDar';
export function darOku(anahtar: string, ilk: string[] = []): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(anahtar) ?? 'null');
    return Array.isArray(v) ? v : ilk;
  } catch {
    return ilk;
  }
}

/** Alan değil ama pencerede kutusu var */
interface EkKutu {
  id: string;
  ad: string;
  /** daraltılmışken başlıkta görünen seçim */
  secili: string;
  icerik: React.ReactNode;
}

/** Bulguların süzgeçleri */
function Alanlar({ l, secim, setSecim, kapsam, onRehber }: Props & { l: Alan[]; onRehber: () => void }) {
  const { f } = secim;
  const isaretler = [
    { ad: 'Yalnız onay bekleyenler', deger: f.bekleyen, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, bekleyen: v } }) },
    ...(kapsam.sonuc ? [{ ad: 'Onaylı bilinçliler hariç', deger: f.onayliHaric, degis: (v: boolean) => setSecim({ ...secim, f: { ...f, onayliHaric: v } }) }] : []),
  ];
  const ek = (ara: (x: string) => boolean): EkKutu[] => {
    const u = isaretler.filter((x) => ara(x.ad) || ara('Bilinçliler'));
    return u.length ? [{ id: 'bilincli', ad: 'Bilinçliler', secili: u.filter((x) => x.deger).map((x) => x.ad).join(', '), icerik: <div className="isaretler">{u.map((x) => <label key={x.ad} className="chk"><input type="checkbox" checked={x.deger} onChange={(e) => x.degis(e.target.checked)} /> {x.ad}</label>)}</div> }] : [];
  };
  const [dar, setDar] = useState(() => darOku(DAR));
  return (
    <AlanKutulari
      l={l} bolumler={['Sınıflandırma', 'Bulgular', "App'ler"]} ek={ek} dar={dar} setDar={(v) => (setDar(v), localStorage.setItem(DAR, JSON.stringify(v)))}
      bilgi={(id) => (sinifAlani(id) ? { soru: SINIF_BILGI[id].soru, icerik: <><SinifAciklamasi a={id} /><button className="kucuk" onClick={(e) => (e.currentTarget.blur(), onRehber())}><Ikon ad="kitap" boy={13} />Hepsi kural rehberinde</button></> } : undefined)}
    />
  );
}

/** Pencerenin içi: süzülebilen bütün alanlar boşluksuz döşenmiş liste kutularında; her biri başlığına daraltılabilir */
export function AlanKutulari({ l, bolumler, baslikli, ek, dar, setDar, bilgi: aciklama }: {
  l: Alan[]; bolumler: string[]; /** bölümler başlıklarıyla ayrı ayrı */ baslikli?: boolean; ek?: (ara: (x: string) => boolean) => EkKutu[]; dar: string[]; setDar: (v: string[]) => void; bilgi: (id: string) => { soru: string; icerik: React.ReactNode } | undefined;
}) {
  const [q, setQ] = useState('');
  /** açıklaması görünen alan */
  const [bilgi, setBilgi] = useState('');
  const cevir = (id: string) => setDar(dar.includes(id) ? dar.filter((x) => x !== id) : [...dar, id]);
  const ara = (x: string) => kucuk(x).includes(kucuk(q.trim()));
  const uyan = bolumler.map((b) => ({ b, l: l.filter((a) => a.bolum === b && (ara(a.ad) || ara(b))) })).filter((x) => x.l.length);
  const ekler = ek?.(ara) ?? [];
  const gorunen = [...uyan.flatMap((x) => x.l.map((a) => a.id)), ...ekler.map((x) => x.id)];
  const hepsiDar = gorunen.every((x) => dar.includes(x));
  const baslik = (id: string, ad: string, secili: string, sonra?: React.ReactNode) => {
    const kapali = dar.includes(id);
    return (
      <span className="kutu-ad">
        <button className="daralt" aria-expanded={!kapali} title={kapali ? `${ad} değerlerini aç` : `${ad} değerlerini daralt`} onClick={() => cevir(id)}><span className="caret"><Ikon ad={kapali ? 'yana' : 'asagi'} boy={13} /></span><b>{ad}</b></button>
        {!kapali && sonra}
        {kapali && secili && <span className="dar-secim" title={secili}>{secili}</span>}
      </span>
    );
  };
  const kutu = (a: Alan) => {
    const x = aciklama(a.id);
    return (
      <div key={a.id} className={`liste-kutusu alan-${a.id}`} role="group" aria-label={a.ad}>
        <DegerListesi
          l={a.degerler} sec={a.sec} temizle={a.temizle} ara={a.ara} dar={dar.includes(a.id)}
          baslik={baslik(a.id, a.ad, a.secili.length ? a.yazi : '', <>{x && <button className="bilgi" aria-expanded={bilgi === a.id} aria-label={`${a.ad} ne demek?`} title={x.soru} onClick={() => setBilgi(bilgi === a.id ? '' : a.id)}><Ikon ad="bilgi" boy={14} /></button>} <span className="muted small">{a.secili.length > 1 ? a.yazi : sayiYaz(a.ara?.toplam ?? a.degerler.length)}</span></>)}
        />
        {x && bilgi === a.id && !dar.includes(a.id) && <div className="sinif-aciklama small">{x.icerik}</div>}
      </div>
    );
  };
  const ekKutu = (x: EkKutu) => (
    <div key={x.id} className="liste-kutusu" role="group" aria-label={x.ad}>
      <div className="msel-head">{baslik(x.id, x.ad, x.secili)}</div>
      {!dar.includes(x.id) && x.icerik}
    </div>
  );
  return (
    <>
      <div className="alan-bas">
        <input type="search" className="alan-ara" placeholder="Alan ara…" aria-label="Alan ara" value={q} onChange={(e) => setQ(e.target.value)} />
        {!!gorunen.length && <button onClick={() => setDar(hepsiDar ? dar.filter((x) => !gorunen.includes(x)) : [...new Set([...dar, ...gorunen])])}><Ikon ad={hepsiDar ? 'hepsiAc' : 'hepsiDar'} />{hepsiDar ? 'Hepsini aç' : 'Hepsini daralt'}</button>}
      </div>
      {baslikli ? uyan.map((x) => <section key={x.b} className="alan-bolum"><h4>{x.b}</h4><Mozaik enAz={210}>{x.l.map(kutu)}</Mozaik></section>) : <Mozaik enAz={210}>{[...uyan.flatMap((x) => x.l.map(kutu)), ...ekler.map(ekKutu)]}</Mozaik>}
      {!gorunen.length && <div className="muted small pad">Alan yok</div>}
    </>
  );
}
