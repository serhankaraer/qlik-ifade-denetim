import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { alanBazinda, baytYaz, bekliyor, bulguSinifSay, bulguSuz, ifadeBazinda, isaretBazinda, ISARET_AD, kuralBazinda, modelBazinda, nesneBazinda, OGE_AD, ogeBazinda, ONCELIK_AD, oncelikBazinda, oncelikNedeni, SINIF_AD, sinifYazilari, onayli, sayfaAdresi, sayfaBazinda, sayiYaz, sinifMi, SIRA_AD, suzgecVar, TUR_AD, zaman, type NesneGrubu, type Sira, type Suzgec } from '../suz';
import type { AppOzet, Bulgu, IfadeOzet, Kural, NesneOzet, Sonuc } from '../tipler';
import { BolumYazi } from './BulguDetay';
import { Kopyala, Liste, OncelikNo, Onemli, Renkli, Sayilar } from './Parcalar';
import { SuzgecCubugu } from './SuzgecCubugu';

export type Sekme = 'nesne' | 'ifade' | 'oncelik' | 'kural' | 'model' | 'alan' | 'bilincli';
/** Sıralama ve gruplama; süzgeç değildir, temizlenmez */
export interface Duzen {
  sira: Sira;
  sayfali: boolean;
}
interface Props {
  s: Sonuc;
  kural: Map<string, Kural>;
  sekme: Sekme;
  setSekme: (s: Sekme) => void;
  f: Suzgec;
  setF: (f: Suzgec) => void;
  duzen: Duzen;
  setDuzen: (d: Duzen) => void;
  secili?: string;
  /** arttığında seçili bulgunun grupları açılır ve satırına kaydırılır */
  git: number;
  hubUrl?: string;
  onSec: (b: Bulgu) => void;
  /** kural rehberini açar */
  onKural: (id: string) => void;
  tam: boolean;
  onTam: () => void;
  /** listedeki güncel hali: okuma sürüyor mu */
  ozet?: AppOzet;
  onOku: () => void;
  onDene: () => void;
}

