import * as fs from 'fs';
import * as path from 'path';

export interface QlikConfig {
  /** qlik: gerçek sunucu (sertifikayla QRS 4242 + Engine 4747) | mock: örnek veri (Qlik gerekmez) */
  mode: 'qlik' | 'mock';
  /** ör. https://qlik.sirket.local:4242 */
  qrsUrl: string;
  /** ör. wss://qlik.sirket.local:4747 */
  engineUrl: string;
  /** "Qlik'te aç" bağlantısı, ör. https://qlik.sirket.local (sanal proxy varsa önekiyle). Boş: bağlantı yok */
  hubUrl: string;
  certDir: string;
  caFile: string;
  certFile: string;
  keyFile: string;
  rejectUnauthorized: boolean;
  userDirectory: string;
  userId: string;
  headers: Record<string, string>;
  timeoutMs: number;
  schemaVersion: string;
  /** metadata: app açılmadan REST'ten | veriyle: REST olmazsa app veriyle açılıp okunur | kapali: model kuralları çalışmaz */
  modelOkuma: 'metadata' | 'veriyle' | 'kapali';
  /** CheckExpression ile sözdizimi kontrolü */
  sozdizimiKontrol: boolean;
}

export interface TaramaConfig {
  /** Qlik'in okunma aralığı (dk): saatin bu katlarında. 0: yalnız açılışta */
  dakika: number;
  /** aynı anda açılan app sayısı */
  paralel: number;
  /** boş: bütün stream'ler */
  streamler: string[];
  haricStreamler: string[];
  /** yayımlanmamış (kişisel çalışma alanındaki) app'ler de okunsun mu */
  yayimlanmamis: boolean;
  /** stream'ine bakılmadan okunacak app'ler (id ya da ad) */
  appler: string[];
}

export interface OrtamConfig {
  id: string;
  ad: string;
  qlik: QlikConfig;
  tarama: TaramaConfig;
}

export interface LdapConfig {
  url: string;
  domain: string;
  upnSuffix: string;
  baseDN: string;
  timeoutMs: number;
  tlsInsecure: boolean;
  caFile: string;
}

export interface AuthConfig {
  /** ldap: Active Directory | mock: config'teki kullanıcılar | none: giriş yok. mock ve none yalnız örnek veriyle geçerlidir */
  mode: 'none' | 'ldap' | 'mock';
  ldap: LdapConfig;
  mockUsers: Record<string, { sifre: string; ad?: string; gruplar?: string[] }>;
  session: { cookieName: string; ttlHours: number; secure: boolean; secret: string; secretFile: string };
  yetkiFile: string;
  /** Qlik'teki user directory adı AD etki alanından farklıysa; kullanıcının Qlik yetkisi bu kimlikle sorulur */
  qlikDizini: string;
  /** gerçek Qlik'te kabul edilmeyen, ldap'a çevrilen kip */
  reddedilen?: 'none' | 'mock';
}

export interface AppConfig {
  server: { port: number; publicDir: string; dataDir: string };
  qlik: QlikConfig;
  tarama: TaramaConfig;
  ortamlar: OrtamConfig[];
  auth: AuthConfig;
}

const DEFAULT_FILE = path.resolve(__dirname, '../config/default.json');

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** b'yi a'nın üstüne derin birleştirir (diziler ve düz değerler değiştirilir) */
export function deepMerge<T>(a: T, b: unknown): T {
  if (!isObj(a) || !isObj(b)) return (b === undefined ? a : (b as T));
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in out ? deepMerge(out[k], v) : v;
  return out as T;
}

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

/** config/default.json + config/local.json (varsa) + CONFIG_FILE + ortam değişkenleri (PORT, QLIK_MODE, AUTH_MODE) */
export function loadConfig(overrides: unknown = {}): AppConfig {
  const dir = path.dirname(DEFAULT_FILE);
  let raw = readJson(DEFAULT_FILE) as Record<string, unknown>;
  const local = path.join(dir, 'local.json');
  if (fs.existsSync(local)) raw = deepMerge(raw, readJson(local));
  if (process.env.CONFIG_FILE) raw = deepMerge(raw, readJson(path.resolve(dir, '..', process.env.CONFIG_FILE)));
  raw = deepMerge(raw, overrides);
  const cfg = raw as unknown as AppConfig;
  const e = process.env;
  if (e.PORT) cfg.server.port = Number(e.PORT);
  if (e.AUTH_MODE) cfg.auth.mode = e.AUTH_MODE as AuthConfig['mode'];

  const base = path.resolve(dir, '..');
  const abs = (p: string) => (p ? path.resolve(base, p) : p);
  cfg.server.publicDir = abs(cfg.server.publicDir);
  cfg.server.dataDir = abs(cfg.server.dataDir);
  cfg.auth.yetkiFile = abs(cfg.auth.yetkiFile);
  cfg.auth.session.secretFile = abs(cfg.auth.session.secretFile);

  const seen = new Set<string>();
  cfg.ortamlar = (cfg.ortamlar as Partial<OrtamConfig>[]).map((o, i) => {
    const id = String(o.id ?? `ortam${i + 1}`);
    if (!/^[\w-]+$/.test(id)) throw new Error(`Ortam id yalnız harf, rakam, _ ve - içerebilir: ${id}`);
    if (seen.has(id)) throw new Error(`Ortam id tekrarı: ${id}`);
    seen.add(id);
    const qlik = deepMerge({ ...cfg.qlik }, o.qlik ?? {}) as QlikConfig;
    if (e.QLIK_MODE) qlik.mode = e.QLIK_MODE as QlikConfig['mode'];
    qlik.certDir = abs(qlik.certDir);
    const tarama = deepMerge({ ...cfg.tarama }, o.tarama ?? {}) as TaramaConfig;
    if (!(tarama.dakika >= 0)) tarama.dakika = 5;
    tarama.paralel = Math.max(1, Math.floor(Number(tarama.paralel) || 1));
    return { id, ad: String(o.ad ?? id), qlik, tarama };
  });
  // gerçek Qlik'te girişsiz ya da örnek kullanıcıyla çalışmak, herkese servis kullanıcısının ya da başkasının gördüğünü gösterir
  if (cfg.auth.mode !== 'ldap' && cfg.ortamlar.some((o) => o.qlik.mode !== 'mock')) {
    cfg.auth.reddedilen = cfg.auth.mode === 'mock' ? 'mock' : 'none';
    cfg.auth.mode = 'ldap';
  }
  return cfg;
}
