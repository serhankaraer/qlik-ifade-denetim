// Sunucunun ürettiği tipler (tek kaynak: server/src/tipler.ts)
export type * from '../../server/src/tipler';

/** Kuralın gerçek Qlik'te ölçülen etkisi (kök klasördeki kural-kanit.json) */
export interface KanitKosusu {
  id: string;
  ad?: string;
  /** kaçıncı test seti */
  test?: number;
  tarih: string;
  engine: string;
  /** hız testinin satır sayısı */
  satir?: number;
}
export interface KanitSatiri {
  rol: 'hatali' | 'dogru' | 'referans';
  /** yazımın kısa adı */
  ad?: string;
  boyutlar?: string[];
  ifade: string;
  sonuc?: string | null;
  /** ortanca süre */
  ms?: number | null;
  ilkMs?: number | null;
  /** hatalı yazıma göre kaç kat hızlı (1'den küçükse yavaş, 1: ölçülebilir fark yok) */
  kat?: number;
  enAzMs?: number | null;
  enCokMs?: number | null;
  /** bellek testinde */
  kb?: number | null;
}
export interface KuralKaniti {
  aciklama?: string;
  /** kismen: başka kuralın testi dolaylı gösteriyor */
  olcum?: 'olculdu' | 'kismen' | 'olculmedi';
  ornek?: { yanlis?: string; dogru?: string };
  /** ölçümün özeti; ölçülmediyse nedeni */
  sonuc?: string;
  tablolar?: { ad: string; kolonlar: string[]; satirlar: (string | number | null)[][] }[];
  /** örnek verinin tarifi */
  veri?: string;
  kanit?: { kosu: string; test: string; ad: string; tur?: 'dogruluk' | 'hiz' | 'onbellek' | 'bellek'; kosul?: string; satirlar: KanitSatiri[]; yorum?: string }[];
}
export interface KanitDosyasi {
  kosular: KanitKosusu[];
  kurallar: Record<string, KuralKaniti>;
  /** dosya yoksa ya da bozuksa */
  hata?: string;
}
