import { useEffect, useRef, useState } from 'react';
import { ifadeAra } from '../api';
import { alanYaz, ARAMA_ALANI, ARAMA_ALANLARI, ARAMA_BOLUMLERI, aramaDegerleri, degerCevir, duzeltildi, geriAl, ileriAl, kesit, metinYaz, temizle, yapiYaz, type AramaDurumu } from '../ifade-arama';
import { nesneAdresi, sayiYaz, secimYazisi } from '../suz';
import type { AramaSatiri, IfadeAramaSonucu } from '../tipler';
import { ornekten, saranlar, sorguYaz } from '../yapi';
import { Ikon } from './Ikon';
import { Kopyala, Renkli } from './Parcalar';
import { AlanKutulari, Cubuk, darOku, tirnakli, type Alan } from './SecimCubugu';
import { YapiSorgusu, type YapiAgaci } from './YapiSorgusu';

const SATIR = 100;
const DAR = 'qid.aramaDar';
const KUTULAR = 'qid.yapiKutulari';
const ACIK = ['fn', 'tur', 'psay', 'nit', 'dis', 'ic', 'alan', 'set', 'kosulsay', 'kalan', 'kop', 'ktur', 'kdtur', 'birlikte', 'haric', 'yer', 'stream', 'app'];
const ILK_DAR = ARAMA_ALANLARI.map((a) => a.id).filter((x) => !ACIK.includes(x));
interface Props {
  ortam: string;
  /** okunan app'ler değişince sonuç yenilenir */
  surum: string;
  d: AramaDurumu;
  setD: (f: (d: AramaDurumu) => AramaDurumu) => void;
  hubUrl?: string;
  onHata: (e: unknown) => void;
  onNesne: (app: string, nesne: string) => void;
}

