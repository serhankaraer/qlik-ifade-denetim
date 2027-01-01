import { useState } from 'react';
import { createPortal } from 'react-dom';
import { appSecenek, APP_ALANLARI, BOS_APP_SUZGECI, BOS_SUZGEC, ALAN_AD, kucuk, sayiYaz, secimYazisi, SINIF_AD, SINIF_ALANLARI, sinifAdi, sinifDegerleri, sinifMi, type AppSuzgeci, type Suzgec } from '../suz';
import type { AppOzet, Kural, Onem } from '../tipler';
import { kisaAd } from './AppGorunum';
import { asOptions, MultiSelect, Secenekler, useAcilir, type MultiGroup } from './MultiSelect';

interface Props {
  appler: AppOzet[];
  suz: AppSuzgeci;
  setSuz: (s: AppSuzgeci) => void;
  f: Suzgec;
  setF: (f: Suzgec) => void;
  kural: Map<string, Kural>;
  /** seçilebilecek nesne tipleri */
  tipler: string[];
  /** suzgecSayilari; veri gelmediyse yok */
  sayilar?: Map<string, number>;
  appAcik: boolean;
}
/** Değerlerinden seçim yapılan alan */
interface Alan {
  id: string;
  ad: string;
  bolum: string;
  secili: string[];
  gruplar: MultiGroup[];
  /** öbür seçimlerden bağımsız değer sayısı */
  toplam: number;
  etiket: (v: string) => string;
  /** çubukta ve listede: tek değerin adı ya da "3 / 101" */
  yazi: string;
  genislik?: number;
  /** tek satıra sığar: listede değerleri hemen görünür */
  satirli?: boolean;
  degis: (v: string[]) => void;
}

/** Çoktan seçmeli bütün süzgeçler; seçimler çubuğu ve Süzgeçler düğmesi bunları kullanır */
function alanlar({ appler, suz, setSuz, f, setF, kural, tipler, sayilar }: Props): Alan[] {
  const kur = (id: string, ad: string, bolum: string, secili: string[], gruplar: MultiGroup[], degis: Alan['degis'], ek: { toplam?: number; genislik?: number; satirli?: boolean } = {}): Alan => {
    const o = new Map(gruplar.flatMap((g) => g.options).map((x) => [x.value, x.label]));
    const etiket = (v: string) => o.get(v) ?? v;
    const toplam = ek.toplam ?? o.size;
    return { id, ad, bolum, secili, gruplar, degis, toplam, etiket, genislik: ek.genislik, satirli: ek.satirli, yazi: secimYazisi(secili.map(etiket), toplam) };
  };
  const sayili = (id: string, value: string, label: string) => ({ value, label, sayi: sayilar && sayiYaz(sayilar.get(`${id}:${value}`) ?? 0) });
  /** bulgusu olmayanlar sona */
  const ayir = (l: MultiGroup[]): MultiGroup[] => {
    const yok = l.flatMap((g) => g.options).filter((o) => o.sayi === '0');
    return [...l.map((g) => ({ ...g, options: g.options.filter((o) => o.sayi !== '0') })), { label: 'Bulgusu olmayanlar', options: yok }].filter((g) => g.options.length);
  };
  const kuralGrup = new Map<string, MultiGroup['options']>();
  for (const k of kural.values()) kuralGrup.set(k.grup, [...(kuralGrup.get(k.grup) ?? []), sayili('kural', k.id, `${k.id} ${kisaAd(k)}`)]);
  return [
    ...APP_ALANLARI.map((k) => kur(k, ALAN_AD[k], "App'ler", suz[k], asOptions(appSecenek(appler, suz, k)), (v) => setSuz({ ...suz, [k]: v }), { toplam: appSecenek(appler, BOS_APP_SUZGECI, k).length })),
    ...SINIF_ALANLARI.map((a) => {
      const o = sinifDegerleri(a).map((v) => sayili(a, v, sinifAdi(a, v)));
      const sinif = (x: { value: string }) => a === 'onem' && sinifMi(x.value as Onem);
      const gruplar: MultiGroup[] = [{ options: o.filter((x) => !sinif(x)) }, { label: 'İfade sınıfı', options: o.filter(sinif) }];
      return kur(a, SINIF_AD[a], 'Sınıflandırma', f[a].map(String), gruplar.filter((g) => g.options.length), (v) => setF({ ...f, [a]: a === 'oncelik' ? v.map(Number) : v }), { satirli: true });
    }),
    kur('kural', 'Hata türü', 'Bulgular', f.kural, ayir([...kuralGrup].map(([label, options]) => ({ label, options }))), (v) => setF({ ...f, kural: v }), { genislik: 440 }),
    kur('tip', 'Nesne tipi', 'Bulgular', f.tip, ayir([{ options: tipler.map((t) => sayili('tip', t, t)) }]), (v) => setF({ ...f, tip: v })),
  ];
}

