import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import * as path from 'path';
import type { QlikConfig } from '../config';

export interface Yanit {
  status: number;
  text: string;
}
export interface Sertifika {
  ca?: Buffer;
  cert: Buffer;
  key: Buffer;
}

export function sertifikaOku(cfg: QlikConfig): Sertifika {
  const read = (f: string) => fs.readFileSync(path.join(cfg.certDir, f));
  try {
    return { cert: read(cfg.certFile), key: read(cfg.keyFile), ca: cfg.caFile && fs.existsSync(path.join(cfg.certDir, cfg.caFile)) ? read(cfg.caFile) : undefined };
  } catch (e) {
    throw new Error(`İstemci sertifikası okunamadı (${cfg.certDir}: ${cfg.certFile}, ${cfg.keyFile}): ${(e as Error).message}. QMC > Certificates > Export (PEM, şifresiz) dosyalarını bu klasöre koyun.`);
  }
}
export const kullaniciBasligi = (cfg: QlikConfig) => ({ 'X-Qlik-User': `UserDirectory=${cfg.userDirectory}; UserId=${cfg.userId}`, ...cfg.headers });

/** Giriş yapan kullanıcının kimliği; ayardaki ek başlıklar bunu değiştiremez */
export const kisiBasligi = (cfg: QlikConfig, kim: { dizin: string; ad: string }) => ({
  ...Object.fromEntries(Object.entries(cfg.headers).filter(([k]) => k.toLowerCase() !== 'x-qlik-user')),
  'X-Qlik-User': `UserDirectory=${kim.dizin}; UserId=${kim.ad}`,
});

/** Sertifikalı GET (yalnız okuma: bu uygulamada başka yöntem yoktur) */
export function getirici(cfg: QlikConfig, taban: string, s?: Sertifika): (yol: string) => Promise<Yanit> {
  const isHttps = taban.startsWith('https:');
  const agent = isHttps ? new https.Agent({ keepAlive: true, rejectUnauthorized: cfg.rejectUnauthorized, ...s }) : undefined;
  const base = taban.replace(/\/+$/, '');
  return (pq) =>
    new Promise((resolve, reject) => {
      const xrf = crypto.randomBytes(8).toString('hex');
      const u = new URL(`${base}${pq}${pq.includes('?') ? '&' : '?'}xrfkey=${xrf}`);
      const req = (isHttps ? https : http).request(u, { method: 'GET', agent, timeout: cfg.timeoutMs, headers: { accept: 'application/json', 'X-Qlik-Xrfkey': xrf, ...kullaniciBasligi(cfg) } }, (res) => {
        const c: Buffer[] = [];
        res.on('data', (x: Buffer) => c.push(x));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(c).toString('utf8') }));
        res.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new Error(`Zaman aşımı (${cfg.timeoutMs} ms): ${u.pathname}`)));
      req.on('error', reject);
      req.end();
    });
}
