import type { AdayApp, AppListesi, AramaDizini, DenetimAyari, IfadeAramaIstegi, IfadeAramaSonucu, KanitDosyasi, Kural, Sonuc } from './tipler';

export interface Me {
  auth: 'none' | 'ldap' | 'mock';
  user: string;
  yonetici: boolean;
  ortamlar: { id: string; ad: string }[];
}
export interface KuralBilgisi {
  kurallar: Kural[];
  ayar: DenetimAyari;
  varsayilan: DenetimAyari;
  yonetici: boolean;
}

/** Oturum düşerse (401) arayüz giriş ekranına döner */
export class LoginRequired extends Error {
  constructor(m: string, readonly mode: string) {
    super(m);
  }
}

async function call<T>(method: 'GET' | 'POST', url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const b = await r.json().catch(() => ({}));
  if (r.status === 401 && b?.code === 'LOGIN_REQUIRED') throw new LoginRequired(b.error, b.mode);
  if (!r.ok) throw new Error(b?.error ?? b?.message ?? `HTTP ${r.status}`);
  return b as T;
}
const q = (o: Record<string, string>) => new URLSearchParams(o).toString();

export const fetchMe = () => call<Me>('GET', 'api/me');
export const login = (kullanici: string, sifre: string) => call<{ ok: boolean }>('POST', 'api/login', { kullanici, sifre });
export const logout = () => call<{ ok: boolean }>('POST', 'api/logout', {});
export const fetchSurum = (ortam: string) => call<{ surum: string }>('GET', `api/surum?${q({ ortam })}`);
export const fetchAppler = (ortam: string) => call<AppListesi>('GET', `api/appler?${q({ ortam })}`);
export const fetchArama = (ortam: string) => call<AramaDizini>('GET', `api/arama?${q({ ortam })}`);
export const fetchDenetim = (ortam: string, app: string) => call<Sonuc>('GET', `api/denetim?${q({ ortam, app })}`);
export const fetchYayimsiz = (ortam: string) => call<{ appler: AdayApp[] }>('GET', `api/yayimsiz?${q({ ortam })}`);
export const appOkut = (ortam: string, app: string) => call<{ ok: boolean }>('POST', 'api/oku', { ortam, app });
export const ifadeDene = (x: { ortam: string; app: string; ifade: string; yer: 'Ölçü' | 'Boyut'; boyutlar: string[] }) => call<Sonuc>('POST', 'api/dene', x);
export const fetchKurallar = () => call<KuralBilgisi>('GET', 'api/kurallar');
export const fetchKanit = () => call<KanitDosyasi>('GET', 'api/kanit');
export const ayarKaydet = (a: DenetimAyari) => call<{ ayar: DenetimAyari }>('POST', 'api/ayar', a);
export const kararVer = (x: { ortam: string; app: string; bulgu: string; islem: 'isaretle' | 'kaldir' | 'onayla' | 'reddet'; kapsam?: 'nesne' | 'app'; not?: string; ozet?: string }) => call<{ ok: boolean }>('POST', 'api/karar', x);
export const ifadeAra = (x: IfadeAramaIstegi & { ortam: string }) => call<IfadeAramaSonucu>('POST', 'api/ifade-ara', x);