/** Üst çubuğun altında, uygulanmış bütün seçimler; seçim yokken yer tutmaz */
export function SecimCubugu({ dugme, ...p }: Props & { /** tam ekranda üst çubuk yok: Süzgeçler düğmesi burada durur */ dugme?: React.ReactNode }) {
  const { suz, setSuz, f, setF, appAcik } = p;
  // son değer kaldırılınca açık liste kapanmasın, yerine başkası seçilebilsin
  const [acik, setAcik] = useState('');
  const gorunen = alanlar(p).filter((a) => a.secili.length || a.id === acik);
  // listesi olmayanlar: aramalar ve işaret kutuları
  const q = (x: string) => x.trim() && `"${x.trim()}"`;
  const yazili = [
    { ad: 'App araması', yazi: q(suz.q), kaldir: () => setSuz({ ...suz, q: '' }) },
    { ad: 'Arama', yazi: q(f.q), kaldir: () => setF({ ...f, q: '' }) },
    { ad: 'Bilinçliler', yazi: f.bekleyen && 'yalnız onay bekleyenler', kaldir: () => setF({ ...f, bekleyen: false }) },
    { ad: 'Bilinçliler', yazi: appAcik && f.onayliHaric && 'onaylılar hariç', kaldir: () => setF({ ...f, onayliHaric: false }) },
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
            <MultiSelect ad={a.ad} groups={a.gruplar} value={a.secili} onChange={a.degis} genislik={a.genislik} etiket={a.etiket} yazi={<><b>{a.ad}:</b> {a.yazi}</>} onAcik={(x) => setAcik((y) => (x ? a.id : y === a.id ? '' : y))} />
            {!!a.secili.length && carpi(a.ad, () => a.degis([]))}
          </span>
        ))}
        {yazili.map((x) => (
          <span key={`${x.ad}|${x.yazi}`} className="secim">
            <span className="secim-yazi" title={`${x.ad}: ${x.yazi}`}><b>{x.ad}:</b> {x.yazi}</span>
            {carpi(x.ad, x.kaldir)}
          </span>
        ))}
      </div>
      {secimVar && <button className="link" onClick={() => (setSuz({ ...BOS_APP_SUZGECI, sira: suz.sira }), setF(BOS_SUZGEC))}>Tümünü temizle</button>}
    </div>
  );
}

/** Üst çubukta hep duran düğme: süzülebilen bütün alanlar tek listede, alana tıklanınca değerleri */
export function Suzgecler(p: Props) {
  const { f, setF, appAcik } = p;
  const { open, setOpen, pos, btn, pop } = useAcilir(470);
  const [secili, setSecili] = useState('');
  const [q, setQ] = useState('');
  const l = open ? alanlar(p) : [];
  const alan = l.find((a) => a.id === secili);
  const uyan = l.filter((a) => [a.ad, a.bolum, ...(a.satirli ? a.gruplar.flatMap((g) => g.options.map((o) => o.label)) : [])].some((x) => kucuk(x).includes(kucuk(q.trim()))));
  const isaretler = [
    { ad: 'Yalnız onay bekleyenler', deger: f.bekleyen, degis: (v: boolean) => setF({ ...f, bekleyen: v }) },
    ...(appAcik ? [{ ad: 'Onaylı bilinçliler hariç', deger: f.onayliHaric, degis: (v: boolean) => setF({ ...f, onayliHaric: v }) }] : []),
  ].filter((x) => kucuk(x.ad).includes(kucuk(q.trim())));
  return (
    <>
      <button ref={btn} aria-haspopup="true" aria-expanded={open} title="Süzülebilen bütün alanlar" onClick={() => (setSecili(''), setQ(''), setOpen(!open))}>Süzgeçler ▾</button>
      {open &&
        createPortal(
          <div ref={pop} className="msel-pop suzgecler" style={pos} role="group" aria-label="Süzgeçler">
            {alan ? (
              <>
                <button className="geri" onClick={() => setSecili('')}>‹ Alanlar <b>{alan.ad}</b></button>
                <Secenekler key={alan.id} groups={alan.gruplar} value={alan.secili} onChange={alan.degis} etiket={alan.etiket} />
              </>
            ) : (
              <>
                <div className="msel-head"><input type="search" autoFocus placeholder="Alan ara…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <div className="msel-list">
                  {[...new Set(uyan.map((a) => a.bolum))].map((b) => (
                    <div key={b}>
                      <div className="msel-group">{b}</div>
                      {uyan.filter((a) => a.bolum === b).map((a) => a.satirli ? a.gruplar.map((g) => (
                        <div key={`${a.id}|${g.label}`} className="satir">
                          <span>{g.label ?? a.ad}</span>
                          {g.options.map((o) => (
                            <label key={o.value}>
                              <input type="checkbox" checked={a.secili.includes(o.value)} onChange={() => a.degis(a.secili.includes(o.value) ? a.secili.filter((x) => x !== o.value) : [...a.secili, o.value])} />
                              {o.label}<i>{o.sayi}</i>
                            </label>
                          ))}
                        </div>
                      )) : (
                        <button key={a.id} className={`alan ${a.secili.length ? 'on' : ''}`} onClick={() => setSecili(a.id)}>
                          <span>{a.ad}</span>
                          <i>{a.secili.length ? a.yazi : a.toplam}</i>›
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
