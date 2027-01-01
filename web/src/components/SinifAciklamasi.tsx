import { oncelikBul } from '../../../server/src/kural/oncelik';
import { FAYDA_AD, KOLAYLIK_AD, ONCELIK_AD, SINIF_AD, SINIF_ALANLARI, SINIF_BILGI, sinifAdi, sinifDegerleri, type SinifAlani } from '../suz';
import type { Fayda, Kolaylik } from '../tipler';
import { OncelikNo } from './Parcalar';

/** Bir sınıflandırmanın sorusu ve değerlerinin anlamı */
export const SinifAciklamasi = ({ a }: { a: SinifAlani }) => (
  <>
    <p><b>{SINIF_BILGI[a].soru}</b>{SINIF_BILGI[a].not && ` ${SINIF_BILGI[a].not}`}</p>
    <ul>{sinifDegerleri(a).map((v) => <li key={v}><b>{sinifAdi(a, v)}:</b> {SINIF_BILGI[a].degerler[v]}</li>)}</ul>
  </>
);

/** Kural rehberindeki bölüm: beş sınıflandırma ve öncelik tablosu */
export function SinifRehberi() {
  const faydalar = Object.keys(FAYDA_AD) as Fayda[];
  const kolayliklar = Object.keys(KOLAYLIK_AD) as Kolaylik[];
  return (
    <div className="kaydir details">
      <h3>Sınıflandırma</h3>
      <p>{SINIF_AD.onem} prod'a geçiş kararında, {SINIF_AD.oncelik.toLocaleLowerCase('tr')} iş planında kullanılır. Bir kuralın önemi, faydası ve kolaylığı Kural ayarları'ndan değiştirilebilir.</p>
      {SINIF_ALANLARI.map((a) => <div key={a}><h4>{SINIF_AD[a]}</h4><SinifAciklamasi a={a} /></div>)}
      <h4>{SINIF_AD.oncelik} nasıl hesaplanır?</h4>
      <table className="tablo oncelik-tablo">
        <thead><tr><th />{kolayliklar.map((k) => <th key={k}>{KOLAYLIK_AD[k]}</th>)}</tr></thead>
        <tbody>{faydalar.map((f) => <tr key={f}><th>{FAYDA_AD[f]} fayda</th>{kolayliklar.map((k) => { const o = oncelikBul(f, k); return <td key={k}><OncelikNo b={{ oncelik: o, fayda: f, kolaylik: k }} /> {ONCELIK_AD[o]}</td>; })}</tr>)}</tbody>
      </table>
      <p>Öncelik sekmesinde aynı öncelikteki düzeltmeler, tek seferde en çok nesneyi iyileştirenden başlar.</p>
    </div>
  );
}
