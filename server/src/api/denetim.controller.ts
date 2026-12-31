import { Body, Controller, Get, HttpException, HttpStatus, Inject, Post, Query, Req, Res } from '@nestjs/common';
import { createHash } from 'crypto';
import type { Request, Response } from 'express';
import { gzipSync } from 'zlib';
import { AccessPolicy, appGorur, appRolu, ortamGorur, sahibiMi, yayimsizGorur, type Access } from '../auth/access';
import { LdapAuthenticator, LoginThrottle, MockAuthenticator, type DirectoryAuthenticator } from '../auth/directory';
import { AuthError } from '../auth/errors';
import { parseCookies, SessionSigner } from '../auth/session';
import type { AppConfig } from '../config';
import { VARSAYILAN_AYAR } from '../kural/denetle';
import { kanitOku } from '../kural/kanit';
import { KURAL, KURALLAR, SINIF } from '../kural/katalog';
import { APP_CONFIG, TaramaService, type Gorur } from '../tarama/tarama.service';
import type { AppOzet, AppYetkisi, Sonuc } from '../tipler';

interface Kim {
  user: string;
  groups: string[];
  access: Access;
}

@Controller('api')
export class DenetimController {
  private readonly policy: AccessPolicy;
  private readonly sessions?: SessionSigner;
  private readonly directory?: DirectoryAuthenticator;
  private readonly throttle = new LoginThrottle();

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly tarama: TaramaService,
  ) {
    this.policy = new AccessPolicy(cfg.auth);
    if (cfg.auth.mode !== 'none') {
      this.sessions = new SessionSigner(cfg.auth.session);
      this.directory = cfg.auth.mode === 'ldap' ? new LdapAuthenticator(cfg.auth.ldap) : new MockAuthenticator({ ...cfg.auth.ldap, mockUsers: cfg.auth.mockUsers });
    }
  }

  private kim(req: Request): Kim {
    if (this.cfg.auth.mode === 'none') return { user: '', groups: [], access: this.policy.forUser('', []) };
    const s = this.sessions!.read(parseCookies(req.headers.cookie)[this.sessions!.cookieName]);
    if (!s) throw new HttpException({ code: 'LOGIN_REQUIRED', mode: this.cfg.auth.mode, error: 'Oturum açmanız gerekiyor.' }, HttpStatus.UNAUTHORIZED);
    return { user: s.u, groups: s.g, access: this.policy.forUser(s.u, s.g) };
  }
  private ortam(k: Kim, id?: string): string {
    const l = this.cfg.ortamlar.filter((o) => ortamGorur(k.access, o.id));
    const o = id ? l.find((x) => x.id === id) : l[0];
    if (!o) throw new HttpException({ code: 'FORBIDDEN', error: id ? `"${id}" ortamını görme yetkiniz yok.` : 'Görebileceğiniz bir ortam yok.' }, HttpStatus.FORBIDDEN);
    return o.id;
  }
  /** Sahibi yayımlanmamış app'ini her zaman görür; isteyerek okunan app'te stream yetkisi geçmez */
  private gorur(k: Kim, ortam: string): Gorur {
    return (a, sahip) => {
      if (!a.yayimsiz) return appGorur(k.access, ortam, a);
      const kendi = sahibiMi(k.user, sahip, this.cfg.auth.qlikDizini);
      return yayimsizGorur(k.access, ortam, a, kendi) || (!a.istek && appGorur(k.access, ortam, a));
    };
  }
  /** Yayımlanmamış app'te işaret verilmez: yayımlanınca app'in kimliği değişebilir ve onaylayan app'i göremez */
  private rol(k: Kim, ortam: string, a: AppOzet): AppYetkisi {
    return a.istek ? { isaretler: false, onaylar: false } : appRolu(k.access, ortam, a);
  }
  /** görülemeyen app ile olmayan app aynı yanıtı alır */
  private appId(k: Kim, ortam: string, id: unknown): string {
    const a = typeof id === 'string' ? this.tarama.app(ortam, id, this.gorur(k, ortam)) : undefined;
    if (!a) throw new HttpException({ error: 'App bulunamadı.' }, HttpStatus.NOT_FOUND);
    return a.id;
  }

  @Get('me')
  me(@Req() req: Request) {
    const k = this.kim(req);
    return { auth: this.cfg.auth.mode, user: k.user, yonetici: k.access.yonetici, ortamlar: this.cfg.ortamlar.filter((o) => ortamGorur(k.access, o.id)).map((o) => ({ id: o.id, ad: o.ad })) };
  }

  @Post('login')
  async login(@Body() body: { kullanici?: string; sifre?: string }, @Res({ passthrough: true }) res: Response) {
    if (this.cfg.auth.mode === 'none') return { ok: true };
    const u = String(body?.kullanici ?? '');
    try {
      this.throttle.check(u);
      const d = await this.directory!.authenticate(u, String(body?.sifre ?? ''));
      this.throttle.ok(u);
      const { token } = this.sessions!.issue(d.user, d.groups);
      res.setHeader('Set-Cookie', this.sessions!.cookie(token, this.cfg.auth.session.ttlHours * 3600_000));
      return { ok: true, user: d.user, name: d.displayName };
    } catch (e) {
      if (!(e instanceof AuthError)) throw e;
      if (e.code === 'LOGIN_FAILED') this.throttle.fail(u);
      throw new HttpException({ code: e.code, error: e.message }, e.code === 'AD_UNAVAILABLE' ? HttpStatus.BAD_GATEWAY : HttpStatus.UNAUTHORIZED);
    }
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    if (this.sessions) res.setHeader('Set-Cookie', this.sessions.clearCookie());
    return { ok: true };
  }

  private gonder(req: Request, res: Response, x: unknown) {
    const json = Buffer.from(JSON.stringify(x));
    const etag = `"${createHash('sha1').update(json).digest('base64url')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vary', 'Accept-Encoding, Cookie');
    if (req.headers['if-none-match'] === etag) return res.status(304).end();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (!/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) return res.send(json);
    res.setHeader('Content-Encoding', 'gzip');
    return res.send(gzipSync(json, { level: 6 }));
  }

  /** Önbelleğin sürümü: sayfa bunu yoklar, değişince listeyi yeniden ister */
  @Get('surum')
  surum(@Req() req: Request, @Query('ortam') ortam?: string) {
    return { surum: this.tarama.surum(this.ortam(this.kim(req), ortam)) };
  }

  @Get('appler')
  appler(@Req() req: Request, @Res() res: Response, @Query('ortam') ortam?: string) {
    const k = this.kim(req);
    const o = this.ortam(k, ortam);
    return this.gonder(req, res, this.tarama.appler(o, this.gorur(k, o)));
  }

  @Get('arama')
  arama(@Req() req: Request, @Res() res: Response, @Query('ortam') ortam?: string) {
    const k = this.kim(req);
    const o = this.ortam(k, ortam);
    return this.gonder(req, res, this.tarama.arama(o, this.gorur(k, o)));
  }

  private sonuc(k: Kim, ortam: string | undefined, app: string): Sonuc {
    const o = this.ortam(k, ortam);
    const s = this.tarama.sonuc(o, this.appId(k, o, app));
    if (!s) throw new HttpException({ error: 'Bu app henüz okunmadı.' }, HttpStatus.NOT_FOUND);
    return { ...s, yetki: this.rol(k, o, s.app) };
  }

  @Get('denetim')
  denetim(@Req() req: Request, @Res() res: Response, @Query('ortam') ortam: string, @Query('app') app: string) {
    return this.gonder(req, res, this.sonuc(this.kim(req), ortam, app));
  }

  /** Taranmayan yayımlanmamış app'ler: kullanıcının kendi app'leri, yöneticide hepsi */
  @Get('yayimsiz')
  yayimsiz(@Req() req: Request, @Query('ortam') ortam?: string) {
    const k = this.kim(req);
    const o = this.ortam(k, ortam);
    return { appler: this.tarama.adaylar(o, this.gorur(k, o)) };
  }

  /** App'i hemen, baştan okutur; okuma arka planda sürer */
  @Post('oku')
  oku(@Req() req: Request, @Body() b: { ortam?: string; app?: string }) {
    const k = this.kim(req);
    const o = this.ortam(k, b?.ortam);
    if (typeof b?.app !== 'string' || !this.tarama.okut(o, b.app, this.gorur(k, o))) throw new HttpException({ error: 'App bulunamadı.' }, HttpStatus.NOT_FOUND);
    return { ok: true };
  }

  @Post('dene')
  dene(@Req() req: Request, @Body() b: { ortam?: string; app?: string; ifade?: string; yer?: string; boyutlar?: unknown }): Sonuc {
    const k = this.kim(req);
    const o = this.ortam(k, b?.ortam);
    const id = this.appId(k, o, b?.app);
    const ifade = typeof b.ifade === 'string' ? b.ifade.trim() : '';
    const dur = (error: string, s = HttpStatus.BAD_REQUEST) => new HttpException({ error }, s);
    if (!ifade) throw dur('Denetlenecek ifadeyi yazın.');
    if (ifade.length > 50_000) throw dur('İfade 50.000 karakterden uzun olamaz.');
    const boyutlar = (Array.isArray(b.boyutlar) ? b.boyutlar : []).filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 1000)).filter(Boolean).slice(0, 20);
    const s = this.tarama.dene(o, id, { ifade, yer: b.yer === 'Boyut' ? 'Boyut' : 'Ölçü', boyutlar });
    if (!s) throw dur('Bu app henüz okunmadı.', HttpStatus.NOT_FOUND);
    return s;
  }

  /** isaretle, kaldir: geliştirici · onayla, reddet: onaylayan. Onaylanana kadar bulgu hata sayılır */
  @Post('karar')
  karar(@Req() req: Request, @Body() b: { ortam?: string; app?: string; bulgu?: string; islem?: string; kapsam?: string; not?: string; ozet?: string }) {
    const k = this.kim(req);
    const o = this.ortam(k, b?.ortam);
    const id = this.appId(k, o, b?.app);
    const rol = this.rol(k, o, this.tarama.app(o, id, this.gorur(k, o))!);
    const dur = (error: string, s = HttpStatus.FORBIDDEN) => {
      throw new HttpException({ error }, s);
    };
    const islem = b?.islem ?? '';
    const bulgu = String(b?.bulgu ?? '');
    const not = String(b?.not ?? '').trim().slice(0, 500);
    const zaman = new Date().toISOString();
    let s: Sonuc | 'degisti' | undefined;
    if (islem === 'onayla' || islem === 'reddet') {
      if (!rol.onaylar) dur('İşaretleri yalnız onaylayan rolündekiler onaylar ya da reddeder.');
      const eski = this.tarama.sonuc(o, id)?.bulgular.find((x) => x.id === bulgu)?.bilincli;
      if (islem === 'onayla' && k.user && eski?.kim === k.user) dur('Kendi işaretlediğiniz bulguyu onaylayamazsınız; başka bir onaylayan onaylamalı.');
      s = this.tarama.onayla(o, id, bulgu, islem === 'onayla' ? 'onayli' : 'red', { kim: k.user, zaman, not }, typeof b.ozet === 'string' ? b.ozet : undefined);
      if (s === 'degisti') dur('İfade siz bakarken değişti. Sayfayı yenileyip yeni haline göre karar verin.', HttpStatus.CONFLICT);
    } else if (islem === 'isaretle') {
      if (!rol.isaretler) dur('Bulguyu yalnız geliştirici rolündekiler bilinçli işaretleyebilir.');
      if (!not) dur('Onaylayanın karar verebilmesi için nedenini yazın.', HttpStatus.BAD_REQUEST);
      s = this.tarama.karar(o, id, bulgu, { kapsam: b.kapsam === 'app' ? 'app' : 'nesne', not, kim: k.user, zaman, durum: 'bekliyor' });
    } else if (islem === 'kaldir') {
      if (!rol.isaretler && !rol.onaylar) dur('İşareti kaldırma yetkiniz yok.');
      s = this.tarama.karar(o, id, bulgu, null);
    } else dur('Bilinmeyen işlem.', HttpStatus.BAD_REQUEST);
    if (!s) dur('Bulgu ya da onay bekleyen işaret bulunamadı; app yeniden okunmuş olabilir, sayfayı yenileyin.', HttpStatus.NOT_FOUND);
    return { ok: true };
  }

  /** Ekran açılınca istenir; dosya yeni test sonucuyla değişebilir, her seferinde okunur */
  @Get('kanit')
  kanit(@Req() req: Request) {
    this.kim(req);
    return kanitOku();
  }

  @Get('kurallar')
  kurallar(@Req() req: Request) {
    const k = this.kim(req);
    return { kurallar: [...KURALLAR, ...[...SINIF].map((k) => KURAL.get(k)!)], ayar: this.tarama.kuralAyari, varsayilan: VARSAYILAN_AYAR, yonetici: k.access.yonetici };
  }

  @Post('ayar')
  async ayar(@Req() req: Request, @Body() b: unknown) {
    if (!this.kim(req).access.yonetici) throw new HttpException({ code: 'FORBIDDEN', error: 'Kural ayarlarını yalnız yönetici değiştirebilir.' }, HttpStatus.FORBIDDEN);
    return { ayar: await this.tarama.ayarla(b) };
  }

  @Get('health')
  health() {
    return { ok: true };
  }
}
