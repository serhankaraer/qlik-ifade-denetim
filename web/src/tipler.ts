// Sunucunun ürettiği tipler (tek kaynak: server/src/tipler.ts)
export type * from '../../server/src/tipler';

/** Kuralın gerçek Qlik'te ölçülen etkisi (kök klasördeki kural-kanit.json) */
export interface KanitKosusu {
  id: string;
  ad?: string;
  tarih: string;
  engine: string;
  /** hız testinin satır sayısı */
  satir?: number;
}
export interface KanitSatiri {
  rol: 'hatali' | 'dogru' | 'referans';
  ifade: string;
  sonuc?: string | null;
  /** ortanca süre */
  ms?: number | null;
}
export interface KuralKaniti {
  aciklama?: string;
  /** örnek verinin tarifi */
  veri?: string;
  kanit: { kosu: string; test: string; ad: string; tur?: 'dogruluk' | 'hiz'; kosul?: string; satirlar: KanitSatiri[]; yorum?: string }[];
  /** ölçülmediyse nedeni */
  neden?: string;
}
export interface KanitDosyasi {
  kosular: KanitKosusu[];
  kurallar: Record<string, KuralKaniti>;
  /** dosya yoksa ya da bozuksa */
  hata?: string;
}