export function AppGorunum({ s, kural, sekme, setSekme, f, setF, duzen, setDuzen, secili, git, hubUrl, onSec, onKural, tam, onTam, ozet, onOku, onDene }: Props) {
  const l = useMemo(() => bulguSuz(s, f, kural), [s, f, kural]);
  const nesneler = useMemo(() => nesneBazinda(s, l, duzen.sira).filter((g) => !g.nesne.grup), [s, l, duzen.sira]);
  const ifadeler = useMemo(() => ifadeBazinda(s, l, duzen.sira), [s, l, duzen.sira]);
  const isaretler = useMemo(() => isaretBazinda(bulguSuz(s, { ...f, onayliHaric: false }, kural)), [s, f, kural]);
  const ogeler = useMemo(() => ogeBazinda(s, l, f, f.q ? bulguSuz(s, { ...f, q: '' }, kural) : l), [s, l, f, kural]);
  const sayfalar = useMemo(() => sayfaBazinda(nesneler, duzen.sira), [nesneler, duzen.sira]);
  const kurallar = useMemo(() => kuralBazinda(l, kural), [l, kural]);
  const oncelikler = useMemo(() => oncelikBazinda(l), [l]);
  const alanlar = useMemo(() => alanBazinda(s, l, kural), [s, l, kural]);
  const isler = useMemo(() => modelBazinda(s, l), [s, l]);
  const sayi = useMemo(() => bulguSinifSay(s, f, kural), [s, f, kural]);
  const kuralSay = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of bulguSuz(s, { ...f, kural: [] }, kural)) m.set(b.kural, (m.get(b.kural) ?? 0) + (onayli(b) ? 0 : 1));
    return m;
  }, [s, f, kural]);
  const tipSay = useMemo(() => {
    const n = new Set(bulguSuz(s, { ...f, tip: [] }, kural).map((b) => b.nesneId));
    const m = new Map<string, number>();
    for (const x of s.nesneler) if (n.has(x.id)) m.set(x.tip, (m.get(x.tip) ?? 0) + 1);
    return m;
  }, [s, f, kural]);
  const kap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!git) return;
    // iç içe gruplar açıldıktan sonra
    const t = setTimeout(() => kap.current?.querySelector('.bulgu.on')?.scrollIntoView({ block: 'center' }), 60);
    return () => clearTimeout(t);
  }, [git]);
  const ad = useMemo(() => new Map(s.nesneler.map((n) => [n.id, n])), [s]);
  const a = s.app;
  const okunuyor = ozet?.durum === 'beklemede' || ozet?.durum === 'okunuyor';
  const suzgecli = suzgecVar(f);
  const var_ = (l: Bulgu[]) => l.some((b) => b.id === secili);

  const siniflar = (b: Bulgu) => sinifYazilari(b, kural.get(b.kural)).map((x) => x.join(': ')).join('\n');
  const satir = (b: Bulgu, nesneli: boolean) => (
    <li key={b.id} className={`bulgu ${b.id === secili ? 'on' : ''} ${onayli(b) ? 'bilincli' : ''}`} title={siniflar(b)} onClick={() => onSec(b)}>
      <Onemli o={b.onem} kisa />
      <div className="b-ic">
        <div className="b-ad">
          {nesneli ? (
            <>
              <b>{ad.get(b.nesneId)?.baslik}</b> <span className="muted">{ad.get(b.nesneId)?.sayfa}</span>
            </>
          ) : (
            <>
              <b>{kisaAd(kural.get(b.kural))}</b> <span className="kod">{b.kural}</span>
            </>
          )}
          <Isaret b={b} />
        </div>
        <code className="tek"><Renkli metin={b.parca} /></code>
      </div>
      {b.boyut && <span className="muted small yer">boyut: {b.boyut}</span>}
      <OncelikNo b={b} title={siniflar(b)} />
    </li>
  );
  /** Nesnenin bulguları ifadelerine göre; ifadesi olmayanlar (nesne ayarı) sonda */
  const nesneIci = (g: NesneGrubu) => (
    <>
      {ifadeBazinda(s, g.bulgular, duzen.sira).map((i) => (
        <div key={i.no} className="ifade-grup">
          <div className="ifade-bas">
            <BolumYazi i={i.ifade} />
            <code className="tek" title={i.ifade.metin}><Renkli metin={i.ifade.metin} /></code>
            <Katman i={i.ifade} />
            <Sayilar s={i.sayi} top />
          </div>
          <ul>{i.bulgular.map((b) => satir(b, false))}</ul>
        </div>
      ))}
      <ul>{g.bulgular.filter((b) => b.ifade === undefined).map((b) => satir(b, false))}</ul>
    </>
  );
  const nesneGrubu = (g: NesneGrubu, sayfali: boolean) => (
    <Grup
      key={g.nesne.id}
      acik={var_(g.bulgular)}
      icinde={var_(g.bulgular)}
      bas={
        <>
          <b>{g.nesne.baslik}</b>
          <span className="muted">{[g.nesne.tip, !sayfali && g.nesne.sayfa].filter(Boolean).join(' · ')}</span>
        </>
      }
      son={<Sayilar s={g.sayi} top />}
    >
      {() => nesneIci(g)}
    </Grup>
  );

  return (
    <GitCtx.Provider value={git}>
    <div className="icerik">
      <div className="baslik">
        <div>
          <h2>{a.ad}</h2>
          <span className="muted">
            {[a.stream ?? (a.yayimsiz && 'yayımlanmamış'), `${sayiYaz(s.nesneler.filter((n) => !n.grup).length)} nesne`, `${sayiYaz(s.ifadeler.length)} ifade`, s.modelOzet && `model: ${sayiYaz(s.modelOzet.tablo)} tablo, ${sayiYaz(s.modelOzet.alan)} alan`, `okundu: ${zaman(a.okundu)}`].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="baslik-dugme">
        <button onClick={onDene} title="Yazacağınız ifadeyi bu app'in değişkenleri ve modeliyle, nesneye koymadan denetler">İfade dene</button>
        <button onClick={onOku} disabled={okunuyor} title="App'i Qlik'ten hemen yeniden okur; sonraki taramayı beklemez">{okunuyor ? 'Okunuyor…' : 'Yeniden oku'}</button>
        <button className="pbtn" onClick={onTam} title={tam ? 'Tam ekrandan çık (Esc)' : 'Tam ekran'}>{tam ? '❐' : '⛶'}</button>
        </div>
      </div>
      {s.modelHata && (
        <div className="banner" title={s.modelHata}>
          Veri modeli okunamadı. Modele bakan kurallar (D1, D7-D9, D11, D15, B6, C9, E1, E9, E13, J1-J10 ve H1'in alan kontrolü) bu app'te çalışmadı ya da eksik çalıştı. Neden: {s.modelHata}
        </div>
      )}
      {ozet?.eski && ozet.istek && !okunuyor && <div className="banner">App bu okumadan sonra değişti. Yayımlanmamış app kendiliğinden yenilenmez, Yeniden oku'ya basın.</div>}
      {a.hata && <div className="banner">Son okuma hata verdi, eski sonuç gösteriliyor: {a.hata}</div>}
      {s.okunamayan && <div className="banner">{s.okunamayan.sayi} nesne okunamadı ({s.okunamayan.ilk}). Alan kuralları (J1-J3) bütün nesneleri görmeyi gerektirdiği için çalışmadı.</div>}
      <div className="toolbar">
        <div className="seg">
          <button className={sekme === 'nesne' ? 'on' : ''} onClick={() => setSekme('nesne')}>Nesneler <span className="cnt">{nesneler.length}</span></button>
          <button className={sekme === 'ifade' ? 'on' : ''} onClick={() => setSekme('ifade')}>İfadeler <span className="cnt">{sayiYaz(ifadeler.length)}</span></button>
          <button className={sekme === 'oncelik' ? 'on' : ''} onClick={() => setSekme('oncelik')} title="Neyin önce düzeltileceği: fayda ve kolaylığa göre">{SINIF_AD.oncelik} <span className="cnt">{sayiYaz(oncelikler.reduce((t, g) => t + g.l.length, 0))}</span></button>
          <button className={sekme === 'model' ? 'on' : ''} onClick={() => setSekme('model')}>Modele taşınacaklar <span className="cnt">{isler.length}</span></button>
          <button className={sekme === 'alan' ? 'on' : ''} onClick={() => setSekme('alan')}>Alanlar <span className="cnt">{sayiYaz(alanlar.reduce((t, g) => t + g.l.length, 0))}</span></button>
          <button className={sekme === 'kural' ? 'on' : ''} onClick={() => setSekme('kural')}>Kurallar <span className="cnt">{kurallar.length}</span></button>
          <button className={sekme === 'bilincli' ? 'on' : ''} onClick={() => setSekme('bilincli')}>Bilinçliler <span className="cnt">{sayiYaz(isaretler.reduce((t, g) => t + g.bulgular.length, 0))}</span></button>
        </div>
        {(sekme === 'nesne' || sekme === 'ifade') && (
          <label className="chk">Sırala <select value={duzen.sira} onChange={(e) => setDuzen({ ...duzen, sira: e.target.value as Sira })}>{(Object.keys(SIRA_AD) as Sira[]).map((x) => <option key={x} value={x}>{SIRA_AD[x]}</option>)}</select></label>
        )}
        {sekme === 'nesne' && <label className="chk"><input type="checkbox" checked={duzen.sayfali} onChange={(e) => setDuzen({ ...duzen, sayfali: e.target.checked })} /> Sayfalara göre grupla</label>}
      </div>
      <SuzgecCubugu f={f} setF={setF} sayi={sayi} kurallar={kuralSay} tipler={tipSay} kural={kural}>
        <label className="chk"><input type="checkbox" checked={f.onayliHaric} onChange={(e) => setF({ ...f, onayliHaric: e.target.checked })} /> Onaylı bilinçliler hariç</label>
      </SuzgecCubugu>
      <div className="kaydir gruplar" ref={kap}>
        {!l.length && sekme !== 'bilincli' && !(sekme === 'nesne' && ogeler.length) && <div className="empty">{suzgecli ? 'Bu süzgece uyan bulgu yok.' : "Bu app'te bulgu yok."}</div>}
        {sekme === 'nesne' && !duzen.sayfali && <Liste key={duzen.sira} l={nesneler} gor={nesneler.findIndex((g) => var_(g.bulgular))} cizim={(g) => nesneGrubu(g, false)} />}
        {sekme === 'nesne' && duzen.sayfali && (
          <Liste
            l={sayfalar}
            adim={50}
            gor={sayfalar.findIndex((p) => p.nesneler.some((g) => var_(g.bulgular)))}
            cizim={(p) => (
              <Grup
                key={p.id}
                sinif="sayfa"
                acik
                icinde={p.nesneler.some((g) => var_(g.bulgular))}
                bas={
                  <>
                    <b>{p.ad}</b>
                    <span className="muted">{sayiYaz(p.nesneler.length)} nesne</span>
                  </>
                }
                son={<Sayilar s={p.sayi} top />}
                ek={
                  p.nesneler[0].nesne.sayfaId && (
                    <span className="sayfa-ek">
                      <code title="Sayfa id">{p.nesneler[0].nesne.sayfaId}</code>
                      {hubUrl && <a href={sayfaAdresi(hubUrl, a.id, p.nesneler[0].nesne.sayfaId)} target="_blank" rel="noreferrer">Sayfayı aç</a>}
                    </span>
                  )
                }
              >
                {() => (
                  <Liste l={p.nesneler} gor={p.nesneler.findIndex((g) => var_(g.bulgular))} cizim={(g) => nesneGrubu(g, true)} />
                )}
              </Grup>
            )}
          />
        )}
        {sekme === 'ifade' && (
          <Liste
            key={duzen.sira}
            l={ifadeler}
            gor={ifadeler.findIndex((g) => var_(g.bulgular))}
            cizim={(g) => (
              <Grup key={g.no} acik={var_(g.bulgular)} icinde={var_(g.bulgular)} bas={<><b>{g.nesne.baslik}</b><span className="muted">{g.nesne.sayfa}</span><code className="tek" title={g.ifade.metin}><Renkli metin={g.ifade.metin} /></code><Katman i={g.ifade} /></>} son={<Sayilar s={g.sayi} top />}>
                {() => (
                  <>
                    <div className="ifade-bas"><BolumYazi i={g.ifade} /></div>
                    <ul>{g.bulgular.map((b) => satir(b, false))}</ul>
                  </>
                )}
              </Grup>
            )}
          />
        )}
        {sekme === 'oncelik' &&
          oncelikler.map((g) => (
            <Grup key={g.oncelik} sinif="sayfa" acik={g === oncelikler[0] || g.l.some((d) => var_(d.bulgular))} icinde={g.l.some((d) => var_(d.bulgular))} bas={<><OncelikNo b={{ oncelik: g.oncelik }} /><b>{ONCELIK_AD[g.oncelik]}</b><span className="muted">{sayiYaz(g.l.length)} düzeltme, {sayiYaz(g.bulgu)} bulgu</span></>} son={null}>
              {() => (
                <Liste
                  l={g.l}
                  gor={g.l.findIndex((d) => var_(d.bulgular))}
                  cizim={(d) => {
                    const b = d.bulgular[0];
                    const bas = <><Onemli o={b.onem} kisa /><span className="kod">{b.kural}</span><b>{kisaAd(kural.get(b.kural))}</b><code className="tek"><Renkli metin={b.parca} /></code></>;
                    const son = <span className="nw muted small">{oncelikNedeni(b)} · {d.nesne > 1 ? `tek düzeltmeyle ${sayiYaz(d.nesne)} nesne` : ad.get(b.nesneId)?.baslik}</span>;
                    // tek bulguluk düzeltmede açılacak bir şey yok, satırın kendisi seçilir
                    if (d.bulgular.length === 1) return <div key={d.anahtar} className={`bulgu tekli ${b.id === secili ? 'on' : ''}`} title={siniflar(b)} onClick={() => onSec(b)}>{bas}{son}</div>;
                    return <Grup key={d.anahtar} acik={var_(d.bulgular)} icinde={var_(d.bulgular)} bas={bas} son={son}>{() => <ul>{d.bulgular.map((x) => satir(x, true))}</ul>}</Grup>;
                  }}
                />
              )}
            </Grup>
          ))}
        {sekme === 'bilincli' && !isaretler.length && <div className="empty">{suzgecli ? 'Bu süzgece uyan bilinçli işaret yok.' : 'Bilinçli işaretlenen bulgu yok. Bir bulguyu seçip sağ panelden işaretleyebilirsiniz.'}</div>}
        {sekme === 'bilincli' &&
          isaretler.map((g) => (
            <Grup key={g.durum} sinif="sayfa" acik icinde={var_(g.bulgular)} bas={<><b>{g.ad}</b><span className="muted">{ISARET_ACIKLAMA[g.durum]}</span></>} son={<span className="cnt">{sayiYaz(g.bulgular.length)}</span>}>
              {() => (
                <ul>
                  <Liste
                    l={g.bulgular}
                    gor={g.bulgular.findIndex((b) => b.id === secili)}
                    cizim={(b) => (
                      <li key={b.id} className={`bulgu ${b.id === secili ? 'on' : ''}`} onClick={() => onSec(b)}>
                        <Onemli o={b.onem} kisa />
                        <div className="b-ic">
                          <div className="b-ad"><b>{ad.get(b.nesneId)?.baslik}</b> <span className="muted">{kisaAd(kural.get(b.kural))}</span> <span className="kod">{b.kural}</span>{b.bilincli!.degisim && bekliyor(b) && <span className="rozet bekleyen">{b.bilincli!.degisim.eski ? 'değişti, eski ve yeni sağ panelde' : 'işaretten sonra eklenen yer'}</span>}</div>
                          <div className="muted">{b.bilincli!.not || 'neden yazılmamış'}{b.bilincli!.onay?.not && ` · ${b.bilincli!.onay.not}`}</div>
                        </div>
                        <span className="muted small yer nw">{[b.bilincli!.kim, zaman(b.bilincli!.zaman)].filter(Boolean).join(', ')}{b.bilincli!.onay && <><br />{[b.bilincli!.onay.kim, zaman(b.bilincli!.onay.zaman)].filter(Boolean).join(', ')}</>}</span>
                      </li>
                    )}
                  />
                </ul>
              )}
            </Grup>
          ))}
        {sekme === 'nesne' && ogeler.length > 0 && (
          <>
            <h3 className="ayrac">Sayfada olmayanlar</h3>
            {ogeler.map((g) => (
              <Grup key={g.grup} sinif="sayfa" icinde={g.ogeler.some((o) => o.bulgular.some((b) => b.id === secili && b.nesneId === o.nesne.id))} acik={!!f.q || g.ogeler.some((o) => o.bulgular.some((b) => b.id === secili && b.nesneId === o.nesne.id))} bas={<b>{OGE_AD[g.grup]}</b>} son={<span className="cnt">{sayiYaz(g.ogeler.length)}</span>}>
                {() => (
                  <Liste
                    l={g.ogeler}
                    gor={g.ogeler.findIndex((o) => o.bulgular.some((b) => b.id === secili && b.nesneId === o.nesne.id))}
                    cizim={(o) => (
                      <Grup key={o.nesne.id} acik={false} icinde={o.bulgular.some((b) => b.id === secili && b.nesneId === o.nesne.id)} bas={<><b>{o.nesne.baslik}</b><code className="tek">{ogeOzeti(o.nesne)}</code></>} son={o.bulgular.length ? <Sayilar s={o.sayi} /> : <span className="muted small nw">{kullanimYazi(o.nesne)}</span>}>
                        {() => (
                          <>
                            <OgeTanimi n={o.nesne} ad={ad} />
                            <ul>{o.bulgular.map((b) => satir(b, b.nesneId !== o.nesne.id))}</ul>
                          </>
                        )}
                      </Grup>
                    )}
                  />
                )}
              </Grup>
            ))}
          </>
        )}
        {sekme === 'alan' &&
          alanlar.map((g) => (
            <Grup
              key={g.kural.id}
              sinif="sayfa"
              acik
              bas={<><span className="kod">{g.kural.id}</span><b>{g.kural.ad}</b><span className="muted">{sayiYaz(g.l.length)} {g.l[0].n.tip}</span></>}
              son={<span className="nw">{g.bayt > 0 && baytYaz(g.bayt)}</span>}
            >
              {() => (
                <>
                  <p className="aciklama"><b>Etki:</b> {g.kural.etki}. <b>Aksiyon:</b> {g.kural.aksiyon}. {!sinifMi(g.kural.onem) && <button className="link" onClick={() => onKural(g.kural.id)}>Kural bilgisi ve test sonucu</button>}</p>
                  <ul>
                    <Liste
                      l={g.l}
                      cizim={({ b, n }) => (
                        <li key={b.id} className={`bulgu ${b.id === secili ? 'on' : ''} ${onayli(b) ? 'bilincli' : ''}`} onClick={() => onSec(b)}>
                          <Onemli o={b.onem} kisa />
                          <div className="b-ic">
                            <div className="b-ad"><b>{n.baslik}</b> {n.tip !== 'tablo' && <span className="muted">{n.alan?.tablolar.join(', ')}</span>}<Isaret b={b} /></div>
                            {b.parca !== n.baslik && <code className="tek"><Renkli metin={b.parca} /></code>}
                          </div>
                          <OncelikNo b={b} />
                          <span className="muted small yer nw">{[n.tip === 'tablo' ? 'kayıt yok' : `${sayiYaz(n.alan?.farkli)} farklı değer`, baytYaz(n.alan?.bayt)].filter(Boolean).join(' · ')}</span>
                        </li>
                      )}
                    />
                  </ul>
                </>
              )}
            </Grup>
          ))}
        {sekme === 'kural' &&
          kurallar.map((g) => (
            <Grup
              key={g.kural.id}
              acik={var_(g.bulgular)}
              icinde={var_(g.bulgular)}
              bas={
                <>
                  <span className="kod">{g.kural.id}</span>
                  <b>{kisaAd(g.kural)}</b>
                  <span className="muted">{TUR_AD[g.kural.tur]} · {sayiYaz(g.nesne)} {g.bulgular[0]?.nesneId.startsWith('alan:tablo:') ? 'tablo' : g.bulgular[0]?.nesneId.startsWith('alan:') ? 'alan' : 'nesne'}</span>
                </>
              }
              son={<Sayilar s={g.sayi} />}
            >
              {() => (
                <>
                  <p className="aciklama"><b>Etki:</b> {g.kural.etki}. <b>Aksiyon:</b> {g.kural.aksiyon}. {!sinifMi(g.kural.onem) && <button className="link" onClick={() => onKural(g.kural.id)}>Kural bilgisi ve test sonucu</button>}</p>
                  <ul><Liste l={g.bulgular} gor={g.bulgular.findIndex((b) => b.id === secili)} cizim={(b) => satir(b, true)} /></ul>
                </>
              )}
            </Grup>
          ))}
        {sekme === 'model' && (
          <Liste
            l={isler}
            cizim={(g) => (
              <Grup
                key={g.is.anahtar}
                acik={var_(g.bulgular)}
              icinde={var_(g.bulgular)}
                bas={
                  <>
                    <Onemli o={g.is.onem} kisa />
                    <span className="tur">{g.is.tur}</span>
                    <code className="tek">{g.is.script ?? g.is.not ?? g.is.parca}</code>
                  </>
                }
                son={<span className="nw">{g.nesneler.length > 0 && `${sayiYaz(g.nesneler.length)} nesne`}</span>}
              >
                {() => (
                  <>
                    <dl className="is">
                      <dt>İfadede</dt>
                      <dd><code><Renkli metin={g.is.parca} /></code></dd>
                      {g.is.script && (
                        <>
                          <dt>Script taslağı</dt>
                          <dd><code>{g.is.script}</code> <Kopyala metin={g.is.script} /></dd>
                        </>
                      )}
                      {g.is.not && (
                        <>
                          <dt>Not</dt>
                          <dd>{g.is.not}</dd>
                        </>
                      )}
                      {g.is.alanlar.length > 0 && (
                        <>
                          <dt>Alanlar</dt>
                          <dd>{g.is.alanlar.join(', ')}</dd>
                        </>
                      )}
                    </dl>
                    <ul>{g.bulgular.map((b) => satir(b, true))}</ul>
                  </>
                )}
              </Grup>
            )}
          />
        )}
      </div>
    </div>
    </GitCtx.Provider>
  );
}

/** İç içe değişken varsa kaç katman olduğu */
const Katman = ({ i }: { i: IfadeOzet }) => ((i.katman ?? 0) > 1 ? <span className="rozet" title="İç içe değişken; ayrıntı panelinde katman katman açılır">{i.katman} katman</span> : null);

const ISARET_ACIKLAMA = { bekliyor: 'onaylanana kadar hata sayılır', onayli: 'hata sayılarına girmez, kendi kategorisinde de görünür', red: 'hata olarak kalır' };
function Isaret({ b }: { b: Bulgu }) {
  return b.bilincli ? <span className={`rozet ${bekliyor(b) ? 'bekleyen' : ''}`}>{ISARET_AD[b.bilincli.durum ?? 'bekliyor'].toLocaleLowerCase('tr')}{b.bilincli.degisim && bekliyor(b) ? (b.bilincli.degisim.eski ? ': ifade değişti' : ': yeni yer') : ''}</span> : null;
}
const SECIM = (x: { alan: string; sayi?: number; arama?: string; durum?: string }) => `${x.durum ? `${x.durum}: ` : ''}${x.alan}${x.arama ? ` araması ${x.arama}` : x.sayi ? ` (${sayiYaz(x.sayi)} değer)` : ''}`;
const ogeOzeti = (n: NesneOzet) => (n.secimler ? n.secimler.map((x) => x.alan).join(', ') : (n.tanim ?? n.tip));
const kullanimYazi = (n: NesneOzet) => (n.grup === 'yerImi' ? '' : n.kullanan?.length ? `${sayiYaz(n.kullanan.length)} yerde kullanılıyor` : 'kullanılmıyor');

function OgeTanimi({ n, ad }: { n: NesneOzet; ad: Map<string, NesneOzet> }) {
  return (
    <dl className="is">
      {n.aciklama && <><dt>Açıklama</dt><dd>{n.aciklama}</dd></>}
      {n.tanim !== undefined && <><dt>{n.grup === 'anaBoyut' ? 'Alanlar' : 'Tanım'}</dt><dd><code className="tanim">{n.tanim ? <Renkli metin={n.tanim} /> : '(boş)'}</code>{n.tanim && <> <Kopyala metin={n.tanim} /></>}</dd></>}
      {n.secimler && <><dt>Seçimler</dt><dd>{n.secimler.length ? n.secimler.map((x, i) => <div key={i}><code>{SECIM(x)}</code></div>) : 'Seçim yok ya da okunamadı'}</dd></>}
      {n.grup === 'anaNesne' && <><dt>Tür</dt><dd>{n.tip}</dd></>}
      {n.kullanan && n.grup !== 'yerImi' && (
        <>
          <dt>Kullanıldığı yer</dt>
          <dd>
            {n.kullanan.length
              ? n.kullanan.slice(0, 30).map((x) => <div key={x}>{ad.get(x)?.baslik ?? x} <span className="muted">{ad.get(x)?.sayfa}</span></div>)
              : 'Bu app’in nesnelerinde kullanılmıyor. Script’te, mashup’ta ya da uzantıda kullanılıyor olabilir.'}
            {n.kullanan.length > 30 && <div className="muted">{sayiYaz(n.kullanan.length - 30)} yer daha</div>}
          </dd>
        </>
      )}
    </dl>
  );
}

/** Kural adındaki "(... Kritik)" gibi derece notları listede gösterilmez */
export const kisaAd = (k?: Kural) => (k?.ad ?? '').replace(/\s*\([^)]*\)\s*$/, '').replace(/:.*$/, '');

const GitCtx = createContext(0);
/** icinde: seçili bulgu bu grupta; sağ panelden gidilince kapalıysa açılır. ek: satırın içinde, açma düğmesinin dışında duran bağlantılar */
function Grup({ bas, son, ek, acik, icinde, sinif = '', children }: { icinde?: boolean; sinif?: string; bas: React.ReactNode; son: React.ReactNode; ek?: React.ReactNode; acik: boolean; children: () => React.ReactNode }) {
  const [a, setA] = useState(acik);
  const git = useContext(GitCtx);
  useEffect(() => {
    if (icinde) setA(true);
  }, [icinde, git]);
  return (
    <div className={`grup ${sinif}`}>
      <div className="grup-bas">
        <button className="grup-ac" onClick={() => setA(!a)} aria-expanded={a}>
          <span className="caret">{a ? '▾' : '▸'}</span>
          <span className="grup-ad">{bas}</span>
        </button>
        {ek}
        <span className="grup-son" onClick={() => setA(!a)}>{son}</span>
      </div>
      {a && <div className="grup-ic">{children()}</div>}
    </div>
  );
}
