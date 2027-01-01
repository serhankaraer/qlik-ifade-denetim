import { useEffect, useState } from 'react';
import { ayarKaydet, type KuralBilgisi } from '../api';
import { FAYDA_AD, KOLAYLIK_AD, ONEM_AD, ONEMLER, sinifMi, SINIF_AD } from '../suz';
import type { DenetimAyari, Limitler } from '../tipler';
import { Ikon } from './Ikon';

const LIMIT_AD: Record<keyof Limitler, [string, string]> = {
  tabloKolon: ['I1', 'Hesaplama koşulu istenen tablo: en az kolon'],
  tabloDeger: ['I1, I7', 'Hesaplama koşulu istenen tablo: boyutunda en az farklı değer'],
  kayitBoyut: ['I7', 'Kayıt düzeyinde liste: en az boyut'],
  seyrekSatir: ['J10', 'Seyrek alan aranan tablo: en az satır'],
  seyrekYuzde: ['J10', 'Seyrek alan: dolu satır en çok yüzde kaç'],
  ayrintiDeger: ['J1, J4', 'Gerektiğinden ayrıntılı ya da geniş saklanan alan: en az farklı değer'],
  anahtarDeger: ['J3, D11', 'AutoNumber istenen metin anahtar ve Aggr boyutu olan anahtar: en az farklı değer'],
  buyukTablo: ['D7, D1', 'Büyük sayılan tablo: en az satır (D7: boyut ile ölçü arasında; D1: ölçünün dışındaki tablo, altında kalırsa Uyarı)'],
  sabitAlan: ['E7', 'Set analysis’te sabit koşul: en az alan'],
  metinSatir: ['B3', 'Boyutta metin işleme: alanın tablosu bu kadar satırdan sonra Kritik'],
  aramaDeger: ['E8', 'Jokerli arama: bundan çok farklı değer varsa Uyarı olur'],
  ifKademe: ['A4', 'İç içe If ile gruplama: en az kademe'],
  derinIf: ['A14', 'Türüne göre çözüm yazılan derin If: en az kademe'],
  rangeHesap: ['A15', 'Range, Alt, Coalesce ya da Match içinde birbirinden farklı hesaplama: en az hesaplama'],
  aggrNesne: ['C3', 'Aynı Aggr: en az nesne'],
  ayniNesne: ['G2', 'Birebir aynı ifade: en az nesne'],
};

const SECIMLER = [
  { alan: 'onem', ad: ONEMLER.filter((o) => !sinifMi(o)) as string[], adlar: ONEM_AD },
  { alan: 'fayda', ad: Object.keys(FAYDA_AD), adlar: FAYDA_AD },
  { alan: 'kolaylik', ad: Object.keys(KOLAYLIK_AD), adlar: KOLAYLIK_AD },
] as const;

export function Ayarlar({ bilgi, onKapat, onKaydet }: { bilgi: KuralBilgisi; onKapat: () => void; onKaydet: (a: DenetimAyari) => void }) {
  const [a, setA] = useState<DenetimAyari>(bilgi.ayar);
  const [hata, setHata] = useState<string>();
  const [mesgul, setMesgul] = useState(false);
  const ro = !bilgi.yonetici;
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onKapat();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onKapat]);
  // ayrıştırılamayan ve dinamik ifade kural değil, ayrı sınıf: kapatılamaz
  const kurallar = bilgi.kurallar.filter((k) => !sinifMi(k.onem));
  const gruplar = [...new Set(kurallar.map((k) => k.grup))];
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onKapat()}>
      <div className="modal-ic ayarlar" role="dialog" aria-label="Kural ayarları">
        <div className="baslik">
          <h2>Kural ayarları</h2>
          <button onClick={onKapat}><Ikon ad="kapat" />Kapat</button>
        </div>
        <div className="kaydir">
          <p className="muted">Ayarlar bütün ortam ve app'ler için geçerlidir. Kaydedince app'ler Qlik'e gidilmeden yeniden denetlenir.{ro ? ' Yalnız yönetici değiştirebilir.' : ''}</p>
          <p className="muted">{SINIF_AD.oncelik}, {SINIF_AD.fayda.toLocaleLowerCase('tr')} ve {SINIF_AD.kolaylik.toLocaleLowerCase('tr')} birlikte okunarak bulunur. Varsayılanda ikisi de bulgunun durumuna göre değişebilir; "Hep" seçilirse sabit kalır.</p>
          <h4>Sınırlar</h4>
          <div className="limitler">
            {(Object.keys(LIMIT_AD) as (keyof Limitler)[]).map((k) => (
              <label key={k}>
                <span className="kod">{LIMIT_AD[k][0]}</span>
                <span>{LIMIT_AD[k][1]}</span>
                <input type="number" min={1} disabled={ro} value={a.limit[k] || ''} onChange={(e) => setA({ ...a, limit: { ...a.limit, [k]: Number(e.target.value) } })} />
              </label>
            ))}
          </div>
          {gruplar.map((g) => (
            <div key={g}>
              <h4>{g}</h4>
              <table className="tablo">
                <thead><tr><th /><th>Kod</th><th>Kural</th>{SECIMLER.map((x) => <th key={x.alan}>{SINIF_AD[x.alan]}</th>)}</tr></thead>
                <tbody>
                  {kurallar.filter((k) => k.grup === g).map((k) => (
                    <tr key={k.id} className={a.kapali.includes(k.id) ? 'kapali' : ''}>
                      <td><input type="checkbox" disabled={ro} aria-label={`${k.id} açık`} checked={!a.kapali.includes(k.id)} onChange={(e) => setA({ ...a, kapali: e.target.checked ? a.kapali.filter((x) => x !== k.id) : [...a.kapali, k.id] })} /></td>
                      <td className="kod">{k.id}</td>
                      <td>{k.ad}<br /><code className="muted">{k.ornek}</code></td>
                      {SECIMLER.map(({ alan, ad, adlar }) => (
                        <td key={alan}>
                          <select
                            disabled={ro}
                            title={SINIF_AD[alan]}
                            aria-label={`${k.id} ${SINIF_AD[alan]}`}
                            value={a[alan][k.id] ?? ''}
                            onChange={(e) => {
                              const { [k.id]: _, ...kalan } = a[alan] as Record<string, string>;
                              setA({ ...a, [alan]: e.target.value ? { ...kalan, [k.id]: e.target.value } : kalan });
                            }}
                          >
                            <option value="">Varsayılan ({(adlar as Record<string, string>)[k[alan]!]})</option>
                            {ad.map((o) => <option key={o} value={o}>Hep {(adlar as Record<string, string>)[o]}</option>)}
                          </select>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
        {!ro && (
          <div className="alt">
            {hata && <span className="red">{hata}</span>}
            <button onClick={() => setA(bilgi.varsayilan)}><Ikon ad="geri" />Varsayılana dön</button>
            <button
              className="primary"
              disabled={mesgul}
              onClick={async () => {
                setMesgul(true);
                try {
                  onKaydet((await ayarKaydet(a)).ayar);
                } catch (e) {
                  setHata((e as Error).message);
                  setMesgul(false);
                }
              }}
            >
              {mesgul ? 'Yeniden denetleniyor…' : 'Kaydet'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
