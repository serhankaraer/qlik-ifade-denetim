import type { AppIcerik } from '../tipler';
import type { QrsApp } from './qrs-tipleri';

export interface AppKaydi extends QrsApp {
  /** ifadeleri taşıyan nesnelerin (sayfa, ana öğe, değişken) QRS'teki değişiklik zamanlarının özeti; değişmediyse app yeniden okunmaz */
  imza: string;
  /** son değişikliği yapan kişi (servis hesapları sayılmaz) */
  degistiren?: string;
}

/** Qlik'ten okuma; hiçbir yöntemi Qlik'te değişiklik yapmaz */
export interface Kaynak {
  readonly tur: 'qlik' | 'mock';
  /** app listesi ve değişiklik zamanları */
  liste(): Promise<{ appler: AppKaydi[]; uyari?: string }>;
  /** kullanıcının kendi Qlik yetkisiyle gördüğü app'lerin id'leri; servis kullanıcısı kullanılmaz */
  kullaniciAppleri(kim: { dizin: string; ad: string }): Promise<string[]>;
  /** app veri yüklenmeden açılır; bütün nesneler ve model okunur */
  tam(app: AppKaydi): Promise<AppIcerik>;
  /** yalnız yüklemesi değişen app: değişkenler ve model yenilenir, nesneler eski kalır */
  hafif(app: AppKaydi, eski: AppIcerik): Promise<AppIcerik>;
}
