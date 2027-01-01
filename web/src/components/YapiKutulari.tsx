import { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { kucuk, sayiYaz } from '../suz';
import type { AramaDegeri, IfadeAramaIstegi, IfadeAramaSonucu } from '../tipler';
import { degistir, FN_TURU_KALIBI, kalipYaz, ogeYaz, secenekAdi, secenekKalibi, secenekOgesi, sorguYaz, yoldan, type Kalip, type OgeKalip, type Ornekli, type SetKalip, type SetKosulKalip, type Sorgu, type Yol } from '../yapi';
import { useAcilir } from './DegerListesi';
import { Ikon } from './Ikon';

export type Sor = (x: Partial<IfadeAramaIstegi>) => Promise<IfadeAramaSonucu>;
interface Baglam {
  sorgu: Sorgu;
  yaz: (s: Sorgu) => void;
  sor: Sor;
}
const Ctx = createContext<Baglam>(null!);
const HER: Kalip = { k: 'her' };
const KALAN: Kalip = { k: 'kalan' };
const YENI: Kalip = { k: 'fn', ad: ['*'], a: [KALAN] };

const fnMi = (v: string) => v.endsWith('(...)');

/** Seçenekler: sorgunun bu yerine ?? konur, sunucu oraya gelenleri sayar */
interface Soru {
  yapi: string;
  /** en dıştaki fonksiyon hazır listelerden seçilir */
  kokFn?: true;
}
/** DEĞİL'in içi tek başına sorulur: olmaması istenen şeyin sıklığı, sorgunun sonucunda sıfırdır */
function soru(s: Sorgu, yol: Yol, v: unknown): string {
  let kok: Yol = [];
  for (let n = 0; n < yol.length; n++) if ((yoldan(s, yol.slice(0, n)) as Sorgu)?.k === 'degil') kok = yol.slice(0, n + 1);
  return sorguYaz(yoldan(degistir(s, yol, v), kok));
}

function useSecenekler({ yapi, kokFn }: Soru) {
  const { sor } = useContext(Ctx);
  const [x, setX] = useState<{ l: AramaDegeri[]; bitti: boolean; hata?: string }>({ l: [], bitti: false });
  useEffect(() => {
    let iptal = false;
    void (async () => {
      try {
        for (let n = 0; n < 200 && !iptal; n++) {
          const r = await sor({ yapi, enCok: 0, ...(kokFn && { alanlar: ['fn', 'tur'] }) });
          const fn = (id: string) => (r.alanlar[id]?.l ?? []).filter((y) => y.sayi);
          const l = kokFn ? [...fn('fn').filter((y) => y.deger[0] !== '(').map((y) => ({ ...y, deger: `${y.deger}(...)` })), ...fn('tur').filter((y) => FN_TURU_KALIBI[y.deger]).map((y) => ({ ...y, deger: `${FN_TURU_KALIBI[y.deger]}(...)` }))].sort((a, b) => b.sayi - a.sayi) : r.delik ?? [];
          if (!iptal) setX({ l, bitti: !r.kalan });
          if (!r.kalan) return;
        }
      } catch (e) {
        if (!iptal) setX({ l: [], bitti: true, hata: (e as Error).message });
      }
    })();
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yapi, kokFn]);
  return x;
}

function Liste({ soru: s, sec, suz }: { soru: Soru; sec: (v: string) => void; suz?: (v: string) => boolean }) {
  const { l, bitti, hata } = useSecenekler(s);
  const [q, setQ] = useState('');
  const uyan = l.filter((x) => (!suz || suz(x.deger)) && (kucuk(secenekAdi(x.deger)).includes(kucuk(q.trim())) || kucuk(x.deger).includes(kucuk(q.trim()))));
  return (
    <>
      <div className="msel-head"><input type="search" autoFocus placeholder="Seçenek ara…" aria-label="Seçenek ara" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="msel-list">
        {uyan.slice(0, 300).map((x) => (
          <button key={x.deger} type="button" className="deger mumkun" title={x.deger} onClick={() => sec(x.deger)}>
            <span className={x.deger[0] === '#' ? 'yk-tur' : ''}>{secenekAdi(x.deger)}</span><i>{sayiYaz(x.sayi)}</i>
          </button>
        ))}
        {!bitti && <div className="muted small pad">{l.length ? "Kalan app'lere bakılıyor…" : 'Seçenekler aranıyor…'}</div>}
        {bitti && !uyan.length && <div className="muted small pad">{hata ?? (q ? 'Uyan seçenek yok' : 'Burada seçenek yok')}</div>}
      </div>
    </>
  );
}

/** Tıklanınca menüsü açılan parça */
function Parca({ sinif = '', ad, title, children }: { sinif?: string; ad: React.ReactNode; title: string; children: (kapat: () => void) => React.ReactNode }) {
  const { open, setOpen, pos, btn, pop } = useAcilir(300);
  return (
    <>
      <button ref={btn} type="button" className={`yk ${sinif}`} aria-haspopup="true" aria-expanded={open} title={title} onClick={() => setOpen(!open)}>{ad}</button>
      {open && createPortal(<div ref={pop} className="msel-pop yk-menu" style={pos} role="group" aria-label={title}>{children(() => setOpen(false))}</div>, document.body)}
    </>
  );
}
const Eylem = ({ on, yap, children, title }: { on?: boolean; yap: () => void; children: React.ReactNode; title?: string }) => <button type="button" className={`kucuk ${on ? 'on' : ''}`} aria-pressed={on} title={title} onClick={yap}>{children}</button>;

/** Sorgunun ağacı kutularla; her kutu kendi yerinde gerçekten bulunan seçenekleri sıklıklarıyla sunar */
export function YapiKutulari({ sorgu, yaz, sor }: { sorgu?: Sorgu; yaz: (s: Sorgu) => void; sor: Sor }) {
  const s: Sorgu = sorgu ?? { k: 'kalip', x: YENI };
  const ekli = (x: Sorgu): Sorgu => (s.k === 've' ? { ...s, l: [...s.l, x] } : { k: 've', l: [s, x] });
  return (
    <Ctx.Provider value={{ sorgu: s, yaz, sor }}>
      <div className="yk-alan">
        <SorguKutusu yol={[]} />
        {sorgu && (
          <div className="yk-ekle">
            {[false, true].map((degil) => (
              <Parca key={String(degil)} sinif="ek" title="Seçenekler, şu an bulunan ifadelerde geçen fonksiyonlardır" ad={<><Ikon ad={degil ? 'kapat' : 'tamam'} boy={13} />Aynı ifadede şu {degil ? 'olmasın' : 'da olsun'}</>}>{(kapat) => (
                <Liste soru={{ yapi: sorguYaz(ekli({ k: 'kalip', x: { k: 'delik' } })) }} suz={fnMi} sec={(v) => {
                  const x: Sorgu = { k: 'kalip', x: secenekKalibi(v) };
                  yaz(ekli(degil ? { k: 'degil', x } : x));
                  kapat();
                }} />
              )}</Parca>
            ))}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

function SorguKutusu({ yol }: { yol: Yol }) {
  const { sorgu, yaz } = useContext(Ctx);
  const s: Sorgu = yoldan(sorgu, yol);
  if (s.k === 'kalip') return <Deger yol={[...yol, 'x']} kok />;
  if (s.k === 'yer') return <span className="yk sabit">{sorguYaz(s)}</span>;
  if (s.k === 'degil') return <><b className="yk-bag">DEĞİL</b><SorguKutusu yol={[...yol, 'x']} /></>;
  const sil = (i: number) => {
    const l = s.l.filter((_, n) => n !== i);
    yaz(degistir(sorgu, yol, l.length > 1 ? { ...s, l } : l[0]));
  };
  return (
    <div className="yk-dizi">
      {s.l.map((_, i) => (
        <div key={i} className="yk-satir">
          {!!i && <button type="button" className="yk-bag" title={`VE ile VEYA arasında değiştirir`} onClick={() => yaz(degistir(sorgu, [...yol, 'k'], s.k === 've' ? 'veya' : 've'))}>{s.k === 've' ? 'VE' : 'VEYA'}</button>}
          <SorguKutusu yol={[...yol, 'l', i]} />
          <button type="button" className="secim-x" aria-label="Bu koşulu kaldır" title="Bu koşulu kaldır" onClick={() => sil(i)}><Ikon ad="kapat" boy={13} /></button>
        </div>
      ))}
    </div>
  );
}

const fnAdi = (x: string) => (x === '*' ? 'herhangi bir fonksiyon' : x[0] === '#' ? secenekAdi(x).split(':')[0] : x);
function Deger({ yol: dis, kok, sil }: { yol: Yol; kok?: true; /** parametreyse */ sil?: () => void }) {
  const { sorgu, yaz } = useContext(Ctx);
  const p0: Kalip = yoldan(sorgu, dis);
  // >> ve ! parçanın önündeki ektir; menüsü aynı
  let yol = dis;
  let p = p0;
  let derin: Extract<Kalip, { k: 'derin' }> | undefined;
  let degil = false;
  while (p.k === 'derin' || p.k === 'degil') {
    if (p.k === 'derin') {
      if (derin) break;
      derin = p;
    } else degil = !degil;
    yol = [...yol, 'x'];
    p = p.x;
  }
  const { ornek } = p as Ornekli<Kalip>;
  const koy = (v: unknown, y: Yol = yol) => yaz(degistir(sorgu, y, v));
  const sar = (d: boolean, n: boolean) => {
    const ic: Kalip = d ? { ...(derin ?? { k: 'derin' }), x: p } : p;
    koy(n ? { k: 'degil', x: ic } : ic, dis);
  };
  const degis = (v: Kalip, kapat: () => void) => (koy({ ...v, ornek }), kapat());
  const tekKok = kok && sorgu.k === 'kalip' && p.k === 'fn' && !derin && !degil;
  const s: Soru = tekKok ? { yapi: soru(sorgu, [...yol, 'ad'], ['*']), kokFn: true } : { yapi: soru(degil ? degistir(sorgu, dis, derin ? { ...derin, x: p } : p) : sorgu, degil ? [...dis, ...(derin ? ['x'] : [])] : yol, { k: 'delik' }) };
  const menu = (kapat: () => void) => (
    <>
      <div className="yk-eylem">
        {!kok && <span className="seg" role="group" aria-label="Nerede">
          <Eylem on={!derin} yap={() => sar(false, degil)} title="Parça tam bu yerde olmalı">Tam burada</Eylem>
          <Eylem on={!!derin} yap={() => sar(true, degil)} title="Parça burada ya da içindeki herhangi bir derinlikte">İçinde herhangi bir yerde</Eylem>
        </span>}
        {!kok && <Eylem on={degil} yap={() => sar(!!derin, !degil)} title="Burada bu parça olmasın">Olmasın</Eylem>}
        {ornek && kalipYaz(ornek) !== kalipYaz(p) && <Eylem yap={() => (koy(ornek), kapat())} title="Örnekteki haliyle aranır">Örnekteki gibi: <code>{kalipYaz(ornek).slice(0, 40)}</code></Eylem>}
        {p.k !== 'her' && !kok && <Eylem yap={() => (koy({ ...HER, ornek: ornek ?? p }), kapat())}>Ne olursa olsun</Eylem>}
        {!kok && p.k !== 'her' && <Eylem yap={() => (yaz({ k: 'kalip', x: p }), kapat())} title="Sorguda yalnız bu parça kalır">Yalnız bu parçayı ara</Eylem>}
        {sil && <Eylem yap={() => (sil(), kapat())}>Parametreyi kaldır</Eylem>}
      </div>
      {p.k === 'fn' && <FnEkleri yol={yol} />}
      <Liste soru={s} suz={kok && !tekKok ? fnMi : undefined} sec={(v) => {
        const y = secenekKalibi(v);
        // adı değişen fonksiyonun parametreleri kalır
        if (p.k === 'fn' && y.k === 'fn' && kok) return koy(y.ad, [...yol, 'ad']), kapat();
        degis(y, kapat);
      }} />
    </>
  );
  const on = <>{degil && <b className="yk-on">değil</b>}{derin && <b className="yk-on" title="Herhangi bir derinlikte">{derin.en === undefined ? 'içinde' : `${derin.en}${derin.son === undefined ? '+' : derin.son === derin.en ? '' : `-${derin.son}`}. düzeyde`} ›</b>}</>;
  const kutu = (ad: React.ReactNode, sinif = '') => <Parca ad={ad} sinif={sinif} title="Değiştirmek için tıklayın">{menu}</Parca>;
  const govde = (() => {
    switch (p.k) {
      case 'fn': {
        const serbest = p.a[p.a.length - 1]?.k === 'kalan';
        const ekle = (v: Kalip) => koy(serbest ? [...p.a.slice(0, -1), v, KALAN] : [...p.a, v], [...yol, 'a']);
        const ek = [...Object.entries(p.nit ?? {}).map(([n, v]) => (v ? n : `${n} yok`)), ...(p.kosul ?? []).map((k) => `${k.ad} ${k.op} ${k.v}`)];
        return (
          <span className="yk-fn">
            {kutu(p.ad.map(fnAdi).join(' ya da '), 'fn')}(
            {ek.map((x) => <i key={x} className="yk-ek">{x}</i>)}
            {p.set ? <SetKutusu yol={[...yol, 'set']} /> : <SetEkle yol={[...yol, 'set']} />}
            {p.a.map((x, i) => x.k !== 'kalan' || i < p.a.length - 1 ? <span key={i} className="yk-par">{!!i && ', '}<Deger yol={[...yol, 'a', i]} sil={() => koy(undefined, [...yol, 'a', i])} /></span> : null)}
            <button type="button" className="yk arti" title="Parametre ekle" aria-label="Parametre ekle" onClick={() => ekle(HER)}>+ parametre</button>
            <button type="button" className={`yk arti ${serbest ? 'on' : ''}`} aria-pressed={serbest} title={serbest ? 'Başka parametreler de olabilir. Tam bu sayıda olsun diye tıklayın' : 'Tam bu sayıda parametre. Başkaları da olabilsin diye tıklayın'} onClick={() => koy(serbest ? p.a.slice(0, -1) : [...p.a, KALAN], [...yol, 'a'])}>…</button>)
          </span>
        );
      }
      case 'dse': return <span className="yk-fn">{kutu('$(=')}<Deger yol={[...yol, 'x']} />)</span>;
      case 'iki': {
        const l = ['=', '<>', '<', '>', '<=', '>=', '~'];
        const a = ['+', '-', '*', '/', '&'];
        const ops = [l, a].find((x) => x.includes(p.op)) ?? [p.op];
        return <span className="yk-fn"><Deger yol={[...yol, 'l']} /><select className="yk" aria-label="İşleç" value={p.op} onChange={(e) => koy(e.target.value, [...yol, 'op'])}>{ops.map((x) => <option key={x} value={x}>{x === '~' ? '~ herhangi' : x}</option>)}</select><Deger yol={[...yol, 'r']} />{kutu('⋯', 'arti')}</span>;
      }
      case 'kumeli': return <span className="yk-fn"><SetKutusu yol={[...yol, 'set']} /><Deger yol={[...yol, 'x']} /></span>;
      case 'set': return <SetKutusu yol={[...yol, 'set']} />;
      case 'ayni': return p.x ? <span className="yk-fn">{kutu(`?${p.ad}:`)}<Deger yol={[...yol, 'x']} /></span> : kutu(`?${p.ad}`);
      case 'her': return kutu('ne olursa olsun', 'her');
      case 'bos': return kutu('boş');
      case 'tur': return kutu(<>{secenekAdi(`#${p.ad}`).split(':')[0]}{kalipYaz(p).slice(p.ad.length + 1)}</>, 'yk-tur');
      default: return kutu(kalipYaz(p));
    }
  })();
  return <>{on}{govde}</>;
}

/** Fonksiyonun yazımıyla ilgili ek koşullar */
function FnEkleri({ yol }: { yol: Yol }) {
  const { sorgu, yaz } = useContext(Ctx);
  const p = yoldan(sorgu, yol) as Extract<Kalip, { k: 'fn' }>;
  const nit = (n: 'distinct' | 'total', v: string) => {
    const { [n]: _, ...k } = p.nit ?? {};
    const y = v ? { ...k, [n]: v === 'var' } : k;
    yaz(degistir(sorgu, yol, { ...p, nit: Object.keys(y).length ? y : undefined, ...(n === 'total' && v !== 'var' && { totalAlan: undefined }) }));
  };
  const kosul = (ad: 'kat' | 'parametre', v: string) => {
    const l = [...(p.kosul ?? []).filter((x) => x.ad !== ad), ...(Number(v) > 0 ? [{ ad, op: '>=' as const, v: Number(v) }] : [])];
    yaz(degistir(sorgu, yol, { ...p, kosul: l.length ? l : undefined }));
  };
  const sayi = (ad: 'kat' | 'parametre') => p.kosul?.find((x) => x.ad === ad && x.op === '>=')?.v ?? '';
  return (
    <div className="yk-ekler small">
      {(['distinct', 'total'] as const).map((n) => (
        <label key={n}>{n} <select value={p.nit?.[n] === undefined ? '' : p.nit[n] ? 'var' : 'yok'} onChange={(e) => nit(n, e.target.value)}><option value="">fark etmez</option><option value="var">yazılı</option><option value="yok">yazılmamış</option></select></label>
      ))}
      <label title="Aynı fonksiyon iç içe en az kaç kez geçsin">en az <input type="number" min={0} max={50} value={sayi('kat')} onChange={(e) => kosul('kat', e.target.value)} /> kat iç içe</label>
      <label>en az <input type="number" min={0} max={999} value={sayi('parametre')} onChange={(e) => kosul('parametre', e.target.value)} /> parametre</label>
    </div>
  );
}

const alanSec = (v: string) => (v[0] === '#' ? v : v.replace(/^\[(.*)\]$/, '$1'));
function SetEkle({ yol }: { yol: Yol }) {
  const { sorgu, yaz } = useContext(Ctx);
  const koy = (s: SetKalip) => yaz(degistir(sorgu, yol, s));
  return (
    <Parca ad="+ set" sinif="arti" title="Set ifadesi ekle">{(kapat) => (
      <>
        <div className="yk-eylem"><Eylem yap={() => (koy({ t: [] }), kapat())}>Herhangi bir set olsun</Eylem><Eylem yap={() => (koy({ t: [], degil: true }), kapat())}>Set olmasın</Eylem></div>
        <div className="muted small pad">Şu alanın koşulu olsun:</div>
        <Liste soru={{ yapi: soru(sorgu, yol, { t: [{ d: [{ alan: '??' }] }] }) }} sec={(v) => (koy({ t: [{ d: [{ alan: alanSec(v) }] }] }), kapat())} />
      </>
    )}</Parca>
  );
}
function SetKutusu({ yol }: { yol: Yol }) {
  const { sorgu, yaz } = useContext(Ctx);
  const s: SetKalip = yoldan(sorgu, yol);
  const koy = (v: unknown, y: Yol = yol) => yaz(degistir(sorgu, y, v));
  const n = Math.max(0, s.t.length - 1);
  const d = s.t[n]?.d ?? [];
  // kalıbın kendisi set ise kaldırılamaz
  const kaldirilir = yol[yol.length - 1] === 'set' && ['fn'].includes((yoldan(sorgu, yol.slice(0, -1)) as Kalip).k);
  if (s.degil) return <span className="yk-set"><i className="yk-ek">set yok</i><Kaldir yap={() => koy(undefined)} /></span>;
  const kosulluT = (k: SetKosulKalip): SetKalip['t'] => (s.t.length ? degistir(s.t, [n, 'd'], [...d, k]) : [{ d: [k] }]);
  return (
    <span className="yk-set">{'{'}
      {s.derin && <><b className="yk-on">içinde ›</b><Deger yol={[...yol, 'derin']} /></>}
      {!s.derin && !s.t.length && <i className="yk-ek">herhangi bir set</i>}
      {s.t.map((t, i) => (
        <span key={i}>{t.op && ` ${t.op} `}{t.kimlik}{(t.d ?? []).map((_, j) => <span key={j}>{!!j && ', '}<KosulKutusu yol={[...yol, 't', i, 'd', j]} sil={() => {
          const kalan = degistir(t.d!, [j], undefined);
          koy(kalan.length ? kalan : undefined, [...yol, 't', i, 'd']);
        }} /></span>)}</span>
      ))}
      {!s.derin && <Parca ad="+ koşul" sinif="arti" title="Set koşulu ekle">{(kapat) => <Liste soru={{ yapi: soru(sorgu, yol, { ...s, t: kosulluT({ alan: '??' }) }) }} sec={(v) => (koy(kosulluT({ alan: alanSec(v) }), [...yol, 't']), kapat())} />}</Parca>}
      {'}'}{kaldirilir && <Kaldir yap={() => koy(undefined)} />}
    </span>
  );
}
const Kaldir = ({ yap }: { yap: () => void }) => <button type="button" className="secim-x" title="Set koşulunu sorgudan çıkar" aria-label="Set koşulunu sorgudan çıkar" onClick={yap}><Ikon ad="kapat" boy={12} /></button>;
const OPLAR: [string, string][] = [['', 'nasıl olursa olsun'], ['=', '= yerine geçer'], ['+=', '+= ekler'], ['-=', '-= çıkarır'], ['*=', '*= kesişir'], ['/=', '/= yalnız birinde'], ['kaldir', 'seçimi kaldırır (Alan=)']];
function KosulKutusu({ yol, sil }: { yol: Yol; sil: () => void }) {
  const { sorgu, yaz } = useContext(Ctx);
  const k: Ornekli<SetKosulKalip> = yoldan(sorgu, yol);
  const koy = (v: Partial<SetKosulKalip>) => yaz(degistir(sorgu, yol, { ...k, ...v }));
  return (
    <span className="yk-kosul">
      <Parca ad={k.alan === '*' ? 'herhangi bir alan' : k.alan === '#dse' ? '$(=…) ile gelen alan' : k.alan} title="Koşulun alanı" sinif={k.alan === '*' ? 'her' : ''}>{(kapat) => (
        <>
          <div className="yk-eylem">
            {k.ornek && k.ornek.alan !== k.alan && <Eylem yap={() => (koy({ alan: k.ornek!.alan }), kapat())}>Örnekteki gibi: <code>{k.ornek.alan}</code></Eylem>}
            {k.alan !== '*' && <Eylem yap={() => (koy({ alan: '*' }), kapat())}>Herhangi bir alan</Eylem>}
            <Eylem yap={() => (sil(), kapat())}>Koşulu kaldır</Eylem>
          </div>
          <Liste soru={{ yapi: soru(sorgu, [...yol, 'alan'], '??') }} sec={(v) => (koy({ alan: alanSec(v) }), kapat())} />
        </>
      )}</Parca>
      <select className="yk" aria-label="Koşulun işleci" value={k.kaldir ? 'kaldir' : k.op ?? ''} onChange={(e) => {
        const v = e.target.value;
        koy(v === 'kaldir' ? { op: '=', kaldir: true, deger: undefined } : { op: v || undefined, kaldir: undefined, deger: v ? k.deger : undefined });
      }}>{OPLAR.map(([v, ad]) => <option key={v} value={v}>{ad}</option>)}</select>
      {!k.kaldir && (k.deger ?? [undefined]).map((o, i) => <OgeKutusu key={i} yol={yol} i={i} o={o} />)}
    </span>
  );
}
function OgeKutusu({ yol, i, o }: { yol: Yol; i: number; o?: Ornekli<OgeKalip> }) {
  const { sorgu, yaz } = useContext(Ctx);
  const k: SetKosulKalip = yoldan(sorgu, yol);
  const degerli = (v: OgeKalip): SetKosulKalip => ({ ...k, op: k.op ?? '=', deger: (k.deger ?? [v]).map((x, n) => (n === i ? v : x)) });
  const koy = (v: OgeKalip) => yaz(degistir(sorgu, yol, degerli(v)));
  const ad = !o || o.t === 'her' ? 'ne olursa olsun' : o.t === 'dse' ? '$(=' : o.t === 'arama' ? '"=' : o.t === 'tur' ? secenekAdi(`#${o.ad}`).split(':')[0] + ogeYaz(o).slice(o.ad.length + 1) : ogeYaz(o);
  const kutu = (
    <Parca ad={ad} sinif={!o || o.t === 'her' ? 'her' : o.t === 'tur' ? 'yk-tur' : ''} title="Koşulun değeri">{(kapat) => (
      <>
        <div className="yk-eylem">
          {o?.ornek && ogeYaz(o.ornek) !== ogeYaz(o) && <Eylem yap={() => (koy(o.ornek!), kapat())}>Örnekteki gibi: <code>{ogeYaz(o.ornek)}</code></Eylem>}
          {o && <Eylem yap={() => {
            const l = k.deger!.filter((_, n) => n !== i);
            yaz(degistir(sorgu, [...yol, 'deger'], l.length ? l : undefined));
            kapat();
          }}>{k.deger!.length > 1 ? 'Değeri kaldır' : 'Ne olursa olsun'}</Eylem>}
        </div>
        <Liste soru={{ yapi: soru(sorgu, yol, degerli({ t: 'delik' })) }} sec={(v) => {
          if (v === '#kaldır') yaz(degistir(sorgu, yol, { ...k, op: '=', deger: undefined, kaldir: true }));
          else koy({ ...secenekOgesi(v), ...(o?.ornek && { ornek: o.ornek }) });
          kapat();
        }} />
      </>
    )}</Parca>
  );
  if (o?.t === 'dse') return <span className="yk-fn">{kutu}<Deger yol={[...yol, 'deger', i, 'x']} />)</span>;
  if (o?.t === 'arama') return <span className="yk-fn">{kutu}<Deger yol={[...yol, 'deger', i, 'x']} />"</span>;
  return kutu;
}
