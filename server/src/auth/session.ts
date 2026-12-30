import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { AuthConfig } from '../config';

type SessionConfig = AuthConfig['session'];


export interface SessionData {
  /** Kullanıcı (DOMAIN\\kullanici). */
  u: string;
  /** AD grupları (CN adları). */
  g: string[];
  /** Bitiş (epoch ms). */
  exp: number;
  /** Kimlik nereden doğrulandı: sso (Windows oturumu) | form (AD şifresi). */
  s?: 'sso' | 'form';
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/**
 * Form girişinden sonra verilen oturum çerezi: base64url(JSON).imza (HMAC-SHA256).
 * Sunucuda oturum tablosu tutulmaz; anahtar değişirse tüm oturumlar düşer.
 */
export class SessionSigner {
  private readonly key: Buffer;

  constructor(private readonly cfg: SessionConfig) {
    this.key = SessionSigner.loadKey(cfg);
  }

  /** Anahtar: config'te secret varsa o, yoksa secretFile (yoksa üretilip yazılır). */
  static loadKey(cfg: SessionConfig): Buffer {
    if (cfg.secret) return Buffer.from(cfg.secret, 'utf8');
    if (fs.existsSync(cfg.secretFile)) return Buffer.from(fs.readFileSync(cfg.secretFile, 'utf8').trim(), 'hex');
    const k = crypto.randomBytes(32);
    fs.mkdirSync(path.dirname(cfg.secretFile), { recursive: true });
    fs.writeFileSync(cfg.secretFile, k.toString('hex'), { mode: 0o600 });
    return k;
  }

  get cookieName() {
    return this.cfg.cookieName;
  }

  issue(user: string, groups: string[], src: 'sso' | 'form' = 'form', now = Date.now()): { token: string; data: SessionData } {
    const data: SessionData = { u: user, g: groups.slice(0, 200), exp: now + this.cfg.ttlHours * 3600_000, s: src };
    const body = b64(JSON.stringify(data));
    return { token: `${body}.${this.mac(body)}`, data };
  }

  read(token: string | undefined, now = Date.now()): SessionData | null {
    if (!token) return null;
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const want = Buffer.from(this.mac(body));
    const got = Buffer.from(sig);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
    try {
      const d = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionData;
      if (typeof d.u !== 'string' || !d.u || typeof d.exp !== 'number' || d.exp < now) return null;
      return { u: d.u, g: Array.isArray(d.g) ? d.g.map(String) : [], exp: d.exp, s: d.s === 'sso' ? 'sso' : 'form' };
    } catch {
      return null;
    }
  }

  cookie(token: string, maxAgeMs: number): string {
    const parts = [`${this.cfg.cookieName}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${Math.floor(maxAgeMs / 1000)}`];
    if (this.cfg.secure) parts.push('Secure');
    return parts.join('; ');
  }

  clearCookie(): string {
    return `${this.cfg.cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${this.cfg.secure ? '; Secure' : ''}`;
  }

  private mac(body: string) {
    return crypto.createHmac('sha256', this.key).update(body).digest('base64url');
  }
}

export function parseCookies(header: string | string[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const h = Array.isArray(header) ? header.join(';') : (header ?? '');
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