/** Bütün app'lerin ayrıştırılmış ifadelerinde arama: her satır bir fonksiyon kullanımı ya da set koşulu */
export function IfadeArama({ ortam, surum, d, setD, hubUrl, onHata, onNesne }: Props) {
  const { simdi, gorunum } = d;
  const [s, setS] = useState<IfadeAramaSonucu>();
  const [satirlar, setSatirlar] = useState<AramaSatiri[]>([]);
  const [degerler, setDegerler] = useState<IfadeAramaSonucu['alanlar']>({});
  const [bekliyor, setBekliyor] = useState(true);
  const [dar, setDar] = useState(() => darOku(DAR, ILK_DAR));
  const [pencere, setPencere] = useState(false);
  const [acikAlan, setAcikAlan] = useState('');
  /** kırpılmış listelerde sunucuya sorulan yazılar */
  const [ara, setAra] = useState<Record<string, string>>({});
  /** sonucun hangi seçime ait olduğu; eskiyen yanıt atılır */
  const no = useRef(0);
  /** sunucunun düzelttiği seçim yeniden sorulmaz */
  const hazir = useRef('');
  const anahtar = JSON.stringify([ortam, surum, simdi, gorunum]);
  const [kutuAni, setKutuAni] = useState('');
  const [agac, setAgac] = useState<YapiAgaci>();
  const [kutular, setKutularHam] = useState(() => localStorage.getItem(KUTULAR) === '1');
  const setKutular = (v: boolean) => (setKutularHam(v), localStorage.setItem(KUTULAR, v ? '1' : ''));

  useEffect(() => {
    if (hazir.current === anahtar) return;
    const n = ++no.current;
    setBekliyor(true);
    const t = setTimeout(async () => {
      try {
        // önce satırlar ve seçili alanlar: açık kutuların sayıları ardından gelir
        const r = await ifadeAra({ ortam, gorunum, ...simdi, son: d.son, alanlar: Object.keys(simdi.secim), enCok: SATIR });
        if (n !== no.current) return;
        const duzgun = JSON.stringify(r.secim) === JSON.stringify(simdi.secim) ? simdi : { ...simdi, secim: r.secim };
        hazir.current = JSON.stringify([ortam, surum, duzgun, gorunum]);
        if (duzgun !== simdi) setD((x) => duzeltildi(x, r.secim));
        setS(r);
        setSatirlar(r.satirlar);
        setDegerler((x) => ({ ...x, ...r.alanlar }));
        // kutuların sayıları bütün app'lere bakılınca istenir
        if (!r.kalan) setKutuAni(hazir.current);
        setBekliyor(false);
      } catch (e) {
        if (n !== no.current) return;
        setBekliyor(false);
        onHata(e);
      }
    }, d.metin ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtar]);

  // hazırlanan app'ler bitince sonuç kendiliğinden tamamlanır
  const hazirlanan = s?.hazirlanan ?? 0;
  const kalan = s?.kalan ?? 0;
  const [sayac, setSayac] = useState(0);
  useEffect(() => {
    if ((!hazirlanan && !kalan) || hazir.current !== anahtar) return;
    const t = setTimeout(async () => {
      const n = no.current;
      try {
        const r = await ifadeAra({ ortam, gorunum, ...simdi, enCok: SATIR });
        if (n === no.current) (setS(r), setSatirlar(r.satirlar), !r.kalan && setKutuAni((x) => `${kalan ? hazir.current : x} `));
      } catch {
        /* sonraki denemede */
      }
      setSayac((x) => x + 1);
    }, kalan ? 0 : 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazirlanan, kalan, sayac, s, anahtar]);

  // açık kutuların değerleri
  const istenen = [...new Set([...(pencere ? ARAMA_ALANLARI.map((a) => a.id).filter((x) => !dar.includes(x)) : []), ...(acikAlan ? [acikAlan] : [])])].join(',');
  useEffect(() => {
    if (!kutuAni || !istenen) return;
    let iptal = false;
    const t = setTimeout(() => {
      ifadeAra({ ortam, gorunum, ...simdi, alanlar: istenen.split(','), ara, enCok: 0 }).then((r) => !iptal && setDegerler((x) => ({ ...x, ...r.alanlar })), (e) => !iptal && onHata(e));
    }, 60);
    return () => {
      iptal = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kutuAni, istenen, ara]);

  const aramaSayaci = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sunucudaAra = (id: string, q: string) => {
    clearTimeout(aramaSayaci.current);
    if ((ara[id] ?? '') === q.trim()) return;
    aramaSayaci.current = setTimeout(() => setAra((x) => ({ ...x, [id]: q.trim() })), 250);
  };
  const l = ARAMA_ALANLARI.map((a): Alan => {
    const secili = simdi.secim[a.id] ?? [];
    const v = degerler[a.id];
    const dl = aramaDegerleri(a.id, secili, v?.l);
    return {
      ...a, secili, degerler: dl, yazi: secimYazisi(secili.map((x) => dl.find((y) => y.deger === x)?.ad ?? x), v?.toplam ?? dl.length),
      sec: (x) => setD((y) => degerCevir(y, a.id, x, dl.some((z) => z.deger === x && z.durum === 'dislanmis'))), temizle: () => setD((y) => alanYaz(y, a.id, [])),
      ara: v && (v.toplam > v.l.length || ara[a.id]) ? { toplam: v.toplam, yap: (q) => sunucudaAra(a.id, q) } : undefined,
    };
  });
  const sec = (alan: string, v: string) => setD((x) => degerCevir(x, alan, v, false));
  const dahasi = async () => {
    const n = no.current;
    try {
      const r = await ifadeAra({ ortam, gorunum, ...simdi, bas: satirlar.length, enCok: SATIR });
      if (n === no.current) setSatirlar((x) => [...x, ...r.satirlar]);
    } catch (e) {
      onHata(e);
    }
  };
  const benzer = (x: AramaSatiri) => {
    const sorgu = ornekten(x.metin.slice(x.bas, x.son));
    if (!sorgu) return onHata(new Error('Bu parça tek başına okunamadı, benzeri aranamıyor.'));
    const metin = sorguYaz(sorgu);
    setAgac({ metin, sorgu });
    setKutular(true);
    setD((y) => yapiYaz(y, metin));
  };
  const t = s?.sayilar;
  const eksikler = s?.eksik.filter((x) => x.sayi) ?? [];
  const secilenDurum = simdi.secim.durum ?? [];
  return (
    <>
      <Cubuk
        l={l} yazili={[{ ad: 'İfadede', yazi: tirnakli(simdi.q), kaldir: () => setD((x) => metinYaz({ ...x, metin: undefined }, '')) }, { ad: 'Yapı', yazi: simdi.yapi, kaldir: () => setD((x) => yapiYaz(x, '')) }]} temizle={() => setD(temizle)} onPencere={setPencere} onAlan={setAcikAlan}
        geri={d.geri.length ? () => setD(geriAl) : undefined} ileri={d.ileri.length ? () => setD(ileriAl) : undefined}
        pencere={<AlanKutulari l={l} bolumler={ARAMA_BOLUMLERI} dar={dar} setDar={(v) => (setDar(v), localStorage.setItem(DAR, JSON.stringify(v)))} bilgi={(id) => { const a = ARAMA_ALANI.get(id)?.aciklama; return a ? { soru: a, icerik: a } : undefined; }} />}
      />
      <div className="arama" aria-busy={bekliyor}>
        <div className="arama-ust">
          <span className="seg" role="group" aria-label="Satırlar">
            <button className={gorunum === 'fn' ? 'on' : ''} aria-pressed={gorunum === 'fn'} onClick={() => setD((x) => ({ ...x, gorunum: 'fn' }))}><Ikon ad="toplam" />Fonksiyon kullanımları</button>
            <button className={gorunum === 'kosul' ? 'on' : ''} aria-pressed={gorunum === 'kosul'} onClick={() => setD((x) => ({ ...x, gorunum: 'kosul' }))}><Ikon ad="suzgec" />Set koşulları</button>
          </span>
          <input type="search" className="arama-q" placeholder="İfadenin yazısında ara…" aria-label="İfadenin yazısında ara" title="Yorumlarda aranmaz" value={simdi.q} onChange={(e) => setD((x) => metinYaz(x, e.target.value))} />
          {t && <span className="arama-sayi" title="Nesne sayısına değişken ve ana öğe üzerinden etkilenenler de girer. Boşluk ve harf farkı ayrı yazım sayılmaz."><b>{sayiYaz(t.kullanim)}</b> {gorunum === 'fn' ? 'kullanım' : 'koşul'}, <b>{sayiYaz(t.ifade)}</b> ifade, <b>{sayiYaz(t.nesne)}</b> nesne, <b>{sayiYaz(t.app)}</b> app, <b>{sayiYaz(t.yazim)}</b> farklı yazım</span>}
          {bekliyor && <span className="muted">{s ? 'Aranıyor…' : 'Arama dizini hazırlanıyor…'}</span>}
          {!!hazirlanan && <span className="muted">{hazirlanan} app'in ifadeleri hazırlanıyor, birazdan eklenir</span>}
          {!!kalan && <span className="muted">{sayiYaz(kalan)} app'e daha bakılıyor…</span>}
        </div>
        <YapiSorgusu yapi={simdi.yapi} yaz={(v) => setD((x) => yapiYaz(x, v))} sor={(x) => ifadeAra({ ortam, ...simdi, gorunum: 'fn', ...x })} agac={agac} setAgac={setAgac} kutular={kutular} setKutular={setKutular} />
        {!!eksikler.length && (
          <div className="arama-eksik">
            <Ikon ad="bilgi" boy={14} />Tamamı okunamayan ifadeler sayılara eksik girer:
            {eksikler.map((x) => <button key={x.deger} className={`kucuk ${secilenDurum.includes(x.deger) ? 'on' : ''}`} title="Yalnız bunları göster" onClick={() => sec('durum', x.deger)}>{x.deger} ({sayiYaz(x.sayi)})</button>)}
          </div>
        )}
        {s && (
            <section className="arama-satirlar" aria-label={gorunum === 'fn' ? 'Kullanımlar' : 'Set koşulları'}>
              {satirlar.map((x, i) => <Satir key={`${x.app.id}|${x.nesne.id}|${x.konum}|${x.bas}|${i}`} x={x} hubUrl={hubUrl} onNesne={onNesne} onBenzer={benzer} />)}
              {!satirlar.length && !bekliyor && <div className="empty">Bu seçimlere uyan {gorunum === 'fn' ? 'kullanım' : 'set koşulu'} yok.</div>}
              {t && t.kullanim > satirlar.length && <button className="daha" onClick={() => void dahasi()}><Ikon ad="asagi" />{sayiYaz(t.kullanim - satirlar.length)} kayıt daha</button>}
            </section>
        )}
      </div>
    </>
  );
}

function Satir({ x, hubUrl, onNesne, onBenzer }: { onBenzer: (x: AramaSatiri) => void; x: AramaSatiri; hubUrl?: string; onNesne: Props['onNesne'] }) {
  const [acik, setAcik] = useState(false);
  /** tıklanarak seçilen parça */
  const [parca, setParca] = useState<[number, number]>();
  const [bas, son] = parca ?? [x.bas, x.son];
  const k = kesit(x.metin, x.bas, x.son);
  const kay = acik ? 0 : x.bas - k.bas;
  const g = acik ? { metin: x.metin, bas, son } : { metin: k.metin, bas: Math.max(0, bas - kay), son: Math.min(k.metin.length, son - kay) };
  const tikla = (e: React.MouseEvent<HTMLPreElement>) => {
    const s = window.getSelection();
    if (!s?.anchorNode || !s.isCollapsed || !e.currentTarget.contains(s.anchorNode)) return;
    const r = document.createRange();
    r.setStart(e.currentTarget, 0);
    r.setEnd(s.anchorNode, s.anchorOffset);
    const l = saranlar(x.metin, r.toString().length + kay);
    const n = l.findIndex(([b, e]) => b === bas && e === son);
    // seçili parçaya yeniden tıklanınca onu saran fonksiyona geçilir
    if (l.length) setParca(l[(n + 1) % l.length]);
  };
  const k2 = x.kosul;
  return (
    <article className="arama-satir">
      <div className="arama-yer">
        <b>{x.app.ad}</b>
        {x.nesne.sayfa && !x.nesne.grup && <span>{x.nesne.sayfa}</span>}
        <span>{x.nesne.baslik || x.nesne.id} <i className="muted">{x.nesne.tip}</i></span>
        <span className="muted">{x.yer}{x.konum && x.konum !== x.nesne.baslik && !x.konum.startsWith(x.yer) ? `: ${x.konum}` : x.konum?.startsWith(x.yer) ? x.konum.slice(x.yer.length) : ''}</span>
        <span className="arama-dugme">
          {/[(<{]/.test(x.metin.slice(bas, son)) && <button className="kucuk" title="Sarı parçaya benzeyenleri bütün app'lerde bulur; hangi kısımların aynı kalacağı kutularda seçilir. Başka bir parça için önce ifadede ona tıklayın" onClick={() => onBenzer({ ...x, bas, son })}><Ikon ad="ara" boy={13} />Benzerini bul</button>}
          {x.kural && !x.cagiran && <button className="kucuk" title={`Bu nesnenin bulguları: ${x.kural.join(', ')}`} onClick={() => onNesne(x.app.id, x.nesne.id)}><Ikon ad="kural" boy={13} />Bulguları</button>}
          {hubUrl && !x.nesne.grup && <a href={nesneAdresi(hubUrl, x.app.id, x.nesne.id)} target="_blank" rel="noreferrer" title="Yalnız bu nesneyi Qlik'te açar"><Ikon ad="disari" boy={12} />Nesneyi aç</a>}
          <Kopyala metin={x.metin} />
        </span>
      </div>
      <pre className="ifade" title="Bir fonksiyona tıklayınca o parça seçilir, yeniden tıklayınca onu saran" onClick={tikla}><Renkli metin={g.metin} bas={g.bas} son={g.son} /></pre>
      <div className="arama-not small">
        {k.kesik && <button className="kucuk" aria-expanded={acik} onClick={() => setAcik(!acik)}><Ikon ad={acik ? 'hepsiDar' : 'hepsiAc'} boy={13} />{acik ? 'Kısalt' : 'İfadenin tamamı'}</button>}
        {k2 && <span>{[k2.tur, ...k2.dtur].join(', ')}</span>}
        {x.kaynak !== 'Doğrudan' && <span>{x.kaynak}</span>}
        {x.cagiran !== undefined && <span>{x.cagiran ? `${sayiYaz(x.cagiran)} ifadede${x.cagiranNesne ? `, ${sayiYaz(x.cagiranNesne)} nesnede` : ''} kullanılıyor` : 'Adıyla kullanan ifade yok'}</span>}
        {x.kural && !!x.cagiran && <span title="Bulgular, tanımı kullanan nesnelerde listelenir">Bulgu: {x.kural.join(', ')}</span>}
        {x.durum !== 'Tamamı okundu' && <span className="warnc">{x.durum}</span>}
      </div>
    </article>
  );
}
