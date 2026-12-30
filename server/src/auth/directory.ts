import * as fs from 'fs';
import type { AuthConfig, LdapConfig } from '../config';
import { AuthError as GatewayError } from './errors';

export interface DirectoryUser {
  /** Kanonik ad: DOMAIN\\sAMAccountName. */
  user: string;
  /** AD grupları (memberOf içindeki CN adları). */
  groups: string[];
  displayName?: string;
}

/** Active Directory doğrulaması. Şimdilik LDAP bind; test için mock. */
export interface DirectoryAuthenticator {
  authenticate(username: string, password: string): Promise<DirectoryUser>;
  describe(): string;
}


/** "SIRKET\\ali", "ali@sirket.local" ya da "ali" -> { sam, upn, canonical }. */
export function normalizeLogin(raw: string, cfg: Pick<LdapConfig, 'domain' | 'upnSuffix'>) {
  const s = raw.trim();
  let sam = s;
  let suffix = cfg.upnSuffix;
  if (s.includes('\\')) sam = s.slice(s.indexOf('\\') + 1);
  else if (s.includes('@')) {
    sam = s.slice(0, s.indexOf('@'));
    suffix = s.slice(s.indexOf('@') + 1);
  }
  if (!sam || /[\s"/\\[\]:;|=,+*?<>@]/.test(sam)) throw new GatewayError('LOGIN_FAILED', 'Kullanıcı adı geçersiz.');
  return { sam, upn: `${sam}@${suffix}`, canonical: `${cfg.domain}\\${sam}` };
}

const escapeFilter = (v: string) => v.replace(/[\\*()\0]/g, (c) => `\\${c.charCodeAt(0).toString(16).padStart(2, '0')}`);
export const cnOf = (dn: string) => /^CN=((?:\\,|[^,])+)/i.exec(dn)?.[1]?.replace(/\\,/g, ',') ?? dn;

const BAD = () => new GatewayError('LOGIN_FAILED', 'Kullanıcı adı veya şifre hatalı.');

export class LdapAuthenticator implements DirectoryAuthenticator {
  constructor(private readonly cfg: LdapConfig) {}

  describe() {
    return `ldap ${this.cfg.url}`;
  }

  async authenticate(username: string, password: string): Promise<DirectoryUser> {
    // Boş şifre AD'de "anonim bind" olarak başarılı sayılabilir: asla kabul etme.
    if (!password) throw BAD();
    const { sam, upn, canonical } = normalizeLogin(username, this.cfg);
    // ldapts yalnızca gerektiğinde yüklenir (mock modda bağımlılık gerekmez).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Client, InvalidCredentialsError } = require('ldapts') as typeof import('ldapts');
    const tlsOptions = this.cfg.url.startsWith('ldaps:')
      ? {
          rejectUnauthorized: !this.cfg.tlsInsecure,
          ...(this.cfg.caFile ? { ca: [fs.readFileSync(this.cfg.caFile)] } : {}),
        }
      : undefined;
    const client = new Client({ url: this.cfg.url, timeout: this.cfg.timeoutMs, connectTimeout: this.cfg.timeoutMs, tlsOptions });
    try {
      try {
        await client.bind(upn, password);
      } catch (e) {
        if (e instanceof InvalidCredentialsError) throw BAD();
        throw new GatewayError('AD_UNAVAILABLE', `Active Directory'ye ulaşılamadı: ${(e as Error).message}`);
      }
      let groups: string[] = [];
      let displayName: string | undefined;
      if (this.cfg.baseDN) {
        const { searchEntries } = await client.search(this.cfg.baseDN, {
          scope: 'sub',
          filter: `(&(objectClass=user)(sAMAccountName=${escapeFilter(sam)}))`,
          attributes: ['memberOf', 'displayName', 'sAMAccountName'],
          sizeLimit: 1,
        });
        const e = searchEntries[0];
        if (e) {
          const mo = e.memberOf;
          groups = (Array.isArray(mo) ? mo : mo ? [mo] : []).map((x) => cnOf(String(x)));
          displayName = e.displayName ? String(e.displayName) : undefined;
        }
      }
      return { user: canonical, groups, displayName };
    } finally {
      await client.unbind().catch(() => undefined);
    }
  }
}

/** Geliştirme/test: config'teki kullanıcılar (ldap.mockUsers). Üretimde kullanmayın. */
export class MockAuthenticator implements DirectoryAuthenticator {
  constructor(private readonly cfg: Pick<LdapConfig, 'domain' | 'upnSuffix'> & { mockUsers: AuthConfig['mockUsers'] }) {}

  describe() {
    return 'mock (config auth.mockUsers)';
  }

  async authenticate(username: string, password: string): Promise<DirectoryUser> {
    if (!password) throw BAD();
    const { canonical } = normalizeLogin(username, this.cfg);
    const key = Object.keys(this.cfg.mockUsers).find((k) => k.toLowerCase() === canonical.toLowerCase());
    const u = key ? this.cfg.mockUsers[key] : undefined;
    if (!u || u.sifre !== password) throw BAD();
    return { user: key!, groups: u.gruplar ?? [], displayName: u.ad };
  }
}

/** Basit kaba kuvvet koruması: kullanıcı başına N hatalı denemede bir süre kilit. */
export class LoginThrottle {
  private readonly fails = new Map<string, { n: number; until: number; first: number }>();

  constructor(
    private readonly max = 5,
    private readonly windowMs = 5 * 60_000,
  ) {}

  check(key: string, now = Date.now()) {
    const f = this.fails.get(key.toLowerCase());
    if (f && f.until > now)
      throw new GatewayError('LOGIN_LOCKED', `Çok fazla hatalı deneme. ${Math.ceil((f.until - now) / 60_000)} dakika sonra tekrar deneyin.`);
  }

  fail(key: string, now = Date.now()) {
    const k = key.toLowerCase();
    const f = this.fails.get(k);
    const cur = f && now - f.first < this.windowMs ? f : { n: 0, until: 0, first: now };
    cur.n += 1;
    if (cur.n >= this.max) cur.until = now + this.windowMs;
    this.fails.set(k, cur);
  }

  ok(key: string) {
    this.fails.delete(key.toLowerCase());
  }
}
